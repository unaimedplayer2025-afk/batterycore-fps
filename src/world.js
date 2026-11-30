// Courtyard arena, collision, pickups, rain, jump pads.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline, stoneFloorTex, stoneWallTex, bannerTex, padGlowTex, woodPlankTex, makeHaloSprite, cloudCardTex } from './comic.js?v=inkbat';
import { makeButcoin, makeBork, makeEthereal, makeSoul, makeXrip } from './weapons.js?v=inkbat';
import { applyBoxUVs, TILE, makeSkySphere } from './art.js?v=inkbat';

const INNER = 18; // half-extent of the playable floor

export class World {
  constructor(scene, art = null) {
    this.scene = scene;
    this.art = art;
    this._mats = {};
    this.boxes = [];
    this.ramps = [];
    this.pads = [];
    this.pickups = [];
    this.decals = [];
    this.arenas = {};
    this.group = new THREE.Group();
    this.fallY = -20;
    this.spawn = new THREE.Vector3(0, 0, 8);
    this.spawnYaw = 0;
    this.safeSpots = [];
    this.bounds = 17.4;
    this.arenaName = 'courtyard';
    this.gate = { open: false, t: 0, doors: [], cols: [], arrow: null };

    this.floorTex = stoneFloorTex();
    this.floorTex.repeat.set(1, 1);
    this.wallTex = stoneWallTex();
    this.wallTex.repeat.set(1, 1);
    this.bannerMap = bannerTex();
    this.padMap = padGlowTex();

    this._beginArena('courtyard', { spawn: new THREE.Vector3(0, 0, 8), yaw: 0, fallY: -20, bounds: 17.4 });
    this._build();
    this._rain = this._buildRain();
    this._endArena();

    this._beginArena('cave', { spawn: new THREE.Vector3(0, 2.15, 14.2), yaw: 0, fallY: -10, bounds: 20 });
    this._buildCave();
    this._endArena();

    this._beginArena('harbor', { spawn: new THREE.Vector3(0, 0, 16.5), yaw: 0, fallY: -8, bounds: 26 });
    this._buildHarbor();
    this._endArena();

    // Rain lives on the scene, not the courtyard group, so the harbor can use it too.
    if (this._rainLines) this.scene.add(this._rainLines);

    this.setArena('courtyard');
    if (art) this.applyArt(art);
  }

  applyArt(art) {
    if (!art) return;
    this.art = art;
    const paint = (mat, map, shade = 0.32) => {
      if (!mat || !mat.uniforms) return;
      mat.uniforms.uMap.value = map;
      mat.uniforms.uUseMap.value = 1;
      mat.uniforms.uColor.value.set(0xffffff);
      if (mat.uniforms.uShade) mat.uniforms.uShade.value = shade;
    };
    paint(this._mats.yardFloor, art.floorCobble);
    paint(this._mats.yardWall, art.wallCastle);
    paint(this._mats.cavePlat, art.wallCave);
    paint(this._mats.caveWall, art.wallCave);
    paint(this._mats.harborQuay, art.floorCobble);
    paint(this._mats.harborStone, art.wallCastle);
    const putSky = (name, map, radius) => {
      const a = this.arenas[name];
      if (!a) return;
      if (a.sky) a.group.remove(a.sky);
      a.sky = makeSkySphere(map, radius);
      a.group.add(a.sky);
    };
    putSky('courtyard', art.skyStorm, 80);
    putSky('cave', art.skyCave, 70);
    putSky('harbor', art.skyStorm, 90);
  }

  _beginArena(name, meta) {
    const group = new THREE.Group();
    group.name = name;
    this.scene.add(group);
    const a = {
      name, group,
      boxes: [], ramps: [], pads: [], pickups: [], banners: [],
      spawn: meta.spawn.clone(), yaw: meta.yaw, fallY: meta.fallY, bounds: meta.bounds,
      safeSpots: [],
    };
    this.arenas[name] = a;
    this._bindArena(name);
  }

  _endArena() {
    const a = this.arenas[this.arenaName];
    a.boxes = this.boxes;
    a.ramps = this.ramps;
    a.pads = this.pads;
    a.pickups = this.pickups;
    a.banners = this._banners || [];
    a.safeSpots = this.safeSpots.slice();
    a.sky = this._sky || a.sky || null;
    this._sky = null;
  }

  _bindArena(name) {
    const a = this.arenas[name];
    this.arenaName = name;
    this.group = a.group;
    this.boxes = a.boxes;
    this.ramps = a.ramps;
    this.pads = a.pads;
    this.pickups = a.pickups;
    this._banners = a.banners;
    this.spawn = a.spawn;
    this.spawnYaw = a.yaw;
    this.fallY = a.fallY;
    this.bounds = a.bounds;
    this.safeSpots = a.safeSpots;
    this._recomputeWalkable();
  }

  _recomputeWalkable() {
    let minY = Infinity, maxY = -Infinity;
    for (const b of this.boxes) {
      const thick = b.max.y - b.min.y;
      if (thick > 2.6) continue; // skip tall walls
      if (b.max.y < minY) minY = b.max.y;
      if (b.max.y > maxY) maxY = b.max.y;
    }
    for (const r of this.ramps) {
      const y = Math.min(r.y0, r.y1);
      const y2 = Math.max(r.y0, r.y1);
      if (y < minY) minY = y;
      if (y2 > maxY) maxY = y2;
    }
    this.minWalkableY = (minY === Infinity) ? 0 : minY;
    this.maxWalkableY = (maxY === -Infinity) ? 4 : maxY;
  }

  // True when the player/bot has left walkable space and should be recovered.
  isVoid(pos, airTime = 0) {
    const y = pos.y;
    const minY = this.minWalkableY ?? 0;
    if (y < minY - 1.75) return true;
    if (y < (this.fallY ?? -20) + 1.5) return true;
    const lim = (this.bounds ?? 18) + 6;
    if (Math.abs(pos.x) > lim || Math.abs(pos.z) > lim) return true;
    if (airTime > 1.5 && y < minY - 0.35) return true;
    return false;
  }

  setArena(name) {
    if (!this.arenas[name]) return;
    for (const [k, a] of Object.entries(this.arenas)) a.group.visible = (k === name);
    this._bindArena(name);
    for (const p of this.pickups) {
      p.alive = true;
      p.mesh.visible = true;
      p.respawn = 0;
    }
    if (this._rainLines) this._rainLines.visible = (name === 'courtyard' || name === 'harbor');
    if (name === 'courtyard' && !this.gate.open && this.gate.arrow) this.gate.arrow.visible = false;
  }

  _safe(x, y, z) {
    this.safeSpots.push(new THREE.Vector3(x, y, z));
  }

  nearestSafe(pos) {
    let best = this.spawn, bd = 1e9;
    for (const s of this.safeSpots) {
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best.clone();
  }

  _box(x, y, z, sx, sy, sz, mat, addCol = true) {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    applyBoxUVs(geo, sx, sy, sz, (mat && mat.userData && mat.userData.tile) || TILE.wall);
    const mesh = new THREE.Mesh(geo, mat);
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
    const shade = this.art ? 0.32 : 1;
    const floorMat = makeToonMaterial({ color: 0xffffff, map: this.floorTex, shade });
    floorMat.userData.tile = TILE.floor;
    const wallMat = makeToonMaterial({ color: 0xffffff, map: this.wallTex, shade });
    wallMat.userData.tile = TILE.wall;
    this._mats.yardFloor = floorMat;
    this._mats.yardWall = wallMat;
    const darkMat = makeToonMaterial({ color: 0x4a4a4a });
    const trimMat = makeToonMaterial({ color: 0x2a2a2a });
    const accentBlue = makeToonMaterial({ color: 0x111111, emissive: 0x1ea0ff, emissiveIntensity: 0.55 });

    // Floor
    const fw = INNER * 2 + 8, fh = 0.6, fd = INNER * 2 + 8;
    const floorGeo = new THREE.BoxGeometry(fw, fh, fd);
    applyBoxUVs(floorGeo, fw, fh, fd, TILE.floor);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.3;
    this.group.add(floor);
    this.boxes.push({
      min: new THREE.Vector3(-INNER - 4, -2, -INNER - 4),
      max: new THREE.Vector3(INNER + 4, 0, INNER + 4),
    });

    // Outer walls (with visual crenellations and two blocked archways)
    const T = 2.4, H = 11, top = H / 2;
    const wallLen = INNER * 2 + T * 2;
    // North wall (solid). South wall is split around the exit gate.
    this._box(0, top, INNER + T / 2, wallLen, H, T, wallMat);
    const gateW = 6.2, gateH = 5.6, wz = -(INNER + T / 2);
    const sideW = (wallLen - gateW) / 2;
    this._box(-(gateW / 2 + sideW / 2), top, wz, sideW, H, T, wallMat);
    this._box( (gateW / 2 + sideW / 2), top, wz, sideW, H, T, wallMat);
    const lintelH = H - gateH, lintelY = gateH + lintelH / 2;
    this._box(0, lintelY, wz, gateW, lintelH, T, wallMat);
    this._buildGate(gateW, gateH, wz + T / 2 - 0.08);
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
      const p = this._box(sx * 5.5, 3, sz * 5.5, 1.4, 6, 1.4, wallMat);
      addHullOutline(p, 0.05);
      // cap
      this._box(sx * 5.5, 6.2, sz * 5.5, 1.8, 0.4, 1.8, trimMat, false);
    }

    // Raised north walkway
    const wy = 4.15, wThick = 0.4, wWidth = 3.2;
    const walkZ = INNER - 2.2;
    this._box(0, wy, walkZ, 22, wThick, wWidth, floorMat, false);
    // collision inset on the inner lip so rocket jumps are less likely to bonk the underside
    this.boxes.push({
      min: new THREE.Vector3(-11, wy - wThick / 2, walkZ - wWidth / 2 + 0.3),
      max: new THREE.Vector3(11, wy + wThick / 2, walkZ + wWidth / 2),
    });
    this._safe(0, wy + wThick / 2, walkZ);
    // railing (low, collide)
    this._box(0, wy + 1.0, walkZ + wWidth / 2 - 0.12, 22, 1.6, 0.2, trimMat);
    // inner lip (visual only)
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

    // Gate frame (inner face of the south opening)
    const archMat = makeToonMaterial({ color: 0x151515 });
    this._box(-3.25, 2.8, -INNER + 0.15, 0.5, 5.6, 0.4, trimMat, false);
    this._box( 3.25, 2.8, -INNER + 0.15, 0.5, 5.6, 0.4, trimMat, false);
    this._box(0, 5.7, -INNER + 0.15, 7.0, 0.45, 0.5, trimMat, false);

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
    this._safe(0, 0, 8);
    this._makePickup('bork', new THREE.Vector3(0, wy + 0.55, walkZ));
    this._makePickup('bork', new THREE.Vector3(8.5, 0.35, 7.5));
    this._makePickup('bork', new THREE.Vector3(-7.5, 0.35, -3.5));
    this._makePickup('xrip', new THREE.Vector3(bx, by + 0.55, bz));
    this._makePickup('ethereal', new THREE.Vector3(4.5, 0.35, 3.5));
    this._makePickup('soul', new THREE.Vector3(-6.5, 0.35, -9.0));
    this._makePickup('ethereal', new THREE.Vector3(-12.5, 3.6 + 0.45, -4));
    this._makePickup('butcoin', new THREE.Vector3(-14.0, 3.6 + 0.55, -2.4));

    // Sky placeholder (replaced by the storm panorama in applyArt)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x0b0b0e, side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);
    this._sky = sky;
  }

  _makeRamp(x0, x1, z0, z1, y0, y1, axis, dir, mat) {
    // Build a stepped / sloped mesh and a ramp collider.
    const minx = Math.min(x0, x1), maxx = Math.max(x0, x1);
    const minz = Math.min(z0, z1), maxz = Math.max(z0, z1);
    const len = axis === 'x' ? (maxx - minx) : (maxz - minz);
    const width = axis === 'x' ? (maxz - minz) : (maxx - minx);
    const rise = y1 - y0;
    const sx = axis === 'x' ? len : width;
    const sy = 0.35;
    const sz = axis === 'x' ? width : len;
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    applyBoxUVs(geo, sx, sy, sz, (mat && mat.userData && mat.userData.tile) || TILE.floor);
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

  _makePickup(kind, pos, respawn = 22) {
    const g = new THREE.Group();
    g.position.copy(pos);
    let body;
    const makers = {
      bork: makeBork,
      ethereal: makeEthereal,
      soul: makeSoul,
      xrip: makeXrip,
      butcoin: makeButcoin,
    };
    const fn = makers[kind] || makeBork;
    const coin = fn();
    g.add(coin);
    body = coin;
    this.group.add(g);
    this.pickups.push({
      kind, pos: pos.clone(), mesh: g, alive: true, respawn: 0,
      wait: kind === 'butcoin' ? 120 : respawn, bob: Math.random() * 5,
    });
  }

  dropPickup(kind, pos, respawn = 16) {
    this._makePickup(kind, pos.clone(), respawn);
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
      p.mesh.rotation.y += dt * 2.8;
    }

    if (this.gate && this.gate.open && this.gate.doors) {
      this.gate.t += dt;
      const k = Math.min(1, this.gate.t / 0.9);
      const e = 1 - Math.pow(1 - k, 3);
      for (const d of this.gate.doors) {
        d.mesh.position.x = d.closedX + (d.openX - d.closedX) * e;
      }
      if (this.gate.arrow) {
        this.gate.arrow.position.y = 4.0 + Math.sin(time * 3) * 0.25;
      }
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

    // Ledge forgiveness: hop onto a nearby thin platform lip instead of bonking the underside.
    if (!onGround) {
      for (const b of this.boxes) {
        const thick = b.max.y - b.min.y;
        if (thick > 1.25) continue;
        const top = b.max.y;
        const grace = 0.5;
        if (x < b.min.x - grace || x > b.max.x + grace || z < b.min.z - grace || z > b.max.z + grace) continue;
        if (y < top - 0.9 || y > top + 0.25) continue;
        const inside = x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z;
        if (inside && y < top) {
          const edge = Math.min(x - b.min.x, b.max.x - x, z - b.min.z, b.max.z - z);
          if (edge < 0.6 && (vy > -2 || y > top - 0.5)) {
            y = top; vy = Math.max(vy, 0); onGround = true;
          }
        } else if (!inside && y > top - 0.6) {
          y = top; vy = Math.max(vy, 0); onGround = true;
        }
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

  debugLineup(origin) {
    const makers = [makeBork, makeEthereal, makeSoul, makeXrip, makeButcoin];
    if (this._lineup) {
      for (const m of this._lineup) this.group.remove(m);
    }
    this._lineup = [];
    const o = origin || new THREE.Vector3(0, 0.55, 4);
    makers.forEach((fn, i) => {
      const g = fn();
      g.position.set(o.x + (i - 2) * 1.4, o.y, o.z);
      g.rotation.x = -0.2;
      g.rotation.y = 0.4;
      this.group.add(g);
      this._lineup.push(g);
    });
    for (const p of this.pickups) p.mesh.visible = false;
  }

  clearLineup() {
    if (this._lineup) {
      for (const m of this._lineup) this.group.remove(m);
      this._lineup = [];
    }
    for (const p of this.pickups) {
      if (p.alive) p.mesh.visible = true;
    }
  }

  tryPickup(pos, rad) {
    for (const p of this.pickups) {
      if (!p.alive) continue;
      const dx = pos.x - p.pos.x, dz = pos.z - p.mesh.position.z, dy = pos.y + 0.8 - p.mesh.position.y;
      if (dx * dx + dz * dz + dy * dy < (1.1 + rad) * (1.1 + rad)) {
        p.alive = false;
        p.mesh.visible = false;
        p.respawn = p.wait || 22;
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
  _buildGate(gateW, gateH, innerZ) {
    const doorMat = makeToonMaterial({ color: 0x2a2a30 });
    const glow = makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 0.9 });
    const mkDoor = (side) => {
      const g = new THREE.Group();
      const w = gateW / 2 - 0.04;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, gateH - 0.1, 0.28), doorMat);
      addHullOutline(panel, 0.03);
      g.add(panel);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, gateH - 0.2, 0.32), glow);
      bar.position.x = side * (w / 2 - 0.1);
      g.add(bar);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x1ea0ff, toneMapped: false }));
      cell.position.set(side * 0.4, 0.4, 0.16);
      g.add(cell);
      g.position.set(side * (w / 2), gateH / 2 - 0.02, innerZ);
      this.group.add(g);
      const col = {
        min: new THREE.Vector3(g.position.x - w / 2, 0, innerZ - 0.25),
        max: new THREE.Vector3(g.position.x + w / 2, gateH, innerZ + 0.25),
      };
      this.boxes.push(col);
      this.gate.doors.push({ mesh: g, side, closedX: g.position.x, openX: side * (gateW / 2 + w / 2 + 0.15), col, w });
      this.gate.cols.push(col);
      return g;
    };
    mkDoor(-1);
    mkDoor(1);
    // floor threshold
    this._box(0, 0.08, innerZ - 0.4, gateW, 0.16, 0.9, makeToonMaterial({ color: 0x3a3a40 }), false);
    // world arrow (hidden until the gate opens)
    const arrow = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x5ad8ff, toneMapped: false });
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.3), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 8), mat);
    head.rotation.x = -Math.PI / 2; // point toward -Z, into the gate
    head.position.z = -1.05;
    stem.position.z = -0.15;
    arrow.add(stem, head);
    arrow.position.set(0, 4.0, innerZ + 2.4);
    arrow.visible = false;
    this.group.add(arrow);
    this.gate.arrow = arrow;
    this.gate.innerZ = innerZ;
    this.gate.width = gateW;
    this.gate.height = gateH;
    this.gate.open = false;
    this.gate.t = 0;
  }

  openGate() {
    if (this.gate.open) return;
    this.gate.open = true;
    this.gate.t = 0;
    if (this.gate.arrow) this.gate.arrow.visible = true;
    // drop door collision immediately so the player can walk through while they slide
    const drop = new Set(this.gate.cols);
    this.boxes = this.boxes.filter((b) => !drop.has(b));
    const a = this.arenas.courtyard;
    if (a) a.boxes = this.boxes;
  }

  closeGate() {
    this.gate.open = false;
    this.gate.t = 0;
    if (this.gate.arrow) this.gate.arrow.visible = false;
    for (const d of this.gate.doors) {
      d.mesh.position.x = d.closedX;
      if (!this.arenas.courtyard.boxes.includes(d.col)) this.arenas.courtyard.boxes.push(d.col);
    }
    if (this.arenaName === 'courtyard') this.boxes = this.arenas.courtyard.boxes;
  }

  inGate(pos) {
    if (!this.gate.open || this.arenaName !== 'courtyard') return false;
    const z = this.gate.innerZ;
    return Math.abs(pos.x) < this.gate.width / 2 - 0.2 &&
      pos.y > -0.2 && pos.y < this.gate.height &&
      pos.z < z + 0.9 && pos.z > z - 3.5;
  }

  _crystal(x, y, z, s = 1) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x4ad0ff, toneMapped: false });
    const dark = makeToonMaterial({ color: 0x0a1520, emissive: 0x1ea0ff, emissiveIntensity: 0.6 });
    const g = new THREE.Group();
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.28 * s, 1.3 * s, 5), mat);
    shard.position.y = 0.65 * s;
    const shard2 = new THREE.Mesh(new THREE.ConeGeometry(0.18 * s, 0.8 * s, 5), dark);
    shard2.rotation.z = 0.5;
    shard2.position.set(0.15 * s, 0.4 * s, 0);
    g.add(shard, shard2);
    addHullOutline(shard, 0.03 * s);
    g.position.set(x, y, z);
    this.group.add(g);
    return g;
  }

  _buildCave() {
    const shade = this.art ? 0.32 : 1;
    const stone = makeToonMaterial({ color: 0xffffff, map: this.floorTex, shade });
    stone.userData.tile = TILE.cave;
    const wall = makeToonMaterial({ color: 0xffffff, map: this.wallTex, shade });
    wall.userData.tile = TILE.cave;
    this._mats.cavePlat = stone;
    this._mats.caveWall = wall;
    const dark = makeToonMaterial({ color: 0x1a1a1e });
    const trim = makeToonMaterial({ color: 0x101014 });

    // Backdrop placeholder (replaced by the cave-ceiling panorama in applyArt)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(70, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x05060a, side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);
    this._sky = sky;

    // Dark drop plane far below (visual only)
    const voidMat = makeToonMaterial({ color: 0x000000 });
    const drop = new THREE.Mesh(new THREE.CircleGeometry(48, 24), voidMat);
    drop.rotation.x = -Math.PI / 2;
    drop.position.y = -9;
    this.group.add(drop);

    const plat = (x, y, z, sx, sz, sy = 0.4) => {
      this._box(x, y, z, sx, sy, sz, stone);
      this._safe(x, y + sy / 2, z);
    };
    const bridge = (x, y, z, sx, sz) => this._box(x, y, z, sx, 0.28, sz, stone);

    // Entry (north) — spawn
    plat(0, 1.95, 14.2, 10, 8);
    // Arrival arch behind the player
    this._box(-5.4, 4.2, 17.8, 1.0, 8, 1.2, wall);
    this._box( 5.4, 4.2, 17.8, 1.0, 8, 1.2, wall);
    this._box(0, 8.0, 17.8, 12, 1.2, 1.2, wall);
    this._box(0, 4.2, 18.4, 12, 8, 0.6, dark);

    // Bridge to mid island
    bridge(0, 1.95, 8.6, 2.2, 5.2);
    plat(0, 1.95, 3.2, 7.2, 7.2);

    // West platform + bridge
    bridge(-5.6, 2.4, 3.2, 5.2, 1.7);
    plat(-11.2, 3.2, 3.2, 6.2, 6.2);

    // East platform + bridge
    bridge(5.6, 2.3, 1.2, 5.2, 1.7);
    plat(11.2, 3.2, -0.6, 6.2, 6.2);

    // South stepping + upper + far
    bridge(0, 2.5, -2.2, 1.9, 4.0);
    plat(-4.2, 3.6, -7.0, 4.2, 4.2);
    bridge(-2.0, 4.5, -8.6, 3.2, 1.5);
    plat(0, 5.5, -10.5, 8.0, 6.0);
    bridge(0, 4.6, -14.2, 1.8, 3.2);
    plat(0, 3.8, -17.4, 7.2, 5.2);

    // Jump pads
    this._makePad(new THREE.Vector3(0, 2.2, 3.2), new THREE.Vector3(0, 12.5, -9));
    this._makePad(new THREE.Vector3(-11.2, 3.45, 3.2), new THREE.Vector3(6, 11, -8));
    this._makePad(new THREE.Vector3(11.2, 3.45, -0.6), new THREE.Vector3(-4, 10, -10));

    // Perimeter rock walls (open above the drop)
    for (const [x, z, sx, sz] of [
      [-18, 6, 4, 28], [18, 4, 4, 28],
      [0, 22, 28, 3], [0, -22, 22, 3],
    ]) {
      this._box(x, 6, z, sx, 14, sz, wall, false);
    }
    // hanging ceiling slabs omitted so the cave panorama can read above

    // Crystals
    const crystals = [
      [4.2, 2.15, 14, 1.1], [-4.0, 2.15, 16, 0.8],
      [2.6, 2.15, 3.2, 1.3], [-2.8, 2.15, 1.6, 0.9],
      [-11.2, 3.4, 5.6, 1.4], [11.2, 3.4, 1.6, 1.2],
      [2.8, 5.7, -10.5, 1.6], [-3.2, 5.7, -9, 1.0],
      [0, 4.0, -17.4, 1.5], [4, 2.15, 10, 0.7],
      [-14, 4, 10, 1.8], [15, 5, -8, 2.0],
    ];
    for (const c of crystals) this._crystal(c[0], c[1], c[2], c[3]);
    // hanging crystals
    for (const [x, z] of [[-6, 6], [5, -2], [0, -6], [-10, -4], [8, 8]]) {
      const hang = this._crystal(x, 9.2, z, 0.9);
      hang.rotation.z = Math.PI;
    }

    // Pickups — parody coins: BORK health, ETHE-REAL rockets, SOUL cells, XRIP armor, rare BUTCOIN
    this._makePickup('bork', new THREE.Vector3(0, 2.35, 14.2));
    this._makePickup('bork', new THREE.Vector3(-11.2, 3.6, 3.2));
    this._makePickup('bork', new THREE.Vector3(0, 5.9, -10.5));
    this._makePickup('ethereal', new THREE.Vector3(0, 2.35, 3.2));
    this._makePickup('soul', new THREE.Vector3(11.2, 3.6, -0.6));
    this._makePickup('xrip', new THREE.Vector3(0, 4.2, -17.4));
    this._makePickup('butcoin', new THREE.Vector3(-4.2, 4.05, -7.0));

    // Blue rim lights along the drop
    const torch = (x, y, z) => {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x3ec2ff, toneMapped: false }));
      glow.position.set(x, y, z);
      this.group.add(glow);
    };
    torch(-4.5, 3.2, 10); torch(4.5, 3.2, 10);
    torch(-8, 4.4, -7); torch(8, 4.4, -2);
    torch(0, 7.2, -10.5);
  }

  _buildHarbor() {
    const shade = this.art ? 0.32 : 1;
    const quayMat = makeToonMaterial({ color: 0xffffff, map: this.floorTex, shade });
    quayMat.userData.tile = TILE.floor;
    const stoneMat = makeToonMaterial({ color: 0xffffff, map: this.wallTex, shade });
    stoneMat.userData.tile = TILE.wall;
    this.woodMap = this.woodMap || woodPlankTex();
    const woodMat = makeToonMaterial({ color: 0xffffff, map: this.woodMap, shade: this.art ? 0.45 : 1 });
    woodMat.userData.tile = TILE.wood;
    this._mats.harborQuay = quayMat;
    this._mats.harborStone = stoneMat;
    this._mats.harborWood = woodMat;
    const dark = makeToonMaterial({ color: 0x1a1a1c });
    const trim = makeToonMaterial({ color: 0x101012 });
    const rust = makeToonMaterial({ color: 0x2a2a2e });

    // Storm sky placeholder (replaced by the storm panorama in applyArt)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(90, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x07080c, side: THREE.BackSide, fog: false })
    );
    this.group.add(sky);
    this._sky = sky;

    // Black water (visual only — falling in triggers the usual respawn rule)
    const waterMat = new THREE.MeshBasicMaterial({ color: 0x020206, fog: true });
    const water = new THREE.Mesh(new THREE.CircleGeometry(48, 32), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -3.4;
    this.group.add(water);
    // faint foam rings around the docks
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0x9aa0aa, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
    });
    for (const [x, z, r] of [[0, 0, 9.2], [0, 16.5, 7], [-14, 0, 5.5], [14, 0, 5.5], [0, -14, 5], [0, -21, 6]]) {
      const foam = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.35, 28), foamMat);
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(x, -3.25, z);
      this.group.add(foam);
    }

    const pier = (x, y, z, sx, sz, mat = woodMat, sy = 0.45) => {
      this._box(x, y, z, sx, sy, sz, mat);
      this._safe(x, y + sy / 2, z);
    };

    // Central cobble quay — boss merge floor
    pier(0, -0.22, 0, 16.5, 16.5, quayMat, 0.5);
    // Low stone rim (visual, no collision so movement stays clean)
    for (const [x, z, sx, sz] of [
      [0, 8.15, 16.5, 0.35], [0, -8.15, 16.5, 0.35],
      [8.15, 0, 0.35, 16.5], [-8.15, 0, 0.35, 16.5],
    ]) this._box(x, 0.22, z, sx, 0.28, sz, stoneMat, false);

    // South spawn dock
    pier(0, -0.22, 16.6, 14, 8.4, woodMat, 0.5);
    // Connectors
    pier(0, -0.22, 9.4, 5.2, 3.2, woodMat, 0.5);
    pier(-14.2, -0.22, 0, 8.2, 12.5, woodMat, 0.5);
    pier(14.2, -0.22, 0, 8.2, 12.5, woodMat, 0.5);
    pier(0, -0.22, -13.8, 6.5, 7.2, woodMat, 0.5);
    pier(-8.2, -0.22, 0, 2.4, 4.2, woodMat, 0.5);
    pier(8.2, -0.22, 0, 2.4, 4.2, woodMat, 0.5);

    // Pilings under the docks
    const piling = (x, z) => {
      const m = this._box(x, -1.7, z, 0.35, 3.0, 0.35, rust, false);
      addHullOutline(m, 0.05, 0xffffff);
    };
    for (const [x, z] of [
      [-6.5, 20], [6.5, 20], [-6.5, 13], [6.5, 13],
      [-17.8, 5.5], [-17.8, -5.5], [17.8, 5.5], [17.8, -5.5],
      [-3, -16.8], [3, -16.8], [-7, 8], [7, 8],
    ]) piling(x, z);

    // Moored ship (north) — walkable deck
    const ship = (cx, cz, rotY, walk) => {
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      g.rotation.y = rotY;
      const hullMat = makeToonMaterial({ color: 0x3a3a42 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 14.5), hullMat);
      hull.position.y = -0.9;
      addHullOutline(hull, 0.11, 0xffffff);
      g.add(hull);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.4, 4), hullMat);
      bow.rotation.x = -Math.PI / 2;
      bow.position.set(0, -0.7, -8.4);
      addHullOutline(bow, 0.1, 0xffffff);
      g.add(bow);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 13.2), woodMat);
      deck.position.y = 0.52;
      addHullOutline(deck, 0.05, 0xffffff);
      g.add(deck);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 3.6), rust);
      cabin.position.set(0, 1.6, 3.2);
      addHullOutline(cabin, 0.08, 0xffffff);
      g.add(cabin);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.5, 6), trim);
      mast.position.set(0, 4.8, -1.2);
      addHullOutline(mast, 0.07, 0xffffff);
      g.add(mast);
      const yard = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.1, 0.12), trim);
      yard.position.set(0, 7.2, -1.2);
      addHullOutline(yard, 0.06, 0xffffff);
      g.add(yard);
      // red / blue running lights + glow
      const port = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xe10600, toneMapped: false, fog: false }));
      port.position.set(-2.6, 0.7, 5.5);
      const stbd = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x1ea0ff, toneMapped: false, fog: false }));
      stbd.position.set(2.6, 0.7, 5.5);
      const portH = makeHaloSprite(0xe10600, 1.6);
      portH.position.copy(port.position);
      const stbdH = makeHaloSprite(0x1ea0ff, 1.6);
      stbdH.position.copy(stbd.position);
      g.add(port, stbd, portH, stbdH);
      this.group.add(g);
      if (walk) {
        // World-space deck collision (ships face -Z when rotY = 0)
        const c = Math.cos(rotY), s = Math.sin(rotY);
        const wx = (lx, lz) => cx + lx * c + lz * s;
        const wz = (lx, lz) => cz - lx * s + lz * c;
        this.boxes.push({
          min: new THREE.Vector3(cx - 2.5, 0.35, cz - 6.4),
          max: new THREE.Vector3(cx + 2.5, 0.68, cz + 6.4),
        });
        this._safe(cx, 0.68, cz);
        this._safe(cx, 0.68, cz - 4);
      }
    };
    ship(0, -21.5, 0, true);
    ship(19.5, -12.5, Math.PI * 0.55, false);
    // Gangplank to the north ship
    this._makeRamp(-1.2, 1.2, -17.2, -21.0, 0.05, 0.68, 'z', -1, woodMat);

    // Cranes
    const crane = (x, z, yaw, accent) => {
      const post = this._box(x, 4.2, z, 0.7, 8.4, 0.7, rust);
      addHullOutline(post, 0.08, 0xffffff);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 8.5), rust);
      boom.position.set(x, 8.2, z);
      boom.rotation.y = yaw;
      boom.rotation.x = -0.28;
      const d = new THREE.Vector3(0, 0, -4.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      boom.position.add(d.clone().multiplyScalar(0.15));
      addHullOutline(boom, 0.07, 0xffffff);
      this.group.add(boom);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.7, 0.22), trim);
      const tip = new THREE.Vector3(x, 5.6, z).add(new THREE.Vector3(0, 0, -6.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
      hook.position.copy(tip);
      addHullOutline(hook, 0.06, 0xffffff);
      this.group.add(hook);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.8, 4), trim);
      cable.position.set(tip.x, tip.y + 1.5, tip.z);
      this.group.add(cable);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6),
        new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, fog: false }));
      lamp.position.set(x, 8.5, z);
      const lampH = makeHaloSprite(accent, 1.8);
      lampH.position.copy(lamp.position);
      this.group.add(lamp, lampH);
    };
    crane(-15.5, 6.2, Math.PI * 0.35, 0x1ea0ff);
    crane(15.5, -5.5, -Math.PI * 0.6, 0xe10600);

    // Crate stacks (cover for the fire sweep)
    const crate = (x, z, sx, sy, sz) => {
      const m = this._box(x, sy / 2, z, sx, sy, sz, dark);
      addHullOutline(m, 0.06, 0xffffff);
      return m;
    };
    crate(-6.2, 5.6, 1.7, 1.7, 1.7);
    crate(-6.0, 7.0, 1.4, 2.4, 1.4);
    crate(6.3, 5.8, 1.8, 1.6, 1.8);
    crate(6.1, 7.2, 1.3, 2.6, 1.3);
    crate(-6.2, -5.8, 1.8, 1.8, 1.6);
    crate(-5.9, -7.1, 1.3, 2.5, 1.4);
    crate(6.2, -5.6, 1.7, 1.7, 1.7);
    crate(6.0, -7.0, 1.3, 2.4, 1.3);
    crate(-14.2, 4.2, 1.6, 1.4, 1.6);
    crate(14.2, 4.0, 1.6, 1.5, 1.6);
    crate(-4.2, 16.5, 1.5, 1.3, 1.5);
    crate(4.4, 16.2, 1.4, 1.2, 1.4);
    crate(-2.4, -13.5, 1.5, 1.5, 1.4);

    // Lanterns — red / blue accents along the docks
    const lantern = (x, y, z, color) => {
      const post = this._box(x, y - 0.5, z, 0.14, 1.3, 0.14, trim, false);
      addHullOutline(post, 0.04, 0xffffff);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
        new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false }));
      bulb.position.set(x, y + 0.22, z);
      const halo = makeHaloSprite(color, 1.5);
      halo.position.copy(bulb.position);
      // Light pool on the dock (unlit, fog-exempt so the color holds at night)
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(2.1, 20),
        new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.28, depthWrite: false,
          side: THREE.DoubleSide, fog: false, toneMapped: false,
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.06, z);
      pool.renderOrder = 1;
      const pool2 = new THREE.Mesh(
        new THREE.CircleGeometry(0.7, 16),
        new THREE.MeshBasicMaterial({
          color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false,
          side: THREE.DoubleSide, fog: false, toneMapped: false,
        })
      );
      pool2.rotation.x = -Math.PI / 2;
      pool2.position.set(x, 0.07, z);
      this.group.add(bulb, halo, pool, pool2);
    };
    const red = 0xe10600, blue = 0x1ea0ff;
    lantern(-7.4, 1.8, 20.2, red); lantern(7.4, 1.8, 20.2, blue);
    lantern(-7.4, 1.8, 13.2, blue); lantern(7.4, 1.8, 13.2, red);
    lantern(-17.8, 1.8, 5.6, red); lantern(-17.8, 1.8, -5.6, blue);
    lantern(17.8, 1.8, 5.6, blue); lantern(17.8, 1.8, -5.6, red);
    lantern(-3.4, 1.8, -16.6, red); lantern(3.4, 1.8, -16.6, blue);
    lantern(-8.0, 1.8, 8.0, blue); lantern(8.0, 1.8, 8.0, red);
    lantern(-8.0, 1.8, -8.0, red); lantern(8.0, 1.8, -8.0, blue);

    // Lighter storm backdrop + moon behind the quay so the dragon silhouette reads
    const clouds = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 32),
      new THREE.MeshBasicMaterial({
        map: cloudCardTex(), color: 0xd8e0ea, transparent: true, opacity: 0.85,
        depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false,
      })
    );
    clouds.position.set(0, 14, -36);
    clouds.renderOrder = -6;
    this.group.add(clouds);
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(5.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xf4f6ff, fog: false, toneMapped: false, side: THREE.DoubleSide })
    );
    moon.position.set(2.5, 16.5, -34);
    this.group.add(moon);
    const moonHalo = makeHaloSprite(0xd8e8ff, 16);
    moonHalo.position.copy(moon.position);
    moonHalo.material.opacity = 0.7;
    this.group.add(moonHalo);
    const addHullOutlineMoon = addHullOutline(moon, 0.08, 0xffffff);
    void addHullOutlineMoon;

    // Jump pads — one up onto the ship, one across the west dock
    this._makePad(new THREE.Vector3(0, 0.08, 18.5), new THREE.Vector3(0, 11.5, -14));
    this._makePad(new THREE.Vector3(-14.2, 0.08, 4.5), new THREE.Vector3(8, 10.5, -8));

    // Coins
    this._safe(0, 0, 16.5);
    this._makePickup('bork', new THREE.Vector3(0, 0.4, 16.5), 16);
    this._makePickup('bork', new THREE.Vector3(-6.8, 0.4, 0), 14);
    this._makePickup('bork', new THREE.Vector3(6.8, 0.4, 0), 14);
    this._makePickup('bork', new THREE.Vector3(0, 0.95, -21.5), 16);
    this._makePickup('ethereal', new THREE.Vector3(-14.2, 0.4, 0), 18);
    this._makePickup('ethereal', new THREE.Vector3(4.5, 0.4, 16.0), 18);
    this._makePickup('soul', new THREE.Vector3(14.2, 0.4, 0), 18);
    this._makePickup('soul', new THREE.Vector3(-4.5, 0.4, 16.0), 18);
    this._makePickup('xrip', new THREE.Vector3(0, 0.4, -13.8), 22);
    this._makePickup('butcoin', new THREE.Vector3(-14.2, 0.4, -4.5), 90);

    this._safe(0, 0, 0);
    this._safe(-14.2, 0, 0);
    this._safe(14.2, 0, 0);
    this._safe(0, 0, -13.8);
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
