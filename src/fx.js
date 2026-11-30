// Ink bursts, sparks, muzzle puffs, lightning timing, sword arcs.
import * as THREE from 'three';
import { makeToonMaterial } from './comic.js?v=finale';
import { sfx } from './audio.js?v=finale';

export class FX {
  constructor(scene, composer) {
    this.scene = scene;
    this.composer = composer;
    this.parts = [];
    this.arcs = [];
    this.nextFlash = 4 + Math.random() * 5;
    this.flashing = 0;
    this.thunderDelay = -1;
    this.shake = 0;
    this.rings = [];
    this.balls = [];
  }

  update(dt) {
    this.nextFlash -= dt;
    if (this.nextFlash <= 0) this.lightning();
    if (this.flashing > 0) {
      this.flashing -= dt;
      const t = Math.max(0, this.flashing);
      // sharp attack, short hold, fade
      this.composer.flash = t > 0.12 ? 1 : t / 0.12;
    } else {
      this.composer.flash = 0;
    }
    if (this.thunderDelay > 0) {
      this.thunderDelay -= dt;
      if (this.thunderDelay <= 0) sfx.thunder();
    }

    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      const grav = p.grav === undefined ? 10 : p.grav;
      p.vel.y -= grav * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.material && p.mesh.material.opacity !== undefined && p.fade) {
        p.mesh.material.opacity = Math.max(0, (p.life / p.max) * p.fade);
      }
      const s = p.expand
        ? p.base * (p.expandStart + (1 - Math.max(0, p.life / p.max)) * p.expand)
        : Math.max(0.01, p.base * (p.life / p.max));
      p.mesh.scale.setScalar(s);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        this.parts.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const k = 1 - Math.max(0, r.life / r.max);
      const s = r.start + k * r.grow;
      r.mesh.scale.set(s, s, s);
      r.mesh.material.opacity = Math.max(0, r.life / r.max) * 0.9;
      if (r.billboard && this.composer && this.composer.camera) {
        r.mesh.lookAt(this.composer.camera.position);
      } else {
        r.mesh.rotation.z += dt * 1.2;
      }
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      }
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.life -= dt;
      const k = 1 - Math.max(0, b.life / b.max);
      const s = b.start + k * b.grow;
      b.mesh.scale.setScalar(s);
      if (b.mesh.material) {
        b.mesh.material.opacity = Math.max(0, (b.life / b.max) * (b.opacity || 1));
      }
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.balls.splice(i, 1);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 1.6);
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life -= dt;
      a.mesh.material.opacity = Math.max(0, a.life / a.max);
      if (a.follow) a.follow(a.mesh);
      if (a.life <= 0) {
        this.scene.remove(a.mesh);
        a.mesh.geometry.dispose();
        a.mesh.material.dispose();
        this.arcs.splice(i, 1);
      }
    }
  }

  lightning() {
    this.flashing = 0.18;
    this.nextFlash = 6 + Math.random() * 7;
    this.thunderDelay = 0.15 + Math.random() * 0.5;
    const el = document.getElementById('flash');
    if (el) {
      el.style.opacity = '0.12';
      setTimeout(() => { el.style.opacity = '0'; }, 80);
    }
  }

  inkBurst(pos, color = 0xffffff, n = 10) {
    for (let i = 0; i < n; i++) {
      const geo = new THREE.SphereGeometry(0.05 + Math.random() * 0.07, 5, 4);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.position.x += (Math.random() - 0.5) * 0.2;
      mesh.position.y += (Math.random() - 0.5) * 0.2;
      mesh.position.z += (Math.random() - 0.5) * 0.2;
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        Math.random() * 4 + 1,
        (Math.random() - 0.5) * 6
      );
      this.parts.push({ mesh, vel, life: 0.35 + Math.random() * 0.25, max: 0.5, base: 1 });
    }
  }

  sparks(pos, color = 0xe10600, n = 6) {
    for (let i = 0; i < n; i++) {
      const geo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
      const mat = makeToonMaterial({ color: 0x110000, emissive: color, emissiveIntensity: 1.6 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 5 + 1,
        (Math.random() - 0.5) * 8
      );
      this.parts.push({ mesh, vel, life: 0.3 + Math.random() * 0.2, max: 0.45, base: 1 });
    }
  }

  muzzle(pos, dir) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 6, 6),
      makeToonMaterial({ color: 0xffffff, emissive: 0x8ad4ff, emissiveIntensity: 2 })
    );
    mesh.position.copy(pos).addScaledVector(dir, 0.2);
    this.scene.add(mesh);
    this.parts.push({
      mesh, vel: dir.clone().multiplyScalar(2), life: 0.06, max: 0.06, base: 1,
    });
  }

  inkArc(camera, scale = 1) {
    const geo = new THREE.TorusGeometry(0.85 * scale, 0.035, 5, 14, Math.PI * 0.85);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const place = (m) => {
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      m.position.copy(camera.position).addScaledVector(dir, 1.3);
      m.quaternion.copy(camera.quaternion);
      m.rotateX(-0.4);
      m.rotateY(0.5);
    };
    place(mesh);
    this.scene.add(mesh);
    this.arcs.push({ mesh, life: 0.16, max: 0.16, follow: place });
  }

  botDeath(pos) {
    this.inkBurst(pos, 0x111111, 16);
    this.inkBurst(pos, 0x000000, 8);
    this.sparks(pos, 0xe10600, 8);
    sfx.botDie();
  }

  // Quake-sized comic explosion: white flash, expanding fireball, ink smoke, shockwave, chunky sparks, shake.
  explode(pos) {
    const flashEl = document.getElementById('flash');
    if (flashEl) {
      flashEl.style.opacity = '0.55';
      setTimeout(() => { flashEl.style.opacity = '0'; }, 70);
    }

    // white flash sphere
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 1 })
    );
    flash.position.copy(pos);
    this.scene.add(flash);
    this.balls.push({ mesh: flash, life: 0.10, max: 0.10, start: 1.0, grow: 3.5, opacity: 1 });

    // orange-red fireball that expands and fades
    const fire = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, depthWrite: false, opacity: 0.95 })
    );
    fire.position.copy(pos);
    this.scene.add(fire);
    this.balls.push({ mesh: fire, life: 0.38, max: 0.38, start: 1.0, grow: 6.5, opacity: 0.95 });

    const hot = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, depthWrite: false, opacity: 1 })
    );
    hot.position.copy(pos);
    this.scene.add(hot);
    this.balls.push({ mesh: hot, life: 0.18, max: 0.18, start: 0.8, grow: 3.2, opacity: 1 });

    // black ink smoke puffs
    for (let i = 0; i < 16; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.22 + Math.random() * 0.18, 7, 6),
        new THREE.MeshBasicMaterial({
          color: Math.random() < 0.7 ? 0x111111 : 0x2a2a2a,
          transparent: true, depthWrite: false, opacity: 0.85,
        })
      );
      puff.position.copy(pos);
      puff.position.x += (Math.random() - 0.5) * 0.5;
      puff.position.y += Math.random() * 0.3;
      puff.position.z += (Math.random() - 0.5) * 0.5;
      this.scene.add(puff);
      this.parts.push({
        mesh: puff,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3.2, 1.2 + Math.random() * 2.4, (Math.random() - 0.5) * 3.2),
        life: 0.55 + Math.random() * 0.4,
        max: 0.95,
        base: 1.6,
        expand: 1.8,
        expandStart: 1,
        grav: 1.2,
        fade: 0.85,
      });
    }

    this.inkBurst(pos, 0x111111, 18);
    this.inkBurst(pos, 0xffffff, 10);

    // chunky sparks
    for (let i = 0; i < 22; i++) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(0.08 + Math.random() * 0.12, 0.05, 0.18 + Math.random() * 0.16),
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffc070 : (i % 3 === 1 ? 0xff3a10 : 0xf2f2f0),
        })
      );
      shard.position.copy(pos);
      this.scene.add(shard);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 16,
        Math.random() * 11 + 3,
        (Math.random() - 0.5) * 16
      );
      this.parts.push({ mesh: shard, vel, life: 0.5 + Math.random() * 0.35, max: 0.85, base: 1, grav: 18 });
    }

    // clear shockwave rings
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.85, 32), ringMat);
    ring.position.copy(pos);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0.45, max: 0.45, start: 0.5, grow: 9.5 });

    const ring2 = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.58, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff6a20, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false,
      })
    );
    ring2.position.copy(pos);
    ring2.rotation.x = -Math.PI / 2;
    this.scene.add(ring2);
    this.rings.push({ mesh: ring2, life: 0.32, max: 0.32, start: 0.4, grow: 7.0 });

    const ring3 = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false,
      })
    );
    ring3.position.copy(pos);
    ring3.position.y += 0.4;
    this.scene.add(ring3);
    this.rings.push({ mesh: ring3, life: 0.4, max: 0.4, start: 0.6, grow: 8.0, billboard: true });

    this.shake = Math.max(this.shake, 1.15);
    sfx.boom();
  }

  smoke(pos) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14 + Math.random() * 0.1, 6, 5),
      new THREE.MeshBasicMaterial({
        color: Math.random() < 0.55 ? 0x1a1a1a : 0x6a6a6a,
        transparent: true, depthWrite: false, opacity: 0.8,
      })
    );
    mesh.position.copy(pos);
    mesh.position.x += (Math.random() - 0.5) * 0.1;
    mesh.position.y += (Math.random() - 0.5) * 0.1;
    this.scene.add(mesh);
    this.parts.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.7, (Math.random() - 0.5) * 0.5),
      life: 0.55 + Math.random() * 0.3,
      max: 0.85,
      base: 1.8,
      expand: 1.4,
      expandStart: 1,
      grav: 0.4,
      fade: 0.8,
    });
  }

  sparkTrail(pos) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.08),
      new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0xffc070 : 0x8ad4ff })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.parts.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, Math.random() * 1.6, (Math.random() - 0.5) * 2.2),
      life: 0.18,
      max: 0.18,
      base: 1,
      grav: 4,
    });
  }

  // Jagged, flickering comic lightning beam. from/to are world-space points.
  setLightning(from, to, active, impact = false) {
    if (!this._beam) {
      const group = new THREE.Group();
      const mats = [
        new THREE.MeshBasicMaterial({ color: 0x111111, depthWrite: false }),
        new THREE.MeshBasicMaterial({ color: 0x1ea0ff, depthWrite: false }),
        new THREE.MeshBasicMaterial({ color: 0xf4fbff, depthWrite: false }),
      ];
      const widths = [0.055, 0.028, 0.012];
      const layers = [];
      const SEGS = 14;
      for (let L = 0; L < 3; L++) {
        const segs = [];
        for (let i = 0; i < SEGS; i++) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 5), mats[L]);
          m.visible = false;
          segs.push(m);
          group.add(m);
        }
        layers.push({ segs, width: widths[L] });
      }
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xf4fbff, depthWrite: false })
      );
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.1),
        new THREE.MeshBasicMaterial({ color: 0x1ea0ff, depthWrite: false })
      );
      spark.visible = star.visible = false;
      group.add(spark, star);
      this.scene.add(group);
      this._beam = { group, layers, spark, star, y: new THREE.Vector3(0, 1, 0) };
    }
    const b = this._beam;
    b.group.visible = !!active && !!from && !!to;
    if (!b.group.visible) {
      b.spark.visible = b.star.visible = false;
      return;
    }
    const dir = to.clone().sub(from);
    const len = dir.length();
    if (len < 0.05) {
      b.group.visible = false;
      return;
    }
    dir.multiplyScalar(1 / len);
    const up = Math.abs(dir.y) < 0.9 ? b.y : new THREE.Vector3(1, 0, 0);
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();
    const u = new THREE.Vector3().crossVectors(right, dir).normalize();
    const segs = b.layers[0].segs.length;
    const jag = 0.11 + Math.random() * 0.06;
    // shared jagged polyline, each layer slightly offset
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = from.clone().addScaledVector(dir, t * len);
      if (i > 0 && i < segs) {
        const fall = Math.sin(t * Math.PI); // quieter near the ends
        p.addScaledVector(right, (Math.random() - 0.5) * 2 * jag * fall);
        p.addScaledVector(u, (Math.random() - 0.5) * 2 * jag * fall);
      }
      pts.push(p);
    }
    for (let L = 0; L < b.layers.length; L++) {
      const layer = b.layers[L];
      const off = L === 0 ? 0.012 : (L === 1 ? 0.004 : 0);
      for (let i = 0; i < segs; i++) {
        const a = pts[i], c = pts[i + 1];
        const mid = a.clone().add(c).multiplyScalar(0.5);
        if (off) {
          mid.addScaledVector(right, (Math.random() - 0.5) * off);
          mid.addScaledVector(u, (Math.random() - 0.5) * off);
        }
        const d = c.clone().sub(a);
        const slen = Math.max(0.02, d.length());
        d.multiplyScalar(1 / slen);
        const mesh = layer.segs[i];
        mesh.visible = true;
        mesh.position.copy(mid);
        mesh.scale.set(layer.width, slen, layer.width);
        mesh.quaternion.setFromUnitVectors(b.y, d);
      }
    }
    b.spark.visible = b.star.visible = !!impact;
    if (impact) {
      const s = 0.7 + Math.random() * 0.8;
      b.spark.position.copy(to);
      b.spark.scale.setScalar(s);
      b.star.position.copy(to);
      b.star.rotation.set(Math.random(), Math.random(), Math.random());
      b.star.scale.setScalar(0.8 + Math.random() * 0.7);
    }
  }

  shockRing(pos, color = 0xe10600, grow = 12, life = 0.7, start = 0.4) {
    const geo = new THREE.RingGeometry(0.45, 0.62, 32);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos);
    mesh.position.y = (pos.y ?? 0) + 0.06;
    this.scene.add(mesh);
    this.rings.push({ mesh, life, max: life, start, grow });
  }

  fireBurst(pos, dir, n = 10) {
    const d = dir ? dir.clone().normalize() : new THREE.Vector3(0, 0, -1);
    for (let i = 0; i < n; i++) {
      const geo = new THREE.SphereGeometry(0.08 + Math.random() * 0.1, 5, 4);
      const mat = new THREE.MeshBasicMaterial({
        color: Math.random() < 0.35 ? 0xffffff : 0xe10600,
        transparent: true, depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const vel = d.clone().multiplyScalar(6 + Math.random() * 8);
      vel.x += (Math.random() - 0.5) * 5;
      vel.y += Math.random() * 3 + 0.4;
      vel.z += (Math.random() - 0.5) * 5;
      this.parts.push({ mesh, vel, life: 0.28 + Math.random() * 0.22, max: 0.45, base: 1, fade: 1 });
    }
  }

  warnDisc(pos, radius = 2.2, color = 0xe10600, life = 0.9) {
    const geo = new THREE.RingGeometry(Math.max(0.05, radius - 0.18), radius, 28);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos);
    mesh.position.y += 0.07;
    this.scene.add(mesh);
    this.rings.push({ mesh, life, max: life, start: radius, grow: 0.15 });
  }
}
