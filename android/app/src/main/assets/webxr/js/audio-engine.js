// [Owner: Claudia] Web Audio engine: MASTER CLOCK, stage/crowd mixer and spatial sound.
// The video follows engine.now(), so switching camera can never make the music skip.
import { createDemoAudio } from './demo-signal.js';

const DEG = Math.PI / 180;
const SMOOTH = 0.05; // seconds; short enough to feel instant, long enough to avoid clicks

/** Unit vector for a yaw (positive = right) and pitch (positive = up), facing -Z at 0/0. */
function direction(yawDeg, pitchDeg) {
  const yaw = yawDeg * DEG;
  const pitch = pitchDeg * DEG;
  return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}

export class AudioEngine {
  constructor({ spatial = true, mix = 0.3 } = {}) {
    this.ctx = new AudioContext();
    this.spatial = spatial;
    this.mix = mix;
    this.startedAt = null;
    this.isDemo = false;
    this.duration = 0;
  }

  /** @param media concert.media from concerts.json */
  async load(media, baseUrl) {
    try {
      const [stage, crowd] = await Promise.all(
        [media.stageAudio, media.crowdAudio].map((path) => this.#fetchBuffer(baseUrl + path)),
      );
      this.buffers = { stage, crowd };
      // AAC padding can make the two stems differ by a few ms: loop both at the shorter one
      this.duration = Math.min(stage.duration, crowd.duration);
      this.loopEnd = this.duration;
    } catch (error) {
      console.warn('Concert audio is missing, using the synthetic demo signal:', error.message);
      this.isDemo = true;
      this.buffers = createDemoAudio(this.ctx);
      this.duration = media.durationSec;
      this.loopEnd = this.buffers.stage.duration;
    }
    this.#buildGraph();
  }

  async #fetchBuffer(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} -> HTTP ${response.status}`);
    return this.ctx.decodeAudioData(await response.arrayBuffer());
  }

  #buildGraph() {
    const { ctx } = this;
    this.stageGain = ctx.createGain();
    this.crowdGain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    limiter.connect(this.analyser).connect(ctx.destination);

    if (this.spatial) {
      this.stagePanner = this.#panner(0, 0);
      this.stageGain.connect(this.stagePanner).connect(limiter);
      // Crowd all around the listener; the rear copies arrive later, which adds depth
      for (const [yaw, delaySec] of [[-45, 0], [45, 0], [-135, 0.012], [135, 0.019]]) {
        const delay = ctx.createDelay(0.1);
        delay.delayTime.value = delaySec;
        const gain = ctx.createGain();
        gain.gain.value = 0.5;
        this.crowdGain.connect(delay).connect(gain).connect(this.#panner(yaw, 0)).connect(limiter);
      }
    } else {
      this.stageGain.connect(limiter);
      this.crowdGain.connect(limiter);
    }
    this.setMix(this.mix);
  }

  #panner(yawDeg, pitchDeg) {
    const [x, y, z] = direction(yawDeg, pitchDeg);
    return new PannerNode(this.ctx, {
      panningModel: 'HRTF', distanceModel: 'inverse', positionX: x, positionY: y, positionZ: z,
    });
  }

  /** Must run inside a user gesture. Both stems start on the same audio sample. */
  async start() {
    await this.ctx.resume();
    if (this.startedAt !== null) return;
    const at = this.ctx.currentTime + 0.1;
    for (const name of ['stage', 'crowd']) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.buffers[name];
      source.loop = true;
      source.loopEnd = this.loopEnd;
      source.connect(this[`${name}Gain`]);
      source.start(at);
    }
    this.startedAt = at;
  }

  // Suspending the context freezes its clock, so now() stops too
  pause() { return this.ctx.suspend(); }
  resume() { return this.ctx.resume(); }

  /** Master time in seconds, [0, duration). HYPE moments and the video use this clock. */
  now() {
    if (this.startedAt === null) return 0;
    return Math.max(0, this.ctx.currentTime - this.startedAt) % this.duration;
  }

  /** 0 = clean stage feed, 1 = full crowd. Equal power, so the loudness stays constant. */
  setMix(x) {
    this.mix = x;
    const t = this.ctx.currentTime;
    this.stageGain.gain.setTargetAtTime(Math.cos((x * Math.PI) / 2), t, SMOOTH);
    this.crowdGain.gain.setTargetAtTime(Math.sin((x * Math.PI) / 2), t, SMOOTH);
  }

  /** Moves the stage sound to where the stage is, as seen from this camera. */
  setCamera(camera) {
    if (!this.spatial) return;
    const [x, y, z] = direction(camera.stageYawDeg, camera.stagePitchDeg);
    const t = this.ctx.currentTime;
    this.stagePanner.positionX.setTargetAtTime(x, t, SMOOTH);
    this.stagePanner.positionY.setTargetAtTime(y, t, SMOOTH);
    this.stagePanner.positionZ.setTargetAtTime(z, t, SMOOTH);
  }

  /** Called every frame: turning your head makes the band move around you. */
  setListenerOrientation(yawDeg, pitchDeg) {
    if (!this.spatial) return;
    const { listener, currentTime } = this.ctx;
    const [fx, fy, fz] = direction(yawDeg, pitchDeg);
    const [ux, uy, uz] = direction(yawDeg, pitchDeg + 90);
    if (!listener.forwardX) { // browsers without AudioParams on the listener
      listener.setOrientation(fx, fy, fz, ux, uy, uz);
      return;
    }
    const values = { forwardX: fx, forwardY: fy, forwardZ: fz, upX: ux, upY: uy, upZ: uz };
    for (const [name, value] of Object.entries(values)) listener[name].setTargetAtTime(value, currentTime, 0.02);
  }

  /** Output loudness (RMS). Needed by auto-HYPE v2. */
  level() {
    this.samples ??= new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const s of this.samples) sum += s * s;
    return Math.sqrt(sum / this.samples.length);
  }
}
