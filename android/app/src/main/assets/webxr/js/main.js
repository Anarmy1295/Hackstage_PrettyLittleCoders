// [Owner: Alex] Wires session -> audio engine -> player -> HUD.
import { AudioEngine } from './audio-engine.js';
import { closePlayer, loadSession, MEDIA_BASE, openAftermovie } from './bridge.js';
import { LookControls } from './controls.js';
import { Hype } from './hype.js';
import { Player } from './player.js';

const HUD_IDLE_MS = 4000;
const $ = (id) => document.getElementById(id);
const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

const { concert, settings } = await loadSession();
const audio = new AudioEngine({ spatial: settings.spatialAudio, mix: settings.defaultMix });
const player = new Player($('view'), {
  cameras: concert.cameras,
  settings,
  audio,
  onTap: () => setHudIdle(!$('hud').classList.contains('is-idle')),
  onXrSelect: () => hype.capture('manual'),
});
const hype = new Hype({
  player, audio, settings,
  onSaved: showHype,
  onRejected: () => toast('NOT SAVED · SIGN IN FIRST'),
});

// ---------- Loading ----------

const cta = document.querySelector('.enter-cta');
const ctaText = cta.textContent;
document.querySelector('.enter-title').textContent = concert.title;
$('concert-title').textContent = concert.title;
$('live-pill').hidden = concert.status !== 'live';
$('enter').disabled = true;
cta.textContent = 'LOADING…';

await audio.load(concert.media, MEDIA_BASE);
await Promise.all([player.load(concert.media, MEDIA_BASE), hype.load(concert.media, MEDIA_BASE)]);

$('demo-signal').hidden = !(audio.isDemo || player.demo);
cta.textContent = ctaText;
$('enter').disabled = false;

// ---------- Enter (the tap also unlocks audio and, on iOS, the gyroscope) ----------

let started = false;
$('enter').addEventListener('click', async () => {
  await LookControls.requestPermission();
  await audio.start();
  player.start();
  started = true;
  $('enter').hidden = true;
  $('hud').classList.remove('is-hidden');
  setHudIdle(false);
  applyMode($('mode').value);
  // The first gyroscope event can arrive a moment after the tap
  setTimeout(() => {
    if (player.look.hasGyroscope && !player.look.gyro) applyMode($('mode').value);
  }, 1000);
  setInterval(tick, 100);
}, { once: true });

// ---------- HUD ----------

const cameraButtons = new Map(concert.cameras.map((camera) => {
  const button = document.createElement('button');
  button.textContent = camera.label;
  button.addEventListener('click', () => switchCamera(camera));
  $('cameras').append(button);
  return [camera.id, button];
}));
markCamera(player.current.id);

let mixTouched = false;
$('mix').value = audio.mix;
$('mix').addEventListener('input', (e) => {
  mixTouched = true;
  audio.setMix(Number(e.target.value));
});

$('mode').value = settings.viewingMode;
$('mode').addEventListener('change', (e) => applyMode(e.target.value));
$('recenter').addEventListener('click', () => player.recenter());
$('hype').addEventListener('click', () => hype.capture('manual'));
$('back').addEventListener('click', () => { if (!closePlayer()) history.back(); });
$('aftermovie').addEventListener('click', () => {
  if (!openAftermovie()) toast('AVAILABLE IN THE ANDROID APP');
});

addEventListener('keydown', (e) => {
  if (!started) return;
  const camera = concert.cameras[Number(e.key) - 1];
  if (camera) switchCamera(camera);
  if (e.key.toLowerCase() === 'h') hype.capture('manual');
});

function switchCamera(camera) {
  if (!player.setCamera(camera.id)) return;
  markCamera(camera.id);
  if (mixTouched) return; // the listener chose a mix: keep it
  audio.setMix(camera.defaultMix);
  $('mix').value = camera.defaultMix;
}

function markCamera(id) {
  for (const [cameraId, button] of cameraButtons) button.setAttribute('aria-pressed', cameraId === id);
}

function applyMode(mode) {
  const active = player.setMode(mode);
  $('hud').classList.toggle('is-cardboard', active === 'cardboard');
}

let idleTimer;
function setHudIdle(idle) {
  $('hud').classList.toggle('is-idle', idle);
  clearTimeout(idleTimer);
  if (!idle) idleTimer = setTimeout(() => setHudIdle(true), HUD_IDLE_MS);
}
$('hud').addEventListener('pointerdown', () => setHudIdle(false));
$('hud').addEventListener('input', () => setHudIdle(false));

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('is-visible'), 1800);
}

function showHype(moment) {
  $('aftermovie').disabled = false;
  toast(`${moment.source === 'auto' ? 'AUTO HYPE' : 'HYPE SAVED'} · ${clock(moment.t)}`);
  if (settings.reduceMotion) return;
  const box = $('hype').getBoundingClientRect();
  for (let i = 0; i < 24; i++) {
    const spark = document.createElement('i');
    spark.className = 'spark';
    spark.style.left = `${box.left + box.width / 2}px`;
    spark.style.top = `${box.top + box.height / 2}px`;
    document.body.append(spark);
    const angle = (i / 24) * 2 * Math.PI;
    const distance = 80 + Math.random() * 120;
    const end = `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) scale(0.2)`;
    spark.animate([{ opacity: 1 }, { opacity: 0, transform: end }], { duration: 700, easing: 'ease-out' })
      .onfinish = () => spark.remove();
  }
}

$('debug').hidden = !new URLSearchParams(location.search).has('debug');
function tick() {
  hype.tick();
  $('clock').textContent = clock(audio.now());
  if ($('debug').hidden) return;
  const { yaw, pitch } = player.view();
  $('debug').textContent = `t ${audio.now().toFixed(2)}  drift ${(player.drift * 1000).toFixed(0)} ms\n`
    + `yaw ${yaw.toFixed(1)}  pitch ${pitch.toFixed(1)}\nmode ${player.mode}  mix ${audio.mix.toFixed(2)}`;
}

// ---------- Lifecycle: LiveConcertActivity calls these, browsers use visibilitychange ----------

const pause = () => { if (started) { audio.pause(); player.pause(); } };
const resume = () => { if (started) { audio.resume(); player.resume(); } };
document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));

window.SONA = { pause, resume, audio, player, hype };
