// Music (John's battle track) + synthesized SFX. Never Wadget.

let ctx = null;
let master = null;
let sfxGain = null;
let music = null;
let muted = false;
let started = false;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.55;
    sfxGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function isMuted() { return muted; }

export function initAudio() {
  music = new Audio();
  music.loop = true;
  music.preload = 'auto';
  music.volume = 0.48;
  const canOgg = music.canPlayType('audio/ogg; codecs="vorbis"');
  music.src = canOgg ? 'audio/battle.ogg' : 'audio/battle.mp3';
  try {
    if (localStorage.getItem('bc_mute') === '1') setMuted(true);
  } catch (_) {}
  updateMuteLabel();
}

export function startMusic() {
  started = true;
  ac();
  if (!muted) {
    music.play().catch(() => {});
  }
}

export function setMuted(m) {
  muted = !!m;
  try { localStorage.setItem('bc_mute', muted ? '1' : '0'); } catch (_) {}
  if (music) {
    music.muted = muted;
    if (!muted && started) music.play().catch(() => {});
  }
  if (master) master.gain.value = muted ? 0 : 1;
  updateMuteLabel();
}

export function toggleMute() { setMuted(!muted); }

export function musicPlaying() {
  return !!(music && !music.paused && !music.muted && !muted);
}

function updateMuteLabel() {
  const el = document.getElementById('mute');
  if (el) el.textContent = muted ? 'M MUSIC OFF' : 'M MUSIC ON';
}

function env(gain, t, a, h, d, vol) {
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + a);
  gain.gain.setValueAtTime(vol, t + a + h);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + a + h + d);
}

function tone(freq, dur, type, vol, slide) {
  if (muted) return;
  const c = ac();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), c.currentTime + dur);
  env(g, c.currentTime, 0.005, 0.01, dur, vol || 0.2);
  o.connect(g); g.connect(sfxGain);
  o.start(); o.stop(c.currentTime + dur + 0.05);
}

function noise(dur, vol, freq, q) {
  if (muted) return;
  const c = ac();
  const n = 2 * c.sampleRate * dur | 0;
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq || 1200;
  f.Q.value = q || 0.8;
  const g = c.createGain();
  env(g, c.currentTime, 0.002, 0.01, dur, vol || 0.3);
  src.connect(f); f.connect(g); g.connect(sfxGain);
  src.start();
}

export const sfx = {
  slash() { noise(0.14, 0.4, 1800, 0.6); tone(220, 0.12, 'sawtooth', 0.12, 60); },
  lunge() { noise(0.22, 0.5, 900, 0.5); tone(140, 0.2, 'sawtooth', 0.18, 40); tone(880, 0.08, 'square', 0.08, 200); },
  shoot() { tone(920, 0.06, 'square', 0.1, 180); noise(0.04, 0.18, 3000, 1.2); },
  impact() { noise(0.1, 0.28, 700, 0.5); },
  ink() { noise(0.16, 0.35, 400, 0.4); tone(90, 0.15, 'triangle', 0.1, 30); },
  botDie() { noise(0.22, 0.4, 500, 0.45); tone(180, 0.18, 'sawtooth', 0.12, 40); },
  hurt() { tone(160, 0.16, 'sawtooth', 0.2, 50); noise(0.12, 0.25, 300, 0.4); },
  die() { tone(200, 0.5, 'sawtooth', 0.22, 40); noise(0.4, 0.3, 200, 0.3); },
  jump() { tone(240, 0.08, 'square', 0.08, 140); },
  land() { noise(0.08, 0.18, 180, 0.5); },
  pad() { tone(320, 0.2, 'sine', 0.16, 80); tone(640, 0.16, 'sine', 0.1, 200); },
  pickup() { tone(520, 0.08, 'square', 0.12, 800); tone(780, 0.1, 'square', 0.1, 1200); },
  switch() { tone(440, 0.05, 'square', 0.08); },
  thunder() { noise(0.7, 0.45, 90, 0.4); tone(50, 0.6, 'sine', 0.12, 25); },
  warn() { tone(220, 0.18, 'square', 0.12); tone(220, 0.18, 'square', 0.08); },
  click() { tone(300, 0.04, 'square', 0.07); },
  rocket() {
    noise(0.12, 0.32, 700, 0.6);
    tone(140, 0.14, 'sawtooth', 0.16, 50);
    tone(420, 0.08, 'square', 0.08, 120);
  },
  boom() {
    // layered Q3-ish boom: sub hit, mid crunch, air crack
    noise(0.45, 0.7, 90, 0.35);
    noise(0.22, 0.4, 500, 0.5);
    noise(0.12, 0.28, 2200, 0.8);
    tone(70, 0.4, 'sine', 0.28, 28);
    tone(48, 0.5, 'triangle', 0.16, 22);
    tone(180, 0.16, 'sawtooth', 0.12, 50);
  },
  ammo() { tone(300, 0.07, 'square', 0.1, 500); tone(620, 0.1, 'square', 0.1, 980); tone(900, 0.08, 'square', 0.08, 1400); },
};

export function isAudioStarted() { return started; }
