// CC0 viewmodel loading / restyle, plus a procedural spiked bat and rocket.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeToonMaterial, addHullOutline, makeCanvasTexture } from './comic.js?v=inkbat';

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
  const out = { launcher: null };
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
  return out;
}



function batWoodTex() {
  if (batWoodTex._t) return batWoodTex._t;
  const tex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#ddd6c8';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 22) {
      const g = 196 + ((Math.random() * 28) | 0);
      ctx.fillStyle = `rgb(${g + 8},${g},${g - 14})`;
      ctx.fillRect(x, 0, 20, s);
      ctx.fillStyle = 'rgba(40,28,16,0.18)';
      ctx.fillRect(x, 0, 1, s);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 2, 0, 2, s);
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = `rgba(50,35,20,${0.08 + Math.random() * 0.1})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const y0 = Math.random() * s;
        ctx.moveTo(x + 3, y0);
        ctx.bezierCurveTo(x + 10, y0 + 40, x + 8, y0 + 90, x + 6, y0 + 140);
        ctx.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  batWoodTex._t = tex;
  return tex;
}

export function makeSpikedBat() {
  const g = new THREE.Group();
  const woodMap = batWoodTex();
  const wood = makeToonMaterial({ color: 0xffffff, map: woodMap, shade: 0.45 });
  const woodDark = makeToonMaterial({ color: 0x9a8c78, shade: 0.5 });
  const tape = makeToonMaterial({ color: 0xf4f2ea, shade: 0.4 });
  const tapeDark = makeToonMaterial({ color: 0xc8c4b8, shade: 0.45 });
  const steel = new THREE.MeshBasicMaterial({ color: 0xf0f0f4, fog: false, toneMapped: false });
  const iron = new THREE.MeshBasicMaterial({ color: 0x9a9aa4, fog: false, toneMapped: false });

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), woodDark);
  knob.position.y = -0.09;
  addHullOutline(knob, 0.01);
  g.add(knob);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.22, 10), woodDark);
  grip.position.y = 0.03;
  addHullOutline(grip, 0.009);
  g.add(grip);
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.028 + (i % 2) * 0.002, 0.008, 5, 10),
      i % 2 ? tapeDark : tape
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.05 + i * 0.028;
    g.add(ring);
  }

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.030, 0.56, 12), wood);
  barrel.position.y = 0.40;
  addHullOutline(barrel, 0.014);
  g.add(barrel);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), wood);
  tip.scale.set(1, 0.55, 1);
  tip.position.y = 0.68;
  addHullOutline(tip, 0.012);
  g.add(tip);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.46, 0.006),
    new THREE.MeshBasicMaterial({ color: 0xf7f7f2, fog: false, toneMapped: false })
  );
  stripe.position.set(0.058, 0.42, 0);
  g.add(stripe);

  // Steel bands under the spike cluster, so the business end reads in silhouette
  for (const y of [0.50, 0.62, 0.70]) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.066, 0.008, 5, 12),
      steel
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    addHullOutline(band, 0.004);
    g.add(band);
  }

  const spikeGeo = new THREE.ConeGeometry(0.024, 0.12, 5);
  const nailGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.07, 5);
  const up = new THREE.Vector3(0, 1, 0);
  const outward = new THREE.Vector3();
  for (let ring = 0; ring < 3; ring++) {
    const y = 0.52 + ring * 0.085;
    const n = 7;
    const off = ring * 0.32;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + off;
      const spike = new THREE.Mesh(spikeGeo, steel);
      const r = 0.066;
      spike.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      outward.set(Math.cos(a), 0.08, Math.sin(a)).normalize();
      spike.quaternion.setFromUnitVectors(up, outward);
      addHullOutline(spike, 0.006);
      g.add(spike);
    }
  }
  for (const [a, y] of [[0.4, 0.48], [2.2, 0.49], [3.8, 0.46], [5.1, 0.50]]) {
    const nail = new THREE.Mesh(nailGeo, iron);
    nail.position.set(Math.cos(a) * 0.052, y, Math.sin(a) * 0.052);
    outward.set(Math.cos(a), 0.08, Math.sin(a)).normalize();
    nail.quaternion.setFromUnitVectors(up, outward);
    g.add(nail);
  }
  return g;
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


export function makeLightningGun() {
  // Original viewmodel: steel like the launcher, a forward fork, glowing coil, cyan cell.
  const g = new THREE.Group();
  const dark = makeToonMaterial({ color: 0x6a6a74 });
  const mid = makeToonMaterial({ color: 0xc8c8d0 });
  const lite = makeToonMaterial({ color: 0xf2f2f0 });
  const cell = glowMat(0x5ad8ff);
  const hot = glowMat(0xc8f4ff);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.32), mid);
  body.position.z = 0.12;
  addHullOutline(body, 0.018);

  // Short housing that stops before the coil so the fork reads in first person
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 12), dark);
  housing.rotation.x = Math.PI / 2;
  housing.position.z = -0.10;
  addHullOutline(housing, 0.016);

  // Two long tines, stacked vertically like a tuning fork
  for (const sy of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.038, 0.42), lite);
    prong.position.set(0, sy * 0.095, -0.44);
    prong.rotation.x = sy * 0.1;
    addHullOutline(prong, 0.01);
    g.add(prong);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.38), hot);
    edge.position.set(0, sy * 0.082, -0.44);
    g.add(edge);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), hot);
    tip.position.set(0, sy * 0.14, -0.66);
    g.add(tip);
  }

  const coil = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 16), i % 2 ? hot : cell);
    ring.position.z = -0.22 - i * 0.028;
    coil.add(ring);
  }
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), hot);
  core.rotation.x = Math.PI / 2;
  core.position.z = -0.30;
  coil.add(core);
  g.add(coil);
  g.userData.coil = coil;

  const cellMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.16), cell);
  cellMesh.position.set(0.12, 0.02, 0.12);
  addHullOutline(cellMesh, 0.01);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.16, 8), dark);
  grip.position.set(0, -0.16, 0.20);
  grip.rotation.x = 0.4;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.16), dark);
  stock.position.set(0, 0.0, 0.34);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.1), mid);
  mag.position.set(0, -0.12, 0.04);

  g.add(body, housing, cellMesh, grip, stock, mag);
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

function makeCoinShell({ face, rim, emissive = 0x000000, emI = 0.4, r = 0.36 }) {
  const g = new THREE.Group();
  const faceMat = makeToonMaterial({ color: face, emissive, emissiveIntensity: emI });
  const rimMat = makeToonMaterial({ color: rim, emissive: rim, emissiveIntensity: 0.2 });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 24), faceMat);
  coin.rotation.x = Math.PI / 2;
  addHullOutline(coin, 0.02);
  const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 8, 24), rimMat);
  g.add(coin, torus);
  g.rotation.x = -0.3;
  g.scale.setScalar(1.32);
  return g;
}

function bothSides(g, fn) {
  fn(1);
  fn(-1);
}

// DOGE parody: cream coin, derpy cartoon dog (original face, not the meme photo or Ð).
export function makeBork() {
  const g = makeCoinShell({ face: 0xf3d5a0, rim: 0xc4a06a, emissive: 0xc9a227, emI: 0.28 });
  const ink = makeToonMaterial({ color: 0x1a140e });
  const tongue = makeToonMaterial({ color: 0xe06a7a, emissive: 0x8a2030, emissiveIntensity: 0.25 });
  const earM = makeToonMaterial({ color: 0x1a140e });
  bothSides(g, (side) => {
    const z = 0.05 * side;
    // floppy ears — one up, one down
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), earM);
    earL.scale.set(0.7, 1.15, 0.35);
    earL.position.set(-0.2, 0.22, z);
    earL.rotation.z = 0.7;
    const earR = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), earM);
    earR.scale.set(0.65, 1.05, 0.35);
    earR.position.set(0.22, 0.26, z);
    earR.rotation.z = -0.25;
    // derpy eyes, slightly uneven
    const eye = (x, y, s) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 8, 8), ink);
      e.scale.set(1, 1, 0.45);
      e.position.set(x, y, z);
      return e;
    };
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), ink);
    nose.scale.set(1.15, 0.8, 0.5);
    nose.position.set(0.02, -0.02, z);
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 10, Math.PI), ink);
    smile.position.set(0.02, -0.08, z);
    smile.rotation.set(0, 0, Math.PI);
    const tong = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), tongue);
    tong.scale.set(0.7, 1.15, 0.4);
    tong.position.set(0.05, -0.16, z);
    g.add(earL, earR, eye(-0.1, 0.1, 0.95), eye(0.12, 0.12, 1.15), nose, smile, tong);
  });
  return g;
}

// ETH parody: lopsided, slightly droopy diamond. Not the official Ethereum mark.
export function makeEthereal() {
  const g = makeCoinShell({ face: 0xd8d4f0, rim: 0x8a86b0, emissive: 0x6a64c8, emI: 0.35 });
  const gem = makeToonMaterial({ color: 0x6a6ad0, emissive: 0x3a38a0, emissiveIntensity: 0.55 });
  const ink = makeToonMaterial({ color: 0x161428 });
  bothSides(g, (side) => {
    const z = 0.055 * side;
    const d = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), gem);
    d.scale.set(0.85, 1.35, 0.32);
    d.rotation.z = 0.32;
    d.position.set(0.03, 0.02, z);
    addHullOutline(d, 0.012);
    // a stubbier second facet so it reads "wonky gem", not a logo
    const d2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), ink);
    d2.scale.set(0.7, 0.9, 0.28);
    d2.rotation.z = -0.2;
    d2.position.set(-0.12, -0.14, z);
    g.add(d, d2);
  });
  return g;
}

// SOL parody: smirking sun. Sol = sun, not the Solana mark.
export function makeSoul() {
  const g = makeCoinShell({ face: 0xf0a04a, rim: 0xc45a18, emissive: 0xd06010, emI: 0.45 });
  const ink = makeToonMaterial({ color: 0x2a1208 });
  const rayM = makeToonMaterial({ color: 0xffe08a, emissive: 0xffaa33, emissiveIntensity: 0.5 });
  bothSides(g, (side) => {
    const z = 0.05 * side;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16),
      makeToonMaterial({ color: 0xffe08a, emissive: 0xffaa33, emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    disc.position.z = z * 0.4;
    g.add(disc);
    for (let i = 0; i < 10; i++) {
      const len = (i % 2 === 0) ? 0.12 : 0.08;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.035, len, 4), rayM);
      const a = (i / 10) * Math.PI * 2 + 0.12;
      const rad = 0.2 + (i % 3) * 0.015;
      ray.position.set(Math.cos(a) * rad, Math.sin(a) * rad, z);
      ray.rotation.z = a - Math.PI / 2;
      g.add(ray);
    }
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), ink);
    eyeL.scale.set(1, 0.85, 0.4);
    eyeL.position.set(-0.06, 0.05, z);
    // wink
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.016, 0.03), ink);
    eyeR.position.set(0.07, 0.05, z);
    eyeR.rotation.z = -0.2;
    const smirk = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 10, Math.PI * 0.7), ink);
    smirk.position.set(0.02, -0.04, z);
    smirk.rotation.set(0, 0, -2.3);
    g.add(eyeL, eyeR, smirk);
  });
  return g;
}

// XRP parody: a cracked, ripped bold X. Not the Ripple chevron mark.
export function makeXrip() {
  const g = makeCoinShell({ face: 0xe8eef2, rim: 0x8aa0b0, emissive: 0x6a90b0, emI: 0.28 });
  const ink = makeToonMaterial({ color: 0x14181c });
  bothSides(g, (side) => {
    const z = 0.055 * side;
    // one solid stroke of the X
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.05), ink);
    a.rotation.z = 0.7;
    a.position.z = z;
    // the other stroke is split — ripped in the middle
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.05), ink);
    b1.rotation.z = -0.7;
    b1.position.set(-0.12, 0.11, z);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.05), ink);
    b2.rotation.z = -0.62;
    b2.position.set(0.13, -0.12, z);
    // jagged crack across the face
    for (const [x, y, w, rot] of [
      [0.0, 0.02, 0.16, 0.5],
      [0.08, -0.06, 0.12, -0.4],
      [-0.08, 0.08, 0.1, 0.15],
    ]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, 0.03), ink);
      c.position.set(x, y, z);
      c.rotation.z = rot;
      g.add(c);
    }
    g.add(a, b1, b2);
  });
  return g;
}

