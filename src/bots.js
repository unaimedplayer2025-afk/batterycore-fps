// Spider bots: spherical body, red eye, 8 procedural legs. Waves + SWARM meter.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline } from './comic.js';
import { sfx } from './audio.js';

function makeBotMesh(scale = 1) {
  const g = new THREE.Group();
  const bodyMat = makeToonMaterial({ color: 0x4a4a4a });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 10, 8), bodyMat);
  body.scale.y = 0.78;
  g.add(body);
  addHullOutline(body, 0.045 * scale);

  // abdomen bump
  const ab = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 8, 6), bodyMat);
  ab.position.set(0, -0.02 * scale, -0.28 * scale);
  ab.scale.set(0.9, 0.7, 1);
  g.add(ab);

  const eyeMat = makeToonMaterial({ color: 0x200000, emissive: 0xe10600, emissiveIntensity: 1.5 });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13 * scale, 8, 6), eyeMat);
  eye.position.set(0, 0.06 * scale, 0.26 * scale);
  g.add(eye);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05 * scale, 6, 4),
    makeToonMaterial({ color: 0x000000, emissive: 0xff2a20, emissiveIntensity: 2 }));
  pupil.position.set(0, 0.06 * scale, 0.36 * scale);
  g.add(pupil);

  // 8 legs, 2 bones each
  const legs = [];
  const legMat = makeToonMaterial({ color: 0x111111 });
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? 1 : -1;
    const idx = i % 4;
    const yaw = side * (0.5 + idx * 0.35);
    const root = new THREE.Group();
    root.position.set(Math.sin(yaw) * 0.22 * scale, -0.05 * scale, Math.cos(yaw) * 0.16 * scale - 0.02);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.035 * scale, 0.035 * scale, 0.28 * scale), legMat);
    upper.position.z = 0.14 * scale;
    const lowerG = new THREE.Group();
    lowerG.position.z = 0.28 * scale;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.03 * scale, 0.03 * scale, 0.26 * scale), legMat);
    lower.position.z = 0.13 * scale;
    lowerG.add(lower);
    root.add(upper, lowerG);
    g.add(root);
    legs.push({ root, lower: lowerG, side, idx, phase: i * 0.8 });
  }
  g.userData.legs = legs;
  g.userData.scale = scale;
  g.userData.eye = eye;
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
        new THREE.BoxGeometry(0.55 * scale, 0.28 * scale, 0.5 * scale),
        makeToonMaterial({ color: 0xc8c8d0 })
      );
      plate.position.set(0, 0.12 * scale, -0.05 * scale);
      addHullOutline(plate, 0.05 * scale);
      this.mesh.add(plate);
      this.mesh.traverse((o) => {
        if (o.isMesh && o.material && o.material.uniforms && o !== plate) {
          // leave the eye red; body stays grey
        }
      });
    }
    this.mesh.position.copy(pos);
    // pos.y is feet height (0 in the yard, platform top in the cave)
    this.mesh.position.y = (pos.y > 0.2 ? pos.y : 0) + 0.35 * scale;
    scene.add(this.mesh);
    this.scene = scene;
    this.scale = scale;
    this.pos = this.mesh.position;
    this.vel = new THREE.Vector3();
    this.hp = this.armored ? 90 : (this.easy ? 20 : (scale > 1.15 ? 48 : 32));
    this.maxHp = this.hp;
    this.alive = true;
    this.aliveTime = 0;
    this.state = 'chase';
    this.stateT = 0.6 + Math.random();
    this.angle = Math.random() * Math.PI * 2;
    const base = this.easy ? 2.6 : 3.6;
    this.speed = (base + Math.random() * 1.0) * (this.armored ? 0.7 : (scale > 1.15 ? 0.85 : 1));
    this.radius = 0.38 * scale;
    this.leapDir = new THREE.Vector3();
    this.flash = 0;
    this.id = Math.random().toString(36).slice(2, 8);
    this.stuckT = 0;
    this.airTime = 0;
    this._last = pos.clone();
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
    const to = new THREE.Vector3(p.x - this.pos.x, 0, p.z - this.pos.z);
    const dist = to.length();
    if (dist > 0.001) to.multiplyScalar(1 / dist);

    // gravity / ground
    this.vel.y -= 22 * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;
    this.vel.x *= Math.exp(-4 * dt);
    this.vel.z *= Math.exp(-4 * dt);

    const gh = world.groundAt(this.pos.x, this.pos.z, this.pos.y, 0.6);
    const hasGround = gh > -Infinity;
    const stand = (hasGround ? gh : this.pos.y) + (hasGround ? 0.32 * this.scale : 0);
    const airborne = !hasGround || this.pos.y > stand + 0.08;
    if (hasGround && !airborne && this.vel.y <= 0) {
      this.pos.y = stand;
      this.vel.y = 0;
    }
    if (hasGround && !airborne) this.airTime = 0;
    else this.airTime = (this.airTime || 0) + dt;
    if (world.isVoid?.(this.pos, this.airTime) || this.pos.y < (world.fallY ?? -20) + 2) {
      // Count as a wave kill so a bot that falls cannot soft-lock the room.
      this.alive = false;
      return;
    }
    const moved = Math.hypot(this.pos.x - this._last.x, this.pos.z - this._last.z);
    if (moved < 0.15 * dt * 10) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 0.5);
    this._last.copy(this.pos);

    if (this.state === 'leap') {
      // in flight; check hit
      if (!airborne && this.stateT < 0.7) {
        this.state = 'recover';
        this.stateT = 0.45;
      }
      if (dist < 1.15 + this.radius && Math.abs((player.pos.y + 0.8) - this.pos.y) < 1.3) {
        if (!player.dead) player.hurt(14, this.pos);
        this.state = 'recover';
        this.stateT = 0.5;
      }
    } else if (this.state === 'telegraph') {
      this.vel.x *= 0.5; this.vel.z *= 0.5;
      this.mesh.position.y = stand - 0.08 * this.scale;
      if (this.stateT <= 0) {
        // leap at player's current / slightly predicted pos
        const aim = to.clone();
        if (player.vel) {
          aim.x += player.vel.x * 0.06;
          aim.z += player.vel.z * 0.06;
          if (aim.lengthSq() > 0) aim.normalize();
        }
        const high = player.pos.y > this.pos.y + 1.5;
        this.vel.x = aim.x * (high ? 7 : 9);
        this.vel.z = aim.z * (high ? 7 : 9);
        this.vel.y = high ? 10 : 7;
        this.state = 'leap';
        this.stateT = 1.0;
      }
    } else if (this.state === 'recover') {
      if (this.stateT <= 0) {
        this.state = Math.random() < 0.45 ? 'circle' : 'chase';
        this.stateT = 0.8 + Math.random() * 1.2;
      }
    } else if (this.state === 'circle') {
      this.angle += dt * 2.2;
      const tx = p.x + Math.cos(this.angle) * 3.5;
      const tz = p.z + Math.sin(this.angle) * 3.5;
      const cx = tx - this.pos.x, cz = tz - this.pos.z;
      const cl = Math.hypot(cx, cz) || 1;
      this.vel.x += (cx / cl) * this.speed * 3 * dt;
      this.vel.z += (cz / cl) * this.speed * 3 * dt;
      // face player
      this.mesh.rotation.y = Math.atan2(to.x, to.z);
      if (this.stateT <= 0) {
        if (dist < 6) { this.state = 'telegraph'; this.stateT = 0.35; }
        else { this.state = 'chase'; this.stateT = 1; }
      }
    } else {
      // chase
      this.vel.x += to.x * this.speed * 3.5 * dt;
      this.vel.z += to.z * this.speed * 3.5 * dt;
      const spd = Math.hypot(this.vel.x, this.vel.z);
      const cap = this.speed;
      if (spd > cap) { this.vel.x *= cap / spd; this.vel.z *= cap / spd; }
      this.mesh.rotation.y = Math.atan2(to.x, to.z);
      if (dist < 3.4 && this.stateT <= 0 && !(this.easy && this.aliveTime < 7)) {
        this.state = 'telegraph';
        this.stateT = 0.32 + Math.random() * 0.15;
      } else if (this.stateT <= 0) {
        this.state = 'circle';
        this.stateT = 1 + Math.random();
      }
    }

    // slight body bob + legs
    if (!airborne) {
      const t = this.aliveTime;
      this.mesh.position.y = stand + Math.sin(t * 10) * 0.02;
      const legs = this.mesh.userData.legs || [];
      const walk = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 2);
      for (const L of legs) {
        const ph = t * 14 + L.phase;
        const stride = Math.sin(ph) * 0.45 * walk;
        const lift = Math.max(0, Math.cos(ph)) * 0.5 * walk;
        L.root.rotation.y = L.side * 0.15;
        L.root.rotation.x = 0.55 + stride * 0.5;
        L.root.rotation.z = L.side * (0.55 - lift * 0.3);
        L.lower.rotation.x = 0.9 - lift * 0.7;
      }
    }

    // wall slide (cheap)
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
      if (gh > -Infinity) bot.pos.y = gh + 0.35 * bot.scale;
      else bot.pos.y = (s.y > 0.2 ? s.y : 0) + 0.35 * bot.scale;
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
      b.pos.set(tx, (gh > -Infinity ? gh : player.pos.y) + 0.4, tz);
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
