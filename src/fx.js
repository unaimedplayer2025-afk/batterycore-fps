// Ink bursts, sparks, muzzle puffs, lightning timing, sword arcs.
import * as THREE from 'three';
import { makeToonMaterial } from './comic.js';
import { sfx } from './audio.js';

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
      p.vel.y -= 10 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.01, p.life / p.max);
      p.mesh.scale.setScalar(p.base * s);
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
      r.mesh.rotation.z += dt * 1.2;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 2.4);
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

  // Comic rocket explosion: ink burst, red-orange core, shockwave ring, debris, shake.
  explode(pos) {
    this.inkBurst(pos, 0x111111, 22);
    this.inkBurst(pos, 0xffffff, 14);
    this.sparks(pos, 0xe10600, 12);
    this.sparks(pos, 0xff6a20, 8);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3a12, transparent: true, depthWrite: false })
    );
    core.position.copy(pos);
    this.scene.add(core);
    this.parts.push({ mesh: core, vel: new THREE.Vector3(), life: 0.22, max: 0.22, base: 1.6 });

    const core2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, depthWrite: false })
    );
    core2.position.copy(pos);
    this.scene.add(core2);
    this.parts.push({ mesh: core2, vel: new THREE.Vector3(), life: 0.12, max: 0.12, base: 1.1 });

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf2f2f0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 24), ringMat);
    ring.position.copy(pos);
    ring.lookAt(pos.clone().add(new THREE.Vector3(0, 1, 0)));
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0.32, max: 0.32, start: 0.6, grow: 5.5 });

    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 20), ringMat.clone());
    ring2.material.color.set(0x111111);
    ring2.position.copy(pos);
    ring2.lookAt(pos.clone().add(new THREE.Vector3(0.1, 1, 0.1)));
    this.scene.add(ring2);
    this.rings.push({ mesh: ring2, life: 0.28, max: 0.28, start: 0.4, grow: 4.2 });

    for (let i = 0; i < 14; i++) {
      const shard = new THREE.Mesh(
        new THREE.BoxGeometry(0.06 + Math.random() * 0.08, 0.04, 0.03 + Math.random() * 0.05),
        new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0x111111 : 0xe8e8e8 })
      );
      shard.position.copy(pos);
      this.scene.add(shard);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        Math.random() * 7 + 2,
        (Math.random() - 0.5) * 10
      );
      this.parts.push({ mesh: shard, vel, life: 0.45 + Math.random() * 0.3, max: 0.7, base: 1 });
    }

    this.shake = Math.max(this.shake, 0.55);
    sfx.boom();
  }

  smoke(pos) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07 + Math.random() * 0.05, 6, 5),
      new THREE.MeshBasicMaterial({
        color: Math.random() < 0.4 ? 0x1a1a1a : 0x9a9a9a,
        transparent: true, depthWrite: false, opacity: 0.7,
      })
    );
    mesh.position.copy(pos);
    mesh.position.x += (Math.random() - 0.5) * 0.06;
    mesh.position.y += (Math.random() - 0.5) * 0.06;
    this.scene.add(mesh);
    this.parts.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4),
      life: 0.35 + Math.random() * 0.2,
      max: 0.5,
      base: 1.4,
    });
  }

  sparkTrail(pos) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 5, 4),
      makeToonMaterial({ color: 0xffffff, emissive: 0x8ad4ff, emissiveIntensity: 2 })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.parts.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.2, (Math.random() - 0.5) * 1.5),
      life: 0.12,
      max: 0.12,
      base: 1,
    });
  }
}
