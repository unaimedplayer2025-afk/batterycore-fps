// Quake-style movement, mouse look, weapons, viewmodels.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline, inkSplatTex } from './comic.js?v=inkbat';
import { sfx } from './audio.js?v=inkbat';
import { makeSpikedBat, makeProceduralLauncher, makeLightningGun, makeRocketMesh } from './weapons.js?v=inkbat';

const Q = {
  gravity: 26,
  jumpVel: 9.0,
  moveSpeed: 10.5,
  accel: 12,
  airAccel: 1.4,
  airWishCap: 3.2,
  strafeAccel: 28,
  friction: 6,
  stopSpeed: 1.6,
  radius: 0.4,
  height: 1.7,
  eye: 1.55,
};

export class Player {
  constructor(camera, viewScene, world, fx) {
    this.cam = camera;
    this.viewScene = viewScene;
    this.world = world;
    this.fx = fx;

    this.pos = new THREE.Vector3(0, 0, 8);
    this.lastSafe = new THREE.Vector3(0, 0, 8);
    this.airTime = 0;
    this.overcharge = 0;
    this.fallCool = 0;
    this.vel = new THREE.Vector3();
    this.yaw = 0; // face -Z into the yard
    this.pitch = 0;
    this.onGround = true;
    this.wishJump = false;
    this.jumpQueued = 0;
    this.keys = new Set();
    this.mouseDown = false;
    this.sensitivity = 0.0022;

    this.hp = 100;
    this.armor = 0;
    this.rockets = 10;
    this.maxRockets = 25;
    this.cells = 80;
    this.maxCells = 80;
    this.weapon = 1; // 1 rocket, 2 spiked bat, 3 lightning
    this.dead = false;
    this.frozen = false;
    this.invuln = 0;

    this.bob = 0;
    this.landDip = 0;
    this.landDipV = 0;
    this.fovPunch = 0;
    this.baseFov = 95;
    this.hurtFlash = 0;

    this.slashT = 0;
    this.slashCool = 0;
    this.charging = false;
    this.charge = 0;
    this.hitStop = 0;
    this.fireCool = 0;
    this.muzzle = 0;
    this.kick = 0;
    this.shake = 0;
    this.inkTex = inkSplatTex();
    this.bolts = [];
    this.rocketsInFlight = [];

    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wish = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    this._buildViewmodels();
  }

  reset() {
    this.stopLightning();
    for (const b of this.bolts) this.world.scene.remove(b.mesh);
    this.bolts.length = 0;
    for (const r of this.rocketsInFlight) this.world.scene.remove(r.mesh);
    this.rocketsInFlight.length = 0;
    const sp = this.world.spawn || new THREE.Vector3(0, 0, 8);
    this.pos.copy(sp);
    this.vel.set(0, 0, 0);
    this.yaw = this.world.spawnYaw || 0;
    this.pitch = 0;
    this.onGround = true;
    this.lastSafe = sp.clone();
    this.airTime = 0;
    this.overcharge = 0;
    this.fallCool = 0;
    this.hp = 100;
    this.armor = 0;
    this.rockets = 10;
    this.cells = 80;
    this.weapon = 1;
    this.dead = false;
    this.frozen = false;
    this.invuln = 0.6;
    this.slashT = this.slashCool = this.charge = this.hitStop = this.fireCool = 0;
    this._batHitAt = -1;
    this._batHeavy = false;
    this._batHeld = 0;
    this.charging = false;
    this.mouseDown = false;
    this.bolts.length = 0;
    this.landDip = 0;
    this.keys.clear();
    this._syncCam();
    this._showWeapon();
  }

  _buildViewmodels() {
    this.vm = { rocket: new THREE.Group(), bat: new THREE.Group(), gun: new THREE.Group() };
    this._flash = {};
    this._mountVM('rocket', makeProceduralLauncher(), new THREE.Vector3(0.42, -0.22, -0.55), new THREE.Euler(0.12, 0.18, 0.06), 0.58);
    this._addFlash('rocket', new THREE.Vector3(0, 0.04, -0.52), 0.11);
    this._mountVM('bat', makeSpikedBat(), new THREE.Vector3(0.36, -0.24, -0.54), new THREE.Euler(-0.50, 0.90, 0.42), 1.06);
    this._mountVM('gun', makeLightningGun(), new THREE.Vector3(0.40, -0.20, -0.58), new THREE.Euler(0.10, 0.16, 0.05), 0.85);
    this._addFlash('gun', new THREE.Vector3(0, 0.0, -0.56), 0.09);
    this.vm.gun.userData.coil = this.vm.gun.children[0] && this.vm.gun.children[0].userData.coil;
    this._rest = {};
    for (const k of ['rocket', 'bat', 'gun']) {
      this._rest[k] = { pos: this.vm[k].position.clone(), rot: this.vm[k].rotation.clone() };
    }
    this._showWeapon();
  }

  _mountVM(key, mesh, pos, rot, scale) {
    const g = this.vm[key];
    while (g.children.length) g.remove(g.children[0]);
    mesh.scale.setScalar(1);
    g.add(mesh);
    g.position.copy(pos);
    g.rotation.copy(rot);
    g.scale.setScalar(scale);
    if (!g.parent) this.viewScene.add(g);
  }

  _addFlash(key, pos, size) {
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(size, 8, 6),
      makeToonMaterial({ color: 0xffffff, emissive: 0x8ad4ff, emissiveIntensity: 2 })
    );
    flash.position.copy(pos);
    flash.visible = false;
    this.vm[key].add(flash);
    this._flash[key] = flash;
  }

  attachModels(models) {
    if (models.launcher) {
      this._mountVM('rocket', models.launcher, new THREE.Vector3(0.44, -0.24, -0.52), new THREE.Euler(0.14, 0.22, 0.06), 0.56);
      this._addFlash('rocket', new THREE.Vector3(0, 0.04, -0.48), 0.13);
      const sc = this.vm.rocket.scale.x || 0.56;
      const glow = new THREE.MeshBasicMaterial({ color: 0x6ae0ff, toneMapped: false });
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.18), glow);
      cell.scale.setScalar(1 / sc);
      cell.position.set(0.08 / sc, 0.10 / sc, 0.02 / sc);
      this.vm.rocket.add(cell);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 8, 18), glow);
      ring.scale.setScalar(1 / sc);
      ring.position.set(0.01 / sc, 0.04 / sc, -0.34 / sc);
      this.vm.rocket.add(ring);
      this._rest.rocket = { pos: this.vm.rocket.position.clone(), rot: this.vm.rocket.rotation.clone() };
    }
    this._showWeapon();
  }

  currentAmmo() {
    if (this.weapon === 1) return this.rockets;
    if (this.weapon === 3) return this.cells;
    return -1;
  }
  currentMaxAmmo() {
    if (this.weapon === 1) return this.maxRockets;
    if (this.weapon === 3) return this.maxCells;
    return 1;
  }
  get ammo() { const n = this.currentAmmo(); return n < 0 ? 0 : n; }
  get maxAmmo() { return this.currentMaxAmmo(); }

  _showWeapon() {
    this.vm.rocket.visible = this.weapon === 1;
    this.vm.bat.visible = this.weapon === 2;
    this.vm.gun.visible = this.weapon === 3;
    const el = document.getElementById('wepLbl');
    if (el) {
      el.textContent = this.weapon === 1 ? 'ROCKET' : this.weapon === 2 ? 'BAT' : 'LIGHTNING';
      el.className = this.weapon === 2 ? 'bat' : this.weapon === 1 ? 'rocket' : 'lightning';
    }
  }

  setWeapon(n) {
    if (n !== 1 && n !== 2 && n !== 3) return;
    if (this.weapon === n) return;
    this.weapon = n;
    this.charging = false;
    this.charge = 0;
    this.stopLightning();
    this._showWeapon();
    sfx.switch();
  }

  _syncCam() {
    this.cam.position.set(this.pos.x, this.pos.y + Q.eye + this.landDip, this.pos.z);
    this.cam.rotation.order = 'YXZ';
    this.cam.rotation.y = this.yaw;
    this.cam.rotation.x = this.pitch;
    this.cam.rotation.z = 0;
    this.cam.fov = this.baseFov + this.fovPunch;
    this.cam.updateProjectionMatrix();
    const eul = this.cam.rotation;
    this._fwd.set(-Math.sin(eul.y), 0, -Math.cos(eul.y));
    this._right.set(Math.cos(eul.y), 0, -Math.sin(eul.y));
    const sh = Math.max(this.shake, this.fx?.shake || 0);
    if (sh > 0) {
      this.cam.position.x += (Math.random() - 0.5) * sh * 0.22;
      this.cam.position.y += (Math.random() - 0.5) * sh * 0.16;
      this.cam.position.z += (Math.random() - 0.5) * sh * 0.14;
    }
  }

  look(dx, dy) {
    if (this.dead) return;
    this.yaw -= dx * this.sensitivity;
    this.pitch -= dy * this.sensitivity;
    const lim = Math.PI / 2 - 0.08;
    if (this.pitch > lim) this.pitch = lim;
    if (this.pitch < -lim) this.pitch = -lim;
  }

  jumpPressed() {
    this.wishJump = true;
    this.jumpQueued = 0.18;
  }

  update(dt) {
    if (this.dead) {
      this.landDip += (0.4 - this.landDip) * Math.min(1, dt * 3);
      this._syncCam();
      this._animateVM(dt, 0);
      this._updateBolts(dt);
      this._updateRockets(dt);
      return;
    }
    if (this.frozen) {
      this.mouseDown = false;
      this.wishJump = false;
      this.stopLightning();
      this._syncCam();
      this._animateVM(dt, 0);
      this._updateBolts(dt);
      this._updateRockets(dt);
      return;
    }

    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt);
      this._syncCam();
      this._animateVM(dt, 0);
      this._updateBolts(dt);
      this._updateRockets(dt);
      return;
    }

    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.jumpQueued = Math.max(0, this.jumpQueued - dt);
    this.slashCool = Math.max(0, this.slashCool - dt);
    this.fireCool = Math.max(0, this.fireCool - dt);
    this.muzzle = Math.max(0, this.muzzle - dt * 8);
    this.kick = Math.max(0, this.kick - dt * 2.8);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.overcharge = Math.max(0, this.overcharge - dt);
    this.fallCool = Math.max(0, this.fallCool - dt);
    if (this._flash.rocket) this._flash.rocket.visible = this.muzzle > 0 && this.weapon === 1;
    if (this._flash.gun) this._flash.gun.visible = this.muzzle > 0 && this.weapon === 3;

    const wasGround = this.onGround;
    this._move(dt);

    // landing dip
    if (!wasGround && this.onGround) {
      const impact = Math.min(1.2, Math.abs(this._lastVy || 0) / 16);
      this.landDipV = -0.18 * impact;
      this.fovPunch = -4 * impact;
      if (impact > 0.15) sfx.land();
    }
    this._lastVy = this.vel.y;
    this.landDipV += (0 - this.landDip) * 28 * dt;
    this.landDipV *= Math.exp(-12 * dt);
    this.landDip += this.landDipV * dt;
    this.fovPunch += (0 - this.fovPunch) * 8 * dt;

    // jump pads
    const kick = this.world.tryPad(this.pos, Q.radius);
    if (kick) {
      this.vel.x += kick.x * 0.25;
      this.vel.z += kick.z * 0.25;
      this.vel.y = kick.y;
      this.onGround = false;
      this.fovPunch = 8;
      sfx.pad();
    }

    const pk = this.world.tryPickup(this.pos, Q.radius);
    if (pk === 'bork' || pk === 'health') {
      this.hp = Math.min(100, this.hp + 40);
      sfx.coin();
      this._toast('+40 HP  BORK', '#ffe27a');
    } else if (pk === 'xrip' || pk === 'armor') {
      this.armor = Math.min(100, this.armor + 50);
      sfx.coin();
      this._toast('+50 ARMOR  XRIP', '#ffffff');
    } else if (pk === 'ethereal' || pk === 'rockets') {
      this.rockets = Math.min(this.maxRockets, this.rockets + 5);
      sfx.coin();
      this._toast('+5 ROCKETS  ETHE-REAL', '#d2ccff');
    } else if (pk === 'soul') {
      this.cells = Math.min(this.maxCells, this.cells + 40);
      sfx.coin();
      this._toast('+40 LIGHTNING CELLS  SOUL', '#5ad8ff');
    } else if (pk === 'butcoin') {
      this.hp = 100;
      this.armor = Math.min(100, this.armor + 75);
      this.rockets = this.maxRockets;
      this.cells = this.maxCells;
      this.overcharge = 10;
      sfx.coin();
      this._toast('BUTCOIN!  FULL REFILL', '#f5d76e');
    }

    // weapons: 1 rocket, 2 spiked bat, 3 lightning
    if (this.weapon === 1) this._rocket(dt);
    else if (this.weapon === 2) this._bat(dt);
    else this._gun(dt);

    this._updateBolts(dt);
    this._updateRockets(dt);
    this._syncCam();

    const spd = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && spd > 0.4) this.bob += spd * dt * 1.6;
    this._animateVM(dt, spd);
  }

  _move(dt) {
    let wx = 0, wz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) { wx += this._fwd.x; wz += this._fwd.z; }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) { wx -= this._fwd.x; wz -= this._fwd.z; }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) { wx += this._right.x; wz += this._right.z; }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) { wx -= this._right.x; wz -= this._right.z; }
    const wish = this._wish.set(wx, 0, wz);
    const wlen = wish.length();
    if (wlen > 0.001) wish.multiplyScalar(1 / wlen);

    const jumpNow = this.wishJump || this.jumpQueued > 0;
    if (this.onGround && jumpNow) {
      this.vel.y = Q.jumpVel;
      this.onGround = false;
      this.wishJump = false;
      this.jumpQueued = 0;
      sfx.jump();
    } else {
      this.wishJump = false;
    }

    const horiz = this.vel.clone(); horiz.y = 0;
    if (this.onGround) {
      // friction, skipped on the jump frame so bunnyhop keeps speed
      if (this.vel.y <= 0) {
        const speed = horiz.length();
        if (speed < 0.08) {
          this.vel.x = 0; this.vel.z = 0;
        } else {
          const control = speed < Q.stopSpeed ? Q.stopSpeed : speed;
          const drop = control * Q.friction * dt;
          const ns = Math.max(0, speed - drop);
          this.vel.x *= ns / speed;
          this.vel.z *= ns / speed;
        }
      }
      this._accelerate(wish, Q.moveSpeed, Q.accel, dt);
    } else {
      this._airMove(wish, Q.moveSpeed, dt);
    }

    this.vel.y -= Q.gravity * dt;
    // terminal
    if (this.vel.y < -32) this.vel.y = -32;

    this.onGround = this.world.resolve(this.pos, this.vel, dt, Q.radius, Q.height);
    if (this.onGround) {
      this.airTime = 0;
      // only remember stands that are actually on a walkable surface
      const floor = this.world.minWalkableY ?? 0;
      if (this.pos.y >= floor - 0.3) this.lastSafe.set(this.pos.x, this.pos.y, this.pos.z);
    } else {
      this.airTime += dt;
    }
    if (this.fallCool <= 0 && this.world.isVoid(this.pos, this.airTime)) {
      this._voidRespawn();
    }
  }

  _voidRespawn() {
    const floor = this.world.minWalkableY ?? 0;
    let safe = this.world.nearestSafe?.(this.pos);
    if (!safe || safe.y < floor - 0.5) safe = (this.world.spawn || this.lastSafe).clone();
    if (this.lastSafe && this.lastSafe.y >= floor - 0.5) {
      // prefer a nearby last-stand if it is still a real platform
      const d = Math.hypot(this.lastSafe.x - this.pos.x, this.lastSafe.z - this.pos.z);
      if (d < 14) safe = this.lastSafe.clone();
    }
    if (!safe) safe = new THREE.Vector3(0, Math.max(0, floor), 0);
    this.pos.set(safe.x, safe.y + 0.08, safe.z);
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.airTime = 0;
    this.fallCool = 0.8;
    this.invuln = Math.max(this.invuln, 0.9);
    // 20 damage, but a fall never ends the run
    let dmg = 20;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.5);
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    this.hp = Math.max(1, this.hp - dmg);
    this.shake = Math.max(this.shake, 0.4);
    this.fovPunch = 5;
    sfx.hurt();
    const dmgEl = document.getElementById('dmg');
    if (dmgEl) {
      dmgEl.style.opacity = '1';
      clearTimeout(this._dt);
      this._dt = setTimeout(() => { dmgEl.style.opacity = '0'; }, 180);
    }
  }

  _accelerate(wish, wishSpeed, accel, dt) {
    const current = this.vel.x * wish.x + this.vel.z * wish.z;
    const add = wishSpeed - current;
    if (add <= 0) return;
    let acc = accel * wishSpeed * dt;
    if (acc > add) acc = add;
    this.vel.x += wish.x * acc;
    this.vel.z += wish.z * acc;
  }

  _airMove(wish, wishSpeed, dt) {
    if (wish.lengthSq() < 1e-6) return;
    // Q3-style: cap wishspeed so strafing can grow total velocity
    this._accelerate(wish, Math.min(wishSpeed, Q.airWishCap), Q.strafeAccel, dt);
    // a little forward air control so it doesn't feel like ice
    const fwd = Math.max(0, wish.x * this._fwd.x + wish.z * this._fwd.z);
    if (fwd > 0.4) this._accelerate(wish, wishSpeed * 0.35, Q.airAccel, dt);
  }

  _rocket(dt) {
    const ch = document.getElementById('charge');
    if (ch) ch.classList.remove('on');
    if (this.mouseDown && this.fireCool <= 0 && this.rockets > 0) {
      this.fireCool = this.overcharge > 0 ? 0.55 : 0.8;
      this.rockets--;
      this.muzzle = 1;
      this.kick = 1;
      this.fovPunch = 5;
      sfx.rocket();
      this._fireRocket();
    }
  }

  _fireRocket() {
    const origin = this.cam.position.clone();
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    origin.addScaledVector(dir, 0.7);
    origin.addScaledVector(this._right, 0.18);
    origin.y -= 0.12;
    const mesh = makeRocketMesh();
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.world.scene.add(mesh);
    this.rocketsInFlight.push({
      mesh, dir: dir.clone(), speed: 33, life: 3.2, smoke: 0,
    });
    this.fx?.muzzle(origin, dir);
  }

  _updateRockets(dt) {
    for (let i = this.rocketsInFlight.length - 1; i >= 0; i--) {
      const r = this.rocketsInFlight[i];
      r.life -= dt;
      const step = r.speed * dt;
      const hitW = this.world.raycast(r.mesh.position, r.dir, step + 0.25);
      const hitB = this._boltBot ? this._boltBot(r.mesh.position, r.dir, step + 0.35) : null;
      let hit = null;
      if (hitB && (!hitW || hitB.dist <= hitW.dist)) hit = { point: hitB.point, normal: r.dir.clone().multiplyScalar(-1), bot: hitB.bot };
      else if (hitW) hit = hitW;
      if (hit || r.life <= 0) {
        const pos = hit ? hit.point.clone() : r.mesh.position.clone();
        if (hit && hit.normal) pos.addScaledVector(hit.normal, 0.06);
        this._explode(pos);
        this.world.scene.remove(r.mesh);
        this.rocketsInFlight.splice(i, 1);
        continue;
      }
      r.mesh.position.addScaledVector(r.dir, step);
      r.mesh.lookAt(r.mesh.position.clone().add(r.dir));
    }
  }

  _explode(pos) {
    const radius = 4.0;
    const damage = this.overcharge > 0 ? 130 : 100;
    const knock = 16;
    this.fx?.explode(pos);
    this.shake = Math.max(this.shake, 1.0);
    // bots
    if (this._blastBots) this._blastBots(pos, radius, damage, knock * 1.15);
    // self splash / rocket jump
    this.applyBlast(pos, radius, damage, knock, true);
  }

  applyBlast(origin, radius, damage, knock, isSelf) {
    const center = new THREE.Vector3(this.pos.x, this.pos.y + 0.7, this.pos.z);
    const d = center.distanceTo(origin);
    if (d > radius) return false;
    const falloff = Math.max(0, 1 - d / radius);
    const dir = center.clone().sub(origin);
    if (dir.lengthSq() < 0.0001) dir.set(0, 1, 0);
    else dir.normalize();
    if (dir.y < 0.35) { dir.y = 0.35; dir.normalize(); }
    const impulse = knock * falloff;
    this.vel.addScaledVector(dir, impulse);
    if (isSelf && origin.y <= this.pos.y + 0.65) this.vel.y += impulse * 0.28;
    this.onGround = false;
    this.shake = Math.max(this.shake, 0.2 + falloff * 0.3);
    this.fovPunch += 3 * falloff;
    const dmg = damage * falloff * (isSelf ? 0.3 : 1);
    if (dmg > 0.5) {
      // don't strip a debug/god i-frame window (invuln >= 5)
      if (this.invuln < 5) {
        this.invuln = 0;
        this.hurt(dmg, null);
        this.invuln = Math.min(this.invuln, 0.12);
      }
    }
    return true;
  }

  _bat(dt) {
    const ch = document.getElementById('charge');
    if (this.slashT > 0) {
      this.slashT -= dt;
      if (this._batHitAt >= 0 && this.slashT <= this._batHitAt) {
        this._batHitAt = -1;
        const heavy = this._batHeavy;
        this._meleeHit(heavy ? 3.6 : 2.9, heavy ? 68 : 36, heavy ? 1.7 : 1.35, heavy);
      }
      if (ch) ch.classList.remove('on');
      return;
    }
    if (this.mouseDown && this.slashCool <= 0) {
      if (!this.charging) {
        this.charging = true;
        this.charge = 0;
        this._batHeld = 0;
      }
      this._batHeld += dt;
      // wind-up starts immediately; charge meter only after a short hold
      this.charge = Math.min(1, Math.max(0, (this._batHeld - 0.16) / 0.42));
      if (this.charge > 0 && ch) {
        ch.classList.add('on');
        ch.querySelector('i').style.width = (this.charge * 100) + '%';
      }
    } else if (this.charging && !this.mouseDown) {
      if (ch) ch.classList.remove('on');
      if (this.charge >= 0.75) this._doHomeRun();
      else this._doSwing();
      this.charging = false;
      this.charge = 0;
      this._batHeld = 0;
    } else if (!this.mouseDown) {
      if (ch) ch.classList.remove('on');
    }
  }

  _doSwing() {
    this.slashT = 0.35;
    this.slashCool = 0.38;
    this._batHeavy = false;
    this._batHitAt = 0.35 - 0.14; // impact ~140ms in
    sfx.whoosh();
    this.fx?.inkArc(this.cam, 1.05);
  }

  _doHomeRun() {
    this.slashT = 0.42;
    this.slashCool = 0.58;
    this._batHeavy = true;
    this._batHitAt = 0.42 - 0.16;
    this.fovPunch = 5;
    this.shake = Math.max(this.shake, 0.22);
    sfx.whoosh();
    this.fx?.inkArc(this.cam, 1.7);
  }

  _meleeHit(range, dmg, radius, heavy) {
    const origin = this.cam.position.clone();
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    const hits = this._botsHit ? this._botsHit(origin, dir, range, radius) : [];
    if (!hits.length) return;
    const launch = dir.clone();
    launch.y = Math.max(launch.y, heavy ? 0.62 : 0.28);
    launch.normalize();
    for (const b of hits) {
      b.hurt(dmg, launch, heavy ? 16 : 6.5);
      this.fx?.inkBurst(b.position, 0xffffff, heavy ? 22 : 12);
      this._flashCross();
    }
    this.hitStop = heavy ? 0.07 : 0.05;
    this.shake = Math.max(this.shake, heavy ? 0.58 : 0.34);
    if (this.fx) this.fx.shake = Math.max(this.fx.shake || 0, heavy ? 0.7 : 0.4);
    if (heavy) sfx.homer();
    else sfx.thwack();
    const flash = document.getElementById('flash');
    if (flash) {
      flash.style.opacity = heavy ? '0.28' : '0.16';
      clearTimeout(this._batFlash);
      this._batFlash = setTimeout(() => { flash.style.opacity = '0'; }, 45);
    }
  }

  stopLightning() {
    this._lgOn = false;
    this.lgTick = 0;
    sfx.lgStop();
    this.fx?.setLightning(null, null, false);
  }

  _gun(dt) {
    const ch = document.getElementById('charge');
    if (ch) ch.classList.remove('on');
    const firing = this.mouseDown && !this.dead && this.cells > 0;
    if (!firing) {
      this.stopLightning();
      return;
    }
    if (!this._lgOn) {
      this._lgOn = true;
      this.lgTick = 0;
      sfx.lgStart();
    }
    this.muzzle = 1;
    this.fovPunch = Math.max(this.fovPunch, 0.55);
    this.shake = Math.max(this.shake, 0.1);

    const origin = this.cam.position.clone();
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    const range = 19;
    const hitW = this.world.raycast(origin, dir, range);
    const hitB = this._boltBot ? this._boltBot(origin, dir, range) : null;
    let hit = null, isBot = false;
    if (hitB && (!hitW || hitB.dist <= hitW.dist)) { hit = hitB; isBot = true; }
    else if (hitW) hit = hitW;
    const end = hit && hit.point
      ? hit.point.clone()
      : origin.clone().addScaledVector(dir, range);
    const muz = origin.clone()
      .addScaledVector(dir, 0.48)
      .addScaledVector(this._right, 0.18);
    muz.y -= 0.10;
    this.fx?.setLightning(muz, end, true, !!hit);

    this.lgTick -= dt;
    if (this.lgTick <= 0) {
      this.lgTick = this.overcharge > 0 ? 0.06 : 0.08;
      this.cells = Math.max(0, this.cells - 1);
      if (isBot && hit.bot) {
        const dmg = this.overcharge > 0 ? 13 : 10;
        hit.bot.hurt(dmg, dir, 1.4);
        this.fx?.sparks(end, 0xc8f4ff, 5);
        this._flashCross();
      } else if (hit) {
        this.fx?.sparks(end, 0x8ad4ff, 3);
      }
    }
    if (this.cells <= 0) this.stopLightning();
  }

  _fireBolt() {
    const origin = this.cam.position.clone();
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    origin.addScaledVector(dir, 0.4);
    // slight right/down from muzzle
    origin.addScaledVector(this._right, 0.12);
    origin.y -= 0.08;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 6, 6),
      makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 1.8 })
    );
    mesh.position.copy(origin);
    // trail
    const trail = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.04, 0.55),
      makeToonMaterial({ color: 0x0a2030, emissive: 0x1ea0ff, emissiveIntensity: 1.0 })
    );
    mesh.add(trail);
    trail.position.z = 0.2;
    this.world.scene.add(mesh);
    this.bolts.push({
      mesh, dir: dir.clone(), speed: 62, life: 1.1, origin: origin.clone(),
    });
    this.fx?.muzzle(origin, dir);
  }

  _updateBolts(dt) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      const step = b.speed * dt;
      const hitW = this.world.raycast(b.mesh.position, b.dir, step + 0.2);
      const hitB = this._boltBot ? this._boltBot(b.mesh.position, b.dir, step + 0.3) : null;
      let hit = null, isBot = false;
      if (hitB && (!hitW || hitB.dist <= hitW.dist)) { hit = hitB; isBot = true; }
      else if (hitW) hit = hitW;

      if (hit || b.life <= 0) {
        if (hit) {
          if (isBot) {
            hit.bot.hurt(11, b.dir, 2.2);
            this.fx?.inkBurst(hit.point, 0x1ea0ff, 8);
            this.fx?.sparks(hit.point, 0xe10600, 4);
            sfx.impact();
            this._flashCross();
          } else {
            this.world.addDecal(hit.point, hit.normal, this.inkTex, 0.5 + Math.random() * 0.3, 5);
            this.fx?.inkBurst(hit.point, 0xffffff, 6);
            sfx.impact();
          }
        }
        this.world.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        this.bolts.splice(i, 1);
        continue;
      }
      b.mesh.position.addScaledVector(b.dir, step);
      b.mesh.lookAt(b.mesh.position.clone().add(b.dir));
    }
  }

  _flashCross() {
    const c = document.getElementById('cross');
    if (!c) return;
    c.classList.add('hit');
    clearTimeout(this._xt);
    this._xt = setTimeout(() => c.classList.remove('hit'), 80);
  }

  _animateVM(dt, spd) {
    const bobX = Math.sin(this.bob * 2) * 0.022;
    const bobY = Math.abs(Math.sin(this.bob * 2)) * 0.026;
    const move = this.onGround ? Math.min(1, spd / 8) : 0;

    if (this.vm.bat.visible) {
      const p = this._rest.bat.pos, r = this._rest.bat.rot;
      let rx = r.x, ry = r.y, rz = r.z, px = p.x, py = p.y, pz = p.z;
      px += bobX * move; py += bobY * move + this.landDip * 0.4;
      if (this.slashT > 0) {
        const dur = this._batHeavy ? 0.42 : 0.35;
        const t0 = 1 - this.slashT / dur;
        let arc;
        if (t0 < 0.20) arc = -0.10 + (t0 / 0.20) * 0.10;
        else if (t0 < 0.50) arc = (t0 - 0.20) / 0.30;
        else arc = 1 + (t0 - 0.50) / 0.50 * 0.20;
        const heavy = this._batHeavy ? 1.12 : 1;
        rz = r.z + arc * 1.55 * heavy;
        rx = r.x - arc * 0.40;
        ry = r.y - arc * 0.18;
        py += 0.05 + arc * 0.16;
        px -= arc * 0.20;
        pz += 0.02;
      } else if (this.charging) {
        const held = Math.min(1, (this._batHeld || 0) / 0.16);
        const chg = this.charge;
        // Pull back over the right shoulder
        rz = r.z - 0.85 * held - 0.45 * chg;
        rx = r.x + 0.25 * held + 0.20 * chg;
        ry = r.y + 0.10 * chg;
        py += 0.10 * held + 0.04 * chg;
        px += 0.12 * held;
        pz += 0.10 * held + 0.04 * chg;
      }
      this.vm.bat.position.set(px, py, pz);
      this.vm.bat.rotation.set(rx, ry, rz);
    }
    if (this.vm.gun.visible) {
      const p = this._rest.gun.pos, r = this._rest.gun.rot;
      const kick = this.muzzle * 0.35;
      const firing = this._lgOn;
      this.vm.gun.position.set(
        p.x + bobX * move,
        p.y + bobY * move + this.landDip * 0.4 + (firing ? Math.sin(this.bob * 30) * 0.004 : 0),
        p.z + kick * 0.05
      );
      this.vm.gun.rotation.set(r.x - kick * 0.06, r.y, r.z);
      const coil = this.vm.gun.userData.coil;
      if (coil) coil.rotation.z += dt * (firing ? 14 : 1.2);
    }
    if (this.vm.rocket.visible) {
      const p = this._rest.rocket.pos, r = this._rest.rocket.rot;
      const kick = this.kick;
      this.vm.rocket.position.set(
        p.x + bobX * move * 0.7,
        p.y + bobY * move * 0.7 + this.landDip * 0.35,
        p.z + kick * 0.14
      );
      this.vm.rocket.rotation.set(r.x - kick * 0.28, r.y, r.z + kick * 0.06);
    }
  }

  _toast(text, color = '#f5d76e') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = text;
    toast.style.color = color;
    toast.classList.add('on');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => toast.classList.remove('on'), 1600);
  }

  eyePos() { return this.cam.position; }

  hurt(amount, from) {
    if (this.dead || this.invuln > 0) return false;
    let dmg = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.66);
      this.armor -= absorbed;
      dmg -= absorbed;
    }
    this.hp -= dmg;
    this.invuln = 0.25;
    this.hurtFlash = 0.35;
    this.fovPunch = -3;
    if (from) {
      const dir = this.pos.clone().sub(from).setY(0);
      if (dir.lengthSq() > 0.01) {
        dir.normalize();
        this.vel.x += dir.x * 3.5;
        this.vel.z += dir.z * 3.5;
      }
    }
    sfx.hurt();
    const dmgEl = document.getElementById('dmg');
    if (dmgEl) {
      dmgEl.style.opacity = '1';
      clearTimeout(this._dt);
      this._dt = setTimeout(() => { dmgEl.style.opacity = '0'; }, 180);
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      sfx.die();
      return true;
    }
    return false;
  }

  snapshot() {
    return {
      x: this.pos.x, y: this.pos.y, z: this.pos.z, eyeY: this.pos.y + 1.55,
      vx: this.vel.x, vy: this.vel.y, vz: this.vel.z,
      yaw: this.yaw, pitch: this.pitch,
      onGround: this.onGround, hp: this.hp, armor: this.armor,
      ammo: this.currentAmmo(), rockets: this.rockets, cells: this.cells,
      weapon: this.weapon, dead: this.dead,
      spd: Math.hypot(this.vel.x, this.vel.z),
      shake: this.shake,
      airTime: this.airTime,
      overcharge: this.overcharge,
    };
  }
}

export const PLAYER_Q = Q;
