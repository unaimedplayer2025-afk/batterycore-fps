// CC0 viewmodel loading / restyle, plus a procedural lightning sword and rocket.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeToonMaterial, addHullOutline } from './comic.js';

const loader = new GLTFLoader();

function loadGLB(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

function restyleMaterials(root, palette = 'gun') {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = false;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    const mapped = list.map((mat) => styleFrom(mat, palette));
    obj.material = Array.isArray(obj.material) ? mapped : mapped[0];
    addHullOutline(obj, palette === 'launcher' ? 0.02 : 0.012);
  });
}

function styleFrom(mat, palette = 'gun') {
  const name = ((mat && mat.name) || '').toLowerCase();
  const c = new THREE.Color();
  if (mat && mat.color) c.copy(mat.color);
  else if (mat && mat.baseColorFactor) c.fromArray(mat.baseColorFactor);
  const isAccent = name.includes('red') || name.includes('main') ||
    (c.r > 0.3 && c.r > c.g * 1.4 && c.r > c.b * 1.4);
  if (palette === 'launcher') {
    if (isAccent) {
      return makeToonMaterial({ color: 0x061018, emissive: 0x5ad4ff, emissiveIntensity: 2.4 });
    }
    if (name.includes('white')) return makeToonMaterial({ color: 0xf2f2f0 });
    if (name.includes('black')) return makeToonMaterial({ color: 0x5c5c66 });
    if (name.includes('dark')) return makeToonMaterial({ color: 0x8a8a94 });
    // lift all remaining metal to light steel / white so the gun reads in a dark courtyard
    const luma = c.r * 0.3 + c.g * 0.5 + c.b * 0.2;
    return makeToonMaterial({ color: luma > 0.25 ? 0xf0f0f2 : 0xc8c8d0 });
  }
  if (isAccent) {
    return makeToonMaterial({ color: 0x061018, emissive: 0x1ea0ff, emissiveIntensity: 1.25 });
  }
  if (name.includes('white')) {
    return makeToonMaterial({ color: 0xc8c8c8 });
  }
  if (name.includes('black')) {
    return makeToonMaterial({ color: 0x141414 });
  }
  if (name.includes('dark')) {
    return makeToonMaterial({ color: 0x2a2a2a });
  }
  const luma = c.r * 0.3 + c.g * 0.5 + c.b * 0.2;
  const g = luma > 0.12 ? 0xb0b0b8 : 0x5c5c64;
  return makeToonMaterial({ color: g });
}

// Models were exported with the barrel along -X. Rotate so barrel points down camera -Z.
function wrapLoaded(scene, scale, palette) {
  restyleMaterials(scene, palette);
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.add(scene);
  inner.rotation.y = -Math.PI / 2;
  g.add(inner);
  g.scale.setScalar(scale);
  return g;
}

function glowMat(color = 0x4ad0ff) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}

function addBatteryCell(group, pos, size) {
  const cell = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), glowMat(0x5ad8ff));
  cell.position.set(pos[0], pos[1], pos[2]);
  addHullOutline(cell, 0.012);
  group.add(cell);
  return cell;
}

export async function loadWeaponModels() {
  const out = { launcher: null, rifle: null };
  try {
    const gltf = await loadGLB('assets/models/launcher.glb');
    out.launcher = wrapLoaded(gltf.scene, 1, 'launcher');
    const inner = out.launcher.children[0].children[0];
    // original space: X along the barrel, Y up, Z side — sit the cell on the receiver
    addBatteryCell(inner, [0.02, 0.22, 0.18], [0.22, 0.16, 0.14]);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 18), glowMat(0x7ae0ff));
    rim.rotation.y = Math.PI / 2;
    rim.position.set(-0.42, 0.02, 0);
    inner.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 8, 16), glowMat(0x5ad8ff));
    rim2.rotation.y = Math.PI / 2;
    rim2.position.set(0.12, 0.08, 0.0);
    inner.add(rim2);
  } catch (e) {
    console.warn('launcher model failed, using procedural', e);
  }
  try {
    const gltf = await loadGLB('assets/models/scifi_rifle.glb');
    out.rifle = wrapLoaded(gltf.scene, 0.85, 'gun');
    addBatteryCell(out.rifle.children[0].children[0], [0.0, 0.12, 0.08], [0.14, 0.08, 0.08]);
  } catch (e) {
    console.warn('rifle model failed, using procedural', e);
  }
  return out;
}

export function makeLightningSword() {
  const g = new THREE.Group();
  const steel = makeToonMaterial({ color: 0xd4d4d8, emissive: 0x1ea0ff, emissiveIntensity: 0.12 });
  const dark = makeToonMaterial({ color: 0x1a1a1a });
  const wrap = makeToonMaterial({ color: 0x2a2a30 });
  const glow = makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 1.35 });

  const blade = new THREE.Mesh(makeBladeGeo(0.62, 0.10, 0.028), steel);
  blade.position.y = 0.135;
  addHullOutline(blade, 0.01);
  const edge = new THREE.Mesh(makeBladeGeo(0.63, 0.03, 0.036), glow);
  edge.position.y = 0.135;

  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.028, 10), dark);
  guard.position.y = 0.12;
  guard.rotation.z = Math.PI / 2;
  addHullOutline(guard, 0.008);
  const guardWing = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.2, 8), dark);
  guardWing.position.y = 0.12;
  guardWing.rotation.z = Math.PI / 2;
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), glow);
  gem.position.y = 0.125;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.16, 10), wrap);
  grip.position.y = 0.02;
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.004, 5, 10), dark);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.04 + i * 0.028;
    g.add(ring);
  }
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), dark);
  pommel.position.y = -0.08;
  const pommelGem = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), glow);
  pommelGem.position.y = -0.08;

  g.add(blade, edge, guard, guardWing, gem, grip, pommel, pommelGem);
  return g;
}

function makeBladeGeo(len, width, thick) {
  const segs = 10;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = t * len;
    // taper, sharper near the tip
    const w = width * Math.pow(1 - t, 0.55);
    const th = thick * Math.pow(1 - t, 0.4);
    // diamond cross-section: +X, +Z, -X, -Z
    const pts = [
      [w, y, 0],
      [0, y, th],
      [-w, y, 0],
      [0, y, -th],
    ];
    for (let k = 0; k < 4; k++) { pos.push(...pts[k]); uvs.push(k / 4, t); }
  }
  // tip cap already a point-ish at last ring (w ~ 0)
  for (let i = 0; i < segs; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      idx.push(a + k, b + k, b + k2);
      idx.push(a + k, b + k2, a + k2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function makeProceduralLauncher() {
  const g = new THREE.Group();
  const dark = makeToonMaterial({ color: 0x6a6a74 });
  const mid = makeToonMaterial({ color: 0xc8c8d0 });
  const lite = makeToonMaterial({ color: 0xf2f2f0 });
  const cell = glowMat(0x5ad8ff);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.62, 14), mid);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.12;
  addHullOutline(barrel, 0.02);
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.1, 14), dark);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.z = -0.46;
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 12),
    makeToonMaterial({ color: 0x050505 }));
  bore.rotation.x = Math.PI / 2;
  bore.position.z = -0.51;

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.32, 12), dark);
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.22;
  addHullOutline(body, 0.02);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 10), lite);
  tube.position.set(0.09, 0.02, 0.05);
  tube.rotation.x = Math.PI / 2;

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.18), mid);
  mag.position.set(0, -0.12, 0.12);
  const cellMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.14), cell);
  cellMesh.position.set(0.11, 0.0, 0.18);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.16, 8), dark);
  grip.position.set(0, -0.16, 0.28);
  grip.rotation.x = 0.4;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.16), dark);
  stock.position.set(0, 0.0, 0.42);

  g.add(barrel, muzzle, bore, body, tube, mag, cellMesh, grip, stock);
  return g;
}

export function makeProceduralRifle() {
  const g = new THREE.Group();
  const dark = makeToonMaterial({ color: 0x1a1a1a });
  const mid = makeToonMaterial({ color: 0x3a3a3a });
  const cell = makeToonMaterial({ color: 0x061018, emissive: 0x1ea0ff, emissiveIntensity: 1.25 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.42, 10), mid);
  body.rotation.x = Math.PI / 2;
  addHullOutline(body, 0.01);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.32, 10), dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.32;
  const cellM = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.12), cell);
  cellM.position.set(0.05, 0.01, 0.02);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.16), dark);
  stock.position.set(0, -0.02, 0.26);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.07), dark);
  mag.position.set(0, -0.08, -0.02);
  g.add(body, barrel, cellM, stock, mag);
  return g;
}

export function makeRocketMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 0.28, 10),
    makeToonMaterial({ color: 0x2a2a30, emissive: 0x1ea0ff, emissiveIntensity: 0.15 })
  );
  body.rotation.x = Math.PI / 2;
  addHullOutline(body, 0.01);
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.12, 10),
    makeToonMaterial({ color: 0x6a6a72 })
  );
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -0.2;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.048, 0.012, 6, 10),
    makeToonMaterial({ color: 0x041018, emissive: 0x1ea0ff, emissiveIntensity: 1.4 })
  );
  ring.position.z = 0.1;
  const exhaust = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 6),
    makeToonMaterial({ color: 0xffffff, emissive: 0x8ad4ff, emissiveIntensity: 2 })
  );
  exhaust.position.z = 0.16;
  g.add(body, nose, ring, exhaust);
  g.userData.exhaust = exhaust;
  return g;
}

export function makeRocketCrate() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.55),
    makeToonMaterial({ color: 0x3a3a40 }));
  addHullOutline(box, 0.02);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.52),
    makeToonMaterial({ color: 0x5a5a64 }));
  lid.position.y = 0.22;
  const cell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28),
    makeToonMaterial({ color: 0x061018, emissive: 0x4ad0ff, emissiveIntensity: 2.2 }));
  cell.position.y = 0.32;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8),
    makeToonMaterial({ color: 0x888890 }));
  tube.position.y = 0.48;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 8),
    makeToonMaterial({ color: 0x061018, emissive: 0x4ad0ff, emissiveIntensity: 1.6 }));
  nose.position.y = 0.64;
  g.add(box, lid, cell, tube, nose);
  g.scale.setScalar(1.15);
  return g;
}

// Parody gold coin: a chunky "B" whose two bumps read as a cheeky cartoon butt.
export function makeButcoin() {
  const g = new THREE.Group();
  const gold = makeToonMaterial({ color: 0xf5d76e, emissive: 0xc9a227, emissiveIntensity: 0.55 });
  const darkGold = makeToonMaterial({ color: 0xb8860b, emissive: 0x8a6410, emissiveIntensity: 0.25 });
  const ink = makeToonMaterial({ color: 0x1a1208 });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 24), gold);
  coin.rotation.x = Math.PI / 2;
  addHullOutline(coin, 0.02);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 24), darkGold);
  g.add(coin, rim);
  // spine of the B
  const stamp = (side) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.06), ink);
    bar.position.set(-0.08, 0, 0.05 * side);
    g.add(bar);
    // two cheeky bumps = the B bowls
    for (const y of [0.11, -0.11]) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), ink);
      c.scale.set(1.15, 0.95, 0.45);
      c.position.set(0.05, y, 0.05 * side);
      g.add(c);
    }
  };
  stamp(1);
  stamp(-1);
  g.rotation.x = -0.3;
  g.scale.setScalar(1.35);
  return g;
}
