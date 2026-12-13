// [Owner: Claudia] The computer-generated demo concert: arena, crowd, band and light show.
// render.js calls update(t) for every frame, so the result is the same on every run.
import * as THREE from 'three';

const BEAT = 0.5; // 120 BPM; the song in make_demo_concert.py uses the same clock
const { clamp, lerp, smoothstep } = THREE.MathUtils;

// [start, energy, phone lights]. Drops at 20, 52 and 88 s.
const SECTIONS = [
  [0, 0.25, 0.15], [12, 0.5, 0], [20, 1, 0], [36, 0.35, 0.2], [44, 0.6, 0],
  [52, 1, 0], [68, 0.15, 1], [80, 0.6, 0.1], [88, 1, 0], [112, 0.25, 0.3], [120, 0.25, 0.15],
];
const DROPS = [20, 52, 88];

function random(seed) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function section(t, column) {
  let i = SECTIONS.length - 2;
  while (SECTIONS[i][0] > t) i--;
  const previous = SECTIONS[Math.max(i - 1, 0)][column];
  return lerp(previous, SECTIONS[i][column], smoothstep(t, SECTIONS[i][0], SECTIONS[i][0] + 0.6));
}

const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return 0.5 * noise(p) + 0.25 * noise(p * 2.1) + 0.125 * noise(p * 4.3); }
`;

/** Joins shapes into one geometry. Part: {geometry, arm: -1 left | 1 right | 0 body, tint: 0 skin | 1 hair | 2 shirt | 3 trousers}. */
function merge(parts) {
  const position = [], normal = [], arm = [], tint = [];
  for (const part of parts) {
    const g = part.geometry.toNonIndexed();
    position.push(...g.attributes.position.array);
    normal.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) { arm.push(part.arm ?? 0); tint.push(part.tint); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('aArm', new THREE.Float32BufferAttribute(arm, 1));
  out.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1));
  return out;
}

const SHOULDER = new THREE.Vector3(0.185, 1.4, 0);

/** A tapered limb from a to b with round ends. */
function limb(a, b, r1, r2, detail) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const profile = [];
  const steps = Math.max(2, detail >> 2);
  for (let i = 0; i <= steps; i++) { const k = (i / steps - 1) * Math.PI / 2; profile.push(new THREE.Vector2(r1 * Math.cos(k), r1 * Math.sin(k))); }
  for (let i = 0; i <= steps; i++) { const k = (i / steps) * Math.PI / 2; profile.push(new THREE.Vector2(r2 * Math.cos(k), length + r2 * Math.sin(k))); }
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  return new THREE.LatheGeometry(profile, detail).applyQuaternion(turn).translate(...a);
}

/** About 1.78 m tall, facing -Z, arms modelled straight up (the shader swings them down). */
function personGeometry(detail) {
  const ball = (r, y, z, sx, sy, sz) => new THREE.SphereGeometry(r, detail, Math.max(4, detail >> 1)).scale(sx, sy, sz).translate(0, y, z);
  const torso = [[0, 0.9], [0.13, 0.91], [0.145, 1.0], [0.135, 1.12], [0.155, 1.27], [0.165, 1.37], [0.13, 1.45], [0.06, 1.49], [0, 1.5]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    { geometry: ball(0.1, 1.645, -0.01, 0.86, 1.18, 1), tint: 0 },
    { geometry: ball(0.108, 1.675, 0.018, 0.92, 1.1, 1), tint: 1 },
    { geometry: limb([0, 1.45, 0], [0, 1.57, -0.005], 0.052, 0.05, detail), tint: 0 },
    { geometry: new THREE.LatheGeometry(torso, detail + 2).scale(1.22, 1, 0.74), tint: 2 },
  ];
  for (const side of [-1, 1]) {
    parts.push(
      { geometry: limb([side * 0.085, 0.94, 0], [side * 0.1, 0.5, -0.02], 0.1, 0.068, detail), tint: 3 },
      { geometry: limb([side * 0.1, 0.5, -0.02], [side * 0.11, 0.08, 0.02], 0.066, 0.045, detail), tint: 3 },
      { geometry: limb([side * 0.11, 0.045, 0.03], [side * 0.12, 0.04, -0.12], 0.045, 0.04, detail), tint: 3 },
      { geometry: limb([side * SHOULDER.x, SHOULDER.y, 0], [side * (SHOULDER.x + 0.07), SHOULDER.y + 0.27, 0.02], 0.056, 0.043, detail), arm: side, tint: 2 },
      { geometry: limb([side * (SHOULDER.x + 0.07), SHOULDER.y + 0.27, 0.02], [side * (SHOULDER.x + 0.01), SHOULDER.y + 0.52, -0.06], 0.04, 0.023, detail), arm: side, tint: 0 },
    );
    // Open hand: flat palm, and separate fingers on the people close to a camera
    const wrist = SHOULDER.y + 0.53;
    const hand = (x, y, z = -0.065) => [side * (SHOULDER.x + 0.005 + x), wrist + y, z];
    parts.push({ geometry: new THREE.SphereGeometry(1, 8, 6).scale(0.046, 0.055, 0.017).translate(...hand(0, 0.045)), arm: side, tint: 0 });
    if (detail >= 12) {
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.023;
        parts.push({ geometry: limb(hand(x, 0.08), hand(x * 1.7, 0.155 - Math.abs(i - 1.6) * 0.012, -0.075), 0.0105, 0.008, 6), arm: side, tint: 0 });
      }
      parts.push({ geometry: limb(hand(-0.035, 0.03), hand(-0.085, 0.085, -0.075), 0.013, 0.009, 6), arm: side, tint: 0 });
    } else {
      parts.push({ geometry: new THREE.SphereGeometry(1, 6, 4).scale(0.05, 0.05, 0.013).translate(...hand(0, 0.11)), arm: side, tint: 0 });
    }
  }
  return merge(parts);
}

export class ConcertScene {
  /** clip: optional {texture, aspect, fps, drops, energy[], song[]}, a performance for the LED screens. */
  constructor(logoTexture, clip = null) {
    this.clip = clip;
    this.scene = new THREE.Scene();
    this.rand = random(2026);
    this.u = {
      uTime: { value: 0 }, uBeat: { value: 0 }, uEnergy: { value: 0 }, uPhones: { value: 0 },
      uSong: { value: 0 }, uFlash: { value: 0 }, uSinceDrop: { value: 99 },
      uColorA: { value: new THREE.Color() }, uColorB: { value: new THREE.Color() },
    };
    this.palette = [
      ['#12CFFF', '#FF2F9E'], ['#FF2F9E', '#5A35FF'], ['#19E0E8', '#FF3F8E'], ['#2C7BFF', '#D23CFF'],
    ].map((pair) => pair.map((hex) => new THREE.Color(hex)));

    this.#arena();
    this.#stage(logoTexture);
    this.#band();
    this.#crowd();
    this.#beams();
    this.#glows();
    this.#effects();
  }

  // ---------- Building blocks ----------

  #shader(options) {
    return new THREE.ShaderMaterial({ ...options, uniforms: { ...this.u, ...options.uniforms } });
  }

  #additive(options) {
    return this.#shader({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...options,
    });
  }

  /** Dark surface that catches the stage light and fades into the haze. */
  #surface(tone = 0.05, gloss = 0) {
    return this.#shader({
      side: THREE.DoubleSide,
      uniforms: { uTone: { value: tone }, uGloss: { value: gloss } },
      vertexShader: /* glsl */`
        varying vec3 vPos; varying vec3 vNormal2;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.0);
          vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTone, uGloss, uEnergy, uBeat, uFlash, uTime; uniform vec3 uColorA, uColorB;
        varying vec3 vPos; varying vec3 vNormal2;
        ${NOISE}
        void main() {
          vec3 n = normalize(vNormal2); vec3 v = normalize(cameraPosition - vPos);
          if (dot(n, v) < 0.0) n = -n;
          float power = 0.35 + uEnergy * (0.35 + 0.5 * uBeat) + 1.2 * uFlash;
          vec3 color = vec3(0.004, 0.006, 0.014);
          for (int i = 0; i < 3; i++) {
            vec3 light = vec3(float(i - 1) * 13.0, 9.0, -6.0);
            vec3 l = light - vPos; float d = length(l); l /= d;
            vec3 tint = i == 1 ? uColorB : uColorA;
            color += tint * uTone * power * (max(dot(n, l), 0.0) + 0.12) * 60.0 / (30.0 + d * d * 0.35);
            color += tint * uGloss * power * pow(max(dot(reflect(-l, n), v), 0.0), 24.0);
          }
          // Moving pools of light on the floor and the stands
          float pool = smoothstep(0.45, 0.75, fbm(vPos.xz * 0.13 + vec2(uTime * 0.35, uTime * 0.2)));
          color += mix(uColorA, uColorB, pool) * pool * uTone * uEnergy * 1.2;
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
  }

  #box(w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    return mesh;
  }

  // ---------- Arena ----------

  #arena() {
    // Haze: the air itself glows around the stage
    const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 24), this.#shader({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uColorA, uColorB; uniform float uEnergy, uBeat, uFlash; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float toStage = max(dot(d, normalize(vec3(0.0, 0.08, -1.0))), 0.0);
          vec3 c = vec3(0.004, 0.006, 0.016) + mix(uColorB, uColorA, toStage) * (0.008 + 0.04 * pow(toStage, 3.0)) * (0.5 + 0.6 * uEnergy + 0.4 * uBeat);
          gl_FragColor = vec4(c + uFlash * 0.05, 1.0);
        }`,
    }));
    dome.renderOrder = -1;
    this.scene.add(dome);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), this.#surface(0.05, 0.05));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 30);
    this.scene.add(floor);

    // Stands: a stepped bowl around the floor, open behind the stage
    this.rows = 16;
    const profile = [new THREE.Vector2(37, 0), new THREE.Vector2(37, 3)];
    for (let r = 0; r < this.rows; r++) {
      profile.push(new THREE.Vector2(38 + r * 1.35, 3 + r * 0.95), new THREE.Vector2(38 + r * 1.35, 3.95 + r * 0.95));
    }
    profile.push(new THREE.Vector2(62, 30));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile, 72, -0.7 * Math.PI, 1.4 * Math.PI), this.#surface(0.035));
    bowl.position.z = 26;
    this.scene.add(bowl);

    // Roof structure
    const steel = this.#surface(0.04, 0.02);
    for (let i = 0; i < 9; i++) this.#box(120, 0.5, 0.5, 0, 25, -10 + i * 10, steel);
    for (let i = 0; i < 7; i++) this.#box(0.5, 0.5, 100, -48 + i * 16, 25.6, 30, steel);
  }

  // ---------- Stage ----------

  #stage(logoTexture) {
    const black = this.#surface(0.05, 0.25);
    const steel = this.#surface(0.12, 0.1);
    this.#box(34, 2, 14, 0, 1, -7, black);       // deck: top at y = 2, front edge at z = 0
    this.#box(5, 2, 6, 0, 1, 3, black);          // thrust into the crowd
    this.#box(10, 1, 4, 0, 2.5, -7.5, black);    // riser for the DJ
    this.#box(40, 1.1, 0.1, 0, 0.55, 6.6, steel); // crowd barrier

    for (const z of [-1, -6]) {                  // trusses: two chords with zigzag bracing
      for (const y of [13.4, 14.4]) this.#box(38, 0.12, 0.12, 0, y, z, steel);
      for (let i = 0; i < 38; i++) this.#box(0.07, 1.4, 0.07, -18.5 + i, 13.9, z, steel).rotation.z = i % 2 ? 0.75 : -0.75;
    }
    for (const x of [-19, 19]) for (const z of [-1, -6]) this.#box(0.6, 15, 0.6, x, 7.5, z, steel);

    // Line arrays
    for (const x of [-16, 16]) for (let i = 0; i < 9; i++) {
      this.#box(1.5, 0.42, 0.9, x, 12.6 - i * 0.46, 0.6 - i * i * 0.012, black).rotation.x = i * 0.04;
    }

    const screen = (aspect, mode) => this.#shader({
      side: THREE.DoubleSide,
      uniforms: { uLogo: { value: logoTexture }, uAspect: { value: aspect }, uMode: { value: mode } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D uLogo; uniform float uAspect, uMode, uTime, uBeat, uEnergy, uFlash, uSinceDrop, uPhones;
        uniform vec3 uColorA, uColorB; varying vec2 vUv;
        ${NOISE}
        void main() {
          vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
          float r = length(p), a = atan(p.y, p.x);
          vec3 c;
          float scene = mod(floor(uTime / 8.0), 3.0);
          if (uMode > 1.5) {                                  // DJ booth: equalizer
            float x = floor(vUv.x * 32.0);
            float h = 0.15 + (0.25 + 0.6 * uEnergy) * noise(vec2(x * 0.7, uTime * 5.0)) + 0.25 * uBeat;
            c = mix(uColorA, uColorB, vUv.y) * step(vUv.y, h) * step(0.2, fract(vUv.x * 32.0)) * step(0.25, fract(vUv.y * 12.0));
          } else if (scene < 0.5) {                           // tunnel
            float z = 0.35 / (r + 0.05) + uTime * (0.5 + uEnergy);
            float ring = smoothstep(0.35, 0.5, abs(fract(z) - 0.5));
            float ray = smoothstep(0.2, 0.5, abs(fract(a * 8.0 / 6.2832 + z * 0.1) - 0.5));
            c = mix(uColorA, uColorB, 0.5 + 0.5 * sin(z * 2.0)) * (ring + 0.35 * ray) * smoothstep(0.0, 0.5, r);
          } else if (scene < 1.5) {                           // liquid light
            float n = fbm(p * 3.0 + vec2(uTime * 0.3, fbm(p * 2.0 - uTime * 0.2) * 3.0));
            c = mix(uColorB, uColorA, smoothstep(0.25, 0.6, n)) * smoothstep(0.2, 0.75, n) * 1.6;
          } else {                                            // sliding bars
            float bar = fract(p.x * 2.5 + p.y * 1.2 - uTime * 0.6);
            c = mix(uColorA, uColorB, vUv.x) * smoothstep(0.55, 0.6, bar) * (0.4 + 0.6 * noise(vec2(p.y * 20.0, uTime * 4.0)));
          }
          if (uMode < 0.5) {                                  // centre screen: the SONA logo
            float zoom = 1.0 + 0.06 * uBeat;
            vec2 q = p / (vec2(1.7, 0.804) * zoom) + 0.5;
            vec4 logo = texture2D(uLogo, clamp(q, 0.0, 1.0)) * step(abs(q.x - 0.5), 0.5) * step(abs(q.y - 0.5), 0.5);
            c = mix(c * (0.45 - 0.2 * uPhones), logo.rgb * 1.5, logo.a);
            float wave = abs(length(p * vec2(0.6, 1.0)) - mod(uTime, 2.0) * 0.8);
            c += uColorB * smoothstep(0.02, 0.0, wave) * 0.6;
          }
          vec2 led = fract(vUv * vec2(uAspect, 1.0) * 90.0) - 0.5;
          c *= 1.0 - 0.5 * smoothstep(0.1, 0.5, dot(led, led) * 2.0);
          c *= 0.5 + 0.5 * uEnergy + 0.35 * uBeat;
          gl_FragColor = vec4(c * 1.1 + uFlash * 0.8, 1.0);
        }`,
    });
    const panel = (w, h, x, y, z, turn, mode) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screen(w / h, mode));
      mesh.position.set(x, y, z);
      mesh.rotation.y = turn;
      this.scene.add(mesh);
    };
    if (this.clip) {
      this.#clipScreens(black);
    } else {
      panel(26, 9.6, 0, 8, -13, 0, 0);
      panel(8, 10, -24, 8, -5, 0.45, 1);
      panel(8, 10, 24, 8, -5, -0.45, 1);
    }
    panel(6, 1.15, 0, 3.55, -5.75, 0, 2);
    panel(34, 0.5, 0, 1.6, 0.02, 0, 2);
    this.#box(6, 1.15, 1.1, 0, 3.55, -6.32, black);
  }

  /** The performance on the LED walls, on two screens that face the stage and on the floor monitors. */
  #clipScreens(black) {
    const { texture, aspect } = this.clip;
    const wall = (w, h, x, y, z, turn, tilt = 0) => {
      const ratio = (w / h) / aspect; // fill the screen, crop what is left over
      const material = this.#shader({
        uniforms: {
          uClip: { value: texture }, uLeds: { value: new THREE.Vector2(w, h).multiplyScalar(14) },
          uCrop: { value: new THREE.Vector2(Math.min(1, ratio), Math.min(1, 1 / ratio)) },
        },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */`
          uniform sampler2D uClip; uniform vec2 uCrop, uLeds; uniform float uFlash; varying vec2 vUv;
          void main() {
            vec3 c = texture2D(uClip, (vUv - 0.5) * uCrop + 0.5).rgb;
            c *= 1.35 / (1.0 + 1.1 * max(c.r, max(c.g, c.b))); // white shots must not blind, dark ones stay visible
            vec2 led = fract(vUv * uLeds) - 0.5;
            float near = smoothstep(14.0, 5.0, 1.0 / max(gl_FragCoord.w, 0.001)); // LED dots only close up
            c *= 1.0 - 0.35 * near * smoothstep(0.1, 0.5, dot(led, led) * 2.0);
            gl_FragColor = vec4(c * (1.0 + 0.2 * uFlash), 1.0);
          }`,
      });
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), material));
      const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.25), black);
      back.position.z = -0.14;
      group.add(back);
      group.rotation.set(tilt, turn, 0, 'YXZ');
      group.position.set(x, y, z);
      this.scene.add(group);
    };
    wall(24, 13.5, 0, 9.2, -13, 0);
    wall(8, 10, -24, 8, -5, 0.45);
    wall(8, 10, 24, 8, -5, -0.45);
    for (const x of [-15, 15]) wall(14, 7.9, x, 13, 40, Math.PI + Math.sign(x) * 0.3, 0.12);
    for (const x of [-8.5, 8.5]) wall(1.9, 1.07, x, 2.5, -0.9, Math.PI - Math.sign(x) * 0.5, -0.5);
  }

  // ---------- People ----------

  /** Everybody uses this material. It lights the edges of the body that face the stage. */
  #people(isBand) {
    return this.#shader({
      defines: isBand ? { BAND: 1 } : {},
      vertexShader: /* glsl */`
        attribute float aArm, aTint; attribute vec4 aSeed; // random, phase, arms-up threshold, shirt
        uniform float uSong, uEnergy, uBeat, uPhones;
        varying vec3 vPos; varying vec3 vNormal2; varying float vShirt; varying float vTint; varying vec3 vLocal;
        void main() {
          vec3 p = position, n = normal;
          float phase = aSeed.y * 0.22;
          float bounce = abs(sin(3.14159 * (uSong * 2.0 + phase)));
          #ifdef BAND
            float lift = aSeed.z + 0.25 * sin(uSong * 6.283 + aSeed.y * 6.0);
            float hop = bounce * 0.05 * uEnergy;
          #else
            float up = smoothstep(aSeed.z - 0.1, aSeed.z + 0.1, uEnergy + uPhones * 0.45);
            float wave = uPhones * sin(uSong * 3.14159 + aSeed.y);
            float lift = mix(2.75, 0.22 + 0.35 * bounce * uEnergy, up);      // angle from straight up
            float hop = bounce * uEnergy * uEnergy * (0.1 + 0.28 * aSeed.x);
          #endif
          if (aArm != 0.0) {
            vec3 q = p - vec3(aArm * ${SHOULDER.x}, ${SHOULDER.y}, 0.0);
            float c = cos(lift), s = sin(lift);
            mat3 m = mat3(1, 0, 0, 0, c, s, 0, -s, c);                        // forward swing
            float o = aArm * 0.16; mat3 side = mat3(cos(o), -sin(o), 0, sin(o), cos(o), 0, 0, 0, 1);
            q = side * (m * q); n = side * (m * n);
            p = q + vec3(aArm * ${SHOULDER.x}, ${SHOULDER.y}, 0.0);
          }
          p.y += hop;
          #ifndef BAND
            p.x += p.y * 0.06 * (wave + sin(uSong * 3.14159 + aSeed.y * 6.28) * 0.5);
          #endif
          vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vPos = w.xyz; vNormal2 = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
          vShirt = aSeed.w; vTint = aTint; vLocal = position;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColorA, uColorB; uniform float uEnergy, uBeat, uFlash, uTime, uPhones;
        varying vec3 vPos; varying vec3 vNormal2; varying float vShirt; varying float vTint; varying vec3 vLocal;
        ${NOISE}
        void main() {
          vec3 n = normalize(vNormal2), v = normalize(cameraPosition - vPos);
          vec3 skin = mix(vec3(0.42, 0.26, 0.19), vec3(0.2, 0.115, 0.075), step(0.7, fract(vShirt * 7.0)));
          vec3 hair = mix(vec3(0.02, 0.015, 0.012), vec3(0.16, 0.09, 0.04), step(0.75, fract(vShirt * 13.0)));
          vec3 shirt = mix(vec3(0.03, 0.03, 0.035), mix(vec3(0.34), vec3(0.26, 0.07, 0.12), step(0.5, fract(vShirt * 31.0))), step(0.66, vShirt));
          vec3 albedo = vTint < 0.5 ? skin : vTint < 1.5 ? hair : vTint < 2.5 ? shirt : vec3(0.025, 0.03, 0.045);
          if (vTint < 0.5 && vLocal.y > 1.55 && vLocal.y < 1.8 && vLocal.z < -0.05) { // simple face
            vec2 f = vec2(abs(vLocal.x), vLocal.y);
            float eyes = smoothstep(0.013, 0.008, length((f - vec2(0.033, 1.655)) * vec2(0.75, 1.2)));
            float brows = smoothstep(0.006, 0.003, abs(f.y - 1.68 + f.x * 0.06)) * smoothstep(0.016, 0.02, f.x) * smoothstep(0.055, 0.05, f.x);
            float mouth = smoothstep(0.02, 0.014, length((f - vec2(0.0, 1.588)) * vec2(0.8, 1.5 - 0.4 * uEnergy)));
            albedo *= 1.0 - 0.85 * max(eyes, max(brows * 0.8, mouth * 0.8));
          }
          float power = 0.4 + uEnergy * (0.5 + 0.6 * uBeat) + 1.4 * uFlash;
          float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
          vec3 color = albedo * 0.015;
          for (int i = 0; i < 3; i++) {
            vec3 l = vec3(float(i - 1) * 14.0, 11.0, -4.0) - vPos;
            #ifdef BAND
              l = vec3(float(i - 1) * 9.0, 12.0, i == 1 ? 8.0 : -9.0) - vPos;
            #endif
            float d = length(l); l /= d;
            vec3 tint = i == 1 ? mix(uColorB, vec3(1.0), 0.35) : uColorA;
            float fall = 190.0 / (110.0 + d * d);
            color += tint * power * fall * (albedo * max(dot(n, l), 0.0) + 0.22 * rim * max(dot(n, l) + 0.3, 0.0));
          }
          float pool = smoothstep(0.5, 0.75, fbm(vPos.xz * 0.16 + vec2(uTime * 0.4, -uTime * 0.25)));
          color += albedo * mix(uColorB, uColorA, pool) * pool * max(n.y + 0.4, 0.0) * uEnergy * 1.1;
          float far = length(cameraPosition - vPos);
          color = mix(mix(uColorA, uColorB, 0.5) * 0.02 * (0.4 + uEnergy), color, exp(-far * 0.013));
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
  }

  #instances(geometry, material, people) {
    const mesh = new THREE.InstancedMesh(geometry, material, people.length);
    const seeds = new Float32Array(people.length * 4);
    const dummy = new THREE.Object3D();
    people.forEach((person, i) => {
      dummy.position.set(...person.at);
      dummy.rotation.set(0, person.turn, 0);
      dummy.scale.setScalar(person.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      seeds.set(person.seed, i * 4);
    });
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  #crowd() {
    const { rand } = this;
    const near = [], distant = [];
    this.phones = [];
    const add = (list, x, y, z, turn, phoneShare) => {
      const scale = 0.92 + rand() * 0.16;
      const person = { at: [x, y, z], turn, scale, seed: [rand(), rand(), 0.2 + rand() * 0.85, rand()] };
      list.push(person);
      if (rand() < phoneShare) this.phones.push([x + (rand() - 0.5) * 0.4, y + 2.12 * scale, z - 0.15, rand()]);
    };
    for (let z = 7.4; z < 56; z += 0.82) {
      for (let x = -30; x <= 30; x += 0.74) {
        const px = x + (rand() - 0.5) * 0.45, pz = z + (rand() - 0.5) * 0.45;
        if (Math.hypot(px, pz - 26) > 35.5 || rand() < 0.06) continue;
        if (Math.hypot(px, pz - 9) < 0.95) continue; // room for the Golden Circle camera
        const towards = Math.atan2(-px, pz + 4) + (rand() - 0.5) * 0.4;
        add(Math.hypot(px, pz - 9) < 11 || Math.hypot(px, pz) < 12 ? near : distant, px, 0, pz, towards, 0.3);
      }
    }
    for (let r = 0; r < this.rows; r++) {
      const radius = 38.5 + r * 1.35;
      for (let a = -0.68 * Math.PI; a < 0.68 * Math.PI; a += 0.72 / radius) {
        if (rand() < 0.08) continue;
        const x = Math.sin(a) * radius, z = 26 + Math.cos(a) * radius;
        add(distant, x, 3.1 + r * 0.95, z, Math.atan2(-x, z + 4), 0.3);
      }
    }
    // Everybody is modelled facing -Z
    this.#instances(personGeometry(12), this.#people(false), near);
    this.#instances(personGeometry(5), this.#people(false), distant);
    console.log(`crowd: ${near.length} near, ${distant.length} distant, ${this.phones.length} phones`);
  }

  #band() {
    const facing = Math.PI; // towards the crowd (+Z)
    const people = [
      { at: [0, 2, 1.6], turn: facing, scale: 1.04, seed: [0.2, 0.1, 1.1, 0.9] },         // singer
      { at: [-6.5, 2, -2.4], turn: facing - 0.35, scale: 1.05, seed: [0.5, 0.5, 2.1, 0.3] }, // guitar
      { at: [6.5, 2, -2.4], turn: facing + 0.35, scale: 1.03, seed: [0.8, 0.8, 2.1, 0.8] },  // bass
      { at: [0, 3, -7.3], turn: facing, scale: 1.05, seed: [0.1, 0.3, 1.7, 0.2] },        // DJ
    ];
    // With a clip the performer is on the screens, so only the DJ stands on the stage
    this.#instances(personGeometry(16), this.#people(true), this.clip ? people.slice(3) : people);
    const gloss = this.#surface(0.3, 0.5);
    for (const x of this.clip ? [] : [-6.5, 6.5]) {
      const guitar = new THREE.Group();
      guitar.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.08), gloss));
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.05), gloss);
      neck.position.set(0.6, 0.08, 0);
      guitar.add(neck);
      guitar.position.set(x, 3.1, -2.12);
      guitar.rotation.z = 0.35;
      this.scene.add(guitar);
    }
    if (!this.clip) this.#box(0.04, 1.5, 0.04, 0, 2.75, 2.05, gloss); // microphone stand
    for (const x of [-2.2, 0, 2.2]) this.#box(0.9, 0.08, 0.55, x * 0.55, 4.16, -6.35, gloss); // decks
    for (const x of [-11, 11]) for (let i = 0; i < 3; i++) this.#box(1.3, 1.1, 0.7, x + i * 1.4 * Math.sign(x) * 0.8, 2.56, -5.5, gloss);
  }

  // ---------- Light show ----------

  #beams() {
    const cone = new THREE.CylinderGeometry(0.1, 1, 1, 24, 1, true).translate(0, -0.5, 0);
    this.fixtures = [];
    for (let i = 0; i < 14; i++) this.fixtures.push({ at: [-17 + (34 * i) / 13, 13.2, -1], group: 0, i });
    for (let i = 0; i < 12; i++) this.fixtures.push({ at: [-15 + (30 * i) / 11, 2.3, -11.5], group: 1, i });
    for (let i = 0; i < 12; i++) this.fixtures.push({ at: [(i % 2 ? 1 : -1) * 18, 24.6, 4 + Math.floor(i / 2) * 9], group: 2, i });
    const count = this.fixtures.length;
    const material = this.#additive({
      vertexShader: /* glsl */`
        attribute vec4 aLight; varying vec4 vLight; varying vec3 vPos; varying vec3 vNormal2; varying float vAlong;
        void main() {
          vec4 w = instanceMatrix * vec4(position, 1.0);
          vPos = w.xyz; vAlong = -position.y; vLight = aLight;
          vNormal2 = normalize(mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; varying vec4 vLight; varying vec3 vPos; varying vec3 vNormal2; varying float vAlong;
        ${NOISE}
        void main() {
          float facing = abs(dot(normalize(vNormal2), normalize(cameraPosition - vPos)));
          float fade = pow(1.0 - vAlong, 1.6) / (0.25 + vAlong * 2.0);
          float smoke = 0.55 + 0.9 * fbm(vPos.xy * 0.35 + vec2(uTime * 0.25, vPos.z * 0.3));
          float near = smoothstep(0.5, 5.0, length(cameraPosition - vPos)); // no hard edge on the lens
          gl_FragColor = vec4(vLight.rgb * vLight.a * pow(facing, 2.5) * fade * smoke * near * 0.11, 1.0);
        }`,
    });
    this.beams = new THREE.InstancedMesh(cone, material, count);
    this.beamLight = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    cone.setAttribute('aLight', this.beamLight);
    this.beams.frustumCulled = false;
    this.scene.add(this.beams);

    // Lasers: three fans of thin rays above the crowd, only during the drops
    const ray = new THREE.CylinderGeometry(0.012, 0.04, 75, 5, 1, true).translate(0, -37.5, 0);
    this.lasers = new THREE.InstancedMesh(ray, this.#additive({
      vertexShader: 'varying float vFan; void main() { vFan = float(gl_InstanceID / 9); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uColorA, uColorB; uniform float uEnergy, uBeat; varying float vFan;
        void main() {
          float on = smoothstep(0.85, 1.0, uEnergy) * (0.35 + 0.65 * uBeat);
          gl_FragColor = vec4((vFan == 1.0 ? uColorB : uColorA) * on * 0.3, 1.0);
        }`,
    }), 27);
    this.lasers.frustumCulled = false;
    this.scene.add(this.lasers);
  }

  /** Round light sprites. They turn towards the camera in the shader, so cube faces have no seams. */
  #sprites(count, vertexBody, fragmentBody, attributes, options = {}) {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    for (const [name, [array, size]] of Object.entries(attributes)) {
      g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(array), size));
    }
    g.instanceCount = count;
    const mesh = new THREE.Mesh(g, this.#additive({
      vertexShader: /* glsl */`
        uniform float uTime, uEnergy, uBeat, uPhones, uSinceDrop, uFlash; uniform vec3 uColorA, uColorB;
        ${Object.entries(attributes).map(([name, [, size]]) => `attribute vec${size} ${name};`).join('\n')}
        varying vec2 vUv2; varying vec4 vColor; varying float vSeed;
        void main() {
          vec3 center; vec2 size; vUv2 = position.xy; vSeed = 0.0;
          ${vertexBody}
          vec3 z = normalize(cameraPosition - center);
          vec3 x = normalize(cross(vec3(0.0, 1.0, 0.001), z)), y = cross(z, x);
          gl_Position = projectionMatrix * viewMatrix * vec4(center + x * position.x * size.x + y * position.y * size.y, 1.0);
        }`,
      fragmentShader: `varying vec2 vUv2; varying vec4 vColor; varying float vSeed; uniform float uTime; ${NOISE}
        void main() { float r = length(vUv2); ${fragmentBody} }`,
      ...options,
    }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  #glows() {
    const soft = 'float g = exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r); gl_FragColor = vec4(vColor.rgb * vColor.a * g, 1.0);';
    // A bright lens at every moving head
    const at = this.fixtures.flatMap((f) => f.at);
    this.lens = this.#sprites(this.fixtures.length, 'center = aAt; size = vec2(0.35 + 0.55 * aLight.a); vColor = vec4(mix(aLight.rgb, vec3(1.0), 0.45), aLight.a * 1.4);',
      soft, { aAt: [at, 3], aLight: [new Array(this.fixtures.length * 4).fill(0), 4] });

    // Phones held up in the crowd, strongest in the quiet part
    this.#sprites(this.phones.length, /* glsl */`
      float on = step(aPhone.w * 0.95 + 0.02, uPhones);
      center = aPhone.xyz + vec3(0.16 * sin(uTime * 3.14159 + aPhone.w * 2.0), 0.05 * sin(uTime * 2.0 + aPhone.w * 40.0), 0.0);
      size = vec2(0.17) * (0.6 + 0.4 * sin(uTime * 2.0 + aPhone.w * 90.0) * 0.3 + 0.3);
      vColor = vec4(vec3(0.8, 0.92, 1.0), on * 1.7);`,
    'float g = exp(-r * r * 9.0) + step(r, 0.16); gl_FragColor = vec4(vColor.rgb * vColor.a * g * smoothstep(1.0, 0.6, r), 1.0);',
    { aPhone: [this.phones.flat(), 4] });

    // Dust in the air: gives depth when the viewer looks around
    const dust = Array.from({ length: 1400 * 4 }, () => this.rand());
    this.#sprites(1400, /* glsl */`
      center = vec3((aDust.x - 0.5) * 50.0, mod(aDust.y * 14.0 + uTime * 0.12, 14.0) + 1.0, aDust.z * 46.0 - 8.0);
      center.xz += 0.5 * vec2(sin(uTime * 0.4 + aDust.w * 20.0), cos(uTime * 0.3 + aDust.w * 30.0));
      size = vec2(0.02 + 0.03 * aDust.w);
      vColor = vec4(mix(uColorA, uColorB, aDust.w), 0.5 * (0.3 + uEnergy));`, soft, { aDust: [dust, 4] });
  }

  #effects() {
    const { rand } = this;
    // CO2 jets along the front of the stage at each drop
    const jets = [];
    for (let j = 0; j < 8; j++) for (let k = 0; k < 26; k++) jets.push(-15.4 + j * 4.4, k / 26, rand(), rand());
    this.#sprites(jets.length / 4, /* glsl */`
      float age = uSinceDrop - aJet.y * 0.9;
      float k = clamp(age / 1.5, 0.0, 1.0), rise = 1.0 - pow(1.0 - k, 3.0);
      center = vec3(aJet.x + (aJet.z - 0.5) * 2.4 * rise, 2.1 + 9.0 * rise * (0.7 + 0.3 * aJet.w), -0.5 + (aJet.w - 0.5) * 1.6 * rise);
      size = vec2(0.25 + 1.7 * rise);
      vSeed = aJet.z * 50.0;
      vColor = vec4(mix(vec3(0.9), uColorA, 0.35), step(0.0, age) * (1.0 - k) * (1.0 - k) * 0.5);`,
    'float n = fbm(vUv2 * 1.8 + vSeed + uTime * 0.4); gl_FragColor = vec4(vColor.rgb * vColor.a * smoothstep(1.0, 0.1, r + n * 0.5) * (0.4 + n), 1.0);',
    { aJet: [jets, 4] });

    // Confetti falls over the floor for 13 s after each drop
    const paper = Array.from({ length: 5200 * 4 }, () => rand());
    this.#sprites(5200, /* glsl */`
      float age = uSinceDrop - aPaper.w * 1.6, fall = 1.1 + aPaper.y * 0.9;
      float shoot = 1.0 - exp(-max(age, 0.0) * 2.4);
      center = vec3((aPaper.x - 0.5) * 46.0 * mix(0.6, 1.0, shoot), 2.0 + (12.0 + 5.0 * aPaper.z) * shoot - fall * max(age - 0.8, 0.0), mix(0.0, aPaper.z * 34.0, shoot));
      center.xz += vec2(sin(uTime * 1.7 + aPaper.w * 60.0), cos(uTime * 1.3 + aPaper.y * 60.0)) * 0.4;
      float spin = sin(uTime * (5.0 + 6.0 * aPaper.y) + aPaper.w * 99.0);
      float visible = step(0.0, age) * step(0.05, center.y) * smoothstep(13.0, 11.0, uSinceDrop);
      size = vec2(0.028, 0.045 * abs(spin) + 0.004) * visible * smoothstep(1.2, 3.0, length(cameraPosition - center));
      vec3 tint = aPaper.x < 0.35 ? uColorA : (aPaper.y < 0.5 ? uColorB : vec3(0.95));
      vColor = vec4(tint * (0.25 + 0.75 * abs(spin)) * (0.3 + 0.35 * uBeat), 1.0);`,
    'gl_FragColor = vec4(vColor.rgb, 1.0);', { aPaper: [paper, 4] },
    { blending: THREE.NormalBlending, transparent: false, depthWrite: true });
  }

  // ---------- Animation ----------

  update(t) {
    const { u, clip } = this;
    const frame = clip && Math.min(Math.round(t * clip.fps), clip.song.length - 1);
    const song = clip ? clip.song[frame] : t; // half a second per beat
    const energy = clip ? clip.energy[frame] : section(t, 1);
    const drops = clip ? clip.drops : DROPS;
    const beat = (((song / BEAT) % 1) + 1) % 1;
    const sinceDrop = Math.min(...drops.map((d) => (t >= d ? t - d : 99)));
    const toDrop = Math.min(...drops.map((d) => (t < d ? d - t : 99)));
    const build = toDrop < 4 ? 1 - toDrop / 4 : 0;
    const strobe = toDrop < 1.5 ? (Math.floor(t * 12) % 2) * 0.12 : 0; // gentle: photosensitive viewers

    u.uTime.value = t;
    u.uSong.value = song;
    u.uEnergy.value = energy + build * 0.2;
    u.uBeat.value = Math.exp(-beat * 4.5) * (0.35 + 0.65 * energy);
    u.uPhones.value = clip ? 0.35 * smoothstep(1 - energy, 0.2, 0.7) : section(t, 2);
    u.uSinceDrop.value = sinceDrop;
    u.uFlash.value = sinceDrop < 1 ? Math.exp(-sinceDrop * 5) * 0.8 : strobe;

    // Colours change every four bars, with a short cross-fade
    const step = t / 8, index = Math.floor(step) % this.palette.length;
    const mix = smoothstep(step % 1, 0.92, 1);
    const next = this.palette[(index + 1) % this.palette.length];
    u.uColorA.value.copy(this.palette[index][0]).lerp(next[0], mix);
    u.uColorB.value.copy(this.palette[index][1]).lerp(next[1], mix);

    this.#moveLights(t, song, energy, build, u.uBeat.value);
  }

  #moveLights(t, song, energy, build, beat) {
    const { u } = this;
    const dummy = new THREE.Object3D();
    const down = new THREE.Vector3(0, -1, 0);
    const direction = new THREE.Vector3();
    const speed = this.clip ? 0.6 : 0.45 + energy * 0.35; // must not change gradually: it multiplies t
    const phase = t * 0.8;
    this.fixtures.forEach((f, n) => {
      const side = f.i % 2 ? 1 : -1;
      const spread = f.group === 2 ? 0 : f.at[0] / 17;
      const pattern = Math.floor(t / 8) % 2;
      const pan = pattern ? spread * 0.9 * Math.sin(phase) : side * 0.55 * Math.sin(phase + f.i * 0.5);
      if (f.group === 0) direction.set(pan + spread * 0.25, -0.5 + 0.35 * Math.sin(phase * 0.7 + f.i * 0.45), 1);
      else if (f.group === 1) direction.set(pan * 0.9, 1.1 + 0.35 * Math.sin(phase + f.i * 0.6), 0.55 + 0.3 * Math.cos(phase * 0.6));
      else direction.set(-Math.sign(f.at[0]) * (0.5 + 0.35 * Math.sin(phase + f.i)), -1, 0.5 * Math.cos(phase * 0.8 + f.i));
      direction.normalize();

      dummy.position.set(...f.at);
      dummy.quaternion.setFromUnitVectors(down, direction);
      const length = f.group === 2 ? 25 : 40;
      dummy.scale.set(1.9, length, 1.9);
      dummy.updateMatrix();
      this.beams.setMatrixAt(n, dummy.matrix);

      // Chases in the drops, slow breathing in the quiet parts
      const chase = Math.abs(Math.floor(song / BEAT + f.i)) % 2 ? 1 : 0.45;
      const breathe = 0.6 + 0.4 * Math.sin(t * speed + f.i * 0.9);
      const level = lerp(breathe * 0.4, chase * (0.75 + 0.6 * beat), smoothstep(energy, 0.3, 0.9)) + build * 0.35 * (f.group === 0 ? 1 : 0);
      const clear = this.clip && f.group === 1 && Math.abs(f.at[0]) < 12.5 ? 0.12 : 1; // keep the main screen readable
      const color = (f.i + f.group) % 2 ? u.uColorA.value : u.uColorB.value;
      this.beamLight.setXYZW(n, color.r, color.g, color.b, level * clear * (f.group === 2 ? 0.55 : 1));
    });
    this.beams.instanceMatrix.needsUpdate = true;
    this.beamLight.needsUpdate = true;
    this.lens.geometry.attributes.aLight.array.set(this.beamLight.array);
    this.lens.geometry.attributes.aLight.needsUpdate = true;

    for (let i = 0; i < 27; i++) {
      const fan = Math.floor(i / 9), k = (i % 9) / 8 - 0.5;
      const open = 0.7 + 0.5 * Math.sin(t * 1.6 + fan * 2);
      direction.set(k * 2 * open + 0.25 * Math.sin(t * 0.9 + fan), 0.12 + 0.16 * Math.sin(t * 1.3 + fan * 1.7) + Math.abs(k) * 0.15, 1).normalize();
      dummy.position.set((fan - 1) * (this.clip ? 14 : 12), this.clip && fan === 1 ? 16.5 : 4.6, -10.5);
      dummy.quaternion.setFromUnitVectors(down, direction);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.lasers.setMatrixAt(i, dummy.matrix);
    }
    this.lasers.instanceMatrix.needsUpdate = true;
  }
}

/** Yaw 0 of each camera. They match stageYawDeg / stagePitchDeg in concerts.json. */
export const CAMERAS = [
  // On Stage: behind the DJ, looking past the band at the crowd
  { id: 'stage', yawOffset: Math.PI, at: (t) => [1.9 + 0.25 * Math.sin(t * 0.26), 5.1, -9.9] },
  // Golden Circle: in the crowd, just above the heads
  { id: 'golden', yawOffset: 0, at: () => [0, 2.35, 9] },
  // Crane: slow sweep above the floor
  { id: 'crane', yawOffset: 0, at: (t) => [3 * Math.sin((t * Math.PI) / 30), 15.5 + 0.7 * Math.sin((t * Math.PI) / 20), 20] },
];
