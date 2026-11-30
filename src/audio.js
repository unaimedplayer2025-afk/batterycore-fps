// Synthesized SFX, plus John's looping background track (the only music).
// Never the Wadget soundtrack, and never the old battle tracks.

const SFX_VOL = 0.55;
const MUSIC_VOL = SFX_VOL * 0.25;      // keep SFX clearly on top
const MUSIC_PAUSE_VOL = MUSIC_VOL * 0.35;

let ctx = null;
let master = null;
let sfxGain = null;
let musicGain = null;
let musicEl = null;
let musicSrc = null;
let muted = false;
let started = false;
let pausedQuiet = false;
let lg = null;

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = SFX_VOL;
    sfxGain.connect(master);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function isMuted() { return muted; }

export function initAudio() {
  try {
    if (localStorage.getItem('bc_mute') === '1') setMuted(true);
  } catch (_) {}
  updateMuteLabel();
}

function pickMusicSrc() {
  const probe = document.createElement('audio');
  if (probe.canPlayType('audio/ogg; codecs="opus"') !== '' || probe.canPlayType('audio/ogg') !== '') {
    return 'audio/bg.ogg';
  }
  return 'audio/bg.mp3';
}

function ensureMusic() {
  if (musicEl) return;
  const c = ac();
  musicEl = new Audio(pickMusicSrc());
  musicEl.loop = true;
  musicEl.preload = 'auto';
  musicEl.crossOrigin = 'anonymous';
  musicSrc = c.createMediaElementSource(musicEl);
  musicSrc.connect(musicGain);
}

function applyMusicGain() {
  if (!musicGain || !ctx) return;
  const v = muted ? 0 : (pausedQuiet ? MUSIC_PAUSE_VOL : MUSIC_VOL);
  const t = ctx.currentTime;
  musicGain.gain.cancelScheduledValues(t);
  musicGain.gain.setTargetAtTime(v, t, 0.06);
}

function playMusic() {
  if (!started || muted || !musicEl) return;
  const p = musicEl.play();
  if (p && p.catch) p.catch(() => {});
}

// Resume the audio context on first input and start the loop. Autoplay requires this click.
export function startAudio() {
  started = true;
  try {
    ac();
    ensureMusic();
    applyMusicGain();
    playMusic();
  } catch (e) {
    console.warn('audio start failed', e);
  }
}

// While the pause menu is open, keep the track going at a lower level.
export function setPaused(p) {
  pausedQuiet = !!p;
  applyMusicGain();
}

export function setMuted(m) {
  muted = !!m;
  try { localStorage.setItem('bc_mute', muted ? '1' : '0'); } catch (_) {}
  if (master) master.gain.value = muted ? 0 : 1;
  applyMusicGain();
  if (muted && musicEl) musicEl.pause();
  else playMusic();
  if (muted) stopLightningLoop();
  updateMuteLabel();
}

export function toggleMute() { setMuted(!muted); }

export function musicPlaying() {
  return !!(started && !muted && musicEl && !musicEl.paused);
}

function updateMuteLabel() {
  const el = document.getElementById('mute');
  if (el) el.textContent = muted ? 'M SOUND OFF' : 'M SOUND ON';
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


function startLightningLoop() {
  if (muted || lg) return;
  const c = ac();
  const n = Math.max(1, Math.floor(c.sampleRate * 0.35));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 900;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2600;
  bp.Q.value = 0.85;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(hp); hp.connect(bp); bp.connect(g);

  const o1 = c.createOscillator();
  o1.type = 'sawtooth';
  o1.frequency.value = 68;
  const g1 = c.createGain();
  g1.gain.value = 0.07;
  o1.connect(g1); g1.connect(g);

  const o2 = c.createOscillator();
  o2.type = 'square';
  o2.frequency.value = 1900;
  const bp2 = c.createBiquadFilter();
  bp2.type = 'bandpass';
  bp2.frequency.value = 2100;
  bp2.Q.value = 3.5;
  const g2 = c.createGain();
  g2.gain.value = 0.035;
  o2.connect(bp2); bp2.connect(g2); g2.connect(g);

  const lfo = c.createOscillator();
  lfo.type = 'square';
  lfo.frequency.value = 17;
  const lfoG = c.createGain();
  lfoG.gain.value = 500;
  lfo.connect(lfoG);
  lfoG.connect(bp.frequency);

  g.connect(sfxGain);
  const now = c.currentTime;
  g.gain.setTargetAtTime(0.22, now, 0.035);
  src.start(); o1.start(); o2.start(); lfo.start();
  lg = { src, o1, o2, lfo, g };
}

function stopLightningLoop() {
  if (!lg) return;
  const nodes = lg;
  lg = null;
  const t = ctx ? ctx.currentTime : 0;
  try { nodes.g.gain.setTargetAtTime(0.0001, t, 0.03); } catch (_) {}
  setTimeout(() => {
    for (const k of ['src', 'o1', 'o2', 'lfo']) {
      try { nodes[k].stop(); } catch (_) {}
    }
  }, 140);
}

export const sfx = {
  whoosh() { noise(0.10, 0.20, 1800, 0.8); tone(200, 0.07, 'sine', 0.05, 90); },
  thwack() {
    noise(0.08, 0.55, 550, 0.7);
    noise(0.045, 0.32, 2600, 1.5);
    tone(95, 0.10, 'square', 0.20, 65);
    tone(310, 0.055, 'triangle', 0.10, 150);
  },
  homer() {
    noise(0.16, 0.62, 260, 0.42);
    noise(0.08, 0.38, 1600, 0.9);
    tone(62, 0.20, 'sawtooth', 0.24, 36);
    tone(170, 0.12, 'square', 0.14, 50);
    tone(880, 0.05, 'triangle', 0.08, 380);
  },
  slash() { this.whoosh(); },
  lunge() { this.homer(); },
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
    noise(0.45, 0.7, 90, 0.35);
    noise(0.22, 0.4, 500, 0.5);
    noise(0.12, 0.28, 2200, 0.8);
    tone(70, 0.4, 'sine', 0.28, 28);
    tone(48, 0.5, 'triangle', 0.16, 22);
    tone(180, 0.16, 'sawtooth', 0.12, 50);
  },
  ammo() { tone(300, 0.07, 'square', 0.1, 500); tone(620, 0.1, 'square', 0.1, 980); tone(900, 0.08, 'square', 0.08, 1400); },
  lgStart() { startLightningLoop(); },
  lgStop() { stopLightningLoop(); },
  gate() { tone(80, 0.5, 'sine', 0.18, 40); tone(180, 0.35, 'triangle', 0.1, 60); noise(0.4, 0.25, 200, 0.4); },
  coin() { tone(520, 0.08, 'square', 0.12, 800); tone(780, 0.1, 'square', 0.12, 1100); tone(1040, 0.16, 'square', 0.1, 1400); },
  roar() {
    noise(0.7, 0.55, 70, 0.35);
    tone(70, 0.55, 'sawtooth', 0.22, 30);
    tone(48, 0.7, 'sine', 0.18, 22);
    tone(110, 0.35, 'triangle', 0.1, 40);
  },
  coreBreak() {
    noise(0.28, 0.45, 500, 0.5);
    tone(280, 0.18, 'square', 0.14, 120);
    tone(880, 0.12, 'triangle', 0.1, 400);
  },
  slam() {
    noise(0.4, 0.6, 80, 0.35);
    tone(50, 0.3, 'sine', 0.22, 24);
    noise(0.16, 0.3, 400, 0.5);
  },
  fireBreath() {
    noise(0.55, 0.5, 300, 0.4);
    noise(0.4, 0.28, 1200, 0.7);
    tone(160, 0.3, 'sawtooth', 0.1, 50);
  },
  merge() {
    tone(80, 0.6, 'sine', 0.18, 40);
    tone(180, 0.5, 'triangle', 0.12, 90);
    noise(0.5, 0.3, 200, 0.4);
  },
  win() {
    tone(330, 0.18, 'square', 0.12, 400);
    tone(440, 0.2, 'square', 0.12, 600);
    tone(660, 0.35, 'triangle', 0.14, 900);
  },
};

export function isAudioStarted() { return started; }
