// Low-poly toon spider-dragon, modeled after assets/ref/boss_spider_dragon.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline, makeRimToonMaterial, makeHaloSprite } from './comic.js?v=inkbat';
import { sfx } from './audio.js?v=inkbat';

const BODY_CORE_HP = 160;
const HEAD_CORE_HP = 240;
const _tmp = new THREE.Vector3();
const _dir = new THREE.Vector3();

function angDelta(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function ink(mesh, thick = 0.08) {
  addHullOutline(mesh, thick, 0xffffff);
}

function makeCoreRig(radius, haloScale) {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x4ec8ff, toneMapped: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), coreMat);
  const hot = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false })
  );
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.45, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0x7ad8ff, transparent: true, opacity: 0.38, depthWrite: false, fog: false, toneMapped: false,
    })
  );
  const halo = makeHaloSprite(0x7ad8ff, haloScale);
  halo.material.depthTest = false;
  halo.renderOrder = 8;
  group.add(mesh, hot, shell, halo);
  return { group, mesh, hot, shell, halo, haloScale, radius };
}

function makeDragonMesh() {
  const root = new THREE.Group();
  const metal = makeRimToonMaterial({ color: 0x32323c, shade: 0.72, rim: 1.0 });
  const plate = makeRimToonMaterial({ color: 0x42424c, shade: 0.7, rim: 0.85 });
  const dark = makeRimToonMaterial({ color: 0x24242c, shade: 0.7, rim: 0.9 });
  const joint = makeRimToonMaterial({ color: 0x3a3a44, shade: 0.7, rim: 0.6 });
  const highlight = new THREE.MeshBasicMaterial({ color: 0xf4f4f0, fog: false });
  const coreDim = new THREE.MeshBasicMaterial({ color: 0x0a2030, toneMapped: false });
  const rivet = makeToonMaterial({ color: 0x3a1010, emissive: 0xc01414, emissiveIntensity: 1.1 });
  const eyeLit = new THREE.MeshBasicMaterial({ color: 0xff2018, toneMapped: false, fog: false });

  const body = new THREE.Group();
  body.position.y = 1.45;
  root.add(body);

  // Segmented abdomen / thorax going from shoulders (+Z toward head) back to the tail (-Z)
  const segs = [
    { z: 1.15, y: 0.1, sx: 2.1, sy: 1.35, sz: 1.5 },
    { z: 0.2, y: 0.05, sx: 1.85, sy: 1.2, sz: 1.3 },
    { z: -0.7, y: 0.0, sx: 1.6, sy: 1.05, sz: 1.15 },
    { z: -1.55, y: -0.05, sx: 1.35, sy: 0.9, sz: 1.0 },
    { z: -2.3, y: -0.1, sx: 1.05, sy: 0.75, sz: 0.85 },
    { z: -2.9, y: 0.0, sx: 0.7, sy: 0.55, sz: 0.6 },
  ];
  for (const s of segs) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(s.sx, s.sy, s.sz), metal);
    box.position.set(0, s.y, s.z);
    ink(box, 0.11);
    body.add(box);
    // White ink highlight band across the top of each plate
    const cap = new THREE.Mesh(new THREE.BoxGeometry(s.sx * 0.82, 0.08, s.sz * 0.62), highlight);
    cap.position.set(0, s.y + s.sy * 0.48, s.z);
    body.add(cap);
    const stroke = new THREE.Mesh(new THREE.BoxGeometry(s.sx * 0.55, 0.05, 0.07), highlight);
    stroke.position.set(0, s.y + s.sy * 0.22, s.z + s.sz * 0.48);
    body.add(stroke);
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), rivet);
      r.position.set(sx * s.sx * 0.48, s.y + 0.1, s.z);
      body.add(r);
    }
  }
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), plate);
  belly.position.set(0, -0.7, 0.85);
  ink(belly, 0.07);
  body.add(belly);
  const bellyEye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), eyeLit);
  bellyEye.position.set(0, -0.7, 1.2);
  body.add(bellyEye);
  const bellyHalo = makeHaloSprite(0xff2a20, 0.9);
  bellyHalo.position.copy(bellyEye.position);
  body.add(bellyHalo);

  const neck = new THREE.Group();
  neck.position.set(0, 0.55, 1.7);
  body.add(neck);
  const neckSegs = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.7 - i * 0.04, 0.55 - i * 0.02, 0.7),
      metal
    );
    ink(box, 0.08);
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.55 - i * 0.03, 0.05, 0.12), highlight);
    band.position.y = 0.22;
    g.add(band);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 5), dark);
    spike.position.y = 0.4;
    ink(spike, 0.05);
    g.add(spike);
    if (i === 0) neck.add(g);
    else neckSegs[i - 1].add(g);
    g.position.z = 0.58;
    g.position.y = 0.12;
    g.rotation.x = -0.22;
    neckSegs.push(g);
  }

  const head = new THREE.Group();
  const last = neckSegs[neckSegs.length - 1];
  last.add(head);
  head.position.set(0, 0.1, 0.7);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 1.25), metal);
  ink(skull, 0.1);
  head.add(skull);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.12), highlight);
  brow.position.set(0, 0.32, 0.55);
  head.add(brow);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.7), metal);
  snout.position.set(0, -0.08, 0.85);
  ink(snout, 0.08);
  head.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.7), dark);
  jaw.position.set(0, -0.38, 0.7);
  ink(jaw, 0.06);
  head.add(jaw);
  for (const [x, z] of [[-0.25, -0.2], [0.25, -0.2], [0, -0.45], [-0.4, 0.15], [0.4, 0.15]]) {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 5), dark);
    h.position.set(x, 0.5, z);
    h.rotation.z = x * 0.4;
    ink(h, 0.05);
    head.add(h);
  }
  const eyes = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), eyeLit);
    eye.position.set(sx * 0.22, 0.14, 0.62);
    head.add(eye);
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false })
    );
    pin.position.set(sx * 0.22, 0.15, 0.74);
    head.add(pin);
    const halo = makeHaloSprite(0xff2a20, 0.85);
    halo.position.copy(eye.position);
    head.add(halo);
    eyes.push({ mesh: eye, halo });
  }

  // Mouth core — modest glow always so the head reads; blooms when exposed
  const mouthRig = makeCoreRig(0.40, 3.2);
  mouthRig.group.position.set(0, -0.08, 1.18);
  mouthRig.group.scale.setScalar(0.55);
  head.add(mouthRig.group);
  const mouthCore = mouthRig.mesh;

  const coreDefs = [
    { id: 'left', x: -1.05, y: 0.55, z: 1.0 },
    { id: 'right', x: 1.05, y: 0.55, z: 1.0 },
    { id: 'dorsal', x: 0, y: 0.95, z: -0.15 },
    { id: 'rear', x: 0, y: 0.55, z: -1.7 },
  ];
  const bodyCores = [];
  for (const d of coreDefs) {
    const rig = makeCoreRig(0.48, 4.4);
    rig.group.position.set(d.x, d.y, d.z);
    body.add(rig.group);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 16), highlight);
    ring.position.copy(rig.group.position);
    ring.rotation.x = Math.PI / 2;
    body.add(ring);
    bodyCores.push({
      id: d.id, mesh: rig.mesh, ring,
      local: new THREE.Vector3(d.x, d.y, d.z),
      halo: rig.halo, shell: rig.shell, hot: rig.hot, group: rig.group,
      haloScale: rig.haloScale,
    });
  }

  const legs = [];
  const spreads = [0.55, 0.95, 1.35, 1.75];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? 1 : -1;
    const idx = i % 4;
    const yaw = side * spreads[idx];
    const attach = new THREE.Group();
    const zAtt = 0.7 - idx * 0.55;
    attach.position.set(Math.sin(yaw) * 0.85, 0.1, zAtt);
    body.add(attach);
    const femurLen = 1.55, tibiaLen = 1.7, tipLen = 0.7;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, femurLen, 6), dark);
    upper.rotation.x = Math.PI / 2;
    upper.position.z = femurLen * 0.5;
    ink(upper, 0.055);
    const j = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), joint);
    j.position.z = femurLen;
    const lowerG = new THREE.Group();
    lowerG.position.z = femurLen;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, tibiaLen, 6), dark);
    lower.rotation.x = Math.PI / 2;
    lower.position.z = tibiaLen * 0.5;
    ink(lower, 0.05);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, tipLen, 5), dark);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = tibiaLen + tipLen * 0.45;
    ink(tip, 0.045);
    lowerG.add(lower, tip);
    attach.add(upper, j, lowerG);
    legs.push({
      root: attach, lower: lowerG, side, idx,
      group: (idx + (side < 0 ? 1 : 0)) % 2,
      restYaw: yaw,
      restX: 0.85 + idx * 0.08,
      restLower: 1.15,
    });
  }

  root.userData = {
    body, neck, neckSegs, head, jaw, eyes, mouthCore, mouthRig, bodyCores, legs,
    coreMat: mouthRig.mesh.material, coreDim,
  };
  return root;
}

class Core {
  constructor(id, mesh, hp, isHead = false, extras = {}) {
    this.id = id;
    this.mesh = mesh;
    this.hp = hp;
    this.maxHp = hp;
    this.alive = true;
    this.isHead = isHead;
    this.radius = isHead ? 0.85 : 0.8;
    this.pos = new THREE.Vector3();
    this.exposed = !isHead;
    this.halo = extras.halo || null;
    this.shell = extras.shell || null;
    this.hot = extras.hot || null;
    this.group = extras.group || null;
    this.haloScale = extras.haloScale || 2.4;
  }
  get position() { return this.pos; }
  sync() {
    this.mesh.getWorldPosition(this.pos);
  }
}

export class DragonBoss {
  constructor(scene, world, fx, swarm) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.swarm = swarm;
    this.mesh = null;
    this.cores = [];
    this.headCore = null;
    this.state = 'idle'; // idle, merge, fight, collapse, dead
    this.attack = 'idle';
    this.attackT = 0;
    this.cool = 0;
    this.yaw = 0;
    this.hp = 0;
    this.hpMax = BODY_CORE_HP * 4 + HEAD_CORE_HP;
    this.active = false;
    this.merging = false;
    this.mergeT = 0;
    this.mergeDur = 4.2;
    this.collapseT = 0;
    this.age = 0;
    this.summoned = 0;
    this.nextSummon = 0;
    this.attacksDone = 0;
    this.fireDir = new THREE.Vector3(0, 0, -1);
    this.slamPos = new THREE.Vector3();
    this.shockR = 0;
    this.shockActive = false;
    this.warnFan = null;
    this.fireBeam = null;
    this.onMergeDone = null;
    this.onWin = null;
    this.telegraph = '';
    this.origin = new THREE.Vector3(0, 0, 0);
  }

  get dead() { return this.state === 'dead' || this.state === 'collapse'; }
  get fighting() { return this.state === 'fight'; }
  coresAlive() { return this.cores.filter((c) => c.alive).length; }

  dispose() {
    this._clearVfx();
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh = null;
    }
    this.cores = [];
    this.headCore = null;
    this.active = false;
    this.merging = false;
    this.state = 'idle';
  }

  startMerge({ fast = false } = {}) {
    this.dispose();
    this.mergeDur = fast ? 2.2 : 4.4;
    this.mergeT = 0;
    this.merging = true;
    this.state = 'merge';
    this.active = false;
    this.age = 0;
    this.origin.set(0, 0, 0);
    const n = fast ? 5 : 8;
    if (this.swarm && this.swarm.spawnMerge) this.swarm.spawnMerge(n, this.origin.clone());
    sfx.merge();
  }

  _birth() {
    this.mesh = makeDragonMesh();
    this.mesh.position.copy(this.origin);
    this.mesh.position.y = 0;
    this.mesh.scale.setScalar(0.15);
    this.scene.add(this.mesh);
    const ud = this.mesh.userData;
    this.cores = ud.bodyCores.map((c) => new Core(c.id, c.mesh, BODY_CORE_HP, false, c));
    this.headCore = new Core('head', ud.mouthCore, HEAD_CORE_HP, true, ud.mouthRig || {});
    this.headCore.exposed = false;
    this.hpMax = BODY_CORE_HP * 4 + HEAD_CORE_HP;
    this.hp = this.hpMax;
    this.yaw = 0;
    this.cool = 1.6;
    this.attack = 'idle';
    this.attacksDone = 0;
    this.nextSummon = 8;
  }

  _beginFight() {
    this.merging = false;
    this.state = 'fight';
    this.active = true;
    this.cool = 1.4;
    this.attack = 'idle';
    if (this.mesh) {
      this.mesh.scale.setScalar(1);
      this.yaw = this.mesh.rotation.y;
    }
    this.hp = this._sumHp();
    if (this.onMergeDone) this.onMergeDone();
    sfx.roar();
    this.fx?.lightning();
  }

  update(dt, player) {
    if (this.state === 'idle') return;
    this.age += dt;

    if (this.state === 'merge') {
      this._updateMerge(dt, player);
      return;
    }
    if (this.state === 'collapse') {
      this._updateCollapse(dt);
      return;
    }
    if (this.state !== 'fight' || !this.mesh) return;

    for (const c of this.cores) c.sync();
    if (this.headCore) this.headCore.sync();

    this._animate(dt, player);
    this._facePlayer(dt, player);
    this._softPush(player);

    this.cool = Math.max(0, this.cool - dt);
    if (this.attack === 'idle' && this.cool <= 0) this._pickAttack(player);
    else this._runAttack(dt, player);

    this.nextSummon -= dt;
    if (this.nextSummon <= 0 && this.attack === 'idle') {
      this._startSummon();
    }

    this.hp = this._sumHp();
  }

  _updateMerge(dt, player) {
    this.mergeT += dt;
    const k = Math.min(1, this.mergeT / this.mergeDur);
    // After the bots have had a moment to run in, birth the dragon and scale it up
    if (!this.mesh && this.mergeT > this.mergeDur * 0.45) {
      this._birth();
      sfx.roar();
      this.fx?.lightning();
      if (this.fx && this.origin) this.fx.inkBurst(this.origin.clone().setY(1.2), 0x1ea0ff, 24);
    }
    if (this.mesh) {
      const t = Math.min(1, (this.mergeT - this.mergeDur * 0.45) / (this.mergeDur * 0.55));
      const e = 1 - Math.pow(1 - Math.max(0, t), 3);
      this.mesh.scale.setScalar(0.15 + 0.85 * e);
      this.mesh.rotation.y += dt * 1.4 * (1 - e);
      this._animateLegs(dt, 0.6);
    }
    // Scale + pull remaining merge bots toward the center
    if (this.swarm) {
      for (const b of this.swarm.bots) {
        if (!b.merge || !b.alive) continue;
        const pull = this.origin.clone().sub(b.pos);
        pull.y = 0;
        const d = pull.length();
        if (d > 0.2) {
          pull.multiplyScalar(1 / d);
          b.pos.addScaledVector(pull, dt * 6);
        }
        const s = 1 + k * 1.8;
        b.mesh.scale.setScalar(s);
        if (k > 0.72) {
          b.alive = false;
        }
      }
    }
    if (this.mergeT >= this.mergeDur) {
      if (this.swarm && this.swarm.clearMerge) this.swarm.clearMerge();
      if (!this.mesh) this._birth();
      this._beginFight();
    }
  }

  _updateCollapse(dt) {
    this.collapseT += dt;
    if (this.mesh) {
      const t = Math.min(1, this.collapseT / 2.4);
      this.mesh.rotation.z = t * 0.7;
      this.mesh.rotation.x = t * 0.35;
      this.mesh.position.y = -t * 1.1;
      this._animateLegs(dt, 0.2);
      const ud = this.mesh.userData;
      if (ud.neck) ud.neck.rotation.x = t * 0.8;
    }
    if (this.collapseT > 0.15 && this.collapseT < 0.2) {
      this.fx?.inkBurst(this.origin.clone().setY(1.4), 0xffffff, 28);
      this.fx?.explode(this.origin.clone().setY(1));
    }
    if (this.collapseT >= 2.5) {
      this.state = 'dead';
      this.active = false;
      if (this.onWin) this.onWin();
    }
  }

  _sumHp() {
    let h = 0;
    for (const c of this.cores) if (c.alive) h += Math.max(0, c.hp);
    if (this.headCore && this.headCore.alive) h += Math.max(0, this.headCore.hp);
    return h;
  }

  _facePlayer(dt, player) {
    const dx = player.pos.x - this.mesh.position.x;
    const dz = player.pos.z - this.mesh.position.z;
    const want = Math.atan2(dx, dz);
    const d = angDelta(this.yaw, want);
    this.yaw += Math.max(-1.2 * dt, Math.min(1.2 * dt, d));
    this.mesh.rotation.y = this.yaw;
    const ud = this.mesh.userData;
    if (ud.neck) {
      const headDown = this.headCore && this.headCore.exposed ? 0.55 : 0;
      ud.neck.rotation.x = -0.15 - headDown + Math.sin(this.age * 1.4) * 0.05;
    }
  }

  _animate(dt, player) {
    this._animateLegs(dt, this.attack === 'slam' ? 0.2 : 1);
    const ud = this.mesh.userData;
    if (ud.jaw) {
      const open = this.attack === 'fire' && this.attackT > 0 && this.telegraph === '' ? 0.45 : 0.12;
      ud.jaw.rotation.x = open + Math.sin(this.age * 2) * 0.04;
    }
    const pulseCore = (c, speed, base = 1) => {
      if (!c || !c.alive) return;
      const w = Math.sin(this.age * speed);
      if (c.group) c.group.scale.setScalar(base * (1 + w * 0.1));
      else c.mesh.scale.setScalar(base * (1 + w * 0.1));
      if (c.halo) {
        const hs = (c.haloScale || 2.4) * (1.05 + w * 0.22);
        c.halo.scale.setScalar(hs);
        c.halo.material.opacity = 0.75 + w * 0.2;
      }
      if (c.shell && c.shell.material) c.shell.material.opacity = 0.28 + w * 0.16;
    };
    for (const c of this.cores) pulseCore(c, 6);
    if (this.headCore) {
      const base = this.headCore.exposed ? 1.2 : 0.55;
      if (this.headCore.group) this.headCore.group.visible = true;
      pulseCore(this.headCore, 7.5, base);
    }
    if (ud.eyes) {
      for (const e of ud.eyes) {
        if (e.halo) {
          const w = Math.sin(this.age * 5);
          e.halo.scale.setScalar(0.8 + w * 0.15);
          e.halo.material.opacity = 0.8 + w * 0.15;
        }
      }
    }
  }

  _animateLegs(dt, vigor = 1) {
    if (!this.mesh) return;
    const legs = this.mesh.userData.legs || [];
    const gait = this.age * 3.2 * vigor;
    for (const L of legs) {
      const swing = Math.sin(gait + L.group * Math.PI) * 0.28 * vigor;
      L.root.rotation.y = L.restYaw;
      L.root.rotation.x = L.restX + swing;
      L.root.rotation.z = L.side * 0.15;
      // slam telegraph: lift two front legs
      if (this.attack === 'slam' && this.telegraph === 'slam' && (L.idx === 0)) {
        L.root.rotation.x = 0.2;
        L.root.rotation.y = L.restYaw;
        L.lower.rotation.x = 0.4;
      } else {
        L.lower.rotation.x = L.restLower + swing * 0.5;
      }
    }
  }

  _softPush(player) {
    const dx = player.pos.x - this.mesh.position.x;
    const dz = player.pos.z - this.mesh.position.z;
    const d = Math.hypot(dx, dz);
    const rad = 2.3;
    if (d < rad && d > 0.01) {
      const push = (rad - d) * 0.65;
      player.pos.x += (dx / d) * push;
      player.pos.z += (dz / d) * push;
    }
  }

  _pickAttack(player) {
    const dist = Math.hypot(player.pos.x - this.mesh.position.x, player.pos.z - this.mesh.position.z);
    const roll = Math.random();
    if (this.attacksDone === 0) this._startFire(player);
    else if (dist < 5 && roll < 0.55) this._startSlam(player);
    else if (roll < 0.5) this._startFire(player);
    else this._startSlam(player);
  }

  _startFire(player) {
    this.attack = 'fire';
    this.telegraph = 'fire';
    this.attackT = 1.25;
    this.fireDir.set(player.pos.x - this.mesh.position.x, 0, player.pos.z - this.mesh.position.z);
    if (this.fireDir.lengthSq() < 0.01) this.fireDir.set(0, 0, 1);
    else this.fireDir.normalize();
    this._buildWarnFan();
    sfx.warn();
  }

  _startSlam(player) {
    this.attack = 'slam';
    this.telegraph = 'slam';
    this.attackT = 0.95;
    this.slamPos.set(player.pos.x, 0.05, player.pos.z);
    const dx = this.slamPos.x - this.mesh.position.x;
    const dz = this.slamPos.z - this.mesh.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 9) {
      this.slamPos.x = this.mesh.position.x + dx / d * 9;
      this.slamPos.z = this.mesh.position.z + dz / d * 9;
    }
    this.fx?.warnDisc(this.slamPos.clone(), 2.4, 0xe10600, 0.95);
    sfx.warn();
  }

  _startSummon() {
    this.attack = 'summon';
    this.telegraph = 'summon';
    this.attackT = 0.7;
    this.nextSummon = 14 + Math.random() * 6;
  }

  _runAttack(dt, player) {
    this.attackT -= dt;
    if (this.attack === 'fire') this._runFire(dt, player);
    else if (this.attack === 'slam') this._runSlam(dt, player);
    else if (this.attack === 'summon') this._runSummon(dt, player);
  }

  _mouthPos() {
    const p = new THREE.Vector3();
    const ud = this.mesh && this.mesh.userData;
    if (ud && ud.mouthCore) ud.mouthCore.getWorldPosition(p);
    else if (this.mesh) p.set(this.mesh.position.x, 3.2, this.mesh.position.z);
    return p;
  }

  _buildWarnFan() {
    this._clearVfx();
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe10600, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide,
    });
    const origin = this.mesh.position;
    const reach = 14;
    const half = 0.55; // radians ~31 deg either side, ~62 deg fan
    for (let i = -4; i <= 4; i++) {
      const a = Math.atan2(this.fireDir.x, this.fireDir.z) + (i / 4) * half;
      const geo = new THREE.PlaneGeometry(0.55, reach);
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -a;
      m.position.set(
        origin.x + Math.sin(a) * (reach * 0.5 + 1.2),
        0.08,
        origin.z + Math.cos(a) * (reach * 0.5 + 1.2)
      );
      g.add(m);
    }
    this.scene.add(g);
    this.warnFan = g;
  }

  _buildFireBeam() {
    this._clearVfx();
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xe10600, transparent: true, opacity: 0.85, depthWrite: false });
    const hot = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false });
    const mouth = this._mouthPos();
    const reach = 15;
    for (let i = -3; i <= 3; i++) {
      const a = Math.atan2(this.fireDir.x, this.fireDir.z) + (i / 3) * 0.42;
      const dir = new THREE.Vector3(Math.sin(a), -0.08, Math.cos(a)).normalize();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, reach, 6, 1, true), i === 0 ? hot : mat);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      beam.position.copy(mouth).addScaledVector(dir, reach * 0.5);
      g.add(beam);
    }
    this.scene.add(g);
    this.fireBeam = g;
  }

  _clearVfx() {
    if (this.warnFan) { this.scene.remove(this.warnFan); this.warnFan = null; }
    if (this.fireBeam) { this.scene.remove(this.fireBeam); this.fireBeam = null; }
  }

  _inFireCone(player) {
    const origin = this.mesh.position;
    const to = _tmp.set(player.pos.x - origin.x, 0, player.pos.z - origin.z);
    const dist = to.length();
    if (dist < 1.6 || dist > 15.5) return dist < 1.6;
    to.multiplyScalar(1 / dist);
    const dot = to.dot(this.fireDir);
    return dot > 0.62; // ~51 deg half-angle, matches the fan
  }

  _isCovered(player) {
    const mouth = this._mouthPos();
    const chest = player.pos.clone();
    chest.y += 0.9;
    const delta = chest.sub(mouth);
    const dist = delta.length();
    if (dist < 0.4) return false;
    delta.multiplyScalar(1 / dist);
    const hit = this.world.raycast(mouth, delta, dist - 0.35, true);
    return !!(hit && hit.dist < dist - 0.4);
  }

  _isAirborne(player) {
    const gh = this.world.groundAt(player.pos.x, player.pos.z, player.pos.y + 0.4, 0.6);
    const ground = gh > -Infinity ? gh : 0;
    return player.airTime > 0.05 && player.pos.y > ground + 1.05;
  }

  _runFire(dt, player) {
    if (this.telegraph === 'fire') {
      if (this.warnFan) {
        const pulse = 0.3 + 0.3 * Math.abs(Math.sin(this.age * 10));
        this.warnFan.traverse((o) => { if (o.material) o.material.opacity = pulse; });
      }
      if (this.attackT <= 0) {
        this.telegraph = '';
        this.attackT = 0.75;
        this._buildFireBeam();
        sfx.fireBreath();
        this.fx?.fireBurst(this._mouthPos(), this.fireDir, 14);
      }
      return;
    }
    // active sweep
    if (this.fireBeam) {
      this.fireBeam.traverse((o) => {
        if (o.material) o.material.opacity = 0.45 + Math.random() * 0.5;
      });
    }
    if (this._inFireCone(player) && !this._isCovered(player) && !this._isAirborne(player)) {
      if (!this._fireTick || this._fireTick <= 0) {
        player.hurt(16, this._mouthPos());
        this.fx?.fireBurst(player.pos.clone().setY(player.pos.y + 0.8), this.fireDir, 4);
        this._fireTick = 0.16;
      }
    }
    this._fireTick = (this._fireTick || 0) - dt;
    if (this.attackT <= 0) {
      this._clearVfx();
      this.attack = 'idle';
      this.cool = 1.8;
      this.attacksDone++;
    }
  }

  _runSlam(dt, player) {
    if (this.telegraph === 'slam') {
      if (this.attackT <= 0) {
        this.telegraph = '';
        this.attackT = 0.85;
        this.shockR = 0.6;
        this.shockActive = true;
        this.fx?.shockRing(this.slamPos.clone(), 0xe10600, 12, 0.85, 0.6);
        sfx.slam();
        this.fx?.inkBurst(this.slamPos.clone(), 0xffffff, 12);
      }
      return;
    }
    if (this.shockActive) {
      this.shockR += 14 * dt;
      const d = Math.hypot(player.pos.x - this.slamPos.x, player.pos.z - this.slamPos.z);
      if (Math.abs(d - this.shockR) < 0.75 && !this._isAirborne(player) && !this._slamHit) {
        player.hurt(22, this.slamPos);
        this._slamHit = true;
      }
    }
    if (this.attackT <= 0) {
      this.shockActive = false;
      this._slamHit = false;
      this.attack = 'idle';
      this.cool = 1.5;
      this.attacksDone++;
    }
  }

  _runSummon(dt, player) {
    if (this.telegraph === 'summon' && this.attackT <= 0) {
      this.telegraph = '';
      const liveAdds = this.swarm ? this.swarm.bots.filter((b) => b.alive && b.summoned).length : 0;
      const n = Math.max(0, Math.min(3, 3 - liveAdds));
      if (n && this.swarm && this.swarm.spawnAdds) {
        const spots = [];
        for (let i = 0; i < n; i++) {
          const a = this.yaw + (i - 1) * 0.8;
          spots.push(new THREE.Vector3(
            this.mesh.position.x + Math.sin(a) * 3.2,
            0.3,
            this.mesh.position.z + Math.cos(a) * 3.2
          ));
        }
        this.swarm.spawnAdds(spots, { scale: 0.8, hp: 18 });
        sfx.merge();
        this.fx?.inkBurst(this.mesh.position.clone().setY(1.2), 0x1ea0ff, 10);
      }
      this.attack = 'idle';
      this.cool = 1.4;
      this.attacksDone++;
    }
  }

  _hurtCore(core, dmg) {
    if (!core || !core.alive || !core.exposed) return false;
    core.hp -= dmg;
    core.mesh.scale.setScalar(1.25);
    if (core.hp <= 0) {
      core.hp = 0;
      core.alive = false;
      core.mesh.material = this.mesh.userData.coreDim;
      core.mesh.scale.setScalar(0.45);
      if (core.halo) core.halo.visible = false;
      if (core.shell) core.shell.visible = false;
      if (core.hot) core.hot.visible = false;
      sfx.coreBreak();
      this.fx?.inkBurst(core.pos.clone(), 0x1ea0ff, 16);
      this.fx?.sparks(core.pos.clone(), 0x1ea0ff, 8);
      // health coin off to the side
      if (this.world.dropPickup) {
        const ang = Math.random() * Math.PI * 2;
        const p = new THREE.Vector3(
          Math.cos(ang) * 7.2,
          0.4,
          Math.sin(ang) * 7.2
        );
        this.world.dropPickup('bork', p, 12);
      }
      if (!core.isHead && this.coresAlive() === 0) this._exposeHead();
      if (core.isHead) this._beginCollapse();
    }
    return true;
  }

  _exposeHead() {
    this.headCore.exposed = true;
    this.headCore.mesh.visible = true;
    if (this.headCore.group) this.headCore.group.visible = true;
    if (this.headCore.halo) this.headCore.halo.visible = true;
    if (this.headCore.shell) this.headCore.shell.visible = true;
    if (this.headCore.group) this.headCore.group.scale.setScalar(1.25);
    sfx.roar();
    this.fx?.lightning();
    const el = document.getElementById('obj');
    if (el) el.textContent = 'HEAD CORE EXPOSED';
  }

  _beginCollapse() {
    this.state = 'collapse';
    this.active = false;
    this.collapseT = 0;
    this._clearVfx();
    sfx.boom();
    sfx.roar();
    if (this.swarm && this.swarm.clearAlive) this.swarm.clearAlive();
  }

  // Weapon hooks — same shape as Swarm so existing player code can hit cores.
  hits(origin, dir, range, radius) {
    const out = [];
    if (!this.active) return out;
    for (const c of this._allHittable()) {
      const to = c.pos.clone().sub(origin);
      const proj = to.dot(dir);
      if (proj < 0 || proj > range) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      if (closest.distanceTo(c.pos) < radius + c.radius) out.push(this._proxy(c));
    }
    return out;
  }

  boltHit(origin, dir, range) {
    if (!this.active) return null;
    let best = range, core = null, point = null;
    for (const c of this._allHittable()) {
      const to = c.pos.clone().sub(origin);
      const proj = to.dot(dir);
      if (proj < 0 || proj > range) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      if (closest.distanceTo(c.pos) < c.radius + 0.28 && proj < best) {
        best = proj; core = c; point = closest;
      }
    }
    return core ? { dist: best, bot: this._proxy(core), point } : null;
  }

  blast(origin, radius, dmg, knock) {
    if (!this.active) return;
    for (const c of this._allHittable()) {
      const d = c.pos.distanceTo(origin);
      if (d > radius + c.radius) continue;
      const falloff = Math.max(0.08, 1 - d / (radius + c.radius));
      this._hurtCore(c, dmg * falloff);
    }
  }

  _allHittable() {
    const list = this.cores.filter((c) => c.alive && c.exposed);
    if (this.headCore && this.headCore.alive && this.headCore.exposed) list.push(this.headCore);
    return list;
  }

  _proxy(core) {
    const self = this;
    return {
      hurt(dmg) { self._hurtCore(core, dmg); },
      position: core.pos,
      pos: core.pos,
      radius: core.radius,
      id: core.id,
      hp: core.hp,
    };
  }

  snapshot() {
    const xyz = (c) => {
      if (!c) return null;
      c.sync && c.sync();
      return { id: c.id, hp: Math.round(c.hp), alive: c.alive, exposed: !!c.exposed,
        x: +c.pos.x.toFixed(2), y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2) };
    };
    return {
      state: this.state,
      attack: this.attack,
      telegraph: this.telegraph,
      hp: Math.round(this.hp),
      hpMax: this.hpMax,
      cores: this.cores.map(xyz),
      head: this.headCore ? xyz(this.headCore) : null,
      merging: this.merging,
      active: this.active,
      pos: this.mesh ? [+this.mesh.position.x.toFixed(2), +this.mesh.position.y.toFixed(2), +this.mesh.position.z.toFixed(2)] : null,
    };
  }
}
