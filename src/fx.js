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
}
