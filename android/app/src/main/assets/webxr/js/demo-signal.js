// [Owner: Alex] Synthetic concert used when assets/media/ has no files yet, so the whole
// player can be built and tested before Claudia's media is ready. The HUD shows "DEMO SIGNAL".
const WIDTH = 1024;
const TILE = WIDTH / 2;

/** Canvas with the same layout as the real video: three equirectangular tiles, stacked. */
export class DemoVideo {
  constructor(cameras) {
    this.cameras = cameras;
    this.canvas = document.createElement('canvas');
    this.canvas.width = WIDTH;
    this.canvas.height = TILE * 3;
    this.g = this.canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const token = (name) => css.getPropertyValue(`--sona-${name}`).trim();
    this.colors = { bg: token('bg'), cyan: token('cyan'), mint: token('mint'), pink: token('pink'), white: token('white') };
  }

  draw(t) {
    for (const camera of this.cameras) {
      this.g.save();
      this.g.translate(0, camera.tileIndex * TILE);
      this.g.beginPath();
      this.g.rect(0, 0, WIDTH, TILE);
      this.g.clip();
      this.#tile(camera, t);
      this.g.restore();
    }
  }

  #tile(camera, t) {
    const { g, colors } = this;
    const accent = [colors.cyan, colors.mint, colors.pink][camera.tileIndex];
    const x = (yaw) => (yaw / 360 + 0.5) * WIDTH;
    const y = (pitch) => (0.5 - pitch / 180) * TILE;
    const beat = 1 - ((t * 2) % 1); // 120 BPM

    g.fillStyle = colors.bg;
    g.fillRect(0, 0, WIDTH, TILE);

    // Light beams from the stage rig
    const stageX = x(camera.stageYawDeg);
    const stageY = y(camera.stagePitchDeg);
    g.lineWidth = 5;
    for (let i = -4; i <= 4; i++) {
      g.globalAlpha = 0.25 + 0.45 * beat;
      g.strokeStyle = i % 2 ? colors.pink : accent;
      g.beginPath();
      g.moveTo(stageX + i * 14, stageY - 40);
      g.lineTo(stageX + i * 60 + Math.sin(t + i) * 70, 0);
      g.stroke();
    }

    // Stage with an equalizer
    g.globalAlpha = 1;
    g.strokeStyle = accent;
    g.lineWidth = 3;
    g.strokeRect(stageX - 80, stageY - 40, 160, 60);
    g.fillStyle = accent;
    for (let i = 0; i < 12; i++) {
      const h = 8 + 40 * Math.abs(Math.sin(t * 4 + i * 0.8)) * (0.4 + 0.6 * beat);
      g.fillRect(stageX - 72 + i * 12.2, stageY + 16 - h, 8, h);
    }

    // Crowd all around
    g.fillStyle = colors.white;
    g.globalAlpha = 0.35;
    for (let i = 0; i < 90; i++) {
      const jump = 5 * Math.abs(Math.sin(t * Math.PI * 2 + i));
      g.beginPath();
      g.arc((i / 90) * WIDTH, y(-32) - jump + (i % 3) * 14, 5, 0, Math.PI * 2);
      g.fill();
    }

    // Compass marks: they make yaw/pitch sign errors obvious
    g.globalAlpha = 1;
    g.textAlign = 'center';
    g.font = '700 18px Orbitron';
    for (const [yaw, label] of [[-90, 'LEFT -90'], [90, 'RIGHT +90'], [-180, 'BACK'], [180, 'BACK']]) {
      g.fillText(label, x(yaw), y(5));
    }
    g.fillStyle = accent;
    g.fillText(camera.label, stageX, stageY + 44);
  }
}

/** Eight seconds of 120 BPM loop: a synth band for the stage, noise with claps for the crowd. */
export function createDemoAudio(ctx) {
  const rate = ctx.sampleRate;
  const length = rate * 8;
  const stage = ctx.createBuffer(1, length, rate);
  const crowd = ctx.createBuffer(1, length, rate);
  const s = stage.getChannelData(0);
  const c = crowd.getChannelData(0);
  const bass = [55, 55, 65.41, 49];
  const arp = [220, 261.63, 329.63, 440];
  let noise = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const beat = (t * 2) % 1;
    const eighth = (t * 4) % 1;
    const bar = Math.floor(t / 2);
    const kick = Math.sin(2 * Math.PI * (22 * beat + 4 * (1 - Math.exp(-beat * 18)))) * Math.exp(-beat * 7);
    const low = Math.sign(Math.sin(2 * Math.PI * bass[bar] * t)) * Math.exp(-eighth * 3) * 0.12;
    const lead = Math.sin(2 * Math.PI * arp[Math.floor(t * 4) % 4] * t) * Math.exp(-eighth * 5) * 0.18;
    s[i] = kick * 0.55 + low + lead;
    noise = noise * 0.97 + (Math.random() * 2 - 1) * 0.06;
    const clap = beat < 0.05 && Math.floor(t * 2) % 2 ? (Math.random() * 2 - 1) * 0.25 : 0;
    c[i] = noise * (0.9 + 0.4 * Math.sin((2 * Math.PI * t) / 4)) + clap;
  }
  return { stage, crowd };
}

export const DEMO_PEAKS = [20, 52, 88].map((t) => ({ t, level: 0.96 }));
