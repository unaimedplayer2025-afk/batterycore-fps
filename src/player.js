// Quake-style movement, mouse look, two weapons, viewmodels.
import * as THREE from 'three';
import { makeToonMaterial, addHullOutline, inkSplatTex } from './comic.js';
import { sfx } from './audio.js';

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

    this.pos = new THREE.Vector3(0, 0, 10);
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
    this.ammo = 80;
    this.maxAmmo = 80;
    this.weapon = 1; // 1 sword, 2 gun
    this.dead = false;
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
    this.lungeT = 0;
    this.fireCool = 0;
    this.muzzle = 0;
    this.inkTex = inkSplatTex();
    this.bolts = [];

    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wish = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    this._buildViewmodels();
  }

  reset() {
    for (const b of this.bolts) this.world.scene.remove(b.mesh);
    this.bolts.length = 0;
    this.pos.set(0, 0, 10);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = true;
    this.hp = 100;
    this.armor = 0;
    this.ammo = 80;
    this.weapon = 1;
    this.dead = false;
    this.invuln = 0.6;
    this.slashT = this.slashCool = this.charge = this.lungeT = this.fireCool = 0;
    this.charging = false;
    this.mouseDown = false;
    this.bolts.length = 0;
    this.landDip = 0;
    this.keys.clear();
    this._syncCam();
    this._showWeapon();
  }

  _buildViewmodels() {
    this.vm = { sword: new THREE.Group(), gun: new THREE.Group() };

    // Lightning sword
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05),
      makeToonMaterial({ color: 0x1a1a1a }));
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.04),
      makeToonMaterial({ color: 0x111111, emissive: 0x1ea0ff, emissiveIntensity: 0.4 }));
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.72, 0.012),
      makeToonMaterial({ color: 0xc8c8c8, emissive: 0x1ea0ff, emissiveIntensity: 0.25 }));
    blade.position.y = 0.46;
    guard.position.y = 0.1;
    hilt.position.y = 0.0;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.7, 0.02),
      makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 1.2 }));
    edge.position.y = 0.46;
    const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.06),
      makeToonMaterial({ color: 0x111111, emissive: 0x1ea0ff, emissiveIntensity: 0.6 }));
    pommel.position.y = -0.1;
    this.vm.sword.add(hilt, guard, blade, edge, pommel);
    addHullOutline(blade, 0.012);
    addHullOutline(guard, 0.01);
    this.vm.sword.position.set(0.42, -0.38, -0.62);
    this.vm.sword.rotation.set(0.2, 0.05, -0.3);
    this.vm.sword.scale.setScalar(0.82);
    this.viewScene.add(this.vm.sword);
    this._swordRest = {
      pos: this.vm.sword.position.clone(),
      rot: this.vm.sword.rotation.clone(),
    };

    // Battery gun — chunky rifle, glowing cell
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.55),
      makeToonMaterial({ color: 0x222222 }));
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.38),
      makeToonMaterial({ color: 0x111111 }));
    barrel.position.set(0, 0.04, -0.4);
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.16),
      makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 1.3 }));
    cell.position.set(0.09, 0.02, 0.05);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.22),
      makeToonMaterial({ color: 0x1a1a1a }));
    stock.position.set(0, -0.06, 0.28);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.1),
      makeToonMaterial({ color: 0x111111 }));
    mag.position.set(0, -0.14, -0.05);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.08),
      makeToonMaterial({ color: 0x0a0a0a }));
    muzzle.position.set(0, 0.04, -0.6);
    this.vm.gun.add(body, barrel, cell, stock, mag, muzzle);
    addHullOutline(body, 0.015);
    addHullOutline(barrel, 0.012);
    this._muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 6),
      makeToonMaterial({ color: 0xffffff, emissive: 0x8ad4ff, emissiveIntensity: 2 })
    );
    this._muzzleFlash.position.set(0, 0.04, -0.68);
    this._muzzleFlash.visible = false;
    this.vm.gun.add(this._muzzleFlash);
    this.vm.gun.position.set(0.36, -0.30, -0.58);
    this.vm.gun.rotation.set(0.06, 0.1, 0.02);
    this.vm.gun.scale.setScalar(0.78);
    this.viewScene.add(this.vm.gun);
    this._gunRest = {
      pos: this.vm.gun.position.clone(),
      rot: this.vm.gun.rotation.clone(),
    };

    this._showWeapon();
  }

  _showWeapon() {
    this.vm.sword.visible = this.weapon === 1;
    this.vm.gun.visible = this.weapon === 2;
    const el = document.getElementById('wepLbl');
    if (el) {
      el.textContent = this.weapon === 1 ? 'SWORD' : 'BATTERY GUN';
      el.className = this.weapon === 1 ? 'sword' : '';
    }
  }

  setWeapon(n) {
    if (n !== 1 && n !== 2) return;
    if (this.weapon === n) return;
    this.weapon = n;
    this.charging = false;
    this.charge = 0;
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
      return;
    }

    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.jumpQueued = Math.max(0, this.jumpQueued - dt);
    this.slashCool = Math.max(0, this.slashCool - dt);
    this.fireCool = Math.max(0, this.fireCool - dt);
    this.muzzle = Math.max(0, this.muzzle - dt * 8);
    this._muzzleFlash.visible = this.muzzle > 0 && this.weapon === 2;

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
    if (pk === 'health') {
      this.hp = Math.min(100, this.hp + 35);
      sfx.pickup();
    } else if (pk === 'armor') {
      this.armor = Math.min(100, this.armor + 50);
      sfx.pickup();
    }

    // weapons
    if (this.weapon === 1) this._sword(dt);
    else this._gun(dt);

    if (this.lungeT > 0) {
      this.lungeT -= dt;
      this.vel.x += this._fwd.x * 28 * dt;
      this.vel.z += this._fwd.z * 28 * dt;
    }

    this._updateBolts(dt);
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

    // keep inside the yard softly
    const lim = 17.6;
    if (this.pos.x > lim) { this.pos.x = lim; if (this.vel.x > 0) this.vel.x = 0; }
    if (this.pos.x < -lim) { this.pos.x = -lim; if (this.vel.x < 0) this.vel.x = 0; }
    if (this.pos.z > lim) { this.pos.z = lim; if (this.vel.z > 0) this.vel.z = 0; }
    if (this.pos.z < -lim) { this.pos.z = -lim; if (this.vel.z < 0) this.vel.z = 0; }
    if (this.pos.y < -2) { this.pos.set(0, 0, 8); this.vel.set(0, 0, 0); }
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

  _sword(dt) {
    const ch = document.getElementById('charge');
    if (this.mouseDown && this.slashCool <= 0 && this.slashT <= 0) {
      this.charging = true;
      this.charge = Math.min(1, this.charge + dt / 0.55);
      if (ch) {
        ch.classList.add('on');
        ch.querySelector('i').style.width = (this.charge * 100) + '%';
      }
    } else if (this.charging && !this.mouseDown) {
      if (ch) ch.classList.remove('on');
      if (this.charge >= 0.85) this._doLunge();
      else this._doSlash();
      this.charging = false;
      this.charge = 0;
    } else if (!this.mouseDown) {
      if (ch) ch.classList.remove('on');
    }
    if (this.slashT > 0) this.slashT -= dt;
  }

  _doSlash() {
    this.slashT = 0.22;
    this.slashCool = 0.28;
    sfx.slash();
    this.fx?.inkArc(this.cam, 1);
    this._meleeHit(2.6, 26, 1.15, false);
  }

  _doLunge() {
    this.slashT = 0.32;
    this.slashCool = 0.55;
    this.lungeT = 0.18;
    this.fovPunch = 6;
    sfx.lunge();
    this.fx?.inkArc(this.cam, 1.7);
    this._meleeHit(3.4, 48, 1.5, true);
  }

  _meleeHit(range, dmg, radius, heavy) {
    const origin = this.cam.position.clone();
    const dir = new THREE.Vector3();
    this.cam.getWorldDirection(dir);
    const hits = this._botsHit ? this._botsHit(origin, dir, range, radius) : [];
    for (const b of hits) {
      b.hurt(dmg, dir, heavy ? 8 : 4);
      this.fx?.inkBurst(b.position, 0xffffff, heavy ? 18 : 10);
      sfx.ink();
      this._flashCross();
    }
  }

  _gun(dt) {
    const ch = document.getElementById('charge');
    if (ch) ch.classList.remove('on');
    if (this.mouseDown && this.fireCool <= 0 && this.ammo > 0) {
      this.fireCool = 0.1;
      this.ammo--;
      this.muzzle = 1;
      this.fovPunch = 1.2;
      sfx.shoot();
      this._fireBolt();
    }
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
    const bobX = Math.sin(this.bob * 2) * 0.025;
    const bobY = Math.abs(Math.sin(this.bob * 2)) * 0.03;
    const move = this.onGround ? Math.min(1, spd / 8) : 0;

    if (this.vm.sword.visible) {
      const p = this._swordRest.pos, r = this._swordRest.rot;
      let rx = r.x, ry = r.y, rz = r.z, px = p.x, py = p.y, pz = p.z;
      px += bobX * move; py += bobY * move + this.landDip * 0.4;
      if (this.slashT > 0) {
        const t = 1 - this.slashT / (this.lungeT > 0 || this.charge >= 0.85 ? 0.32 : 0.22);
        const swing = Math.sin(Math.min(1, t) * Math.PI);
        rz = r.z - swing * 1.6;
        rx = r.x - swing * 0.8;
        py += swing * 0.15;
        px -= swing * 0.1;
      } else if (this.charging) {
        rz = r.z + 0.4;
        rx = r.x + 0.3;
        py -= 0.08 * this.charge;
        pz += 0.08 * this.charge;
      }
      this.vm.sword.position.set(px, py, pz);
      this.vm.sword.rotation.set(rx, ry, rz);
    }
    if (this.vm.gun.visible) {
      const p = this._gunRest.pos, r = this._gunRest.rot;
      const kick = this.muzzle;
      this.vm.gun.position.set(
        p.x + bobX * move,
        p.y + bobY * move + this.landDip * 0.4,
        p.z + kick * 0.08
      );
      this.vm.gun.rotation.set(r.x - kick * 0.12, r.y, r.z);
    }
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
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      vx: this.vel.x, vy: this.vel.y, vz: this.vel.z,
      yaw: this.yaw, pitch: this.pitch,
      onGround: this.onGround, hp: this.hp, armor: this.armor,
      ammo: this.ammo, weapon: this.weapon, dead: this.dead,
      spd: Math.hypot(this.vel.x, this.vel.z),
    };
  }
}

export const PLAYER_Q = Q;
