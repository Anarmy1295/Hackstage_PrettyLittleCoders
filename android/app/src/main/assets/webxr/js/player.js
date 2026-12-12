// [Owner: Alex] 360° player: stacked video on an inverted sphere, viewing modes, teleport.
import {
  CanvasTexture, Euler, LinearFilter, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Scene, SphereGeometry, SRGBColorSpace, VideoTexture, WebGLRenderer,
} from 'three';
import { StereoEffect } from '../vendor/effects/StereoEffect.js';
import { VRButton } from '../vendor/webxr/VRButton.js';
import { LookControls } from './controls.js';
import { DemoVideo } from './demo-signal.js';

const TELEPORT_MS = 450;
const FADE_MS = 250;
// Portrait screens are narrow: a taller view (75 -> 100°) matches the Aftermovie framing
const PORTRAIT_EXTRA_FOV = 25;
const easeInOut = (x) => x * x * (3 - 2 * x);

export class Player {
  constructor(container, { cameras, settings, audio, onTap, onXrSelect }) {
    this.container = container;
    this.cameras = cameras;
    this.settings = settings;
    this.audio = audio;
    this.mode = 'drag';
    this.fov = settings.fovDeg;
    this.drift = 0;
    this.lastSync = 0;
    this.flash = document.getElementById('flash');

    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    container.append(this.renderer.domElement);
    this.stereo = new StereoEffect(this.renderer);

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(this.fov, 1, 0.1, 1100);
    const sphere = new SphereGeometry(500, 64, 40);
    sphere.scale(-1, 1, 1);        // look at the texture from the inside
    sphere.rotateY(-Math.PI / 2);  // centre of the frame = straight ahead (yaw 0)
    this.material = new MeshBasicMaterial();
    this.scene.add(new Mesh(sphere, this.material));

    this.look = new LookControls(this.renderer.domElement, this.camera, {
      sensitivity: settings.gyroSensitivity,
      onTap,
    });
    this.renderer.domElement.addEventListener('wheel', (e) => {
      this.fov = MathUtils.clamp(this.fov + e.deltaY * 0.03, 50, 90);
    }, { passive: true });

    this.#enableXr(onXrSelect);
    addEventListener('resize', () => this.#resize());
    this.#resize();
  }

  /** Loads the stacked video, or the synthetic signal when the file is missing. */
  async load(media, baseUrl) {
    const phone = /Android|iPhone/.test(navigator.userAgent) && Math.min(screen.width, screen.height) < 600;
    const quality = this.settings.quality === 'auto' ? (phone ? 'lite' : 'full') : this.settings.quality;
    const lite = baseUrl + media.videoLite;
    try {
      // The APK ships only the lite file, so "full" falls back to it
      this.video = quality === 'lite'
        ? await this.#loadVideo(lite)
        : await this.#loadVideo(baseUrl + media.videoFull).catch(() => this.#loadVideo(lite));
      this.texture = new VideoTexture(this.video);
    } catch (error) {
      console.warn('Concert video is missing, using the synthetic demo signal:', error.message);
      await document.fonts.load('700 18px Orbitron');
      this.demo = new DemoVideo(this.cameras);
      this.demo.draw(0);
      this.texture = new CanvasTexture(this.demo.canvas);
      this.texture.generateMipmaps = false;
      this.texture.minFilter = LinearFilter;
    }
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.repeat.set(1, 1 / this.cameras.length);
    this.material.map = this.texture;
    this.material.needsUpdate = true;
    this.#showTile(this.cameras.find((c) => c.id === this.settings.defaultCamera) ?? this.cameras[0]);
  }

  async #loadVideo(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
    const video = document.createElement('video');
    video.muted = true; // sound comes from the audio engine
    video.loop = true;
    video.playsInline = true;
    // A blob seeks reliably even when the server ignores Range requests
    video.src = URL.createObjectURL(await response.blob());
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error(video.error?.message));
      video.load();
    });
    return video;
  }

  start() {
    this.video?.play();
    this.renderer.setAnimationLoop((ms) => this.#frame(ms));
  }

  pause() { this.video?.pause(); }
  resume() { this.video?.play(); }

  // ---------- Cameras ----------

  /** All angles live in one video, so a switch only moves the texture: no seek, no drift. */
  #showTile(camera) {
    this.current = camera;
    this.texture.offset.y = (this.cameras.length - 1 - camera.tileIndex) / this.cameras.length;
    this.audio.setCamera(camera);
  }

  /** Returns false when the camera is already active or a teleport is running. */
  setCamera(id) {
    const next = this.cameras.find((c) => c.id === id);
    if (!next || next === this.current || this.teleport) return false;
    // Never change the FOV in a headset or with reduced motion: it causes nausea
    const gentle = this.renderer.xr.isPresenting || this.settings.reduceMotion;
    this.teleport = { next, gentle, startedAt: performance.now() };
    return true;
  }

  #animateTeleport() {
    const { next, gentle, startedAt } = this.teleport;
    const p = Math.min((performance.now() - startedAt) / (gentle ? FADE_MS : TELEPORT_MS), 1);
    const strength = easeInOut(1 - Math.abs(p * 2 - 1)); // 0 -> 1 -> 0
    if (p >= 0.5 && this.current !== next) this.#showTile(next);
    if (gentle) {
      this.material.color.setScalar(1 - strength);
    } else {
      this.camera.fov = this.#baseFov() + 30 * strength;
      this.flash.style.opacity = strength * 0.8;
    }
    if (p === 1) this.teleport = null;
  }

  // ---------- Viewing modes ----------

  /** 'auto' picks the gyroscope when the device has one. Returns the mode that is now active. */
  setMode(mode) {
    this.mode = mode === 'auto' ? (this.look.hasGyroscope ? 'gyro' : 'drag') : mode;
    this.look.setGyro(this.mode !== 'drag' && this.look.hasGyroscope);
    this.#resize();
    return this.mode;
  }

  recenter() { this.look.recenter(); }

  /** Degrees. Yaw [-180, 180) positive = right, pitch positive = up: same signs as FFmpeg v360. */
  view() {
    const e = new Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    return {
      yaw: MathUtils.euclideanModulo(-MathUtils.radToDeg(e.y) + 180, 360) - 180,
      pitch: MathUtils.radToDeg(e.x),
      fov: this.#baseFov(),
    };
  }

  /** Vertical field of view for the current screen shape. */
  #baseFov() {
    return this.camera.aspect < 1 ? this.fov + PORTRAIT_EXTRA_FOV : this.fov;
  }

  async #enableXr(onSelect) {
    // Android WebView has no navigator.xr, so this only shows up in headset browsers
    if (!(await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false))) return;
    this.renderer.xr.enabled = true;
    document.body.append(VRButton.createButton(this.renderer));
    for (const i of [0, 1]) this.renderer.xr.getController(i).addEventListener('select', onSelect);
  }

  // ---------- Frame loop ----------

  #frame(ms) {
    const inXr = this.renderer.xr.isPresenting;
    if (!inXr) this.look.update();

    this.camera.fov = this.#baseFov();
    if (this.teleport) this.#animateTeleport();
    if (!inXr) this.camera.updateProjectionMatrix();

    const { yaw, pitch } = this.view();
    this.audio.setListenerOrientation(yaw, pitch);

    if (ms - this.lastSync > (this.demo ? 80 : 250)) {
      this.lastSync = ms;
      if (this.demo) {
        this.demo.draw(this.audio.now());
        this.texture.needsUpdate = true;
      } else {
        this.#syncVideoToAudio();
      }
    }

    if (this.mode === 'cardboard' && !inXr) this.stereo.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  /** Audio is the master clock: nudge the video speed for small drift, seek for large drift. */
  #syncVideoToAudio() {
    const { video } = this;
    if (video.paused || video.seeking) return;
    const target = this.audio.now();
    this.drift = video.currentTime - target;
    if (Math.abs(this.drift) > 0.25) {
      video.currentTime = target;
      video.playbackRate = 1;
    } else {
      video.playbackRate = Math.abs(this.drift) > 0.04 ? 1 - MathUtils.clamp(this.drift * 0.5, -0.05, 0.05) : 1;
    }
  }

  #resize() {
    if (this.renderer.xr.isPresenting) return;
    const { clientWidth: w, clientHeight: h } = this.container;
    this.camera.aspect = w / h;
    this.stereo.setSize(w, h);             // also resizes the renderer
    this.renderer.setViewport(0, 0, w, h); // StereoEffect leaves the right-eye viewport behind
  }
}
