// Spider bots: low-slung body, 8 jointed legs, skittering tetrapod gait.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline } from './comic.js?v=inkbat';
import { sfx } from './audio.js?v=inkbat';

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
  // Gunmetal / black chrome body — concept sheet: glossy dark, rivets, red eyes, blue core.
  const bodyMat = makeToonMaterial({ color: 0x1a1a1e, shade: 0.7 });
  const limbMat = makeToonMaterial({ color: 0x101014, shade: 0.65 });
  const jointMat = makeToonMaterial({ color: 0x2a2a30, shade: 0.7 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 12, 10), bodyMat);
  body.scale.set(1.12, 0.62, 1.1);
  g.add(body);
  addHullOutline(body, 0.045 * s);

  const ab = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 8, 6), bodyMat);
  ab.position.set(0, -0.03 * s, -0.32 * s);
  ab.scale.set(0.9, 0.55, 1.1);
  g.add(ab);
  addHullOutline(ab, 0.03 * s);

  // Thin collar / seam rings so the body reads as plated metal
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.26 * s, 0.012 * s, 6, 16),
    jointMat
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04 * s;
  ring.scale.set(1.05, 0.7, 1);
  g.add(ring);

  const eyeMat = makeToonMaterial({ color: 0x200000, emissive: 0xe10600, emissiveIntensity: 1.7 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0xff2a20 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07 * s, 8, 6), eyeMat);
    eye.position.set(sx * 0.1 * s, 0.06 * s, 0.26 * s);
    g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028 * s, 6, 4), pupilMat);
    pupil.position.set(sx * 0.1 * s, 0.06 * s, 0.325 * s);
    g.add(pupil);
  }

  // Glowing blue core: mouth cell on the front, larger dorsal cell on the back
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x1ea0ff });
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.07 * s, 8, 6), coreMat);
  mouth.position.set(0, -0.02 * s, 0.30 * s);
  g.add(mouth);
  const dorsal = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 8, 6), coreMat);
  dorsal.position.set(0, 0.12 * s, -0.16 * s);
  g.add(dorsal);
  const rear = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 8, 6), coreMat);
  rear.position.set(0, 0.0, -0.48 * s);
  g.add(rear);

  // 8 legs, 3 segments each (femur, tibia, pointed tarsus).
  // Gait still drives root + lower (tibia group); the tip rides along.
  const legs = [];
  const spreads = [0.42, 0.82, 1.22, 1.62];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? 1 : -1;
    const idx = i % 4;
    const yaw = side * spreads[idx];
    const root = new THREE.Group();
    root.position.set(Math.sin(yaw) * 0.24 * s, -0.04 * s, Math.cos(yaw) * 0.17 * s);
    const femurLen = 0.28 * s;
    const tibiaLen = 0.26 * s;
    const tarsusLen = 0.16 * s;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.026 * s, 0.02 * s, femurLen, 6), limbMat);
    upper.rotation.x = Math.PI / 2;
    upper.position.z = femurLen * 0.5;
    addHullOutline(upper, 0.01 * s);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 6, 5), jointMat);
    joint.position.z = femurLen;
    const lowerG = new THREE.Group();
    lowerG.position.z = femurLen;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.014 * s, tibiaLen, 6), limbMat);
    lower.rotation.x = Math.PI / 2;
    lower.position.z = tibiaLen * 0.5;
    addHullOutline(lower, 0.008 * s);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014 * s, tarsusLen, 5), limbMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = tibiaLen + tarsusLen * 0.45;
    addHullOutline(tip, 0.006 * s);
    lowerG.add(lower, tip);
    root.add(upper, joint, lowerG);
    g.add(root);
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
  g.userData.body = body;
  return g;
}

export class Bot {
  constructor(pos, scale, scene, opts = {}) {
    this.armored = !!opts.armored;
    this.easy = !!opts.easy;
    this.merge = !!opts.merge;
    this.mergeTarget = opts.mergeTarget || null;
    this.summoned = !!opts.summoned;
    if (this.armored) scale = Math.max(scale, 1.55);
    this.mesh = makeBotMesh(scale);
    if (this.armored) {
      const plateMat = makeToonMaterial({ color: 0x3a3a42, shade: 0.55 });
      const rimMat = makeToonMaterial({ color: 0x5a5a64, shade: 0.55 });
      const carapace = new THREE.Mesh(
        new THREE.BoxGeometry(0.58 * scale, 0.16 * scale, 0.52 * scale),
        plateMat
      );
      carapace.position.set(0, 0.12 * scale, -0.04 * scale);
      addHullOutline(carapace, 0.04 * scale);
      this.mesh.add(carapace);
      for (const sx of [-1, 1]) {
        const side = new THREE.Mesh(
          new THREE.BoxGeometry(0.1 * scale, 0.2 * scale, 0.42 * scale),
          plateMat
        );
        side.position.set(sx * 0.3 * scale, 0.02 * scale, -0.02 * scale);
        addHullOutline(side, 0.03 * scale);
        this.mesh.add(side);
      }
      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.36 * scale, 0.08 * scale, 0.12 * scale),
        rimMat
      );
      visor.position.set(0, 0.1 * scale, 0.22 * scale);
      addHullOutline(visor, 0.02 * scale);
      this.mesh.add(visor);
    }
    this.mesh.position.copy(pos);
    this.mesh.position.y = (pos.y > 0.2 ? pos.y : 0) + STAND_H * scale;
    scene.add(this.mesh);
    this.scene = scene;
    this.scale = scale;
    this.pos = this.mesh.position;
    this.vel = new THREE.Vector3();
    this.hp = opts.hp != null ? opts.hp : (this.armored ? 90 : (this.easy ? 20 : (scale > 1.15 ? 48 : 32)));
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
    if (!this.alive || this.merge) return;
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
    if (!this.merge && (world.isVoid?.(this.pos, this.airTime) || this.pos.y < (world.fallY ?? -20) + 2)) {
      this.alive = false;
      return;
    }
    const moved = Math.hypot(this.pos.x - this._last.x, this.pos.z - this._last.z);
    if (moved < 0.15 * dt * 10) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 0.5);
    this._last.copy(this.pos);

    if (this.merge) {
      const t = this.mergeTarget || new THREE.Vector3(0, 0, 0);
      const dx = t.x - this.pos.x, dz = t.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      this._face(yaw, 8, dt);
      this.mesh.rotation.y = this.faceYaw;
      if (dist > 1.1) {
        this.vel.x = (dx / dist) * this.speed;
        this.vel.z = (dz / dist) * this.speed;
        this.state = 'burst';
      } else {
        this.vel.x = this.vel.z = 0;
        this.mergeArrived = true;
        this.state = 'stop';
      }
      this._animateLegs(dt, airborne, stand, false, false);
      return;
    }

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
  harbor: [
    { n: 6, big: 0, armored: 1 },
    { n: 7, big: 1, armored: 2 },
    { n: 8, big: 1, armored: 3 },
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
    if (this.arena === 'cave' || this.arena === 'harbor') {
      const spots = this.world.safeSpots && this.world.safeSpots.length
        ? this.world.safeSpots.map((s) => s.clone())
        : [new THREE.Vector3(0, 0.2, 8)];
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
    if (b.merge) return;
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
    // Short vertical capsule around the low-slung body so a chest-height aim still connects.
    let best = range, bot = null, point = null;
    for (const b of this.bots) {
      if (!b.alive) continue;
      const to = b.pos.clone().sub(origin);
      const proj = to.dot(dir);
      if (proj < 0 || proj > range) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      const dxz = Math.hypot(closest.x - b.pos.x, closest.z - b.pos.z);
      const dy = closest.y - b.pos.y;
      const rad = b.radius + 0.2;
      const halfH = 0.55 * b.scale;
      if (dxz < rad && dy > -0.2 && dy < halfH + 0.45 && proj < best) {
        best = proj; bot = b; point = closest;
      }
    }
    return bot ? { dist: best, bot, point } : null;
  }

  spawnMerge(n = 8, target = new THREE.Vector3(0, 0, 0)) {
    const spots = this._spawnSpots();
    for (let i = 0; i < n; i++) {
      const s = spots[i % spots.length].clone();
      s.x += (Math.random() - 0.5) * 2.4;
      s.z += (Math.random() - 0.5) * 2.4;
      const bot = new Bot(s, 1, this.scene, { merge: true, mergeTarget: target.clone(), easy: true });
      const gh = this.world.groundAt(s.x, s.z, (s.y || 0) + 1.5, 2.5);
      bot.pos.y = (gh > -Infinity ? gh : 0) + 0.22;
      bot.speed = 5.5;
      this.bots.push(bot);
    }
  }

  spawnAdds(spots, opts = {}) {
    for (const s of spots) {
      const bot = new Bot(s.clone(), opts.scale || 0.8, this.scene, {
        summoned: true, hp: opts.hp != null ? opts.hp : 18, easy: true,
      });
      const gh = this.world.groundAt(s.x, s.z, (s.y || 0) + 1.5, 2.5);
      bot.pos.y = (gh > -Infinity ? gh : 0) + 0.22 * bot.scale;
      this.bots.push(bot);
    }
  }

  clearMerge() {
    const keep = [];
    for (const b of this.bots) {
      if (b.merge) { b.alive = false; b.dispose(); }
      else keep.push(b);
    }
    this.bots = keep;
  }

  snapshot() {
    return this.bots.filter((b) => b.alive).map((b) => ({
      id: b.id, x: b.pos.x, y: b.pos.y, z: b.pos.z, hp: b.hp, state: b.state,
    }));
  }
}
