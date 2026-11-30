// Sub7 / John environment art: textures, UVs, and panorama skies.
import * as THREE from 'three';
import { lightU } from './comic.js?v=inkbat';

export const TILE = {
  wall: 4.0,
  floor: 1.8,
  cave: 4.5,
  wood: 2.2,
};

export function applyBoxUVs(geo, sx, sy, sz, tile = 4) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const ux = sx / tile, uy = sy / tile, uz = sz / tile;
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z; 4 verts each
  const faces = [
    [uz, uy],
    [uz, uy],
    [ux, uz],
    [ux, uz],
    [ux, uy],
    [ux, uy],
  ];
  faces.forEach(([u, v], i) => {
    const b = i * 4;
    uv.setXY(b + 0, 0, v);
    uv.setXY(b + 1, u, v);
    uv.setXY(b + 2, 0, 0);
    uv.setXY(b + 3, u, 0);
  });
  uv.needsUpdate = true;
  return geo;
}

function loadTex(loader, url, wrap) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        if (wrap) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 8;
        } else {
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        }
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.needsUpdate = true;
        resolve(t);
      },
      undefined,
      (err) => reject(err || new Error('failed to load ' + url))
    );
  });
}

export async function loadArtTextures() {
  const loader = new THREE.TextureLoader();
  const [wallCastle, wallCave, floorCobble, skyStorm, skyCave] = await Promise.all([
    loadTex(loader, 'assets/art/wall_castle_stone.webp?v=inkbat', true),
    loadTex(loader, 'assets/art/wall_crystal_cave.webp?v=inkbat', true),
    loadTex(loader, 'assets/art/floor_wet_cobblestone.webp?v=inkbat', true),
    loadTex(loader, 'assets/art/sky_storm_castle.webp?v=inkbat', false),
    loadTex(loader, 'assets/art/sky_cave_ceiling.webp?v=inkbat', false),
  ]);
  return { wallCastle, wallCave, floorCobble, skyStorm, skyCave };
}

const SKY_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */`
uniform sampler2D uMap;
uniform float uFlash;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(uMap, vUv).rgb;
  // lightning: brighten the painted sky, keep the dark ink
  float luma = dot(col, vec3(0.3, 0.54, 0.16));
  vec3 lit = col * (1.0 + 1.25 * uFlash) + vec3(0.16, 0.18, 0.22) * uFlash;
  // preserve deep blacks a little so bolts still read
  lit = mix(col, lit, mix(0.55, 1.0, luma));
  gl_FragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
}`;

export function makeSkyMaterial(map) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uFlash: lightU.uFlash,
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  return mat;
}

// Equirect seam of the source sits at u=0, which is -X on a Three.js sphere.
// Rotate so that seam sits at +Z (behind courtyard/cave spawn, who look -Z).
export function makeSkySphere(map, radius = 80) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 28),
    makeSkyMaterial(map)
  );
  mesh.rotation.y = -Math.PI / 2;
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
