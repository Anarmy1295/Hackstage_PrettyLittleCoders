// [Owner: Claudia] Renders scene.js into the stacked 360° layout and streams H.264 to
// make_demo_concert.py. Each camera: cube map -> equirectangular tile -> bloom -> canvas.
import * as THREE from 'three';
import { CAMERAS, ConcertScene } from './scene.js';

const params = new URLSearchParams(location.search);
const FPS = 30;
const SECONDS = Number(params.get('seconds') ?? 120);
const W = 1920, H = 960, TILES = 3;

const post = async (path, body) => {
  const response = await fetch(path, { method: 'POST', body });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
};
const report = (text) => post('/log', String(text)).catch(() => {});
addEventListener('error', (e) => report(`ERROR ${e.message} ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => report(`ERROR ${e.reason?.stack ?? e.reason}`));
console.log = report;
for (const level of ['warn', 'error']) console[level] = (...args) => report(`ERROR ${args.join(' ').slice(0, 1500)}`);

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H * TILES, false);
renderer.autoClear = true;

// ---------- Post-processing ----------

const half = { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping };
const target = (w, h) => new THREE.WebGLRenderTarget(w, h, half);
const cube = new THREE.WebGLCubeRenderTarget(1400, { type: THREE.HalfFloatType });
const cubeCamera = new THREE.CubeCamera(0.05, 300, cube);
const tile = target(W, H);
const bloom = [[480, 240], [160, 80]].map(([w, h]) => [target(w, h), target(w, h)]);

const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pass = (fragmentShader, uniforms) => {
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; ${fragmentShader}`,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  return { uniforms, draw(to) { renderer.setRenderTarget(to); renderer.render(scene, screenCamera); } };
};

const toEquirect = pass(/* glsl */`
  uniform samplerCube uCube; uniform float uYaw;
  void main() {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 9; i++) { // supersampling: cube maps cannot use MSAA
      vec2 uv = vUv - 0.5 + (vec2(i % 3, i / 3) - 1.0) / 3.0 / vec2(1920.0, 960.0);
      float a = uv.x * 6.2831853 + uYaw, lat = uv.y * 3.1415927;
      c += min(textureCube(uCube, vec3(sin(a) * cos(lat), sin(lat), -cos(a) * cos(lat))).rgb, vec3(8.0));
    }
    gl_FragColor = vec4(c / 9.0, 1.0);
  }`, { uCube: { value: cube.texture }, uYaw: { value: 0 } });

const bright = pass(/* glsl */`
  uniform sampler2D uMap; uniform vec2 uStep;
  void main() {
    vec3 c = vec3(0.0);
    for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) c += min(texture2D(uMap, vUv + (vec2(x, y) - 0.5) * uStep).rgb, vec3(6.0));
    c /= 16.0;
    float l = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c * smoothstep(0.25, 1.0, l), 1.0);
  }`, { uMap: { value: tile.texture }, uStep: { value: new THREE.Vector2(1 / W, 1 / H) } });

const blur = pass(/* glsl */`
  uniform sampler2D uMap; uniform vec2 uStep;
  void main() {
    vec3 c = vec3(0.0); float sum = 0.0;
    for (int i = -9; i <= 9; i++) { float w = exp(-float(i * i) / 32.0); c += texture2D(uMap, vUv + float(i) * uStep).rgb * w; sum += w; }
    gl_FragColor = vec4(c / sum, 1.0);
  }`, { uMap: { value: null }, uStep: { value: new THREE.Vector2() } });

const compose = pass(/* glsl */`
  uniform sampler2D uMap, uBloomA, uBloomB; uniform float uTime;
  vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  void main() {
    vec3 c = texture2D(uMap, vUv).rgb + texture2D(uBloomA, vUv).rgb * 0.55 + texture2D(uBloomB, vUv).rgb * 0.6;
    c = pow(aces(c * 1.15), vec3(1.0 / 2.2));
    float grain = fract(sin(dot(gl_FragCoord.xy + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor = vec4(c + (grain - 0.5) / 160.0, 1.0); // hides colour bands in the dark haze
  }`, {
  uMap: { value: tile.texture }, uTime: { value: 0 },
  uBloomA: { value: bloom[0][0].texture }, uBloomB: { value: bloom[1][0].texture },
});

function blurInto([a, b]) {
  for (const [from, to, x, y] of [[a, b, 1 / a.width, 0], [b, a, 0, 1 / a.height]]) {
    blur.uniforms.uMap.value = from.texture;
    blur.uniforms.uStep.value.set(x, y);
    blur.draw(to);
  }
}

// ---------- Frames ----------

await document.fonts.ready;
const logo = await new THREE.TextureLoader().loadAsync('/android/app/src/main/res/drawable-nodpi/sona_logo.webp');
logo.colorSpace = THREE.SRGBColorSpace;
logo.anisotropy = 8;

// Optional performance clip: make_demo_concert.py writes its frames and timeline into backend/work/clip
let clip = null;
if (params.has('clip')) {
  clip = await (await fetch('/backend/work/clip/timeline.json')).json();
  clip.texture = new THREE.Texture();
  clip.texture.colorSpace = THREE.SRGBColorSpace;
  clip.texture.flipY = false;
  clip.texture.anisotropy = 8;
  clip.texture.generateMipmaps = true;
  clip.texture.minFilter = THREE.LinearMipmapLinearFilter;
  clip.load = async (t) => {
    const index = Math.min(Math.round(t * clip.fps), clip.frames - 1) + 1;
    const response = await fetch(`/backend/work/clip/${String(index).padStart(5, '0')}.jpg`);
    if (!response.ok) throw new Error(`Clip frame ${index} is missing`);
    clip.texture.image?.close();
    clip.texture.image = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
    clip.texture.needsUpdate = true;
  };
  await clip.load(0);
}
const concert = new ConcertScene(logo, clip);

async function drawFrame(t) {
  await clip?.load(t);
  concert.update(t);
  compose.uniforms.uTime.value = t;
  CAMERAS.forEach((camera, index) => {
    cubeCamera.position.set(...camera.at(t));
    cubeCamera.update(renderer, concert.scene);
    toEquirect.uniforms.uYaw.value = camera.yawOffset;
    toEquirect.draw(tile);
    bright.draw(bloom[0][0]);
    blurInto(bloom[0]);
    blur.uniforms.uMap.value = bloom[0][0].texture;
    blur.uniforms.uStep.value.set(1 / bloom[0][0].width, 0);
    blur.draw(bloom[1][0]);
    blurInto(bloom[1]);
    renderer.setRenderTarget(null);
    renderer.setViewport(0, (TILES - 1 - index) * H, W, H); // tile 0 is at the top
    renderer.setScissor(0, (TILES - 1 - index) * H, W, H);
    renderer.setScissorTest(true);
    compose.draw(null);
    renderer.setScissorTest(false);
  });
}

async function still(t) {
  await drawFrame(t);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  await post(`/still?t=${t}`, blob);
}

async function video() {
  let chunks = [];
  let failed = null;
  const encoder = new VideoEncoder({
    output(chunk) { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); chunks.push(data); },
    error(e) { failed = e; },
  });
  const config = {
    codec: 'avc1.640033', width: W, height: H * TILES, framerate: FPS, bitrate: 200_000_000, bitrateMode: 'constant', // only an intermediate: confetti needs a lot
    avc: { format: 'annexb' }, hardwareAcceleration: 'prefer-hardware',
  };
  if (!(await VideoEncoder.isConfigSupported(config)).supported) config.hardwareAcceleration = 'prefer-software';
  report(`encoder: ${config.hardwareAcceleration}`);
  encoder.configure(config);

  const total = SECONDS * FPS;
  const startedAt = performance.now();
  for (let i = 0; i < total; i++) {
    await drawFrame(i / FPS);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    encoder.encode(frame, { keyFrame: i % FPS === 0 });
    frame.close();
    while (encoder.encodeQueueSize > 4 && !failed) await new Promise((r) => setTimeout(r, 2));
    if (failed) throw failed;
    if (i % 15 === 14) {
      const batch = chunks; chunks = [];
      await post('/video', new Blob(batch));
    }
    if (i % 300 === 299) report(`${(i + 1) / FPS} s done, ${((i + 1) / ((performance.now() - startedAt) / 1000)).toFixed(1)} fps`);
  }
  await encoder.flush();
  await post('/video', new Blob(chunks));
}

const info = renderer.getContext().getExtension('WEBGL_debug_renderer_info');
report(`GPU: ${info && renderer.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)}`);
if (params.has('stills')) {
  for (const t of params.get('stills').split(',')) await still(Number(t));
} else {
  await video();
}
await post('/done', '');
