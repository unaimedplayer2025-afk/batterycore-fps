// Spider bots: low-slung body, 8 jointed legs, skittering tetrapod gait.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline } from './comic.js';
import { sfx } from './audio.js';

const STAND_H = 0.22; // body-center height above the floor (low-slung)
const _tmpV = new THREE.Vector3();

function angDelta(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function makeBotMesh(scale = 1) {
  const g = new THREE.Group();
  const s = scale;
  const bodyMat = makeToonMaterial({ color: 0x4a4a4a });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 10, 8), bodyMat);
  body.scale.set(1.08, 0.58, 1.06);
  g.add(body);
  addHullOutline(body, 0.045 * s);

  const ab = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 8, 6), bodyMat);
  ab.position.set(0, -0.03 * s, -0.30 * s);
  ab.scale.set(0.88, 0.55, 1.08);
  g.add(ab);
  addHullOutline(ab, 0.03 * s);

  const eyeMat = makeToonMaterial({ color: 0x200000, emissive: 0xe10600, emissiveIntensity: 1.5 });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 8, 6), eyeMat);
  eye.position.set(0, 0.04 * s, 0.24 * s);
  g.add(eye);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 6, 4),
    makeToonMaterial({ color: 0x000000, emissive: 0xff2a20, emissiveIntensity: 2 }));
  pupil.position.set(0, 0.04 * s, 0.34 * s);
  g.add(pupil);

  // 8 legs, 2 segments each. +Z of the root points radially out from the body.
  const legs = [];
  const legMat = makeToonMaterial({ color: 0x111111 });
  const spreads = [0.42, 0.82, 1.22, 1.62];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? 1 : -1;
    const idx = i % 4;
    const yaw = side * spreads[idx];
    const root = new THREE.Group();
    root.position.set(Math.sin(yaw) * 0.24 * s, -0.04 * s, Math.cos(yaw) * 0.17 * s);
    const femurLen = 0.32 * s;
    const tibiaLen = 0.34 * s;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.038 * s, 0.038 * s, femurLen), legMat);
    upper.position.z = femurLen * 0.5;
    addHullOutline(upper, 0.01 * s);
    const lowerG = new THREE.Group();
    lowerG.position.z = femurLen;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.03 * s, 0.03 * s, tibiaLen), legMat);
    lower.position.z = tibiaLen * 0.5;
    addHullOutline(lower, 0.008 * s);
    lowerG.add(lower);
    root.add(upper, lowerG);
    g.add(root);
    // Alternating tetrapod: L1,L3,R2,R4 vs R1,R3,L2,L4
    const group = (idx + (side < 0 ? 1 : 0)) % 2;
    legs.push({
      root, lower: lowerG, side, idx, group,
      restYaw: yaw,
      restX: 0.72 + idx * 0.04,
      restZ: side * 0.42,
      restLower: 1.05,
    });
  }
  g.userData.legs = legs;
  g.userData.scale = scale;
  g.userData.eye = eye;
  g.userData.body = body;
  return g;
}

export class Bot {
  constructor(pos, scale, scene, opts = {}) {
    this.armored = !!opts.armored;
    this.easy = !!opts.easy;
    if (this.armored) scale = Math.max(scale, 1.55);
    this.mesh = makeBotMesh(scale);
    if (this.armored) {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.55 * scale, 0.22 * scale, 0.5 * scale),
        makeToonMaterial({ color: 0xc8c8d0 })
      );
      plate.position.set(0, 0.08 * scale, -0.05 * scale);
      addHullOutline(plate, 0.05 * scale);
      this.mesh.add(plate);
    }
    this.mesh.position.copy(pos);
    this.mesh.position.y = (pos.y > 0.2 ? pos.y : 0) + STAND_H * scale;
    scene.add(this.mesh);
    this.scene = scene;
    this.scale = scale;
    this.pos = this.mesh.position;
    this.vel = new THREE.Vector3();
    this.hp = this.armored ? 90 : (this.easy ? 20 : (scale > 1.15 ? 48 : 32));
    this.maxHp = this.hp;
    this.alive = true;
    this.aliveTime = 0;
    this.state = Math.random() < 0.5 ? 'stop' : 'burst';
    this.stateT = 0.15 + Math.random() * 0.35;
    this.angle = Math.random() * Math.PI * 2;
    const base = this.easy ? 2.6 : 3.6;
    this.speed = (base + Math.random() * 1.0) * (this.armored ? 0.7 : (scale > 1.15 ? 0.85 : 1));
    this.radius = 0.38 * scale;
    this.leapDir = new THREE.Vector3();
    this.burstDir = new THREE.Vector3(Math.sin(this.angle), 0, Math.cos(this.angle));
    this.faceYaw = Math.atan2(this.burstDir.x, this.burstDir.z);
    this.mesh.rotation.y = this.faceYaw;
    this.gaitPhase = Math.random() * Math.PI * 2;
    this.flash = 0;
    this.id = Math.random().toString(36).slice(2, 8);
    this.stuckT = 0;
    this.airTime = 0;
    this._last = pos.clone();
    this._to = new THREE.Vector3();
  }

  get position() { return this.pos; }

  hurt(dmg, dir, knock) {
    if (!this.alive) return;
    this.hp -= dmg;
    this.flash = 0.12;
    if (dir && knock) {
      this.vel.addScaledVector(dir, knock);
      this.vel.y += 1.2;
    }
    if (this.hp <= 0) this.alive = false;
  }

  _face(yaw, rate, dt) {
    const d = angDelta(this.faceYaw, yaw);
    const max = rate * dt;
    this.faceYaw += Math.max(-max, Math.min(max, d));
    this.mesh.rotation.y = this.faceYaw;
    return Math.abs(d);
  }

  _startBurst(dirX, dirZ, dur) {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.burstDir.set(dirX / len, 0, dirZ / len);
    this.state = 'burst';
    this.stateT = dur;
  }

  _animateLegs(dt, airborne, stand, crouched, leaping) {
    const spd = Math.hypot(this.vel.x, this.vel.z);
    const walk = Math.min(1, spd / (this.armored ? 1.6 : 2.2));
    const heavy = this.armored;
    if (!airborne && !crouched && !leaping && walk > 0.08) {
      this.gaitPhase += dt * (heavy ? 9 : 15) * Math.max(0.45, walk);
    }
    const legs = this.mesh.userData.legs || [];
    let bob = 0, pitch = 0, roll = 0;
    if (leaping) {
      pitch = -0.28;
    } else if (crouched) {
      pitch = 0.22;
      bob = -0.1 * this.scale;
    } else if (!airborne) {
      // two plants per cycle → bob at 2× gait
      const w = walk;
      bob = Math.sin(this.gaitPhase * 2) * (heavy ? 0.03 : 0.022) * Math.max(w, 0.15) * this.scale;
      pitch = Math.sin(this.gaitPhase * 2) * 0.05 * w;
      roll = Math.sin(this.gaitPhase) * 0.07 * w;
    }
    if (!airborne || crouched || leaping) this.mesh.position.y = stand + bob;
    this.mesh.rotation.x = pitch;
    this.mesh.rotation.z = roll;

    for (const L of legs) {
      let stride, lift;
      if (leaping || airborne) {
        stride = leaping ? 0.55 : 0.2;
        lift = leaping ? 0.75 : 0.45;
      } else if (crouched) {
        stride = -0.2;
        lift = -0.15;
      } else if (walk < 0.08) {
        stride = 0;
        lift = 0;
      } else {
        const ph = this.gaitPhase + L.group * Math.PI;
        lift = Math.max(0, Math.sin(ph)) * walk;
        stride = -Math.cos(ph) * walk;
      }
      L.root.rotation.y = L.restYaw + stride * 0.32;
      L.root.rotation.x = L.restX + stride * 0.38 - lift * 0.2;
      L.root.rotation.z = L.restZ - L.side * lift * 0.22;
      L.lower.rotation.x = L.restLower - lift * 0.75 + (crouched ? 0.4 : 0);
    }
  }

  update(dt, player, world, fx) {
    if (!this.alive) return;
    this.aliveTime += dt;
    this.stateT -= dt;
    this.flash = Math.max(0, this.flash - dt);
    if (this.mesh.userData.eye) {
      const e = this.mesh.userData.eye.material;
      if (e.uniforms && e.uniforms.uEmissive) {
        const k = this.state === 'telegraph' ? 2.4 : 1.5 + (this.flash > 0 ? 1.2 : 0);
        e.uniforms.uEmissive.value.setRGB(0.88 * k, 0.025 * k, 0);
      }
    }

    const p = player.pos;
    const to = this._to;
    to.set(p.x - this.pos.x, 0, p.z - this.pos.z);
    const dist = to.length();
    if (dist > 0.001) to.multiplyScalar(1 / dist);
    const facePlayer = Math.atan2(to.x, to.z);
    const heavy = this.armored;

    // gravity / integrate
    this.vel.y -= 22 * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    const gh = world.groundAt(this.pos.x, this.pos.z, this.pos.y, 0.6);
    const hasGround = gh > -Infinity;
    const stand = (hasGround ? gh : this.pos.y) + (hasGround ? STAND_H * this.scale : 0);
    const airborne = !hasGround || this.pos.y > stand + 0.08;
    if (hasGround && !airborne && this.vel.y <= 0) {
      this.pos.y = stand;
      this.vel.y = 0;
    }
    if (hasGround && !airborne) this.airTime = 0;
    else this.airTime = (this.airTime || 0) + dt;
    if (world.isVoid?.(this.pos, this.airTime) || this.pos.y < (world.fallY ?? -20) + 2) {
      this.alive = false;
      return;
    }
    const moved = Math.hypot(this.pos.x - this._last.x, this.pos.z - this._last.z);
    if (moved < 0.15 * dt * 10) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 0.5);
    this._last.copy(this.pos);

    let crouched = false;
    let leaping = this.state === 'leap';

    if (this.state === 'leap') {
      if (!airborne && this.stateT < 0.7) {
        this.state = 'recover';
        this.stateT = 0.45;
        leaping = false;
      }
      if (dist < 1.15 + this.radius && Math.abs((player.pos.y + 0.8) - this.pos.y) < 1.3) {
        if (!player.dead) player.hurt(14, this.pos);
        this.state = 'recover';
        this.stateT = 0.5;
        leaping = false;
      }
      this.vel.x *= Math.exp(-0.6 * dt);
      this.vel.z *= Math.exp(-0.6 * dt);
    } else if (this.state === 'telegraph') {
      crouched = true;
      this.vel.x *= Math.exp(-12 * dt);
      this.vel.z *= Math.exp(-12 * dt);
      this._face(facePlayer, heavy ? 8 : 14, dt);
      if (this.stateT <= 0) {
        const aim = _tmpV.copy(to);
        if (player.vel) {
          aim.x += player.vel.x * 0.06;
          aim.z += player.vel.z * 0.06;
          if (aim.lengthSq() > 0) aim.normalize();
        }
        const high = player.pos.y > this.pos.y + 1.5;
        const push = heavy ? 0.82 : 1;
        this.vel.x = aim.x * (high ? 7 : 9) * push;
        this.vel.z = aim.z * (high ? 7 : 9) * push;
        this.vel.y = (high ? 10 : 7) * (heavy ? 0.9 : 1);
        this.state = 'leap';
        this.stateT = 1.0;
        leaping = true;
        crouched = false;
      }
    } else if (this.state === 'recover') {
      this.vel.x *= Math.exp(-8 * dt);
      this.vel.z *= Math.exp(-8 * dt);
      this._face(facePlayer, 8, dt);
      if (this.stateT <= 0) {
        this.state = 'stop';
        this.stateT = 0.12 + Math.random() * 0.2;
      }
    } else if (this.state === 'turn') {
      this.vel.x *= Math.exp(-14 * dt);
      this.vel.z *= Math.exp(-14 * dt);
      const left = this._face(this._turnYaw, heavy ? 9 : 18, dt);
      if (left < 0.12 || this.stateT <= 0) {
        this._startBurst(Math.sin(this.faceYaw), Math.cos(this.faceYaw),
          (heavy ? 0.28 : 0.18) + Math.random() * (heavy ? 0.25 : 0.22));
      }
    } else if (this.state === 'burst' || this.state === 'strafe') {
      const cap = this.speed * (this.state === 'strafe' ? 1.35 : (heavy ? 1.4 : 1.9));
      const acc = cap * (heavy ? 8 : 14);
      this.vel.x += this.burstDir.x * acc * dt;
      this.vel.z += this.burstDir.z * acc * dt;
      this.vel.x *= Math.exp(-3 * dt);
      this.vel.z *= Math.exp(-3 * dt);
      const spd = Math.hypot(this.vel.x, this.vel.z);
      if (spd > cap) { this.vel.x *= cap / spd; this.vel.z *= cap / spd; }
      if (this.state === 'strafe') this._face(facePlayer, heavy ? 7 : 12, dt);
      else this._face(Math.atan2(this.burstDir.x, this.burstDir.z), heavy ? 8 : 16, dt);
      // Cheap edge check: don't skitter off a platform. (No wall-climbing.)
      const look = 1.15;
      const ax = this.pos.x + this.burstDir.x * look;
      const az = this.pos.z + this.burstDir.z * look;
      const ahead = world.groundAt(ax, az, this.pos.y + 0.6, 0.9);
      const drop = !hasGround || ahead === -Infinity || ahead < stand - 0.85;
      if (drop) {
        this.vel.x *= 0.15;
        this.vel.z *= 0.15;
        this.pos.x -= this.burstDir.x * 0.12;
        this.pos.z -= this.burstDir.z * 0.12;
        this._turnYaw = this.faceYaw + (Math.random() < 0.5 ? 1.2 : -1.2);
        this.state = 'turn';
        this.stateT = 0.14 + Math.random() * 0.12;
      } else if (this.stateT <= 0 || this.stuckT > 0.6) {
        this.state = 'stop';
        this.stateT = (heavy ? 0.22 : 0.12) + Math.random() * (heavy ? 0.32 : 0.22);
      }
    } else {
      // stop — abrupt plant, then pick the next skitter
      this.vel.x *= Math.exp(-14 * dt);
      this.vel.z *= Math.exp(-14 * dt);
      this._face(facePlayer, heavy ? 6 : 10, dt);
      if (this.stateT <= 0) {
        const canPounce = dist < 3.4 && !(this.easy && this.aliveTime < 7);
        const roll = Math.random();
        if (canPounce && roll < 0.55) {
          this.state = 'telegraph';
          this.stateT = (heavy ? 0.42 : 0.28) + Math.random() * 0.12;
        } else if (dist > 10 || roll < 0.45) {
          // dash at the player, with a little sideslip
          const slip = (Math.random() - 0.5) * 0.7;
          this._startBurst(to.x + to.z * slip, to.z - to.x * slip,
            (heavy ? 0.28 : 0.16) + Math.random() * (heavy ? 0.28 : 0.24));
        } else if (roll < 0.72) {
          const side = Math.random() < 0.5 ? 1 : -1;
          this.burstDir.set(to.z * side, 0, -to.x * side);
          this.state = 'strafe';
          this.stateT = (heavy ? 0.28 : 0.16) + Math.random() * 0.18;
        } else if (roll < 0.9) {
          const off = (Math.random() - 0.5) * 1.6;
          this._turnYaw = facePlayer + off;
          this.state = 'turn';
          this.stateT = 0.12 + Math.random() * 0.14;
        } else {
          this.state = 'stop';
          this.stateT = 0.1 + Math.random() * 0.15;
        }
      }
    }

    this._animateLegs(dt, airborne, stand, crouched, leaping);

    // wall slide (cheap). No wall-climbing — not reliable with this collision.
    if (world._hitsWall(this.pos.x, this.pos.y - 0.2, this.pos.z, this.radius, 0.5)) {
      this.pos.x -= this.vel.x * dt * 2;
      this.pos.z -= this.vel.z * dt * 2;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
  }
}

const WAVE_TABLE = {
  courtyard: [
    { n: 4, big: 0, armored: 0, easy: true },
    { n: 6, big: 0, armored: 0 },
    { n: 8, big: 1, armored: 0 },
  ],
  cave: [
    { n: 5, big: 0, armored: 0 },
    { n: 6, big: 0, armored: 1 },
    { n: 7, big: 1, armored: 2 },
  ],
};

export class Swarm {
  constructor(scene, world, fx) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.bots = [];
    this.wave = 0;
    this.wavesMax = 3;
    this.arena = 'courtyard';
    this.meter = 0;
    this.between = 1.2;
    this.warned = false;
    this.kills = 0;
    this.spawned = 0;
    this.remain = 0;
    this.quota = 0;
    this.cleared = false;
    this.fast = false;
    this.onClear = null;
  }

  reset(arena = 'courtyard') {
    for (const b of this.bots) b.dispose();
    this.bots.length = 0;
    this.arena = arena;
    this.wave = 0;
    this.wavesMax = (WAVE_TABLE[arena] || WAVE_TABLE.courtyard).length;
    this.meter = 0;
    this.between = 0.8;
    this.warned = false;
    this.kills = 0;
    this.spawned = 0;
    this.remain = 0;
    this.quota = 0;
    this.cleared = false;
  }

  spawnWave() {
    const table = WAVE_TABLE[this.arena] || WAVE_TABLE.courtyard;
    if (this.wave >= table.length) {
      this.cleared = true;
      this.between = 999;
      return false;
    }
    this.wave++;
    const def = table[this.wave - 1];
    let n = this.fast ? 1 : def.n;
    let armoredN = this.fast ? (def.armored ? 1 : 0) : def.armored;
    let bigN = this.fast ? 0 : def.big;
    const spots = this._spawnSpots();
    this.quota = n;
    this.remain = n;
    for (let i = 0; i < n; i++) {
      const s = spots[i % spots.length].clone();
      s.x += (Math.random() - 0.5) * 1.6;
      s.z += (Math.random() - 0.5) * 1.6;
      const armored = i < armoredN;
      const big = !armored && i < armoredN + bigN;
      const bot = new Bot(s, big ? 1.35 : 1, this.scene, { armored, easy: !!def.easy });
      // drop onto the platform they spawned on
      const probeY = (s.y > 0.5 ? s.y : 0) + 1.0;
      const gh = this.world.groundAt(s.x, s.z, probeY, 2.5);
      if (gh > -Infinity) bot.pos.y = gh + STAND_H * bot.scale;
      else bot.pos.y = (s.y > 0.2 ? s.y : 0) + STAND_H * bot.scale;
      this.bots.push(bot);
      this.spawned++;
    }
    this.between = -1;
    this.cleared = false;
    return true;
  }

  remaining() { return this.bots.filter((b) => b.alive).length; }

  _spawnSpots() {
    if (this.arena === 'cave') {
      const spots = this.world.safeSpots && this.world.safeSpots.length
        ? this.world.safeSpots.map((s) => s.clone())
        : [new THREE.Vector3(0, 2.2, 3)];
      return spots;
    }
    const e = 16.2;
    return [
      new THREE.Vector3(e, 0, 0),
      new THREE.Vector3(-e, 0, 0),
      new THREE.Vector3(0, 0, e),
      new THREE.Vector3(0, 0, -e),
      new THREE.Vector3(e, 0, e * 0.7),
      new THREE.Vector3(-e, 0, -e * 0.7),
      new THREE.Vector3(e, 0, -e * 0.6),
      new THREE.Vector3(-e, 0, e * 0.6),
    ];
  }

  // Soft-lock: teleport a straggler near the player, or finish it off if it stays stuck.
  _unstuck(b, player) {
    const dist = Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z);
    const far = dist > 18 || b.pos.y < (this.world.fallY ?? -20) + 3;
    if ((b.aliveTime > 22 && (far || b.stuckT > 6)) || (b.stuckT > 10 && b.aliveTime > 12)) {
      const ang = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 2;
      const tx = player.pos.x + Math.cos(ang) * r;
      const tz = player.pos.z + Math.sin(ang) * r;
      const gh = this.world.groundAt(tx, tz, player.pos.y + 2, 2.5);
      b.pos.set(tx, (gh > -Infinity ? gh : player.pos.y) + STAND_H * b.scale, tz);
      b.vel.set(0, 0, 0);
      b.stuckT = 0;
      b.aliveTime = 8;
    }
    if (b.aliveTime > 42 && this.remaining() <= 2) {
      b.alive = false;
    }
  }

  clearAlive() {
    for (const b of this.bots) b.alive = false;
  }

  update(dt, player) {
    const warn = document.getElementById('warn');
    const live = [];
    const finish = (b) => {
      this.fx.botDeath(b.pos.clone());
      b.dispose();
      this.kills++;
      this.meter = Math.max(0, this.meter - 8);
    };
    for (const b of this.bots) {
      if (!b.alive) { finish(b); continue; }
      b.update(dt, player, this.world, this.fx);
      if (b.alive) this._unstuck(b, player);
      if (!b.alive) { finish(b); continue; }
      if (b.aliveTime > 6) this.meter += 3.2 * dt;
      live.push(b);
    }
    this.bots = live;
    this.remain = live.length;
    this.meter = Math.max(0, Math.min(100, this.meter));

    if (this.meter >= 70) {
      if (warn) warn.classList.add('on');
      if (!this.warned) { sfx.warn(); this.warned = true; }
    } else {
      if (warn) warn.classList.remove('on');
      if (this.meter < 55) this.warned = false;
    }

    if (this.bots.length === 0 && !this.cleared) {
      if (this.between < 0) this.between = 1.5;
      this.between -= dt;
      if (this.between <= 0) {
        const table = WAVE_TABLE[this.arena] || WAVE_TABLE.courtyard;
        if (this.wave >= table.length) {
          this.cleared = true;
          if (this.onClear) this.onClear(this.arena, this.wave);
        } else {
          this.spawnWave();
        }
      }
    }
  }

  // hitscan / sphere against bots
  hits(origin, dir, range, radius) {
    const out = [];
    for (const b of this.bots) {
      if (!b.alive) continue;
      const to = b.pos.clone().sub(origin);
      const proj = to.dot(dir);
      if (proj < 0 || proj > range) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      if (closest.distanceTo(b.pos) < radius + b.radius) out.push(b);
    }
    return out;
  }

  blast(origin, radius, dmg, knock) {
    for (const b of this.bots) {
      if (!b.alive) continue;
      const d = b.pos.distanceTo(origin);
      if (d > radius + b.radius) continue;
      const falloff = Math.max(0.08, 1 - d / (radius + b.radius));
      const dir = b.pos.clone().sub(origin);
      if (dir.lengthSq() < 0.0001) dir.set(0, 1, 0);
      else dir.normalize();
      dir.y = Math.max(dir.y, 0.45);
      dir.normalize();
      b.hurt(dmg * falloff, dir, knock * falloff);
    }
  }

  boltHit(origin, dir, range) {
    let best = range, bot = null, point = null;
    for (const b of this.bots) {
      if (!b.alive) continue;
      const to = b.pos.clone().sub(origin);
      const proj = to.dot(dir);
      if (proj < 0 || proj > range) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      if (closest.distanceTo(b.pos) < b.radius + 0.12 && proj < best) {
        best = proj; bot = b; point = closest;
      }
    }
    return bot ? { dist: best, bot, point } : null;
  }

  snapshot() {
    return this.bots.filter((b) => b.alive).map((b) => ({
      id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, hp: b.hp, state: b.state,
    }));
  }
}
