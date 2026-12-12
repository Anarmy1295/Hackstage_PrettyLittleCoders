// [Owner: Alex] HYPE capture: manual button + automatic v1 (pre-analysed audio peaks).
// Phase 2 replaces the peaks with motion + live loudness: PLAN_INITIAL.md section 6.
import { saveHype, vibrate } from './bridge.js';
import { DEMO_PEAKS } from './demo-signal.js';

const AUTO_LEVEL = { low: 0.95, medium: 0.9, high: 0.8 };
const AUTO_COOLDOWN_S = 15;
const round = (n) => Math.round(n * 100) / 100;

export class Hype {
  constructor({ player, audio, settings, onSaved, onRejected }) {
    Object.assign(this, { player, audio, settings, onSaved, onRejected });
    this.peaks = DEMO_PEAKS;
    this.lastT = 0;
    this.lastCaptureT = -Infinity;
  }

  /** peaks.json: [{t, level}], made by backend/scripts/envelope.py. */
  async load(media, baseUrl) {
    try {
      const response = await fetch(baseUrl + media.peaks);
      if (response.ok) this.peaks = await response.json();
    } catch (error) {
      console.warn('peaks.json is missing, using demo peaks:', error.message);
    }
  }

  capture(source = 'manual', score) {
    const { yaw, pitch, fov } = this.player.view();
    const moment = {
      t: round(this.audio.now()),
      yaw: round(yaw),
      pitch: round(pitch),
      fov: round(fov),
      cameraId: this.player.current.id,
      source,
      mix: round(this.audio.mix),
      ...(score !== undefined && { score: round(score) }),
    };
    this.lastCaptureT = moment.t;
    if (!saveHype(moment)) {
      this.onRejected();
      return;
    }
    if (this.settings.haptics) vibrate(30);
    this.onSaved(moment);
  }

  /** Call a few times per second. Fires when playback crosses a peak. */
  tick() {
    const now = this.audio.now();
    const previous = this.lastT;
    this.lastT = now;
    if (now < previous) { // the concert looped
      this.lastCaptureT = -Infinity;
      return;
    }
    if (!this.settings.autoHype || now - this.lastCaptureT < AUTO_COOLDOWN_S) return;
    const threshold = AUTO_LEVEL[this.settings.hypeSensitivity];
    const peak = this.peaks.find((p) => p.t > previous && p.t <= now && p.level >= threshold);
    if (peak) this.capture('auto', peak.level);
  }
}
