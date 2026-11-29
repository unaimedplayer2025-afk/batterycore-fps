// Courtyard arena, collision, pickups, rain, jump pads.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline, stoneFloorTex, stoneWallTex, bannerTex, padGlowTex } from './comic.js';
import { makeRocketCrate } from './weapons.js';

const INNER = 18; // half-extent of the playable floor

export class World {
  constructor(scene) {
    this.scene = scene;
    this.boxes = [];   // solid AABB {min:Vector3, max:Vector3}
    this.ramps = [];   // {minx,maxx,minz,maxz, y0,y1, axis:'x'|'z', dir:1|-1}
    this.pads = [];    // {pos, radius, kick:Vector3, mesh}
    this.pickups = [];
    this.decals = [];
    this.group = new THREE.Group();
    scene.add(this.group);

    this.floorTex = stoneFloorTex();
    this.floorTex.repeat.set(16, 16);
    this.wallTex = stoneWallTex();
    this.wallTex.repeat.set(4, 2);
    this.bannerMap = bannerTex();
    this.padMap = padGlowTex();
    this._build();
    this._rain = this._buildRain();
  }

  _box(x, y, z, sx, sy, sz, mat, addCol = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    if (addCol) {
      this.boxes.push({
        min: new THREE.Vector3(x - sx / 2, y - sy / 2, z - sz / 2),
        max: new THREE.Vector3(x + sx / 2, y + sy / 2, z + sz / 2),
      });
    }
    return mesh;
  }

  _build() {
    const floorMat = makeToonMaterial({ color: 0xffffff, map: this.floorTex });
    const wallMat = makeToonMaterial({ color: 0xffffff, map: this.wallTex });
    const darkMat = makeToonMaterial({ color: 0x4a4a4a });
    const trimMat = makeToonMaterial({ color: 0x2a2a2a });
    const accentBlue = makeToonMaterial({ color: 0x111111, emissive: 0x1ea0ff, emissiveIntensity: 0.55 });

    // Floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(INNER * 2 + 8, 0.6, INNER * 2 + 8), floorMat);
    floor.position.y = -0.3;
    this.group.add(floor);
    this.boxes.push({
      min: new THREE.Vector3(-INNER - 4, -2, -INNER - 4),
      max: new THREE.Vector3(INNER + 4, 0, INNER + 4),
    });

    // Outer walls (with visual crenellations and two blocked archways)
    const T = 2.4, H = 11, top = H / 2;
    const wallLen = INNER * 2 + T * 2;
    // North / South (along X)
    this._box(0, top, INNER + T / 2, wallLen, H, T, wallMat);
    this._box(0, top, -(INNER + T / 2), wallLen, H, T, wallMat);
    // East / West (along Z)
    this._box(INNER + T / 2, top, 0, T, H, INNER * 2, wallMat);
    this._box(-(INNER + T / 2), top, 0, T, H, INNER * 2, wallMat);

    // Crenellations
    const merlon = (x, z, alongX) => {
      this._box(x, H + 0.6, z, alongX ? 1.6 : 1.0, 1.2, alongX ? 1.0 : 1.6, darkMat, false);
    };
    for (let i = -INNER; i <= INNER; i += 3.2) {
      merlon(i, INNER + T / 2, true);
      merlon(i, -(INNER + T / 2), true);
      merlon(INNER + T / 2, i, false);
      merlon(-(INNER + T / 2), i, false);
    }

    // Corner buttresses
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this._box(sx * (INNER - 0.4), 4, sz * (INNER - 0.4), 2.2, 8, 2.2, wallMat);
    }

    // Four center pillars
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = this._box(sx * 5.5, 3, sz * 5.5, 1.4, 6, 1.4, darkMat);
      addHullOutline(p, 0.05);
      // cap
      this._box(sx * 5.5, 6.2, sz * 5.5, 1.8, 0.4, 1.8, trimMat, false);
    }

    // Raised north walkway
    const wy = 4.15, wThick = 0.4, wWidth = 3.2;
    const walkZ = INNER - 2.2;
    this._box(0, wy, walkZ, 22, wThick, wWidth, floorMat);
    // railing (low, collide)
    this._box(0, wy + 1.0, walkZ + wWidth / 2 - 0.12, 22, 1.6, 0.2, trimMat);
    // inner lip
    this._box(0, wy + 0.45, walkZ - wWidth / 2 + 0.08, 22, 0.7, 0.14, trimMat, false);

    // West ramp up to walkway (slopes along X, rising toward +X)
    this._makeRamp(-17.2, -11.0, walkZ - wWidth / 2, walkZ + wWidth / 2, 0, wy + wThick / 2, 'x', 1, floorMat);
    // East stairs / ramp down
    this._makeRamp(11.0, 17.2, walkZ - wWidth / 2, walkZ + wWidth / 2, wy + wThick / 2, 0, 'x', 1, floorMat);

    // South-east balcony
    const by = 5.0, bz = -(INNER - 2.6), bx = 10;
    this._box(bx, by, bz, 10, 0.4, 3.4, floorMat);
    this._box(bx, by + 1.0, bz - 1.5, 10, 1.6, 0.2, trimMat);
    // short east stairs onto balcony
    this._makeRamp(14.2, 17.5, bz - 1.5, bz + 1.5, 0, by + 0.2, 'x', -1, floorMat);

    // West mid ledge (jump-pad target)
    this._box(-12.5, 3.6, -4, 5.5, 0.4, 4.2, floorMat);
    this._box(-14.8, 4.4, -4, 0.25, 1.4, 4.2, trimMat, false);

    // Jump pads
    this._makePad(new THREE.Vector3(-7.5, 0.05, 8.5), new THREE.Vector3(0.5, 13.5, 7.5));
    this._makePad(new THREE.Vector3(8.5, 0.05, -6.5), new THREE.Vector3(-10, 12.5, 0.5));

    // Banners
    this._banner(new THREE.Vector3(-8, 7.4, INNER - 0.15), 0);
    this._banner(new THREE.Vector3(0, 7.8, INNER - 0.15), 0);
    this._banner(new THREE.Vector3(8, 7.4, INNER - 0.15), 0);
    this._banner(new THREE.Vector3(-INNER + 0.15, 7.2, 6), Math.PI / 2);
    this._banner(new THREE.Vector3(-INNER + 0.15, 7.2, -6), Math.PI / 2);
    this._banner(new THREE.Vector3(INNER - 0.15, 7.2, 4), -Math.PI / 2);
    this._banner(new THREE.Vector3(0, 7.4, -INNER + 0.15), Math.PI);

    // Decorative blocked arch (visual recess, still solid wall behind)
    const archMat = makeToonMaterial({ color: 0x151515 });
    this._box(0, 3.2, -INNER + 0.2, 4.4, 6.4, 0.3, archMat, false);
    this._box(0, 6.6, -INNER + 0.2, 4.6, 0.5, 0.5, trimMat, false);

    // A few crates / tomb-like blocks for cover-free geometry interest
    this._box(-3.2, 0.55, -8.5, 1.6, 1.1, 1.6, darkMat);
    this._box(4.8, 0.4, 2.2, 1.2, 0.8, 1.2, darkMat);
    this._box(13, 0.5, 8, 1.8, 1.0, 1.2, darkMat);

    // Blue torch-lights along walls (emissive only, no realtime lights)
    const torch = (x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 0.18), accentBlue);
      m.position.set(x, y, z);
      this.group.add(m);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8),
        makeToonMaterial({ color: 0x000000, emissive: 0x1ea0ff, emissiveIntensity: 1.2 }));
      glow.position.set(x, y + 0.4, z);
      this.group.add(glow);
    };
    torch(-10, 4.5, INNER - 1.15);
    torch(10, 4.5, INNER - 1.15);
    torch(INNER - 1.15, 4.5, -8);
    torch(-INNER + 1.15, 4.5, 8);

    // Pickups
    this._makePickup('health', new THREE.Vector3(0, wy + 0.55, walkZ));
    this._makePickup('armor', new THREE.Vector3(bx, by + 0.55, bz));
    this._makePickup('rockets', new THREE.Vector3(4.5, 0.35, 3.5));
    this._makePickup('rockets', new THREE.Vector3(-6.5, 0.35, -9.0));
    this._makePickup('rockets', new THREE.Vector3(-12.5, 3.6 + 0.45, -4));

    // Sky / fog backdrop — a dark dome
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x0b0b0e, side: THREE.BackSide })
    );
    this.group.add(sky);

    // Distant silhouette "city" spikes beyond the walls
    const silMat = makeToonMaterial({ color: 0x000000 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const r = 32 + (i % 3) * 4;
      const h = 6 + (i * 7) % 16;
      const m = new THREE.Mesh(new THREE.BoxGeometry(3 + (i % 3), h, 3), silMat);
      m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      this.group.add(m);
    }
  }

  _makeRamp(x0, x1, z0, z1, y0, y1, axis, dir, mat) {
    // Build a stepped / sloped mesh and a ramp collider.
    const minx = Math.min(x0, x1), maxx = Math.max(x0, x1);
    const minz = Math.min(z0, z1), maxz = Math.max(z0, z1);
    const len = axis === 'x' ? (maxx - minx) : (maxz - minz);
    const width = axis === 'x' ? (maxz - minz) : (maxx - minx);
    const rise = y1 - y0;
    const geo = new THREE.BoxGeometry(axis === 'x' ? len : width, 0.35, axis === 'x' ? width : len);
    const mesh = new THREE.Mesh(geo, mat);
    const ang = Math.atan2(rise, len);
    if (axis === 'x') {
      mesh.rotation.z = -ang;
      mesh.position.set((minx + maxx) / 2, (y0 + y1) / 2, (minz + maxz) / 2);
    } else {
      mesh.rotation.x = ang;
      mesh.position.set((minx + maxx) / 2, (y0 + y1) / 2, (minz + maxz) / 2);
    }
    this.group.add(mesh);
    this.ramps.push({ minx, maxx, minz, maxz, y0, y1, axis, dir });
  }

  _makePad(pos, kick) {
    const group = new THREE.Group();
    group.position.copy(pos);
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, 0.12, 16),
      makeToonMaterial({ color: 0x111111, emissive: 0x1ea0ff, emissiveIntensity: 0.85 })
    );
    ring.position.y = 0.06;
    group.add(ring);
    addHullOutline(ring, 0.03);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.16, 12),
      makeToonMaterial({ color: 0xffffff, map: this.padMap, emissive: 0x1ea0ff, emissiveIntensity: 0.6 })
    );
    core.position.y = 0.12;
    group.add(core);
    this.group.add(group);
    this.pads.push({ pos: pos.clone(), radius: 1.15, kick: kick.clone(), mesh: group, cool: 0 });
  }

  _banner(pos, rotY) {
    const mat = makeToonMaterial({ color: 0xffffff, map: this.bannerMap });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), mat);
    mesh.position.copy(pos);
    mesh.rotation.y = rotY;
    mesh.userData.base = pos.clone();
    mesh.userData.phase = Math.random() * Math.PI * 2;
    this.group.add(mesh);
    if (!this._banners) this._banners = [];
    this._banners.push(mesh);
    // bar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.08), makeToonMaterial({ color: 0x222222 }));
    bar.position.copy(pos);
    bar.position.y += 1.85;
    bar.rotation.y = rotY;
    this.group.add(bar);
  }

  _makePickup(kind, pos) {
    const g = new THREE.Group();
    g.position.copy(pos);
    let body;
    if (kind === 'health') {
      // white pack with a red cross
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.55),
        makeToonMaterial({ color: 0xeeeeee }));
      g.add(box);
      addHullOutline(box, 0.03);
      const crossMat = makeToonMaterial({ color: 0x111111, emissive: 0xe10600, emissiveIntensity: 0.9 });
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.12), crossMat);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.12), crossMat);
      a.position.y = 0.05; b.position.y = 0.05;
      g.add(a, b);
      body = box;
    } else if (kind === 'rockets') {
      const crate = makeRocketCrate();
      g.add(crate);
      body = crate;
    } else {
      // armor: dark plate with blue cell
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.35),
        makeToonMaterial({ color: 0x4a4a4a }));
      g.add(box);
      addHullOutline(box, 0.03);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.12),
        makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 1.1 }));
      cell.position.z = 0.2;
      g.add(cell);
      body = box;
    }
    this.group.add(g);
    this.pickups.push({
      kind, pos: pos.clone(), mesh: g, alive: true, respawn: 0, bob: Math.random() * 5,
    });
  }

  _buildRain() {
    const COUNT = 900;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(COUNT * 2 * 3);
    const seeds = new Float32Array(COUNT);
    this._rainCount = COUNT;
    this._rainSeeds = seeds;
    this._rainPos = pos;
    for (let i = 0; i < COUNT; i++) {
      seeds[i] = Math.random();
      this._placeStreak(i, Math.random() * 22);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xd0d4da, transparent: true, opacity: 0.72, depthWrite: false,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    this.group.add(lines);
    this._rainLines = lines;
    return lines;
  }

  _placeStreak(i, y) {
    const x = (Math.random() * 2 - 1) * (INNER + 6);
    const z = (Math.random() * 2 - 1) * (INNER + 6);
    const len = 0.6 + Math.random() * 0.9;
    const slant = 0.28; // +x wind
    const o = i * 6;
    const p = this._rainPos;
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
    p[o + 3] = x + slant * len; p[o + 4] = y - len; p[o + 5] = z;
  }

  update(dt, time) {
    // banners sway
    if (this._banners) {
      for (const b of this._banners) {
        b.rotation.z = Math.sin(time * 1.6 + b.userData.phase) * 0.06;
        b.rotation.x = Math.sin(time * 1.1 + b.userData.phase) * 0.03;
      }
    }
    // rain fall
    const speed = 22;
    for (let i = 0; i < this._rainCount; i++) {
      const o = i * 6;
      this._rainPos[o + 1] -= speed * dt;
      this._rainPos[o + 4] -= speed * dt;
      this._rainPos[o] += 4.5 * dt;
      this._rainPos[o + 3] += 4.5 * dt;
      if (this._rainPos[o + 4] < -1) this._placeStreak(i, 16 + Math.random() * 8);
    }
    this._rainLines.geometry.attributes.position.needsUpdate = true;

    for (const p of this.pads) {
      p.cool = Math.max(0, p.cool - dt);
      p.mesh.position.y = p.pos.y + Math.sin(time * 6) * 0.04;
    }
    for (const p of this.pickups) {
      if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0) {
          p.alive = true;
          p.mesh.visible = true;
        }
        continue;
      }
      p.bob += dt;
      p.mesh.position.y = p.pos.y + Math.sin(p.bob * 2.2) * 0.12;
      p.mesh.rotation.y += dt * 1.4;
    }

    // fade decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      d.mesh.material.opacity = Math.max(0, d.life / d.max);
      if (d.life <= 0) {
        this.group.remove(d.mesh);
        d.mesh.geometry.dispose();
        this.decals.splice(i, 1);
      }
    }
  }

  setRainCount(n) {
    // hide extra streaks for low quality by shrinking draw range
    const c = Math.max(200, Math.min(this._rainCount, n | 0));
    this._rainLines.geometry.setDrawRange(0, c * 2);
  }

  // ----- collision -----
  rampHeight(x, z) {
    let best = -Infinity;
    for (const r of this.ramps) {
      if (x < r.minx - 0.02 || x > r.maxx + 0.02 || z < r.minz - 0.02 || z > r.maxz + 0.02) continue;
      let t;
      if (r.axis === 'x') t = (x - r.minx) / (r.maxx - r.minx);
      else t = (z - r.minz) / (r.maxz - r.minz);
      t = Math.max(0, Math.min(1, t));
      // y0 at min, y1 at max (dir is already baked into y0/y1)
      const y = r.y0 + (r.y1 - r.y0) * t;
      if (y > best) best = y;
    }
    return best;
  }

  // Highest walkable surface under (x,z) at or below y+step, or -Infinity
  groundAt(x, z, y, stepUp = 0.5, feet = 0) {
    let h = -Infinity;
    const rh = this.rampHeight(x, z);
    if (rh > -Infinity && rh <= y + stepUp + 0.05) h = Math.max(h, rh);
    for (const b of this.boxes) {
      if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) continue;
      const top = b.max.y;
      // stand on top if close enough from above, and the box has a usable top (not a tall wall whose top is way above)
      if (top <= y + stepUp + 0.02 && top > h && (y - top) < 2.2) {
        // don't treat very tall walls as floors when we're near their mid-section — only if we are above or near the top
        const thickness = b.max.y - b.min.y;
        if (thickness < 2.5 || y + 0.2 >= top - 0.2) h = top;
      }
    }
    return h;
  }

  solidAt(x, y, z, rad, height) {
    // does the capsule overlap a solid (not standing on top)
    const y0 = y, y1 = y + height;
    for (const b of this.boxes) {
      const ox = closest(x, b.min.x, b.max.x);
      const oz = closest(z, b.min.z, b.max.z);
      const dx = x - ox, dz = z - oz;
      if (dx * dx + dz * dz >= rad * rad) continue;
      // vertical overlap, excluding standing on top
      if (y1 > b.min.y + 0.02 && y0 < b.max.y - 0.08) return b;
    }
    return null;
  }

  resolve(pos, vel, dt, rad, height) {
    // Horizontal first, then vertical. Slide along walls.
    const step = dt;
    let x = pos.x, y = pos.y, z = pos.z;
    let vx = vel.x, vy = vel.y, vz = vel.z;

    // X
    x += vx * step;
    if (this._hitsWall(x, y, z, rad, height)) {
      x -= vx * step;
      vx = 0;
    }
    // Z
    z += vz * step;
    if (this._hitsWall(x, y, z, rad, height)) {
      z -= vz * step;
      vz = 0;
    }

    // Y + ground
    y += vy * step;
    const feetY = y;
    const ground = this.groundAt(x, z, feetY + 0.2, 0.55);
    let onGround = false;
    if (vy <= 0 && ground > -Infinity && feetY <= ground + 0.06) {
      y = ground;
      vy = 0;
      onGround = true;
    }
    // ceiling
    const head = y + height;
    for (const b of this.boxes) {
      if (x < b.min.x - rad || x > b.max.x + rad || z < b.min.z - rad || z > b.max.z + rad) continue;
      if (head > b.min.y && y < b.min.y && (head - b.min.y) < 0.4 && vy > 0) {
        y = b.min.y - height - 0.01;
        vy = 0;
      }
    }

    pos.set(x, y, z);
    vel.set(vx, vy, vz);
    return onGround;
  }

  _hitsWall(x, y, z, rad, height) {
    const y0 = y + 0.2, y1 = y + height;
    for (const b of this.boxes) {
      // ignore floor slab
      if (b.max.y <= 0.05) continue;
      const ox = closest(x, b.min.x, b.max.x);
      const oz = closest(z, b.min.z, b.max.z);
      const dx = x - ox, dz = z - oz;
      if (dx * dx + dz * dz >= rad * rad) continue;
      if (y1 > b.min.y + 0.05 && y0 < b.max.y - 0.02) {
        // if we are clearly on top, it's not a wall hit
        if (y >= b.max.y - 0.15 && y <= b.max.y + 0.6) continue;
        return true;
      }
    }
    return false;
  }

  // Try a jump pad. Returns kick vector or null.
  tryPad(pos, rad) {
    for (const p of this.pads) {
      if (p.cool > 0) continue;
      const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
      if (dx * dx + dz * dz <= (p.radius + rad) * (p.radius + rad) && pos.y < p.pos.y + 1.2 && pos.y > p.pos.y - 0.2) {
        p.cool = 0.35;
        return p.kick.clone();
      }
    }
    return null;
  }

  tryPickup(pos, rad) {
    for (const p of this.pickups) {
      if (!p.alive) continue;
      const dx = pos.x - p.pos.x, dz = pos.z - p.mesh.position.z, dy = pos.y + 0.8 - p.mesh.position.y;
      if (dx * dx + dz * dz + dy * dy < (1.1 + rad) * (1.1 + rad)) {
        p.alive = false;
        p.mesh.visible = false;
        p.respawn = 22;
        return p.kind;
      }
    }
    return null;
  }

  raycast(origin, dir, maxDist, ignoreGround = false) {
    let best = maxDist, hit = null, normal = new THREE.Vector3(0, 1, 0), point = null;
    const inv = 1; // AABB slabs
    for (const b of this.boxes) {
      if (ignoreGround && b.max.y <= 0.05) continue;
      const t = aabbRay(origin, dir, b.min, b.max, maxDist);
      if (t && t.t < best && t.t > 0.01) {
        best = t.t;
        hit = b;
        normal = t.n;
      }
    }
    // ramps as thin boxes for bullets (approx)
    for (const r of this.ramps) {
      const min = new THREE.Vector3(r.minx, Math.min(r.y0, r.y1) - 0.2, r.minz);
      const max = new THREE.Vector3(r.maxx, Math.max(r.y0, r.y1) + 0.3, r.maxz);
      const t = aabbRay(origin, dir, min, max, maxDist);
      if (t && t.t < best && t.t > 0.01) {
        best = t.t;
        hit = r;
        normal = t.n.y > 0.4 ? new THREE.Vector3(0, 1, 0) : t.n;
      }
    }
    if (hit) {
      point = origin.clone().addScaledVector(dir, best);
      return { dist: best, point, normal, obj: hit };
    }
    return null;
  }

  addDecal(point, normal, tex, size = 0.55, life = 4) {
    const geo = new THREE.PlaneGeometry(size, size);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, color: 0xffffff,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(point).addScaledVector(normal, 0.03);
    m.lookAt(point.clone().add(normal));
    this.group.add(m);
    this.decals.push({ mesh: m, life, max: life });
    if (this.decals.length > 40) {
      const d = this.decals.shift();
      this.group.remove(d.mesh);
      d.mesh.geometry.dispose();
    }
  }
}

function closest(v, a, b) { return v < a ? a : v > b ? b : v; }

function aabbRay(orig, dir, min, max, maxT) {
  let tmin = 0, tmax = maxT;
  let nx = 0, ny = 0, nz = 0;
  for (const axis of ['x', 'y', 'z']) {
    const o = orig[axis], d = dir[axis], mn = min[axis], mx = max[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < mn || o > mx) return null;
      continue;
    }
    const inv = 1 / d;
    let t1 = (mn - o) * inv, t2 = (mx - o) * inv;
    let nsign = -Math.sign(d);
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; nsign = -nsign; }
    if (t1 > tmin) {
      tmin = t1;
      nx = ny = nz = 0;
      if (axis === 'x') nx = nsign;
      else if (axis === 'y') ny = nsign;
      else nz = nsign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  return { t: tmin, n: new THREE.Vector3(nx, ny, nz) };
}
