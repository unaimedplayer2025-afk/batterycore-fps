// Sin City look: toon materials, depth+normal Sobel outlines, color isolation,
// paper grain, and lightning silhouette flashes.
import * as THREE from 'three';

export const lightU = {
  uDir: { value: new THREE.Vector3(0.45, 0.85, 0.35).normalize() },
  uAmbient: { value: 0.32 },
  uLight: { value: 1.05 },
  uFlash: { value: 0 },
  uTime: { value: 0 },
};

const TOON_VERT = /* glsl */`
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const TOON_FRAG = /* glsl */`
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform sampler2D uMap;
uniform float uUseMap;
uniform vec3 uDir;
uniform float uAmbient;
uniform float uLight;
uniform float uFlash;
uniform float uShade;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;

float bands(float ndl) {
  if (ndl > 0.58) return 1.0;
  if (ndl > 0.22) return 0.55;
  return 0.22;
}

void main() {
  vec3 n = normalize(vN);
  vec3 albedo = uColor;
  if (uUseMap > 0.5) albedo *= texture2D(uMap, vUv).rgb;

  float redness = clamp((albedo.r - max(albedo.g, albedo.b)) * 3.5, 0.0, 1.0);
  float blueness = clamp((albedo.b - max(albedo.r, albedo.g * 0.75)) * 3.5, 0.0, 1.0);
  float keep = max(redness, blueness);
  float luma = dot(albedo, vec3(0.3, 0.54, 0.16));
  luma = pow(clamp(luma, 0.0, 1.0), 0.85);
  vec3 base = mix(vec3(luma), albedo, keep);

  float ndl = max(0.0, dot(n, normalize(uDir)));
  float shade = uAmbient + uLight * bands(ndl);
  // faint cool fill from below so undersides aren't a flat void
  shade += 0.14 * max(0.0, n.y * 0.5 + 0.5);
  // ink-painted maps already carry their own shading; keep only a light kiss of form
  shade = mix(0.94, shade, uShade);
  vec3 col = base * shade;
  col += uEmissive;

  // lightning: material-side lift so unlit cracks still read
  col = mix(col, vec3(1.0) * (0.55 + 0.45 * luma), uFlash * 0.35);

  gl_FragColor = vec4(col, 1.0);
}`;

const OUTLINE_VERT = /* glsl */`
uniform float uThick;
void main() {
  vec3 pos = position + normal * uThick;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;

const OUTLINE_FRAG = /* glsl */`
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }`;

const POST_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const POST_FRAG = /* glsl */`
precision highp float;
uniform sampler2D uColor;
uniform sampler2D uData;
uniform sampler2D uGrain;
uniform vec2 uRes;
uniform float uNear;
uniform float uFar;
uniform float uFlash;
uniform float uTime;
uniform float uGrainAmt;
uniform float uEdge;
varying vec2 vUv;

float linearize(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

vec3 dataN(vec2 uv) { return texture2D(uData, uv).xyz * 2.0 - 1.0; }
float dataD(vec2 uv) { return linearize(texture2D(uData, uv).a); }

float edgeDepth(vec2 uv, vec2 px) {
  float d0 = dataD(uv);
  float e = 0.0;
  e = max(e, abs(dataD(uv + vec2(px.x, 0.0)) - d0));
  e = max(e, abs(dataD(uv - vec2(px.x, 0.0)) - d0));
  e = max(e, abs(dataD(uv + vec2(0.0, px.y)) - d0));
  e = max(e, abs(dataD(uv - vec2(0.0, px.y)) - d0));
  vec2 px2 = px * 2.0;
  e = max(e, abs(dataD(uv + vec2(px2.x, 0.0)) - d0) * 0.65);
  e = max(e, abs(dataD(uv + vec2(0.0, px2.y)) - d0) * 0.65);
  float rel = e / max(d0, 0.15);
  return smoothstep(0.03, 0.16, rel);
}

float edgeNormal(vec2 uv, vec2 px) {
  vec3 n0 = dataN(uv);
  float e = 0.0;
  e = max(e, 1.0 - dot(n0, dataN(uv + vec2(px.x, 0.0))));
  e = max(e, 1.0 - dot(n0, dataN(uv - vec2(px.x, 0.0))));
  e = max(e, 1.0 - dot(n0, dataN(uv + vec2(0.0, px.y))));
  e = max(e, 1.0 - dot(n0, dataN(uv - vec2(0.0, px.y))));
  return smoothstep(0.12, 0.45, e);
}

void main() {
  vec2 uv = vUv;
  vec3 col = texture2D(uColor, uv).rgb;

  // Isolate red / blue; crush everything else to high-contrast grey
  float redness = clamp((col.r - max(col.g, col.b)) * 3.2, 0.0, 1.0);
  float blueness = clamp((col.b - max(col.r, col.g * 0.8)) * 3.2, 0.0, 1.0);
  float keep = max(redness, blueness);
  float luma = dot(col, vec3(0.3, 0.54, 0.16));
  float crushed = 0.0;
  crushed += smoothstep(0.04, 0.12, luma) * 0.18;
  crushed += smoothstep(0.16, 0.32, luma) * 0.32;
  crushed += smoothstep(0.40, 0.58, luma) * 0.28;
  crushed += smoothstep(0.70, 0.88, luma) * 0.22;
  vec3 inked = mix(vec3(crushed), col, keep);

  vec2 px = uEdge / uRes;
  float edge = max(edgeDepth(uv, px), edgeNormal(uv, px));
  float depthRaw = texture2D(uData, uv).a;
  if (depthRaw > 0.998) edge *= 0.1;
  inked = mix(inked, vec3(0.0), clamp(edge * 1.15, 0.0, 1.0));

  // paper grain
  vec2 guv = uv * uRes / 256.0 + vec2(uTime * 0.7, uTime * 1.3);
  float g = texture2D(uGrain, guv).r;
  inked += (g - 0.5) * uGrainAmt;

  // vignette
  vec2 vc = uv * 2.0 - 1.0;
  float vig = clamp(1.0 - dot(vc, vc) * 0.22, 0.6, 1.0);
  inked *= vig;

  // lightning: white silhouettes, keep black ink lines
  vec3 sil = mix(vec3(1.0), vec3(0.0), clamp(edge * 1.35, 0.0, 1.0));
  if (depthRaw > 0.998) sil = vec3(0.04);
  inked = mix(inked, sil, uFlash);

  gl_FragColor = vec4(clamp(inked, 0.0, 1.0), 1.0);
}`;

export function makeToonMaterial({ color = 0x888888, emissive = 0x000000, map = null, emissiveIntensity = 1, shade = 1 } = {}) {
  const col = new THREE.Color(color);
  const em = new THREE.Color(emissive).multiplyScalar(emissiveIntensity);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: col },
      uEmissive: { value: em },
      uMap: { value: map },
      uUseMap: { value: map ? 1 : 0 },
      uShade: { value: shade },
      ...lightU,
    },
    vertexShader: TOON_VERT,
    fragmentShader: TOON_FRAG,
  });
  mat.toon = true;
  return mat;
}

export function makeOutlineMaterial(thick = 0.03, color = 0x000000) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uThick: { value: thick },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
    depthWrite: true,
  });
}

export function addHullOutline(mesh, thick = 0.035, color = 0x000000) {
  const geo = mesh.geometry;
  if (!geo) return null;
  const ol = new THREE.Mesh(geo, makeOutlineMaterial(thick, color));
  ol.name = 'outline';
  ol.frustumCulled = false;
  mesh.add(ol);
  return ol;
}

// Dark ink metal with a strong cool rim / backlight so silhouettes read at night.
export function makeRimToonMaterial({ color = 0x2a2a32, emissive = 0x000000, emissiveIntensity = 1, shade = 0.7, rim = 0.8 } = {}) {
  const mat = makeToonMaterial({ color, emissive, emissiveIntensity, shade });
  mat.uniforms.uRim = { value: rim };
  mat.uniforms.uBack = { value: new THREE.Vector3(0.12, 0.48, -0.86).normalize() };
  mat.fragmentShader = /* glsl */`
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform sampler2D uMap;
uniform float uUseMap;
uniform vec3 uDir;
uniform float uAmbient;
uniform float uLight;
uniform float uFlash;
uniform float uShade;
uniform float uRim;
uniform vec3 uBack;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;

float bands(float ndl) {
  if (ndl > 0.58) return 1.0;
  if (ndl > 0.22) return 0.55;
  return 0.28;
}

void main() {
  vec3 n = normalize(vN);
  vec3 albedo = uColor;
  if (uUseMap > 0.5) albedo *= texture2D(uMap, vUv).rgb;
  float redness = clamp((albedo.r - max(albedo.g, albedo.b)) * 3.5, 0.0, 1.0);
  float blueness = clamp((albedo.b - max(albedo.r, albedo.g * 0.75)) * 3.5, 0.0, 1.0);
  float keep = max(redness, blueness);
  float luma = dot(albedo, vec3(0.3, 0.54, 0.16));
  luma = pow(clamp(luma, 0.0, 1.0), 0.85);
  vec3 base = mix(vec3(luma), albedo, keep);

  float ndl = max(0.0, dot(n, normalize(uDir)));
  float shade = uAmbient + uLight * bands(ndl);
  shade += 0.16 * max(0.0, n.y * 0.5 + 0.5);
  shade = mix(0.94, shade, uShade);
  vec3 col = base * shade;
  col += uEmissive;

  vec3 viewDir = normalize(cameraPosition - vW);
  float fres = pow(clamp(1.0 - max(0.0, dot(n, viewDir)), 0.0, 1.0), 2.0);
  float backLit = pow(max(0.0, dot(n, normalize(uBack))), 1.15);
  vec3 rimCol = vec3(0.78, 0.90, 1.0);
  col += rimCol * uRim * (fres * 0.85 + backLit * 1.05);

  col = mix(col, vec3(1.0) * (0.55 + 0.45 * luma), uFlash * 0.35);
  gl_FragColor = vec4(col, 1.0);
}`;
  mat.needsUpdate = true;
  return mat;
}

let _haloTex = null;
export function haloTex() {
  if (_haloTex) return _haloTex;
  _haloTex = makeCanvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  _haloTex.wrapS = _haloTex.wrapT = THREE.ClampToEdgeWrapping;
  return _haloTex;
}

export function makeHaloSprite(color = 0x5ad8ff, scale = 2.2) {
  const mat = new THREE.SpriteMaterial({
    map: haloTex(),
    color,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.95,
    fog: false,
  });
  const spr = new THREE.Sprite(mat);
  spr.scale.setScalar(scale);
  spr.renderOrder = 5;
  return spr;
}

export function cloudCardTex() {
  return makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * s, y = 40 + Math.random() * (s - 80);
      const rx = 60 + Math.random() * 140, ry = 28 + Math.random() * 60;
      const g = 160 + (Math.random() * 80 | 0);
      const grd = ctx.createRadialGradient(x, y, 4, x, y, rx);
      grd.addColorStop(0, 'rgba(' + g + ',' + g + ',' + Math.min(255, g + 16) + ',0.85)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, Math.random() * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function makeCanvasTexture(size, draw, filter = THREE.LinearFilter) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = filter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function stoneFloorTex() {
  return makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, 0, s, s);
    const rnd = (a) => Math.random() * a;
    for (let y = 0; y < s; y += 26) {
      const off = (y / 26) % 2 === 0 ? 0 : 16;
      for (let x = -20; x < s; x += 34) {
        const g = 70 + rnd(90) | 0;
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        const w = 28 + rnd(6), h = 20 + rnd(6);
        ctx.fillRect(x + off + 2, y + 2, w, h);
        ctx.fillStyle = `rgba(255,255,255,${0.08 + rnd(0.12)})`;
        ctx.fillRect(x + off + 4, y + 3, w * 0.45, 3);
      }
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(rnd(s), rnd(s), 16 + rnd(30), 8 + rnd(14), rnd(3), 0, Math.PI * 2);
      ctx.fill();
    }
  }, THREE.NearestFilter);
}

export function stoneWallTex() {
  return makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(0, 0, s, s);
    let y = 0;
    while (y < s) {
      const rowH = 36 + (Math.random() * 16 | 0);
      let x = 0;
      const stagger = (y / 40 | 0) % 2 === 0 ? 0 : 30;
      x = -stagger;
      while (x < s) {
        const w = 50 + (Math.random() * 40 | 0);
        const g = 48 + (Math.random() * 70 | 0);
        ctx.fillStyle = `rgb(${g},${g},${g})`;
        ctx.fillRect(x + 2, y + 2, w - 3, rowH - 3);
        if (Math.random() < 0.12) {
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(x + 4, y + 3, w * 0.3, 3);
        }
        x += w;
      }
      y += rowH;
    }
    // drip stains
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 25; i++) {
      const x = Math.random() * s;
      ctx.fillRect(x, 0, 3 + Math.random() * 5, 80 + Math.random() * 200);
    }
  });
}

export function bannerTex() {
  return makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, s, s);
    // faded cloth stripes
    for (let y = 0; y < s; y++) {
      const g = 8 + (Math.sin(y * 0.2) + 1) * 4;
      ctx.fillStyle = `rgba(${g},${g},${g},0.5)`;
      ctx.fillRect(0, y, s, 1);
    }
    // templar / celtic-style cross, pale grey (not a color accent)
    ctx.strokeStyle = '#d0d0d0';
    ctx.fillStyle = '#c8c8c8';
    ctx.lineWidth = 10;
    const cx = s / 2, cy = s * 0.38, arm = 46, thick = 18;
    ctx.fillRect(cx - thick / 2, cy - arm - 10, thick, arm * 2 + 28);
    ctx.fillRect(cx - arm, cy - thick / 2, arm * 2, thick);
    // ring
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.stroke();
    // bottom edge tatter
    ctx.fillStyle = '#000';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(i * 32, s - 10 - Math.random() * 16, 16, 24);
    }
  });
}

export function inkSplatTex() {
  return makeCanvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const cx = s / 2, cy = s / 2;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 24 + Math.random() * 28;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 30 + Math.random() * 28;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function grainTex() {
  return makeCanvasTexture(256, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255 | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, THREE.NearestFilter);
}

export function padGlowTex() {
  return makeCanvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 8, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#7ecbff');
    g.addColorStop(0.4, '#1ea0ff');
    g.addColorStop(1, '#000000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

const DATA_VERT = /* glsl */`
varying vec3 vVN;
void main() {
  vVN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const DATA_FRAG = /* glsl */`
varying vec3 vVN;
void main() {
  gl_FragColor = vec4(normalize(vVN) * 0.5 + 0.5, gl_FragCoord.z);
}`;

export class ComicComposer {
  constructor(renderer, scene, camera, viewScene, viewCam) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.viewScene = viewScene;
    this.viewCam = viewCam;
    this.grainAmt = 0.1;
    this.edgeScale = 1.35;
    this.flash = 0;
    this._doData = true;

    this.colorRT = null;
    this.dataRT = null;
    this.dataMat = new THREE.ShaderMaterial({
      vertexShader: DATA_VERT,
      fragmentShader: DATA_FRAG,
    });
    this._grain = grainTex();
    this._grain.wrapS = this._grain.wrapT = THREE.RepeatWrapping;
    this._tmpColor = new THREE.Color();

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = {
      uColor: { value: null },
      uData: { value: null },
      uGrain: { value: this._grain },
      uRes: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.1 },
      uFar: { value: 160 },
      uFlash: { value: 0 },
      uTime: { value: 0 },
      uGrainAmt: { value: this.grainAmt },
      uEdge: { value: this.edgeScale },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quadScene.add(quad);
    this._setSize(1, 1, 1);
  }

  _setSize(w, h, pr) {
    w = Math.max(2, w | 0); h = Math.max(2, h | 0);
    const tw = Math.max(2, Math.round(w * pr));
    const th = Math.max(2, Math.round(h * pr));
    if (this._tw === tw && this._th === th) return;
    this._tw = tw; this._th = th;
    if (this.colorRT) { this.colorRT.dispose(); this.dataRT.dispose(); }
    this.colorRT = new THREE.WebGLRenderTarget(tw, th, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    // half-float so depth in alpha stays precise
    this.dataRT = new THREE.WebGLRenderTarget(tw, th, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      type: THREE.HalfFloatType,
    });
    this.uniforms.uColor.value = this.colorRT.texture;
    this.uniforms.uData.value = this.dataRT.texture;
    this.uniforms.uRes.value.set(tw, th);
  }

  setSize(w, h, pr) { this._setSize(w, h, pr); }

  setQuality(level) {
    this.grainAmt = level === 0 ? 0.04 : level === 1 ? 0.08 : 0.1;
    this.edgeScale = level === 0 ? 1.05 : 1.35;
    this.uniforms.uGrainAmt.value = this.grainAmt;
    this.uniforms.uEdge.value = this.edgeScale;
    this._doData = level > 0;
  }

  _blitView(target, cam) {
    if (!this.viewScene || !this.viewCam) return;
    const r = this.renderer;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.viewScene, this.viewCam);
    r.autoClear = true;
  }

  render(dt) {
    const r = this.renderer;
    const cam = this.camera;
    this.uniforms.uNear.value = cam.near;
    this.uniforms.uFar.value = cam.far;
    this.uniforms.uFlash.value = this.flash;
    this.uniforms.uTime.value += dt;
    lightU.uFlash.value = this.flash;

    r.setRenderTarget(this.colorRT);
    r.clear();
    r.render(this.scene, cam);
    this._blitView();

    r.setRenderTarget(this.dataRT);
    r.clear();
    this.scene.overrideMaterial = this.dataMat;
    r.render(this.scene, cam);
    if (this.viewScene && this.viewCam) {
      r.autoClear = false;
      r.clearDepth();
      this.viewScene.overrideMaterial = this.dataMat;
      r.render(this.viewScene, this.viewCam);
      this.viewScene.overrideMaterial = null;
      r.autoClear = true;
    }
    this.scene.overrideMaterial = null;

    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  dispose() {
    if (this.colorRT) this.colorRT.dispose();
    if (this.dataRT) this.dataRT.dispose();
  }
}

export function woodPlankTex() {
  return makeCanvasTexture(512, (ctx, s) => {
    // Desaturated gray-brown planks so the harbor stays in the ink palette.
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(0, 0, s, s);
    const rnd = (a) => Math.random() * a;
    const plankW = 42;
    for (let x = 0; x < s; x += plankW) {
      const g = 48 + (rnd(36) | 0);
      const r = g + 8, b = g - 6;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 1, 0, plankW - 3, s);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x, 0, 2, s);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 3, 0, 2, s);
      for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = `rgba(0,0,0,${0.08 + rnd(0.12)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const y0 = rnd(s);
        ctx.moveTo(x + 4 + rnd(plankW - 10), y0);
        ctx.bezierCurveTo(
          x + 8 + rnd(12), y0 + 40 + rnd(40),
          x + 6 + rnd(16), y0 + 90 + rnd(50),
          x + 5 + rnd(plankW - 12), y0 + 140 + rnd(60)
        );
        ctx.stroke();
      }
      // end joints
      for (let y = 20 + rnd(80); y < s; y += 90 + rnd(50)) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x + 1, y, plankW - 3, 3);
      }
    }
  });
}

