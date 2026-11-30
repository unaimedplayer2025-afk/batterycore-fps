import * as THREE from 'three';
import { ComicComposer, lightU } from './comic.js?v=inkbat';
import { World } from './world.js?v=inkbat';
import { Player } from './player.js?v=inkbat';
import { Swarm } from './bots.js?v=inkbat';
import { FX } from './fx.js?v=inkbat';
import { initAudio, startAudio, toggleMute, sfx, isAudioStarted, isMuted, setPaused, musicPlaying } from './audio.js?v=inkbat';
import { loadWeaponModels } from './weapons.js?v=inkbat';
import { loadArtTextures } from './art.js?v=inkbat';
import { DragonBoss } from './boss.js?v=inkbat';

const params = new URLSearchParams(location.search);
const TEST = params.has('test') || params.get('q') === 'low';
const START_QUALITY = params.get('q') === 'low' ? 0 : params.get('q') === 'high' ? 2 : 1;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: false, powerPreference: 'high-performance',
});
renderer.setClearColor(0x050507, 1);
renderer.autoClear = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0b0e, 0.012);

const viewScene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(95, 1, 0.12, 120);
const cineCam = new THREE.PerspectiveCamera(62, 1, 0.2, 120);
const viewCam = new THREE.PerspectiveCamera(70, 1, 0.05, 4);

const world = new World(scene);
const composer = new ComicComposer(renderer, scene, camera, viewScene, viewCam);
const fx = new FX(scene, composer);
const player = new Player(camera, viewScene, world, fx);
const swarm = new Swarm(scene, world, fx);
const boss = new DragonBoss(scene, world, fx, swarm);
player._botsHit = (o, d, r, rad) => {
  const list = swarm.hits(o, d, r, rad);
  if (boss.active) list.push(...boss.hits(o, d, r, rad));
  return list;
};
player._boltBot = (o, d, r) => {
  const a = swarm.boltHit(o, d, r);
  const b = boss.active ? boss.boltHit(o, d, r) : null;
  if (a && b) return a.dist <= b.dist ? a : b;
  return a || b;
};
player._blastBots = (o, rad, dmg, kn) => {
  swarm.blast(o, rad, dmg, kn);
  if (boss.active) boss.blast(o, rad, dmg, kn);
};
loadWeaponModels().then((models) => player.attachModels(models)).catch((e) => console.warn('weapon models', e));

initAudio();

let mode = 'title'; // title, play, pause, dead, trans, win
let quality = START_QUALITY;
let pr = quality === 0 ? 0.55 : quality === 1 ? 0.75 : Math.min(1, window.devicePixelRatio || 1);
let time = 0, acc = 0, frames = 0, fps = 60, fpsT = 0, fpsN = 0;
let last = performance.now();
let lockWanted = false;
const lookFallback = TEST;
const FAST = params.has('fast');
let phase = 'fight'; // fight, gate, cave, harbor, merge, boss, win
let checkpoint = 'courtyard'; // courtyard, harbor, boss
let objective = '';
const COURTYARD_FOG = 0x0b0b0e;
const CAVE_FOG = 0x060814;
const HARBOR_FOG = 0x05060a;
const START_LVL = params.get('lvl');

function setSize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  const aspect = w / Math.max(1, h);
  camera.aspect = cineCam.aspect = viewCam.aspect = aspect;
  viewCam.fov = 70;
  camera.updateProjectionMatrix();
  cineCam.updateProjectionMatrix();
  viewCam.updateProjectionMatrix();
  composer.setSize(w, h, pr);
  composer.setQuality(quality);
  world.setRainCount(quality === 0 ? 280 : quality === 1 ? 550 : 900);
}
window.addEventListener('resize', setSize);
setSize();

function show(id) {
  for (const s of ['title', 'pause', 'dead', 'trans', 'win']) {
    const el = document.getElementById(s);
    if (el) el.classList.toggle('off', s !== id);
  }
  document.body.classList.toggle('menu', id !== null);
  document.getElementById('hud').classList.toggle('on', id === null && mode === 'play');
}

function startGame(fresh) {
  // Always enter play, even if audio or pointer lock fails.
  try { startAudio(); } catch (e) { console.warn('audio start failed', e); }
  try {
    if (fresh) {
      const lvl = (START_LVL === 'harbor' || START_LVL === 'boss') ? START_LVL : 'courtyard';
      bootRun(lvl);
    }
  } catch (e) {
    console.warn('start reset failed', e);
  }
  mode = 'play';
  show(null);
  lockWanted = true;
  requestLock();
}

function waveText() {
  const remain = swarm.remaining();
  const label = world.arenaName === 'cave' ? 'CAVE WAVE' : (world.arenaName === 'harbor' ? 'HARBOR WAVE' : 'WAVE');
  return label + ' ' + swarm.wave + '/' + swarm.wavesMax + '  –  KILL ' + remain + ' BOT' + (remain === 1 ? '' : 'S');
}

function setObjective(text) {
  objective = text;
  const el = document.getElementById('obj');
  if (el) {
    el.textContent = text;
    el.classList.toggle('gate', text.includes('GATE'));
  }
}

function onWavesCleared(arena) {
  if (arena === 'courtyard') {
    phase = 'gate';
    swarm.meter = 0;
    const warn = document.getElementById('warn');
    if (warn) warn.classList.remove('on');
    world.openGate();
    sfx.gate();
    setObjective('GATE OPEN – GO!');
  } else if (arena === 'cave') {
    phase = 'trans';
    setObjective('THE HARBOR');
    harborPanel();
  } else if (arena === 'harbor') {
    phase = 'merge';
    checkpoint = 'boss';
    setObjective('THE SWARM MERGES');
    player.invuln = Math.max(player.invuln, 3.5);
    boss.startMerge({ fast: FAST });
  }
}
swarm.onClear = onWavesCleared;

function harborPanel() {
  mode = 'trans';
  lockWanted = false;
  if (document.pointerLockElement) document.exitPointerLock?.();
  show('trans');
}

function startVictory() {
  phase = 'win';
  player.frozen = true;
  player.stopLightning();
  lockWanted = false;
  if (document.pointerLockElement) document.exitPointerLock?.();
  const fade = document.getElementById('fade');
  if (fade) fade.classList.add('on');
  setTimeout(() => {
    mode = 'win';
    player.frozen = false;
    if (fade) fade.classList.remove('on');
    try { sfx.win(); } catch (e) {}
    show('win');
  }, 800);
}

function bootRun(kind) {
  boss.dispose();
  player.frozen = false;
  if (kind === 'harbor') {
    loadHarbor({ fade: false });
  } else if (kind === 'boss') {
    loadHarbor({ boss: true, fade: false, fast: FAST });
  } else {
    checkpoint = 'courtyard';
    phase = 'fight';
    world.closeGate();
    world.setArena('courtyard');
    scene.fog = new THREE.FogExp2(COURTYARD_FOG, 0.012);
    player.reset();
    swarm.reset('courtyard');
    swarm.fast = FAST;
    swarm.spawnWave();
    setObjective(waveText());
  }
}

function restartFromCheckpoint() {
  try { startAudio(); } catch (e) { console.warn('audio start failed', e); }
  try { bootRun(checkpoint || 'courtyard'); } catch (e) { console.warn('restart failed', e); }
  mode = 'play';
  show(null);
  lockWanted = true;
  requestLock();
}

let caveLoading = false;
function loadCave() {
  if (caveLoading || world.arenaName === 'cave') return;
  caveLoading = true;
  const fade = document.getElementById('fade');
  if (fade) fade.classList.add('on');
  setTimeout(() => {
    world.setArena('cave');
    scene.fog = new THREE.FogExp2(CAVE_FOG, 0.02);
    player.pos.copy(world.spawn);
    player.vel.set(0, 0, 0);
    player.yaw = world.spawnYaw || 0;
    player.pitch = 0;
    player.onGround = true;
    player.airTime = 0;
    player.fallCool = 0;
    player.lastSafe.copy(world.spawn);
    player.invuln = 0.8;
    swarm.reset('cave');
    swarm.fast = FAST;
    swarm.spawnWave();
    phase = 'cave';
    setObjective(waveText());
    caveLoading = false;
    if (fade) fade.classList.remove('on');
  }, 320);
}

let harborLoading = false;
function loadHarbor(opts = {}) {
  if (harborLoading) return;
  harborLoading = true;
  const goBoss = !!opts.boss;
  checkpoint = goBoss ? 'boss' : 'harbor';
  const fade = document.getElementById('fade');
  const delay = opts.fade === false ? 0 : 320;
  if (delay && fade) fade.classList.add('on');
  const run = () => {
    try {
      boss.dispose();
      world.setArena('harbor');
      scene.fog = new THREE.FogExp2(HARBOR_FOG, 0.016);
      player.reset();
      player.frozen = false;
      swarm.reset('harbor');
      swarm.fast = FAST;
      if (goBoss) {
        swarm.cleared = true;
        swarm.between = 999;
        phase = 'merge';
        setObjective('THE SWARM MERGES');
        player.invuln = Math.max(player.invuln, 3.5);
        boss.startMerge({ fast: !!(opts.fast || FAST) });
      } else {
        swarm.spawnWave();
        phase = 'harbor';
        setObjective(waveText());
      }
    } catch (e) {
      console.warn('loadHarbor failed', e);
    }
    harborLoading = false;
    if (fade) fade.classList.remove('on');
  };
  if (delay) setTimeout(run, delay);
  else run();
}

boss.onMergeDone = () => {
  phase = 'boss';
  checkpoint = 'boss';
  player.frozen = false;
  player.invuln = Math.max(player.invuln, 0.8);
  setObjective('DESTROY THE CORES');
};
boss.onWin = () => startVictory();

function returnToTitle() {
  world.closeGate();
  world.setArena('courtyard');
  scene.fog = new THREE.FogExp2(COURTYARD_FOG, 0.012);
  phase = 'fight';
  checkpoint = 'courtyard';
  caveLoading = false;
  harborLoading = false;
  boss.dispose();
  player.frozen = false;
  mode = 'title';
  show('title');
}

function projectMarker() {
  const el = document.getElementById('mark');
  if (!el) return;
  if (phase !== 'gate' || world.arenaName !== 'courtyard') {
    el.classList.remove('on');
    return;
  }
  const z = (world.gate && world.gate.innerZ) || -18;
  const v = new THREE.Vector3(0, 4.0, z + 2.4);
  v.project(camera);
  const onScreen = v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.75;
  if (onScreen) {
    // the 3D arrow is already in view
    el.classList.remove('on');
    return;
  }
  el.classList.add('on');
  let x = (v.x * 0.5 + 0.5) * window.innerWidth;
  let y = (-v.y * 0.5 + 0.5) * window.innerHeight;
  if (v.z > 1) {
    x = v.x < 0 ? 28 : window.innerWidth - 28;
    y = Math.max(90, Math.min(window.innerHeight - 80, y));
  }
  x = Math.max(18, Math.min(window.innerWidth - 18, x));
  y = Math.max(80, Math.min(window.innerHeight - 40, y));
  el.style.left = x + 'px';
  el.style.top = y + 'px';
}

function requestLock() {
  if (lookFallback) return;
  if (document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) {
    console.warn('pointer lock failed', e);
  }
}

function die() {
  mode = 'dead';
  lockWanted = false;
  if (document.pointerLockElement) document.exitPointerLock?.();
  const place = checkpoint === 'boss' ? 'THE DRAGON STILL STANDS'
    : checkpoint === 'harbor' ? 'THE SWARM TAKES THE HARBOR'
    : world.arenaName === 'cave' ? 'THE SWARM TAKES THE CAVE'
    : 'THE SWARM TAKES THE COURTYARD';
  document.getElementById('deadSub').textContent =
    place + '   WAVE ' + swarm.wave + '   KILLS ' + swarm.kills;
  player.stopLightning();
  show('dead');
}

function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  lockWanted = false;
  if (document.pointerLockElement) document.exitPointerLock?.();
  setPaused(true);
  player.stopLightning();
  show('pause');
}

function resume() {
  if (mode !== 'pause') return;
  try { startAudio(); } catch (e) { console.warn('audio start failed', e); }
  try { setPaused(false); } catch (e) {}
  mode = 'play';
  show(null);
  lockWanted = true;
  requestLock();
}

// ----- input -----
const muteBtn = document.getElementById('mute');
muteBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); sfx.click(); });

document.addEventListener('keydown', (e) => {
  if (e.repeat && (e.code === 'KeyM' || e.code === 'Escape' || e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) return;
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'Escape') {
    if (mode === 'play') pause();
    else if (mode === 'pause') resume();
    return;
  }
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    startGame(true);
    return;
  }
  if (mode === 'pause' && e.code === 'Enter') { resume(); return; }
  if (mode === 'dead' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) { restartFromCheckpoint(); return; }
  if (mode === 'trans' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
    loadHarbor();
    mode = 'play';
    show(null);
    lockWanted = true;
    requestLock();
    return;
  }
  if (mode === 'win' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) { returnToTitle(); return; }
  if (mode !== 'play' || player.dead) return;
  player.keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); player.jumpPressed(); }
  if (e.code === 'Digit1') player.setWeapon(1);
  if (e.code === 'Digit2') player.setWeapon(2);
  if (e.code === 'Digit3') player.setWeapon(3);
});
document.addEventListener('keyup', (e) => { player.keys.delete(e.code); });

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (mode === 'title') { startGame(true); return; }
  if (mode === 'pause') { resume(); return; }
  if (mode === 'dead') { restartFromCheckpoint(); return; }
  if (mode === 'trans') {
    loadHarbor();
    mode = 'play';
    show(null);
    lockWanted = true;
    requestLock();
    return;
  }
  if (mode === 'win') { returnToTitle(); return; }
  if (mode === 'play') {
    if (!lookFallback && document.pointerLockElement !== canvas) requestLock();
    player.mouseDown = true;
  }
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) player.mouseDown = false; });
window.addEventListener('blur', () => { player.keys.clear(); player.mouseDown = false; });

document.addEventListener('mousemove', (e) => {
  if (mode !== 'play' || player.dead) return;
  if (document.pointerLockElement === canvas) {
    player.look(e.movementX, e.movementY);
  } else if (lookFallback && (e.buttons & 1 || TEST)) {
    // test / no-lock fallback: moving the mouse looks (always in ?test=1)
    player.look(e.movementX, e.movementY);
  }
});

let hadPointerLock = false;
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  // Only pause when the lock is *lost*, not when a request fails to acquire it.
  if (hadPointerLock && !locked && mode === 'play' && lockWanted && !lookFallback) {
    pause();
  }
  hadPointerLock = locked;
});
document.addEventListener('pointerlockerror', () => {
  // Stay in play; the next canvas click will try again.
});

document.addEventListener('wheel', (e) => {
  if (mode !== 'play') return;
  e.preventDefault();
  const next = ((player.weapon - 1 + (e.deltaY > 0 ? 1 : -1) + 3) % 3) + 1;
  player.setWeapon(next);
}, { passive: false });

function isMuteTarget(t) {
  return !!(t && (t.id === 'mute' || (t.closest && t.closest('#mute'))));
}
function onTitleStart(e) {
  if (mode !== 'title') return;
  if (e && isMuteTarget(e.target)) return;
  if (e && e.cancelable) e.preventDefault();
  startGame(true);
}
const titleEl = document.getElementById('title');
for (const ev of ['pointerdown', 'click', 'touchstart']) {
  titleEl.addEventListener(ev, onTitleStart, { passive: false });
  document.addEventListener(ev, onTitleStart, { capture: true, passive: false });
}
window.__startFromTitle = onTitleStart;
document.getElementById('pause').addEventListener('click', () => resume());
document.getElementById('dead').addEventListener('click', () => restartFromCheckpoint());
const transEl = document.getElementById('trans');
if (transEl) transEl.addEventListener('click', () => {
  loadHarbor();
  mode = 'play';
  show(null);
  lockWanted = true;
  requestLock();
});
const winEl = document.getElementById('win');
if (winEl) winEl.addEventListener('click', () => returnToTitle());

// ----- HUD -----
function hud() {
  const hp = Math.max(0, player.hp);
  document.getElementById('hpVal').textContent = String(Math.round(hp));
  document.getElementById('hpBar').querySelector('i').style.transform = `scaleX(${hp / 100})`;
  document.getElementById('hpBar').classList.toggle('low', hp <= 30);
  document.getElementById('hpBar').classList.toggle('gold', player.overcharge > 0);
  document.getElementById('arBar').classList.toggle('gold', player.overcharge > 0);
  document.getElementById('arVal').textContent = String(Math.round(player.armor));
  document.getElementById('arBar').querySelector('i').style.transform = `scaleX(${player.armor / 100})`;
  const ammo = player.currentAmmo();
  const maxA = player.currentMaxAmmo();
  document.getElementById('amVal').textContent = ammo < 0 ? '∞' : String(ammo);
  document.getElementById('amBar').querySelector('i').style.transform = `scaleX(${ammo < 0 ? 1 : ammo / maxA})`;
  const amLbl = document.getElementById('amLbl');
  if (amLbl) amLbl.textContent = player.weapon === 3 ? 'CELLS' : (player.weapon === 1 ? 'ROCKETS' : 'AMMO');
  document.getElementById('swBar').querySelector('i').style.transform = `scaleX(${swarm.meter / 100})`;
  document.getElementById('swBar').classList.toggle('hot', swarm.meter >= 70);
  const bossMode = phase === 'boss' || phase === 'merge';
  const swLbl = document.getElementById('swLbl');
  const swBar = document.getElementById('swBar');
  if (swLbl) swLbl.style.opacity = bossMode ? '0' : '1';
  if (swBar) swBar.style.opacity = bossMode ? '0' : '1';
  const bh = document.getElementById('bossHud');
  if (bh) bh.classList.toggle('on', phase === 'boss' && boss.fighting);
  document.getElementById('hud').classList.toggle('boss', phase === 'boss' || phase === 'merge');
  if (phase === 'boss' && boss.fighting) {
    const fill = document.getElementById('bossBar');
    if (fill) fill.querySelector('i').style.transform = `scaleX(${Math.max(0, boss.hp) / Math.max(1, boss.hpMax)})`;
    const sub = document.getElementById('bossSub');
    if (sub) {
      sub.textContent = (boss.headCore && boss.headCore.exposed)
        ? 'HEAD CORE EXPOSED'
        : ('CORES ' + boss.coresAlive() + '/4');
    }
  }
  let wv = 'WAVE ' + Math.max(1, swarm.wave) + '/' + swarm.wavesMax;
  if (phase === 'boss') wv = 'DRAGON';
  else if (phase === 'merge') wv = 'THE SWARM MERGES';
  else if (world.arenaName === 'cave') wv = 'CAVE ' + wv;
  else if (world.arenaName === 'harbor') wv = 'HARBOR ' + wv;
  document.getElementById('wvLbl').textContent = wv;
  if (phase === 'fight' || phase === 'cave' || phase === 'harbor') setObjective(waveText());
  projectMarker();
}

// ----- quality -----
function tuneQuality() {
  if (params.get('q')) return; // locked by query
  if (fps < 42 && quality > 0) {
    quality--;
    pr = quality === 0 ? 0.5 : 0.7;
    setSize();
  } else if (fps > 72 && quality < 2) {
    quality++;
    pr = quality === 2 ? Math.min(1, window.devicePixelRatio || 1) : 0.75;
    setSize();
  }
}

// ----- cine camera on title -----
function updateCine(t) {
  const r = 13.5;
  const a = 0.7 + t * 0.1;
  cineCam.position.set(Math.cos(a) * r, 5.8 + Math.sin(t * 0.25) * 0.5, Math.sin(a) * r);
  cineCam.lookAt(0, 1.4, 0);
}

// ----- loop -----
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  time += dt;
  frames++;
  lightU.uTime.value = time;
  fpsT += dt; fpsN++;
  if (fpsT >= 0.5) {
    fps = fpsN / fpsT;
    fpsT = 0; fpsN = 0;
    const fpsEl = document.getElementById('fps');
    if (params.has('debug')) fpsEl.textContent = fps.toFixed(0) + ' FPS  Q' + (quality + 1);
    else fpsEl.textContent = '';
    if (frames > 40) tuneQuality();
  }

  world.update(dt, time);
  fx.update(dt);

  if (mode === 'play') {
    player.update(dt);
    swarm.update(dt, player);
    boss.update(dt, player);
    hud();
    if (player.dead && mode === 'play') die();
    if (phase === 'gate' && world.inGate(player.pos)) loadCave();
    viewCam.fov = Math.max(60, camera.fov - 22);
    viewCam.updateProjectionMatrix();
    composer.camera = camera;
    composer.viewScene = viewScene;
    composer.viewCam = viewCam;
    composer.render(dt);
  } else {
    // still simulate a little rain / banners, orbit cam, no viewmodel
    updateCine(time);
    composer.camera = cineCam;
    composer.viewScene = null;
    composer.render(dt);
  }
}

// ----- debug API for Playwright -----
window.__dbg = {
  snapshot() {
    return {
      mode, frames, fps, time, quality,
      music: musicPlaying(), muted: isMuted(),
      swarm: swarm.meter, wave: swarm.wave, wavesMax: swarm.wavesMax,
      kills: swarm.kills, remain: swarm.remaining(),
      arena: world.arenaName, phase, objective, gateOpen: !!(world.gate && world.gate.open),
      checkpoint,
      boss: boss.snapshot(),
      bots: swarm.snapshot(),
      p: player.snapshot(),
      pads: world.pads.map((p) => ({ x: p.pos.x, y: p.pos.y, z: p.pos.z })),
      pickups: world.pickups.map((p) => ({ kind: p.kind, alive: p.alive, x: p.pos.x, y: p.pos.y, z: p.pos.z })),
      lightning: composer.flash,
    };
  },
  look(dx, dy) { player.look(dx, dy); },
  lightning() { fx.lightning(); },
  start() {
    if (mode === 'title') startGame(true);
    else if (mode === 'dead') restartFromCheckpoint();
    if (mode === 'pause') resume();
    if (mode === 'trans') {
      loadHarbor(); mode = 'play'; show(null); lockWanted = true; requestLock();
    }
  },
  pause() { pause(); },
  setPos(x, y, z) { player.pos.set(x, y, z); player.vel.set(0, 0, 0); player.onGround = true; player.airTime = 0; player.fallCool = 0; },
  setWeapon(n) { player.setWeapon(n); },
  batPose(x, y, z, rx, ry, rz, s) {
    const rest = player._rest.bat;
    rest.pos.set(x, y, z);
    rest.rot.set(rx, ry, rz);
    if (s) player.vm.bat.scale.setScalar(s);
    player.slashT = 0;
    player.charging = false;
    player.vm.bat.position.copy(rest.pos);
    player.vm.bat.rotation.copy(rest.rot);
  },

  lgTrace() {
    const origin = player.cam.position.clone();
    const dir = new THREE.Vector3();
    player.cam.getWorldDirection(dir);
    const hitW = world.raycast(origin, dir, 19);
    const hitB = swarm.boltHit(origin, dir, 19);
    return {
      yaw: player.yaw, pitch: player.pitch, eye: origin.toArray(), dir: dir.toArray(),
      hitW: hitW ? { dist: +hitW.dist.toFixed(3), pt: hitW.point.toArray().map((n) => +n.toFixed(2)) } : null,
      hitB: hitB ? { dist: +hitB.dist.toFixed(3), id: hitB.bot.id, hp: hitB.bot.hp, pos: [+hitB.bot.pos.x.toFixed(2), +hitB.bot.pos.y.toFixed(2), +hitB.bot.pos.z.toFixed(2)] } : null,
    };
  },
  god(on) { player.invuln = on === false ? 0 : 999; },
  hurt(n, force) { if (force) player.invuln = 0; return player.hurt(n ?? 20); },
  kill() { player.invuln = 0; player.hp = 1; return player.hurt(999); },
  setSwarm(v) { swarm.meter = Math.max(0, Math.min(100, v)); },
  ammo(n) { if (player.weapon === 1) player.rockets = n; else player.cells = n; },
  rockets(n) { player.rockets = n; },
  clearWave() { swarm.clearAlive(); },
  spawnWave() { swarm.cleared = false; return swarm.spawnWave(); },
  openGate() { phase = 'gate'; world.openGate(); setObjective('GATE OPEN – GO!'); },
  gotoCave() { phase = 'gate'; world.openGate(); loadCave(); },
  gotoEnd() { phase = 'trans'; harborPanel(); },
  gotoHarbor() { mode = 'play'; show(null); loadHarbor({ fade: false }); },
  gotoBoss() { mode = 'play'; show(null); loadHarbor({ boss: true, fade: false, fast: true }); },
  gotoWin() { startVictory(); },
  setArena(n) {
    if (n === 'cave') { phase = 'gate'; loadCave(); }
    else if (n === 'harbor') { mode = 'play'; show(null); loadHarbor({ fade: false }); }
    else if (n === 'boss') { mode = 'play'; show(null); loadHarbor({ boss: true, fade: false, fast: true }); }
    else startGame(true);
  },
  lineupCoins() {
    world.debugLineup(new THREE.Vector3(0, 0.55, 4));
    player.pos.set(0, 0, 8.6);
    player.vel.set(0, 0, 0);
    player.yaw = 0;
    player.pitch = -0.22;
    player.airTime = 0;
    if (player.vm) {
      for (const k of Object.keys(player.vm)) {
        if (player.vm[k] && player.vm[k].visible !== undefined) player.vm[k].visible = false;
      }
    }
  },
  clearLineup() {
    world.clearLineup();
    if (player._showWeapon) player._showWeapon();
  },
  herdBots(r = 3) {
    for (const b of swarm.bots) {
      if (!b.alive) continue;
      const ang = Math.random() * Math.PI * 2;
      const d = r + Math.random() * 1.2;
      const x = player.pos.x + Math.cos(ang) * d;
      const z = player.pos.z + Math.sin(ang) * d;
      const gh = world.groundAt(x, z, player.pos.y + 2, 2.5);
      b.pos.set(x, (gh > -Infinity ? gh : player.pos.y) + 0.22 * b.scale, z);
      b.vel.set(0, 0, 0);
      b.state = 'stop';
      b.stateT = 0.08 + Math.random() * 0.2;
    }
  },
  dropBot() {
    const b = swarm.bots.find((x) => x.alive);
    if (!b) return false;
    b.pos.set(0, -4, 0);
    b.vel.set(0, -10, 0);
    b.airTime = 2;
    return true;
  },
};

window.__ready = false;
loadArtTextures()
  .then((art) => { world.applyArt(art); })
  .catch((e) => console.warn('art load failed, using procedural fallback', e))
  .finally(() => { window.__ready = true; });

show('title');
requestAnimationFrame(frame);

