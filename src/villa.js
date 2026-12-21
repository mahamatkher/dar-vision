// Villa A-01, visite 3D. Source : scène Villa A-01 de Dar Vision.
// Modifié pour le site : pilotable par la page, objets regroupés, qualité automatique. Compiler : node tools/build-villa.mjs
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export async function start(host, { base = 'villa/', low = false, reduce = false, cars = true, ...cb } = {}) {
const SKY_ROT = -1.6, ENV_ROT = 2.2, CAR_ROT = 0;

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: low, powerPreference: 'high-performance' });
let W = Math.max(1, host.clientWidth), H = Math.max(1, host.clientHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.25 : 1.5));
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 600);

// everything loads through one manager; the tour starts when it is done
const LM = new THREE.LoadingManager();
const allLoaded = new Promise(r => { LM.onLoad = r; });
LM.onProgress = (u, a, b) => cb.progress && cb.progress(a / b);
const TL = new THREE.TextureLoader(LM);
function tex(p, { srgb = true, rot = 0 } = {}) {
  const t = TL.load(base + 'tex/' + p.replace(/\.\w+$/, '.webp'));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rot) { t.center.set(0.5, 0.5); t.rotation = rot; }
  return t;
}
// sunset sky backdrop (painted panorama) + real HDR photo lighting
const skyTex = TL.load(base + 'tex/sky.webp');
skyTex.mapping = THREE.EquirectangularReflectionMapping; skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex; scene.backgroundIntensity = 1.35;
scene.backgroundRotation.set(0, SKY_ROT, 0);
TL.load(base + 'tex/env.webp', t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; scene.environment = t; });
scene.environmentIntensity = 1.3;
scene.environmentRotation.set(0, ENV_ROT, 0);
scene.fog = new THREE.Fog(0x8f6f6c, 40, 230);

// lights: low warm sun from behind-left, soft sky fill
scene.add(new THREE.HemisphereLight(0xffd2b0, 0x2a2420, 0.3));
const sun = new THREE.DirectionalLight(0xffa860, 2.4);
sun.position.set(-40, 11, -46);
sun.castShadow = true; sun.shadow.mapSize.set(low ? 2048 : 4096, low ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 180 });
sun.target.position.set(-2, 0, -12); scene.add(sun.target);
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
scene.add(sun);

// ---------- procedural textures ----------
function canvasTex(w, h, draw, rep = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const T = {
  glow: canvasTex(128, 256, (g, w, h) => {
    // wall-wash: bright spot at centre fading up and down
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, h / 2);
    gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.25, 'rgba(255,190,110,.45)'); gr.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }),
  curtain: canvasTex(256, 64, (g, w, h) => {
    for (let x = 0; x < w; x++) { const v = 200 + Math.sin(x / w * Math.PI * 16) * 30; g.fillStyle = `rgb(${v},${v - 12},${v - 30})`; g.fillRect(x, 0, 1, h); }
  }),
};

// ---------- materials ----------
const M = {
  white: new THREE.MeshStandardMaterial({ map: tex('plaster.jpg'), bumpMap: tex('plaster_bump.jpg', { srgb: false }), bumpScale: 0.5, roughness: 0.78 }),
  stone: new THREE.MeshStandardMaterial({ map: tex('stone.jpg'), bumpMap: tex('stone_bump.jpg', { srgb: false }), bumpScale: 1.2, roughness: 0.72 }),
  wood: new THREE.MeshStandardMaterial({ map: tex('wood.jpg', { rot: Math.PI / 2 }), bumpMap: tex('wood_bump.jpg', { srgb: false, rot: Math.PI / 2 }), roughnessMap: tex('wood_rough.jpg', { srgb: false, rot: Math.PI / 2 }), color: 0xb0784c, roughness: 0.9, bumpScale: 0.6 }),
  soffit: new THREE.MeshStandardMaterial({ map: tex('wood.jpg'), bumpMap: tex('wood_bump.jpg', { srgb: false }), color: 0xd09a68, roughness: 0.6, bumpScale: 0.4 }),
  darkSoffit: new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.7 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.35, metalness: 0.8 }),
  brick: new THREE.MeshStandardMaterial({ map: tex('brick.jpg'), bumpMap: tex('brick_bump.jpg', { srgb: false }), color: 0x7a5a4c, roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x8090a0, roughness: 0.04, metalness: 0.9, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 0.7 }),
  rail: new THREE.MeshStandardMaterial({ color: 0xbfd4d8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.18, depthWrite: false }),
  marble: new THREE.MeshPhysicalMaterial({ map: tex('marble.jpg'), color: 0xcfc6ba, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }),
  paver: new THREE.MeshStandardMaterial({ map: tex('paver.jpg'), bumpMap: tex('paver_bump.jpg', { srgb: false }), roughness: 0.32, bumpScale: 0.8 }),
  step: new THREE.MeshStandardMaterial({ color: 0xbab3a9, roughness: 0.45 }),
  grass: new THREE.MeshStandardMaterial({ map: tex('grass.jpg'), color: 0x9aa880, roughness: 1 }),
  asphalt: new THREE.MeshStandardMaterial({ map: tex('asphalt.jpg'), roughnessMap: tex('wet_rough.jpg', { srgb: false }), roughness: 1, metalness: 0 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x5f5a55, roughness: 1 }),
  fabricLight: new THREE.MeshStandardMaterial({ color: 0xd8cdbf, roughness: 1 }),
  rug: new THREE.MeshStandardMaterial({ color: 0x9b8b78, roughness: 1 }),
  darkStone: new THREE.MeshPhysicalMaterial({ color: 0x3a342f, roughness: 0.2, clearcoat: 1 }),
  wallPanel: new THREE.MeshStandardMaterial({ color: 0x8d8174, roughness: 0.8 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0xd9d1c6, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ map: tex('leaves.png'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, color: 0xd8e0c8 }),
  leaf2: new THREE.MeshStandardMaterial({ map: tex('leaves.png'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, color: 0xb8c890 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 1 }),
  pot: new THREE.MeshStandardMaterial({ color: 0x9e958a, roughness: 0.6 }),
  curtain: new THREE.MeshStandardMaterial({ map: T.curtain, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
  led: new THREE.MeshBasicMaterial({ color: 0xfff1d6 }),
  ledWarm: new THREE.MeshBasicMaterial({ color: 0xffc070 }),
  bulb: new THREE.MeshBasicMaterial({ color: 0xffd08a }),
  glow: new THREE.MeshBasicMaterial({ map: T.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }),
  car1: new THREE.MeshPhysicalMaterial({ color: 0x14161a, roughness: 0.2, metalness: 0.6, clearcoat: 1 }),
  car2: new THREE.MeshPhysicalMaterial({ color: 0xc9ccd0, roughness: 0.25, metalness: 0.8, clearcoat: 1 }),
  tyre: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }),
  signBox: new THREE.MeshStandardMaterial({ color: 0x3b3430, roughness: 0.6, metalness: 0.4 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x8b8680, roughness: 0.95, flatShading: true }),
};
M.iwall = M.white.clone(); M.iwall.color.set(0xf6efe6); M.iwall.envMapIntensity = 0.3;
M.woodFloor = new THREE.MeshStandardMaterial({ map: tex('wood.jpg'), bumpMap: tex('wood_bump.jpg', { srgb: false }), roughnessMap: tex('wood_rough.jpg', { srgb: false }), color: 0xd8b08a, roughness: 0.7, bumpScale: 0.3, envMapIntensity: 0.3 });
Object.assign(M, {
  sheet: new THREE.MeshStandardMaterial({ color: 0xf2eee8, roughness: 1, envMapIntensity: 0.3 }),
  throw: new THREE.MeshStandardMaterial({ color: 0x8b7865, roughness: 1, envMapIntensity: 0.3 }),
  headboard: new THREE.MeshStandardMaterial({ color: 0x6d635a, roughness: 1, envMapIntensity: 0.3 }),
  cabinet: new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.45, envMapIntensity: 0.4 }),
  porcelain: new THREE.MeshPhysicalMaterial({ color: 0xf7f5f0, roughness: 0.15, clearcoat: 1, envMapIntensity: 0.4 }),
  majlis: new THREE.MeshStandardMaterial({ color: 0xd9c9ad, roughness: 1, envMapIntensity: 0.3 }),
  majlisAccent: new THREE.MeshStandardMaterial({ color: 0x7e2a2c, roughness: 1, envMapIntensity: 0.3 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a05a, roughness: 0.3, metalness: 1, envMapIntensity: 0.6 }),
  shade: new THREE.MeshStandardMaterial({ color: 0xfff3dd, emissive: 0xffd9a0, emissiveIntensity: 1.4, side: THREE.DoubleSide }),
  lantern: new THREE.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffc070, emissiveIntensity: 1.6 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.02, metalness: 1, envMapIntensity: 0.5 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.12, metalness: 0.5 }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x2b9db0, roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.72 }),
  poolTile: new THREE.MeshStandardMaterial({ color: 0x4fb6c4, emissive: 0x1aa0b8, emissiveIntensity: 0.45, roughness: 0.4 }),
  rugMajlis: new THREE.MeshStandardMaterial({ map: tex('rug.jpg'), color: 0xb8a090, roughness: 1, envMapIntensity: 0.3 }),
});
M.art = [0, 1, 2].map(i => new THREE.MeshStandardMaterial({ map: tex('art' + i + '.jpg'), roughness: 0.9, envMapIntensity: 0.3 }));
// textured materials get per-box repeat so the pattern keeps real-world scale
const SCALED = { white: [2, 2], iwall: [2, 2], woodFloor: [1.6, 1.6], stone: [2.4, 2.4], wood: [1.6, 1.6], soffit: [1.6, 1.6], paver: [4, 4], grass: [5, 5], asphalt: [6, 6], marble: [2.4, 2.4], brick: [2.5, 2.5] };
const matCache = {};
function scaledMat(name, u, v) {
  const key = name + ':' + u.toFixed(1) + ':' + v.toFixed(1);
  if (!matCache[key]) {
    const m = M[name].clone(); const s = SCALED[name];
    for (const k of ['map', 'bumpMap', 'roughnessMap']) if (m[k]) { m[k] = m[k].clone(); m[k].repeat.set(Math.max(u / s[0], .2), Math.max(v / s[1], .2)); }
    matCache[key] = m;
  }
  return matCache[key];
}

// ---------- builders ----------
const world = new THREE.Group(); scene.add(world);
function B(x0, x1, y0, y1, z0, z1, mat, opts = {}) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  let m = M[mat] || mat;
  if (typeof mat === 'string' && SCALED[mat]) m = scaledMat(mat, Math.max(w, d), opts.horiz ? Math.min(w, d) : h);
  const mn = Math.min(w, h, d);
  const geo = (mn > 0.06 && !m.transparent && !m.isMeshBasicMaterial) ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.025, mn / 3)) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.castShadow = opts.cast !== false && !(m.transparent); mesh.receiveShadow = true;
  (opts.parent || world).add(mesh);
  return mesh;
}
function plane(x0, x1, z0, z1, y, mat) {
  const w = x1 - x0, d = z1 - z0;
  const m = typeof mat === 'string' && SCALED[mat] ? scaledMat(mat, w, d) : (M[mat] || mat);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); p.receiveShadow = true; world.add(p); return p;
}
// glowing wall-wash: plane facing +z (or rotated) just in front of a wall
function wash(x, y, z, w = 0.9, h = 2.2, rotY = 0, op = 0.9) {
  const m = M.glow.clone(); m.opacity = op;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.position.set(x, y, z); p.rotation.y = rotY; p.renderOrder = 2; world.add(p);
  // fixture
  const fx = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.1), M.metal);
  fx.position.set(x, y, z - 0.04 * Math.cos(rotY)); fx.rotation.y = rotY; world.add(fx);
  return p;
}
function downlight(x, y, z, r = 0.07) {
  const d = new THREE.Mesh(new THREE.CircleGeometry(r, 16), M.led);
  d.rotation.x = Math.PI / 2; d.position.set(x, y - 0.005, z); world.add(d);
}
function stripLight(x0, x1, y0, y1, z0, z1, mat = M.ledWarm) { return B(x0, x1, y0, y1, z0, z1, mat, { cast: false }); }
function leafClump(g, x, y, z, r) {
  for (let k = 0; k < 3; k++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), rnd() < .5 ? M.leaf : M.leaf2);
    p.position.set(x, y, z); p.rotation.set((rnd() - .5) * 1.2, k * Math.PI / 3 + rnd(), (rnd() - .5) * 0.6);
    p.castShadow = true; p.receiveShadow = true; g.add(p);
  }
}
function tree(x, z, s = 1, tall = 5, clumps = 34) {
  const g = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.22 * s, tall * s, 9), M.trunk); tr.position.y = tall * s / 2; tr.castShadow = true; g.add(tr);
  for (let b = 0; b < 6; b++) {           // branches
    const a = b / 6 * Math.PI * 2 + rnd(), L = (1.4 + rnd()) * s;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.07 * s, L, 6), M.trunk);
    br.position.set(Math.cos(a) * L * 0.35, tall * s * (0.75 + rnd() * 0.2), Math.sin(a) * L * 0.35);
    br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); br.castShadow = true; g.add(br);
  }
  for (let i = 0; i < clumps; i++) {      // canopy
    const th = rnd() * Math.PI * 2, ph = Math.acos(1 - rnd() * 1.6), R = 2.2 * s;
    leafClump(g, Math.sin(ph) * Math.cos(th) * R, tall * s + 0.4 * s + Math.cos(ph) * R * 0.8, Math.sin(ph) * Math.sin(th) * R, (0.8 + rnd() * 0.5) * s);
  }
  g.position.set(x, 0, z); g.rotation.y = rnd() * 6; world.add(g);
}
function bush(x, z, s = 0.45, y = 0.05) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) leafClump(g, (rnd() - .5) * s, s * (0.5 + rnd() * 0.4), (rnd() - .5) * s, s * (0.7 + rnd() * 0.3));
  g.position.set(x, y, z); world.add(g);
}
function bollard(x, z) {
  B(x - 0.05, x + 0.05, 0.05, 0.5, z - 0.05, z + 0.05, 'metal');
  stripLight(x - 0.055, x + 0.055, 0.38, 0.46, z - 0.055, z + 0.055, M.bulb);
  const m = M.glow.clone(); m.opacity = 0.5;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), m); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.07, z); world.add(p);
}
function plant(x, z, y = 0.4, s = 1) {
  B(x - 0.25 * s, x + 0.25 * s, y, y + 0.6 * s, z - 0.25 * s, z + 0.25 * s, 'pot');
  const g = new THREE.Group(); g.position.set(x, y + 0.6 * s, z); world.add(g);
  for (let i = 0; i < 4; i++) leafClump(g, (rnd() - .5) * 0.25 * s, (0.35 + rnd() * 0.5) * s, (rnd() - .5) * 0.25 * s, 0.38 * s);
}
// the cars load after the house (their own loader), never on phones
const draco = new DRACOLoader(); draco.setDecoderPath(base + 'draco/'); draco.setDecoderConfig({ type: 'js' });
const gl = new GLTFLoader(); gl.setDRACOLoader(draco);
function car(x, z, color, rot = 0) {
  gl.load(base + 'car.json', g => {
    const carAO = new THREE.TextureLoader().load(base + 'car_ao.webp');
    const m = g.scene.children[0];
    const body = new THREE.MeshPhysicalMaterial({ color, metalness: 0.9, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03 });
    const det = new THREE.MeshStandardMaterial({ color: 0xd0d0d0, metalness: 1, roughness: 0.35 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b0d10, metalness: 0.4, roughness: 0, transparent: true, opacity: 0.82 });
    m.getObjectByName('body').material = body;
    for (const n of ['rim_fl', 'rim_fr', 'rim_rr', 'rim_rl', 'trim']) { const o = m.getObjectByName(n); if (o) o.material = det; }
    const gl2 = m.getObjectByName('glass'); if (gl2) gl2.material = glass;
    m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(0.655 * 4, 1.3 * 4), new THREE.MeshBasicMaterial({ map: carAO, blending: THREE.MultiplyBlending, toneMapped: false, transparent: true }));
    ao.rotation.x = -Math.PI / 2; ao.renderOrder = 2; m.add(ao);
    m.position.set(x, 0.05, z); m.rotation.y = rot; world.add(m);
    renderer.shadowMap.needsUpdate = true;
  });
}

// indoor surfaces must not mirror the outdoor sky
for (const [k, v] of [['marble', 0.12], ['ceiling', 0.3], ['wallPanel', 0.3], ['fabric', 0.3], ['fabricLight', 0.3], ['rug', 0.3], ['darkStone', 0.35]]) M[k].envMapIntensity = v;

// ================= SITE =================
plane(-60, 60, 16, 26, 0.0, 'asphalt');                  // road
B(-60, 60, 0, 0.15, 14.6, 16, 'step');                   // kerb / footpath
plane(-60, 60, 26, 30, 0.12, 'paver');
plane(-400, 400, -29.6, 14.6, -0.01, 'grass'); plane(-400, 400, -400, -35.4, -0.01, 'grass'); plane(-400, -3.4, -35.4, -29.6, -0.01, 'grass'); plane(7.4, 400, -35.4, -29.6, -0.01, 'grass');               // surroundings
plane(-12, -1.2, -7.6, 14.6, 0.04, 'paver');               // driveway
plane(4.2, 12, 0.8, 14.6, 0.04, 'grass');                // front lawn
plane(-1.2, 4.2, 0.8, 14.6, 0.03, 'grass');              // lawn between stones
// stepping-stone path to the door
for (let i = 0; i < 9; i++) { const z = 13.6 - i * 1.45; B(-0.6, 1.6, 0.03, 0.09, z - 0.55, z + 0.55, 'step'); }
bollard(-1.0, 11); bollard(-1.0, 7.5); bollard(-1.0, 4); bollard(2.1, 12.5); bollard(2.1, 9); bollard(2.1, 5.5);
for (let i = 0; i < 14; i++) bush(-1.0 + (rnd() - .5) * 0.4, 1.8 + i * 0.9, 0.35 + rnd() * 0.15);
for (let i = 0; i < 6; i++) bush(3 + rnd() * 6, 1.6 + rnd() * 2.5, 0.35 + rnd() * 0.25);
// rocks and the A-01 sign
for (const [x, z, s] of [[5.5, 4, .6], [7.8, 2.5, .8], [9.2, 5.2, .55]]) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.rock); r.position.set(x, s * 0.5, z); r.scale.y = .6; r.castShadow = true; world.add(r); }
B(6.4, 7.6, 0, 1.1, 6.1, 6.5, 'signBox');
{ const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#3b3430'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ffe2b0'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.fillText('A-01', 128, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: t })); s.position.set(7, 0.68, 6.51); world.add(s); }
// boundary walls each side
B(-14, -12.6, 0, 1.8, -38.4, 14.6, 'stone'); B(12, 12.4, 0, 1.8, -38.4, 14.6, 'stone'); B(-14, 12.4, 0, 2.2, -38.4, -38, 'stone');
// trees
tree(-15.5, 8, 1.1, 5.5); tree(14.5, 6, 1.2, 6); tree(15, -6, 1.3, 7); tree(-16, -8, 1.2, 6.5); tree(10.5, 13.5, 0.7, 3.5); tree(-22, 2, 1.3, 6);
// distant neighbourhood: tree line and house silhouettes
for (let i = 0; i < 38; i++) { const a = -Math.PI * 0.95 + i / 38 * Math.PI * 0.9, R = 55 + rnd() * 35; tree(Math.cos(a) * R, Math.sin(a) * R * 0.9 - 10, 1.6 + rnd() * 0.8, 4 + rnd() * 4, 12); }
for (const [x, z, w, h] of [[-30, -34, 14, 8], [26, -30, 16, 9], [-8, -44, 18, 10], [44, -12, 12, 7], [-46, -6, 12, 7]]) B(x - w / 2, x + w / 2, 0, h, z - 6, z + 6, 'white');
// cars under the carport
const addCars = () => { car(-9.6, -2.2, 0x15171b, CAR_ROT); car(-5.6, -2.0, 0xb9bcc2, CAR_ROT); };

// ================= BUILDING =================
// Coordinates: x across the facade, y up, z toward the street. Main facade line z=0.
const FL = 0.4;            // ground-floor level
const F1 = 3.6;            // first-floor slab top
// plinth
B(-1.6, 8.6, 0, FL, -24.2, 0.2, 'step'); B(-12, -1.6, 0, FL, -24.2, -7.6, 'step');
// --- left wing: carport + bedroom with balcony ---
B(-12.2, -11.8, 0, 6.8, -7.6, 0.6, 'white');                 // left frame wall
B(-12.2, -1.6, 3.15, 3.7, -24.2, 1.6, 'white');                // first-floor slab with balcony projection
B(-11.8, -1.6, 3.05, 3.15, -7.5, 1.5, 'darkSoffit', { cast: false });   // carport ceiling
for (let x = -11; x < -2; x += 1.6) for (let z = -6; z < 1; z += 2.2) downlight(x, 3.05, z);

for (const x of [-10.4, -7.4, -4.4]) wash(x, 1.9, -7.32, 1.0, 2.4);
// balcony rail + bedroom glass
B(-11.6, -2.0, 3.7, 4.75, 1.5, 1.54, 'rail'); B(-11.6, -2.0, 4.72, 4.78, 1.48, 1.56, 'metal');
B(-9.6, -2.0, 3.7, 6.4, -1.0, -0.96, 'glass');
for (let x = -9.6; x <= -2; x += 1.9) B(x - 0.03, x + 0.03, 3.7, 6.4, -1.02, -0.94, 'metal');
// sofa on balcony
B(-6.2, -3.6, 3.7, 4.1, -0.4, 0.6, 'fabricLight'); B(-6.2, -3.6, 4.1, 4.6, -0.5, -0.2, 'fabricLight');
plant(-8.6, 0.8, 3.7, 0.9); plant(-2.8, 0.9, 3.7, 0.9);
// vertical wood slats
for (let x = -11.7; x < -9.7; x += 0.16) B(x, x + 0.07, 3.7, 6.5, -0.1, 0.05, 'wood');
// left roof
B(-12.4, -1.4, 6.5, 7.15, -24.4, 1.7, 'white');
B(-12.2, -1.6, 6.45, 6.5, -1, 1.6, 'soffit', { cast: false });
for (let x = -11.2; x < -2; x += 1.5) { downlight(x, 6.45, 0.6); }

// --- stone pier between carport and entrance ---
B(-1.6, -0.9, 0, 7.15, -1.5, 0.5, 'stone');

// --- entrance volume (recessed) ---
const EZ = -2.0;
B(-0.9, -0.1, FL, 7.4, EZ - 0.2, EZ, 'wood');               // wood clad panel left of door
B(1.9, 2.3, FL, 7.4, EZ - 0.2, EZ + 0.3, 'brick');           // dark strip right
B(-0.1, 1.9, 3.3, 7.0, EZ - 0.02, EZ + 0.02, 'glass');       // tall glass above door
B(-0.1, 1.9, 3.22, 3.32, EZ - 0.06, EZ + 0.06, 'metal');
B(-0.1, 1.9, 6.95, 7.05, EZ - 0.06, EZ + 0.06, 'metal');
B(-0.9, 2.3, 7.0, 7.4, EZ - 0.2, 0.4, 'soffit', { cast: false });
downlight(-0.4, 7.0, -0.5); downlight(0.9, 7.0, -0.5); downlight(2.0, 7.0, -0.5);
wash(-0.45, 2.3, EZ + 0.02, 0.8, 2.6);
// front door (pivots open)
const doorPivot = new THREE.Group(); doorPivot.position.set(-0.05, FL, EZ); world.add(doorPivot);
{ const d = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.9, 0.08), scaledMat('wood', 1.9, 2.9)); d.position.set(0.95, 1.45, 0); d.castShadow = true; doorPivot.add(d);
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.06), M.metal); h.position.set(1.7, 1.4, 0.08); doorPivot.add(h); }
B(-0.1, 1.95, FL + 2.9, 3.22, EZ - 0.1, EZ + 0.02, 'wood');
// entry steps
B(-1.0, 2.3, 0.0, 0.27, EZ, 0.9, 'step'); B(-1.0, 2.3, 0.27, 0.4, EZ, 0.4, 'step');
plant(-0.5, -0.4, 0.4, 0.9);
// foyer chandelier (cluster of bulbs) seen through the tall glass
const foyerCh = new THREE.Group(); world.add(foyerCh);
for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), M.bulb); const a = i * 2.4, r = 0.15 + (i % 6) * 0.06; b.position.set(0.9 + Math.cos(a) * r, 5.4 - (i % 7) * 0.12 - r * 0.6, EZ - 1.6 + Math.sin(a) * r); foyerCh.add(b); }
const foyerLight = new THREE.PointLight(0xffb060, 6, 9, 2); foyerLight.position.set(0.9, 5.0, EZ - 1.6); world.add(foyerLight);

// --- tall white fin ---
B(2.3, 3.1, 0, 8.4, -1.2, 0.9, 'white');
// --- right glass block: double-height living hall ---
const GZ = -0.3;
B(3.1, 3.6, FL, 7.4, GZ - 0.3, GZ + 0.2, 'brick');
B(3.6, 7.0, FL, 7.0, GZ - 0.02, GZ + 0.02, 'glass');
for (const x of [3.6, 4.75, 5.9, 7.0]) B(x - 0.04, x + 0.04, FL, 7.0, GZ - 0.05, GZ + 0.05, 'metal');
for (const y of [FL + 0.05, 3.5, 5.3, 7.0]) B(3.6, 7.0, y - 0.04, y + 0.04, GZ - 0.05, GZ + 0.05, 'metal');
B(7.0, 8.1, 0, 7.4, -1.0, 0.3, 'stone');                     // stone frame right
B(3.1, 8.1, 7.0, 7.4, -1.0, 0.3, 'stone');
wash(7.4, 5.6, 0.32, 0.8, 2.0);
// low white wall with light line at far right
B(8.1, 10.4, 0, 4.8, -0.6, 1.0, 'white'); stripLight(9.18, 9.28, 0.6, 4.4, 1.0, 1.03, M.led);
{ const m = M.glow.clone(); m.opacity = 0.6; const p = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 4.4), m); p.position.set(9.23, 2.5, 1.04); world.add(p); }
wash(8.7, 3.0, 1.03, 0.7, 2.0);
// upper roof slab (higher, dark soffit)
B(-1.9, 8.6, 7.4, 8.15, -24.4, 1.2, 'white');
B(-1.8, 8.5, 7.35, 7.4, -1, 1.1, 'darkSoffit', { cast: false });
for (const x of [0, 2.5, 5, 7.5]) downlight(x, 7.35, 0.4);
// rear and sides of upper volumes (closed box behind)

// rooftop parapet glass (top-right)
B(5.5, 8.6, 8.15, 9.0, 1.15, 1.2, 'rail');

// ================= INTERIOR (double-height hall) =================
// Hall spans x -0.9..8.4, z -14..-0.3, floor at FL, ceiling at 7.0
plane(-0.9, 8.4, -14, GZ, FL + 0.005, 'marble');
B(-0.9, 8.4, 6.95, 7.0, -24, GZ, 'ceiling', { cast: false });
// coffered ceiling with LED cove
B(1.5, 7.0, 6.7, 6.95, -9.5, -2.0, 'ceiling', { cast: false });
B(2.0, 6.5, 6.9, 6.95, -9.0, -2.5, new THREE.MeshStandardMaterial({ color: 0xe8dfd2, emissive: 0xffe2b8, emissiveIntensity: 0.25 }), { cast: false });
stripLight(1.5, 7.0, 6.68, 6.7, -2.06, -2.0, M.led); stripLight(1.5, 7.0, 6.68, 6.7, -9.5, -9.44, M.led);
stripLight(1.5, 1.56, 6.68, 6.7, -9.5, -2.0, M.led); stripLight(6.94, 7.0, 6.68, 6.7, -9.5, -2.0, M.led);
for (let x = 0.2; x < 8; x += 1.6) { downlight(x, 6.95, -1.2); downlight(x, 6.95, -10.6); }
// interior walls
B(-0.9, -0.7, FL, 7.0, -7.6, EZ - 0.2, 'wood');                 // left wall (wood), rest is built with the full house

// stone feature panels with cove light on back wall
for (const x of [0.1, 5.8]) { B(x, x + 2.0, FL, 3.3, -13.8, -13.7, 'stone'); stripLight(x - 0.06, x - 0.02, FL + 0.1, 3.3, -13.79, -13.74, M.led); }
// mezzanine
B(-0.7, 8.4, 3.3, 3.75, -13.8, -9.8, 'white');
B(-0.7, 8.4, 3.25, 3.3, -13.8, -9.8, 'ceiling', { cast: false }); stripLight(-0.7, 8.4, 3.28, 3.3, -9.86, -9.8, M.led);
B(-0.7, 6.0, 3.75, 4.8, -9.84, -9.8, 'rail'); B(-0.7, 6.0, 4.78, 4.84, -9.86, -9.78, 'metal');
B(2.0, 4.4, 3.75, 4.2, -13.2, -12.2, 'fabricLight'); B(2.0, 4.4, 4.2, 4.6, -13.4, -13.1, 'fabricLight');
// floating stair along the right wall, rising toward the back
B(8.2, 8.4, FL, 7.0, -14, -0.3, 'stone');
const nSteps = 18, rise = (3.75 - FL) / nSteps, run = 0.42;
for (let i = 0; i < nSteps; i++) {
  const y = FL + rise * (i + 1), z = -1.0 - i * run;
  B(6.9, 8.2, y - 0.08, y, z - run, z, 'white');
}
B(6.86, 6.9, FL, 4.9, -1.0 - nSteps * run, -1.0, 'rail');
// handrail following the slope
{ const L = Math.hypot(nSteps * run, 3.35); const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, L), M.metal);
  r.position.set(6.88, FL + 3.35 / 2 + 1.0, -1.0 - nSteps * run / 2); r.rotation.x = Math.atan2(3.35, nSteps * run); world.add(r); }
B(6.0, 8.2, 3.3, 3.75, -9.8, -8.6, 'white');   // landing
// lounge: sofas around a round table under the ring chandelier
function sofa(cx, cz, len, rot, mat = M.fabric, y = FL) {
  const g = new THREE.Group();
  const add = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.06), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); };
  add(len, 0.42, 0.95, 0, 0.21, 0);                 // base
  add(len - 0.3, 0.16, 0.8, 0, 0.5, 0.05);          // seat cushion
  add(len, 0.48, 0.22, 0, 0.66, -0.38);             // back
  add(0.2, 0.32, 0.95, -len / 2 + 0.1, 0.56, 0); add(0.2, 0.32, 0.95, len / 2 - 0.1, 0.56, 0);
  for (let i = 0; i < 3; i++) add(0.42, 0.38, 0.14, -len / 3 + i * len / 3, 0.74, -0.22);
  g.position.set(cx, y, cz); g.rotation.y = rot; world.add(g);
}
const LX = 3.6, LZ = -6.3;
plane(LX - 2.2, LX + 2.2, LZ - 1.8, LZ + 1.8, FL + 0.02, 'rug');
sofa(LX, LZ - 2.2, 3.0, 0); sofa(LX - 2.5, LZ, 2.4, Math.PI / 2); sofa(LX + 2.5, LZ, 2.4, -Math.PI / 2);
{ const t = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 40), M.darkStone); t.position.set(LX, FL + 0.42, LZ); t.castShadow = true; world.add(t);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.38, 32), M.metal); b.position.set(LX, FL + 0.2, LZ); world.add(b);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.metal); bowl.position.set(LX, FL + 0.66, LZ); world.add(bowl); }
// side tables with lamps
for (const sx of [-1, 1]) {
  const x = LX + sx * 1.9, z = LZ - 2.3;
  B(x - 0.25, x + 0.25, FL, FL + 0.55, z - 0.25, z + 0.25, 'darkStone');
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.32, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff3dd, emissive: 0xffd9a0, emissiveIntensity: 1.6, side: THREE.DoubleSide }));
  shade.position.set(x, FL + 1.0, z); world.add(shade);
  B(x - 0.02, x + 0.02, FL + 0.55, FL + 0.85, z - 0.02, z + 0.02, 'metal');
}
// ring chandelier
const rings = new THREE.Group(); rings.position.set(LX, 0, LZ); world.add(rings);
const ringMat = new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: 0xffdca8, emissiveIntensity: 0.85, metalness: 0.4, roughness: 0.3 });
const radii = [1.15, 1.0, 0.85, 0.7, 0.58, 0.45];
radii.forEach((r, i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 10, 80), ringMat); t.rotation.x = Math.PI / 2; t.position.set(0, 5.6 - i * 0.38, 0); rings.add(t); });
for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.6, 4), M.metal); w.position.set(Math.cos(a) * 1.0, 6.15, Math.sin(a) * 1.0); rings.add(w); }
{ const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 30), M.metal); cap.position.set(0, 6.9, 0); rings.add(cap); }
const hallLight = new THREE.PointLight(0xffd29a, 16, 16, 2); hallLight.position.set(LX, 4.2, LZ); world.add(hallLight);
const hallFill = new THREE.PointLight(0xffc888, 9, 12, 2); hallFill.position.set(LX, 2.4, -11.5); world.add(hallFill);
const frontFill = new THREE.PointLight(0xffc888, 4, 10, 2); frontFill.position.set(5.2, 3, -2.2); world.add(frontFill);
// curtains on the inside of the big glass
for (const x of [3.75, 6.6]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 6.4), M.curtain); c.position.set(x, FL + 3.2, GZ - 0.25); world.add(c); }
// plants indoors
plant(7.5, -13.2, FL, 1.1); plant(7.6, -0.9, FL, 0.9); plant(-0.3, -3.0, FL, 1.0);
// TV / art on left wall
B(-0.68, -0.62, 1.6, 3.0, -8.4, -5.0, new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.15, metalness: 0.5 }));
B(-0.7, -0.4, FL + 0.3, FL + 0.6, -9.2, -4.2, 'darkStone');

// ================= FULL HOUSE: walls, rooms, furniture =================
const UP = 3.72;              // first-floor finished level (left wing)
// walls with openings. holes: [a0, a1, y0, y1] along the wall's length
function wallZ(za, zb, x0, x1, y0, y1, mat, holes = [], glazed = false) {
  holes = holes.slice().sort((a, b) => a[0] - b[0]); let x = x0;
  for (const h of holes) {
    if (h[0] > x) B(x, h[0], y0, y1, za, zb, mat);
    if (h[2] > y0) B(h[0], h[1], y0, h[2], za, zb, mat);
    if (h[3] < y1) B(h[0], h[1], h[3], y1, za, zb, mat);
    if (glazed) glassZ(h, (za + zb) / 2);
    x = h[1];
  }
  if (x < x1) B(x, x1, y0, y1, za, zb, mat);
}
function wallX(xa, xb, z0, z1, y0, y1, mat, holes = [], glazed = false) {
  holes = holes.slice().sort((a, b) => a[0] - b[0]); let z = z0;
  for (const h of holes) {
    if (h[0] > z) B(xa, xb, y0, y1, z, h[0], mat);
    if (h[2] > y0) B(xa, xb, y0, h[2], h[0], h[1], mat);
    if (h[3] < y1) B(xa, xb, h[3], y1, h[0], h[1], mat);
    if (glazed) glassX(h, (xa + xb) / 2);
    z = h[1];
  }
  if (z < z1) B(xa, xb, y0, y1, z, z1, mat);
}
function glassZ([x0, x1, y0, y1], z) {
  B(x0, x1, y0, y1, z - 0.012, z + 0.012, 'glass');
  const n = Math.max(1, Math.round((x1 - x0) / 1.3));
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; B(x - 0.03, x + 0.03, y0, y1, z - 0.04, z + 0.04, 'metal'); }
  B(x0, x1, y0, y0 + 0.05, z - 0.04, z + 0.04, 'metal'); B(x0, x1, y1 - 0.05, y1, z - 0.04, z + 0.04, 'metal');
}
function glassX([z0, z1, y0, y1], x) {
  B(x - 0.012, x + 0.012, y0, y1, z0, z1, 'glass');
  const n = Math.max(1, Math.round((z1 - z0) / 1.3));
  for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; B(x - 0.04, x + 0.04, y0, y1, z - 0.03, z + 0.03, 'metal'); }
  B(x - 0.04, x + 0.04, y0, y0 + 0.05, z0, z1, 'metal'); B(x - 0.04, x + 0.04, y1 - 0.05, y1, z0, z1, 'metal');
}
// ceiling lights: downlight grid + LED cove around the room
const ceilGlow = new THREE.MeshStandardMaterial({ color: 0xf2ece4, emissive: 0xffeedd, emissiveIntensity: 0.22, roughness: 0.9 });
function ceilingLights(x0, x1, z0, z1, yc, step = 1.5) {
  { const c = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), ceilGlow); c.rotation.x = Math.PI / 2; c.position.set((x0 + x1) / 2, yc - 0.004, (z0 + z1) / 2); world.add(c); }
  for (let x = x0 + 0.8; x < x1 - 0.5; x += step) for (let z = z0 + 0.8; z < z1 - 0.5; z += step) downlight(x, yc, z, 0.05);
  const i = 0.35, t = 0.03;
  stripLight(x0 + i, x1 - i, yc - 0.03, yc - 0.01, z0 + i, z0 + i + t, M.led); stripLight(x0 + i, x1 - i, yc - 0.03, yc - 0.01, z1 - i - t, z1 - i, M.led);
  stripLight(x0 + i, x0 + i + t, yc - 0.03, yc - 0.01, z0 + i, z1 - i, M.led); stripLight(x1 - i - t, x1 - i, yc - 0.03, yc - 0.01, z0 + i, z1 - i, M.led);
}
// furniture helpers (groups placed with a rotation: local -z is "against the wall")
function grp(x, y, z, rot = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; world.add(g); return g; }
function rb(g, w, h, d, x, y, z, mat, r = 0.04) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
function lamp(g, x, y, z) {
  rb(g, 0.04, 0.32, 0.04, x, y + 0.16, z, M.metal, 0.01);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 20, 1, true), M.shade); s.position.set(x, y + 0.45, z); g.add(s);
}
function bed(x, y, z, rot, w = 1.9) {
  const g = grp(x, y, z, rot);
  rb(g, w + 0.25, 0.32, 2.25, 0, 0.16, 0.12, M.headboard, 0.06);
  rb(g, w, 0.26, 2.05, 0, 0.45, 0.15, M.sheet, 0.08);
  rb(g, w + 0.06, 0.05, 1.1, 0, 0.6, 0.62, M.throw, 0.02);
  rb(g, w + 0.7, 1.3, 0.14, 0, 0.65, -1.02, M.headboard, 0.05);
  for (const sx of [-1, 1]) {
    rb(g, 0.66, 0.2, 0.42, sx * w * 0.24, 0.7, -0.68, M.sheet, 0.09);
    rb(g, 0.45, 0.16, 0.16, sx * w * 0.24, 0.72, -0.4, M.throw, 0.07);
    rb(g, 0.55, 0.5, 0.45, sx * (w / 2 + 0.55), 0.25, -0.72, M.cabinet, 0.02);
    lamp(g, sx * (w / 2 + 0.55), 0.5, -0.72);
  }
  return g;
}
function wardrobe(g, len, x, z) { // along local x, depth 0.62
  rb(g, len, 2.55, 0.62, x, 1.275, z, M.cabinet, 0.01);
  for (let k = 1; k < Math.round(len / 0.6); k++) rb(g, 0.012, 2.45, 0.01, x - len / 2 + k * len / Math.round(len / 0.6), 1.275, z + 0.315, M.metal, 0.004);
}
function art(x, y, z, rotY, w, h, i) {
  const g = grp(x, y, z, rotY);
  rb(g, w + 0.08, h + 0.08, 0.04, 0, 0, 0, M.metal, 0.01);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.art[i % 3]); p.position.z = 0.025; g.add(p);
}
function chair(g, x, z, rot) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c);
  rb(c, 0.5, 0.1, 0.5, 0, 0.47, 0, M.fabricLight, 0.04); rb(c, 0.5, 0.5, 0.08, 0, 0.78, -0.22, M.fabricLight, 0.04);
  for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) rb(c, 0.035, 0.44, 0.035, a, 0.22, b, M.metal, 0.01);
}
function armchair(x, y, z, rot, mat = M.fabricLight) {
  const g = grp(x, y, z, rot);
  rb(g, 0.85, 0.42, 0.85, 0, 0.21, 0, mat, 0.08); rb(g, 0.85, 0.45, 0.18, 0, 0.62, -0.34, mat, 0.08);
  rb(g, 0.16, 0.26, 0.85, -0.35, 0.55, 0, mat, 0.07); rb(g, 0.16, 0.26, 0.85, 0.35, 0.55, 0, mat, 0.07);
}
function vanity(x, y, z, rot, len) {
  const g = grp(x, y, z, rot);
  rb(g, len, 0.5, 0.55, 0, 0.6, 0, M.cabinet, 0.01); rb(g, len + 0.04, 0.05, 0.58, 0, 0.87, 0, M.marble, 0.01);
  for (const sx of len > 1.4 ? [-len / 4, len / 4] : [0]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.14, 28), M.porcelain); b.scale.z = 0.75; b.position.set(sx, 0.96, 0.02); g.add(b);
    rb(g, 0.03, 0.25, 0.03, sx, 1.02, -0.22, M.gold, 0.01);
  }
  rb(g, len, 0.9, 0.03, 0, 1.75, -0.27, M.mirror, 0.01);
  rb(g, len, 0.02, 0.02, 0, 1.28, -0.25, M.led, 0.005);
  return g;
}
function tub(x, y, z, rot) { const g = grp(x, y, z, rot); rb(g, 1.75, 0.58, 0.85, 0, 0.29, 0, M.porcelain, 0.2); rb(g, 1.45, 0.04, 0.6, 0, 0.56, 0, M.water, 0.02); rb(g, 0.04, 0.9, 0.04, 0.95, 0.45, 0, M.gold, 0.01); }
function toilet(x, y, z, rot) { const g = grp(x, y, z, rot); rb(g, 0.4, 0.42, 0.6, 0, 0.21, 0.05, M.porcelain, 0.12); rb(g, 0.42, 0.4, 0.18, 0, 0.6, -0.24, M.porcelain, 0.05); }
function shower(x0, x1, z0, z1, y) {
  B(x0, x1, y, y + 0.06, z0, z1, 'marble', { horiz: true });
  B(x1 - 0.02, x1, y, y + 2.1, z0, z1, 'rail');
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 24), M.gold); h.position.set((x0 + x1) / 2, y + 2.2, (z0 + z1) / 2); world.add(h);
}

// ---------- ground floor ----------
// carport back wall becomes the majlis front wall, with a glass side entrance into the gallery
wallZ(-7.6, -7.4, -11.8, -1.6, FL, 3.15, 'stone', [[-3.2, -2.0, FL, 2.8]], true);
// left exterior wall with majlis windows (ground) and master bath window (upper)
wallX(-12.2, -11.8, -24.2, -7.6, 0, 3.15, 'white', [[-13.6, -9.4, 1.7, 2.9]], true);
wallX(-12.2, -11.8, -24.2, -7.6, 3.15, 6.8, 'white', [[-14.4, -11.2, 5.0, 6.2]], true);
// back facade
wallZ(-24.2, -24.0, -12.2, -1.6, 0, 3.7, 'white', [[-10.0, -6.2, 1.0, 2.8], [-3.4, -1.8, FL, 3.0]], true);
wallZ(-24.2, -24.0, -12.2, -1.6, 3.7, 6.5, 'white', [[-10.0, -6.2, 4.4, 6.1], [-3.4, -2.2, 4.6, 6.0]], true);
wallZ(-24.2, -24.0, -1.6, 8.6, 0, 3.75, 'white', [[-0.4, 8.0, FL, 3.2]], true);
wallZ(-24.2, -24.0, -1.6, 8.6, 3.75, 7.4, 'white', [[0.2, 3.4, 4.2, 6.6], [4.4, 8.0, 4.2, 6.6]], true);
// right exterior wall (kitchen side solid; family lounge window above)
wallX(8.4, 8.6, -24.2, -1.0, 0, 3.75, 'white');
wallX(8.4, 8.6, -24.2, -1.0, 3.75, 7.4, 'white', [[-21.5, -16.5, 4.3, 6.4]], true);
for (const x of [-11.0, -5.0, -0.9, 8.3]) wash(x, 2.2, -24.22, 0.8, 2.2, Math.PI, 0.75);
// hall back wall: wide opening to dining/kitchen, doors to bedroom 3 and the family lounge upstairs
wallZ(-14, -13.8, -0.7, 8.2, FL, 3.3, 'wallPanel', [[2.6, 5.4, FL, 3.1]]);
wallZ(-14, -13.8, -0.7, 8.2, 3.75, 6.95, 'wallPanel', [[0.6, 1.6, 3.75, 6.1], [4.6, 7.4, 3.75, 6.3]]);
// thick wall between the left wing and the hall/dining, with doors on both levels
wallX(-1.6, -0.7, -14, -7.6, FL, 3.3, 'wood', [[-12.6, -11.0, FL, 3.0]]);
wallX(-1.6, -0.7, -14, -7.6, 3.3, 7.0, 'wood', [[-12.4, -11.0, 3.75, 6.2]]);
wallX(-1.6, -0.7, -24, -14, FL, 3.3, 'iwall', [[-16.8, -15.2, FL, 3.0]]);
wallX(-1.6, -0.7, -24, -14, 3.3, 7.0, 'iwall');
B(-1.6, -0.9, 3.7, 6.5, -7.6, -1, 'iwall');
// partitions, ground floor
wallX(-3.75, -3.6, -24, -7.6, FL, 3.15, 'iwall', [[-18.2, -17.0, FL, 2.6], [-12.8, -10.8, FL, 2.8]]);
wallZ(-15.5, -15.35, -11.8, -3.75, FL, 3.15, 'iwall');
wallX(-8.85, -8.75, -19.5, -15.5, FL, 3.15, 'iwall', [[-19.3, -18.4, FL, 2.4]]);
wallZ(-19.55, -19.45, -11.8, -8.75, FL, 3.15, 'iwall');
// floors and ceilings
plane(-11.8, -1.6, -24, -7.6, FL + 0.005, 'marble');
plane(-0.7, 8.4, -24, -14, FL + 0.005, 'marble');
B(-0.7, 8.4, 3.3, 3.75, -24, -14, 'white');
plane(-11.8, -1.6, -24, -1, UP - 0.015, 'woodFloor');
plane(-0.7, 8.4, -24, -14, 3.755, 'woodFloor');
plane(-11.8, -4.2, -15.5, -10, UP - 0.01, 'marble');

// DINING
ceilingLights(-0.7, 3.8, -24, -14, 3.3);
{ const g = grp(1.5, FL, -19.2);
  rb(g, 1.1, 0.05, 2.9, 0, 0.76, 0, M.darkStone, 0.01);
  rb(g, 0.5, 0.72, 0.5, 0, 0.36, -0.8, M.metal, 0.02); rb(g, 0.5, 0.72, 0.5, 0, 0.36, 0.8, M.metal, 0.02);
  for (let i = 0; i < 4; i++) { const z = -1.05 + i * 0.7; chair(g, -0.78, z, Math.PI / 2); chair(g, 0.78, z, -Math.PI / 2); }
  chair(g, 0, -1.75, 0); chair(g, 0, 1.75, Math.PI);
  rb(g, 0.12, 0.05, 2.2, 0, 2.15, 0, M.metal, 0.01); rb(g, 0.06, 0.02, 2.1, 0, 2.12, 0, M.led, 0.005);
  for (const z of [-0.9, 0.9]) rb(g, 0.006, 0.75, 0.006, 0, 2.55, z, M.metal, 0.002);
  plant(-0.3, -23.3, FL, 1.1); }
{ const g = grp(-0.4, FL, -20.5, Math.PI / 2); rb(g, 2.4, 0.75, 0.45, 0, 0.375, 0, M.cabinet, 0.01); }
art(-0.69, 2.0, -20.5, Math.PI / 2, 1.6, 0.9, 0);

// KITCHEN
ceilingLights(3.8, 8.4, -24, -14, 3.3);
B(7.72, 8.4, FL, FL + 0.88, -23.4, -15.6, M.cabinet); B(7.68, 8.4, FL + 0.88, FL + 0.93, -23.4, -15.6, 'marble');
B(8.36, 8.4, FL + 0.93, FL + 1.6, -23.4, -15.6, 'stone'); stripLight(8.0, 8.04, FL + 1.58, FL + 1.6, -23.3, -15.7, M.led);
B(8.05, 8.4, FL + 1.6, FL + 2.55, -23.4, -15.6, M.cabinet);
B(7.72, 8.4, FL, FL + 2.55, -15.6, -14.2, M.cabinet); B(7.7, 7.72, FL + 0.1, FL + 2.45, -15.55, -14.95, M.metal);
B(7.8, 8.3, FL + 0.93, FL + 0.95, -20.2, -19.4, 'metal');
{ const g = grp(5.9, FL, -19.2);
  rb(g, 1.1, 0.88, 3.6, 0, 0.44, 0, M.cabinet, 0.01); rb(g, 1.3, 0.05, 3.8, 0, 0.905, 0, M.marble, 0.01);
  for (const z of [-1.1, 0, 1.1]) {
    const st = new THREE.Group(); st.position.set(-1.0, 0, z); g.add(st);
    rb(st, 0.42, 0.07, 0.42, 0, 0.72, 0, M.fabric, 0.03); rb(st, 0.04, 0.7, 0.04, 0, 0.35, 0, M.metal, 0.01); rb(st, 0.36, 0.02, 0.36, 0, 0.01, 0, M.metal, 0.01);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), M.lantern); p.position.set(0, 2.25, z); g.add(p);
    rb(g, 0.006, 0.45, 0.006, 0, 2.6, z, M.metal, 0.002);
  } }

// MAJLIS
ceilingLights(-11.8, -3.6, -15.4, -7.6, 3.15, 1.8);
{ const mx0 = -11.75, mx1 = -4.2, mz0 = -15.3, mz1 = -7.65;
  B(mx0, mx0 + 0.85, FL, FL + 0.38, mz0 + 0.85, mz1 - 0.85, M.majlis); B(mx0, mx0 + 0.2, FL + 0.38, FL + 0.95, mz0 + 0.85, mz1 - 0.85, M.majlis);
  B(mx0 + 0.85, mx1, FL, FL + 0.38, mz1 - 0.85, mz1, M.majlis); B(mx0 + 0.85, mx1, FL + 0.38, FL + 0.95, mz1 - 0.2, mz1, M.majlis);
  B(mx0 + 0.85, mx1, FL, FL + 0.38, mz0, mz0 + 0.85, M.majlis); B(mx0 + 0.85, mx1, FL + 0.38, FL + 0.95, mz0, mz0 + 0.2, M.majlis);
  B(mx0, mx0 + 0.85, FL, FL + 0.38, mz0, mz0 + 0.85, M.majlis); B(mx0, mx0 + 0.85, FL, FL + 0.38, mz1 - 0.85, mz1, M.majlis);
  for (let z = mz0 + 1.2; z < mz1 - 1; z += 0.9) { const g = grp(mx0 + 0.32, FL + 0.6, z, Math.PI / 2); rb(g, 0.6, 0.42, 0.16, 0, 0, 0, M.majlisAccent, 0.06); }
  for (let x = mx0 + 1.3; x < mx1 - 0.3; x += 0.9) { let g = grp(x, FL + 0.6, mz1 - 0.32, Math.PI); rb(g, 0.6, 0.42, 0.16, 0, 0, 0, M.majlisAccent, 0.06); g = grp(x, FL + 0.6, mz0 + 0.32, 0); rb(g, 0.6, 0.42, 0.16, 0, 0, 0, M.majlisAccent, 0.06); }
  B(mx0 + 0.85, mx1 - 0.6, FL + 0.38, FL + 0.42, mz1 - 0.83, mz1 - 0.81, M.gold);
  const r = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), M.rugMajlis); r.rotation.x = -Math.PI / 2; r.position.set(-7.4, FL + 0.02, -11.45); world.add(r);
  for (const z of [-12.4, -10.5]) { const g = grp(-7.4, FL, z); rb(g, 1.1, 0.32, 0.7, 0, 0.16, 0, M.cabinet, 0.03); rb(g, 0.3, 0.08, 0.3, 0, 0.36, 0, M.gold, 0.02); }
  for (const [x, z] of [[-9.4, -11.4], [-7.4, -11.4], [-5.4, -11.4]]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 8), M.lantern); l.position.set(x, 2.35, z); world.add(l);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 8), M.gold); c.position.set(x, 2.6, z); world.add(c);
    const c2 = c.clone(); c2.position.y = 2.1; world.add(c2);
    rb(world, 0.006, 0.55, 0.006, x, 2.88, z, M.metal, 0.002);
  }
  art(-3.77, 1.95, -14.0, -Math.PI / 2, 1.2, 0.8, 1); art(-3.77, 1.95, -9.4, -Math.PI / 2, 1.0, 0.8, 2);
}

// GUEST SUITE
ceilingLights(-8.75, -3.6, -24, -15.4, 3.15);
bed(-10.7, FL, -21.8, Math.PI / 2, 1.8);
{ const g = grp(-4.06, FL, -21.8, -Math.PI / 2); wardrobe(g, 3.0, 0, 0); }
armchair(-6.4, FL, -23.0, Math.PI * 0.85); art(-11.78, 2.25, -21.8, Math.PI / 2, 1.4, 0.55, 2);
{ const r = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), M.rug); r.rotation.x = -Math.PI / 2; r.position.set(-9.6, FL + 0.02, -21.8); world.add(r); }
// guest bath
B(-11.8, -8.75, FL, FL + 2.8, -15.5, -15.45, 'stone'); ceilingLights(-11.8, -8.75, -19.5, -15.5, 3.15, 1.2);
vanity(-10.3, FL, -15.78, 0, 1.6); toilet(-11.45, FL, -18.6, Math.PI / 2); shower(-10.6, -8.85, -19.45, -17.8, FL);

// GALLERY (corridor)
ceilingLights(-3.6, -1.6, -24, -7.6, 3.15, 1.6);
art(-1.62, 1.9, -9.6, -Math.PI / 2, 0.9, 1.2, 0); art(-1.62, 1.9, -21.5, -Math.PI / 2, 0.9, 1.2, 1); art(-3.58, 1.9, -14.4, Math.PI / 2, 1.0, 0.7, 2);
{ const g = grp(-1.85, FL, -18.6, -Math.PI / 2); rb(g, 1.6, 0.8, 0.35, 0, 0.4, 0, M.darkStone, 0.01); }
plant(-3.2, -23.4, FL, 1.0);

// ---------- first floor ----------
wallZ(-10.1, -9.9, -11.8, -1.6, UP, 6.5, 'iwall', [[-11.2, -10.2, UP, 6.1], [-3.4, -2.4, UP, 6.1]]);
wallX(-4.35, -4.2, -24, -10.1, UP, 6.5, 'iwall', [[-20.1, -19.0, UP, 6.1]]);
wallZ(-15.6, -15.45, -11.8, -4.35, UP, 6.5, 'iwall');
wallX(3.75, 3.85, -24, -14, 3.75, 6.95, 'iwall');
B(-11.8, -9.6, UP, 6.45, -1.05, -0.95, 'iwall'); B(-2.0, -1.6, UP, 6.45, -1.05, -0.95, 'iwall');

// MASTER BEDROOM
ceilingLights(-11.8, -1.6, -10, -1, 6.5, 1.8);
bed(-6.6, UP, -8.8, 0, 2.0);
art(-6.6, UP + 1.95, -9.88, 0, 1.6, 0.6, 0);
armchair(-3.0, UP, -3.0, -Math.PI * 0.75); armchair(-4.6, UP, -2.2, Math.PI * 0.95);
{ const t = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.45, 28), M.darkStone); t.position.set(-3.9, UP + 0.225, -2.7); t.castShadow = true; world.add(t); }
{ const r = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), M.rug); r.rotation.x = -Math.PI / 2; r.position.set(-6.6, UP + 0.01, -7.4); world.add(r); }
for (const x of [-9.35, -2.25]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 2.7), M.curtain); c.position.set(x, UP + 1.38, -1.2); world.add(c); }
{ const g = grp(-11.45, UP, -5.4, Math.PI / 2); wardrobe(g, 3.6, 0, 0); }
// MASTER BATH & DRESSING
ceilingLights(-11.8, -4.35, -15.45, -10.1, 6.5, 1.4);
tub(-9.0, UP, -13.6, 0);
B(-11.8, -4.35, UP, 6.45, -15.45, -15.4, 'stone');
vanity(-4.63, UP, -12.8, -Math.PI / 2, 2.2);
shower(-11.75, -10.1, -11.9, -10.15, UP);
{ const g = grp(-7.0, UP, -10.42, Math.PI); rb(g, 1.6, 0.9, 0.5, 0, 0.45, 0, M.cabinet, 0.01); }
plant(-11.3, -15.0, UP, 0.8);
// UPPER CORRIDOR
ceilingLights(-4.2, -1.6, -24, -10.1, 6.5, 1.6);
art(-1.62, UP + 1.5, -16.5, -Math.PI / 2, 1.0, 1.3, 2); art(-4.18, UP + 1.5, -13.0, Math.PI / 2, 0.9, 1.1, 1);
// BEDROOM 2
ceilingLights(-11.8, -4.35, -24, -15.6, 6.5, 1.6);
bed(-10.7, UP, -19.6, Math.PI / 2, 1.6);
{ const g = grp(-8.5, UP, -15.93, Math.PI); wardrobe(g, 3.2, 0, 0); }
{ const g = grp(-8.1, UP, -23.6, 0); rb(g, 1.6, 0.05, 0.6, 0, 0.75, 0, M.woodFloor, 0.01); rb(g, 0.05, 0.72, 0.55, -0.75, 0.36, 0, M.metal, 0.01); rb(g, 0.05, 0.72, 0.55, 0.75, 0.36, 0, M.metal, 0.01); chair(g, 0, 0.55, Math.PI); lamp(g, 0.55, 0.77, -0.1); }
// BEDROOM 3
ceilingLights(-0.7, 3.75, -24, -14, 6.95, 1.6);
bed(0.4, 3.75, -19.4, Math.PI / 2, 1.8);
{ const g = grp(3.43, 3.75, -16.2, -Math.PI / 2); wardrobe(g, 3.0, 0, 0); }
armchair(2.6, 3.75, -23.0, Math.PI * 1.1); art(-0.68, 3.75 + 2.0, -19.4, Math.PI / 2, 1.5, 0.55, 1);
// FAMILY LOUNGE
ceilingLights(3.85, 8.4, -24, -14, 6.95, 1.6);
B(3.85, 3.9, 3.75 + 0.9, 3.75 + 2.1, -20.2, -18.0, M.screen); B(3.9, 4.35, 3.75, 3.75 + 0.45, -21.2, -17.0, M.cabinet);
sofa(7.5, -19.1, 3.2, -Math.PI / 2, M.fabric, 3.75); armchair(5.5, 3.75, -15.3, Math.PI * 1.15, M.fabric);
{ const t = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 32), M.darkStone); t.position.set(5.9, 3.75 + 0.2, -19.1); t.castShadow = true; world.add(t);
  const r = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.6), M.rug); r.rotation.x = -Math.PI / 2; r.position.set(6.0, 3.76, -19.1); world.add(r); }
plant(8.0, -23.4, 3.75, 1.0);

// ---------- back garden: terrace, pergola, pool ----------
B(-12, 8.6, 0, FL, -29.6, -24.2, 'paver', { horiz: true });
for (const [a, b, c, d] of [[-3.4, 7.4, -30, -29.6], [-3.4, 7.4, -35.4, -35], [-3.4, -3, -35, -30], [7, 7.4, -35, -30]]) B(a, b, 0, 0.42, c, d, 'step');
B(-3, 7, -1.5, -1.4, -35, -30, M.poolTile); B(-3.05, -3, -1.5, 0.3, -35, -30, M.poolTile); B(7, 7.05, -1.5, 0.3, -35, -30, M.poolTile);
B(-3, 7, -1.5, 0.3, -30.05, -30, M.poolTile); B(-3, 7, -1.5, 0.3, -35, -34.95, M.poolTile);
{ const w = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), M.water); w.rotation.x = -Math.PI / 2; w.position.set(2, 0.3, -32.5); world.add(w); }
const poolLight = new THREE.PointLight(0x3ad0e8, 5, 9, 2); poolLight.position.set(2, -0.6, -32.5); world.add(poolLight);
for (const z of [-30.8, -32.4, -34.0]) { const g = grp(9.4, 0, z, -Math.PI / 2); rb(g, 0.75, 0.3, 2.0, 0, 0.15, 0, M.white, 0.05); rb(g, 0.7, 0.1, 1.3, 0, 0.35, 0.3, M.fabricLight, 0.05); const b = rb(g, 0.7, 0.1, 0.7, 0, 0.55, -0.6, M.fabricLight, 0.05); b.rotation.x = 0.7; }
// pergola with outdoor lounge
for (const [x, z] of [[-11.4, -24.6], [-5.6, -24.6], [-11.4, -29.2], [-5.6, -29.2]]) B(x - 0.08, x + 0.08, FL, 3.1, z - 0.08, z + 0.08, 'metal');
for (let x = -11.5; x <= -5.5; x += 0.3) B(x, x + 0.06, 3.0, 3.18, -29.3, -24.3, 'metal');
B(-11.5, -5.5, 2.9, 3.0, -29.3, -29.1, 'metal'); B(-11.5, -5.5, 2.9, 3.0, -24.5, -24.3, 'metal');
sofa(-8.5, -25.6, 2.6, 0, M.fabricLight, FL); armchair(-10.6, FL, -27.6, Math.PI / 2); armchair(-6.4, FL, -27.6, -Math.PI / 2);
{ const g = grp(-8.5, FL, -27.4); rb(g, 1.2, 0.35, 0.7, 0, 0.175, 0, M.darkStone, 0.03); }
stripLight(-11.4, -5.6, 2.88, 2.9, -26.95, -26.9, M.ledWarm);
tree(-9.5, -36.3, 0.9, 4.2); tree(10.2, -36.6, 1.0, 4.6); tree(0.5, -37.0, 0.8, 3.8);
for (let x = -13; x < 11.5; x += 1.3) bush(x, -37.4, 0.45 + rnd() * 0.2);
for (const x of [-12.5, -2, 8.5]) bollard(x + 0.3, -29.9);

// ---------- batching: thousands of still meshes become one mesh per material ----------
{
  world.updateMatrixWorld(true);
  const moving = new Set(); for (const g of [doorPivot, rings]) g.traverse(o => moving.add(o));
  const sets = new Map(), old = [];
  world.traverse(o => {
    if (!o.isMesh || moving.has(o)) return;
    const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join();
    if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); old.push(o);
  });
  for (const list of sets.values()) {
    const geos = list.map(o => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      g.clearGroups(); return g.applyMatrix4(o.matrixWorld);
    });
    const a = list[0], m = new THREE.Mesh(mergeGeometries(geos), a.material);
    m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; m.renderOrder = a.renderOrder;
    m.matrixAutoUpdate = false; world.add(m);
  }
  old.forEach(o => o.removeFromParent());
  // the sun never moves: one shadow render is enough
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
}

// ---------- rooms: names, camera views for the room buttons, lights ----------
const ROOMS = [
  { n: 'MEZZANINE', f: 1, b: [-0.7, 8.2, 3.7, 7.2, -13.8, -9.8], v: [[1.0, 5.4, -13.2], [4.5, 3.0, -5.0]], L: [[3, 6.2, -11.8, 4]] },
  { n: 'GRAND LIVING HALL', f: 0, b: [-0.7, 8.2, 0, 7.2, -13.8, -0.3], v: [[1.4, 1.75, -3.4], [4.2, 2.6, -7.5]], L: [] },
  { n: 'DINING', f: 0, b: [-0.7, 3.8, 0, 3.3, -24, -14], v: [[4.8, 1.7, -15.0], [0.8, 1.0, -21.0]], L: [[1.5, 2.6, -19.2, 7], [1.5, 2.6, -15.5, 2]] },
  { n: 'KITCHEN', f: 0, b: [3.8, 8.4, 0, 3.3, -24, -14], v: [[2.2, 1.75, -16.0], [7.6, 1.2, -21.0]], L: [[6.2, 2.6, -19.2, 7], [5.5, 2.6, -15.4, 2]] },
  { n: 'MAJLIS', f: 0, b: [-11.8, -3.6, 0, 3.15, -15.4, -7.6], v: [[-4.4, 1.7, -14.6], [-9.0, 0.9, -9.8]], L: [[-7.6, 2.5, -11.5, 8], [-10.5, 2.5, -9.2, 2]] },
  { n: 'GUEST SUITE', f: 0, b: [-11.8, -3.6, 0, 3.15, -24, -15.4], v: [[-4.4, 1.7, -16.4], [-10.0, 0.9, -22.0]], L: [[-6.5, 2.5, -21.0, 6], [-10.3, 2.5, -17.4, 3]] },
  { n: 'GALLERY', f: 0, b: [-3.6, -1.6, 0, 3.15, -24, -7.6], v: [[-2.6, 1.7, -8.4], [-2.6, 1.5, -20]], L: [[-2.6, 2.6, -11.5, 3], [-2.6, 2.6, -19.5, 3]] },
  { n: 'MASTER BEDROOM', f: 1, b: [-11.8, -1.6, 3.5, 7, -10, -1], v: [[-2.6, 5.5, -2.0], [-7.6, 4.4, -8.8]], L: [[-6.6, 5.9, -6.0, 8], [-3.6, 5.9, -2.8, 3]] },
  { n: 'MASTER BATH & DRESSING', f: 1, b: [-11.8, -4.2, 3.5, 7, -15.5, -10], v: [[-5.4, 5.4, -10.8], [-9.6, 4.3, -14.4]], L: [[-8.0, 5.9, -12.8, 6]] },
  { n: 'UPPER CORRIDOR', f: 1, b: [-4.2, -1.6, 3.5, 7, -24, -10], v: [[-2.9, 5.4, -10.8], [-2.9, 5.2, -22]], L: [[-2.9, 5.9, -12.5, 3], [-2.9, 5.9, -20.5, 3]] },
  { n: 'BEDROOM 2', f: 1, b: [-11.8, -4.2, 3.5, 7, -24, -15.5], v: [[-5.0, 5.4, -16.6], [-10.2, 4.3, -21.4]], L: [[-8.0, 5.9, -19.8, 7]] },
  { n: 'BEDROOM 3', f: 1, b: [-0.7, 3.8, 3.5, 7.2, -24, -14], v: [[2.3, 5.4, -14.5], [-0.2, 4.4, -21.4]], L: [[1.6, 6.3, -19.2, 7]] },
  { n: 'FAMILY LOUNGE', f: 1, b: [3.8, 8.4, 3.5, 7.2, -24, -14], v: [[4.6, 5.4, -14.8], [7.6, 4.3, -21.4]], L: [[6.1, 6.3, -19.2, 7]] },
  { n: 'BALCONY', f: 1, b: [-11.6, -2, 3.5, 7, -1, 1.6], v: [[-3.0, 5.4, 1.2], [-9.0, 4.6, -0.2]], L: [] },
  { n: 'GARDEN & POOL', f: 2, b: [-14, 12.4, -2, 30, -38.5, -24.2], v: [[9.5, 3.2, -36.5], [-1.0, 2.6, -25]], L: [] },
];
const byName = Object.fromEntries(ROOMS.map(r => [r.n, r]));
// views from outside: light the rooms that are seen through the glass
byName['GARDEN & POOL'].L = ['DINING', 'KITCHEN', 'BEDROOM 3', 'FAMILY LOUNGE'].map(n => byName[n].L[0]);
const FRONT_L = [byName['MASTER BEDROOM'].L[0], byName['GALLERY'].L[0]];
function roomAt(p) { for (const r of ROOMS) { const b = r.b; if (p.x > b[0] && p.x < b[1] && p.y > b[2] && p.y < b[3] && p.z > b[4] && p.z < b[5]) return r; } return null; }
const POOL = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffcf98, 0, 11, 2); world.add(l); return l; });
function placeLights(r) {
  const list = r ? (r.L.length ? r.L : FRONT_L) : FRONT_L;
  POOL.forEach((l, i) => { const d = list[i]; if (d) { l.position.set(d[0], d[1], d[2]); l.intensity = d[3]; } else l.intensity = 0; });
}

// ================= CAMERA TOUR =================
// keyframes: time(s), camera position, look-at, vertical fov
const K = [
  [0.0, [15, 13, 40], [1, 4, 0], 50],
  [4.0, [7, 4.0, 27], [0.5, 4.2, 0], 52],
  [8.0, [-12, 2.6, 18], [-0.5, 3.6, -1], 54],
  [11.0, [0.9, 1.75, 9.5], [0.9, 2.0, -3], 58],
  [13.8, [0.9, 1.7, -0.6], [0.9, 1.9, -6], 62],
  [16.0, [1.4, 1.75, -4.4], [4.2, 2.2, -6.5], 68],
  [19.0, [0.7, 1.55, -7.6], [3.4, 5.0, -5.8], 72],
  [22.0, [2.2, 1.7, -9.6], [4.0, 1.5, -16], 66],
  [24.5, [4.0, 1.7, -13.2], [3.0, 1.4, -19], 68],
  [27.0, [5.2, 1.75, -15.6], [0.5, 1.2, -20.5], 70],
  [30.0, [2.6, 1.75, -16.8], [7.4, 1.3, -20], 70],
  [33.0, [3.0, 1.7, -22.6], [2.5, 1.0, -33], 64],
  [35.5, [1.5, 1.8, -26.5], [2.0, 0.8, -33], 62],
  [38.5, [6.0, 2.4, -34.5], [-2.0, 3.2, -22], 60],
  [41.0, [-2.6, 1.7, -26.5], [-2.6, 1.7, -20], 64],
  [43.0, [-2.6, 1.7, -21.5], [-2.6, 1.7, -14], 68],
  [45.5, [-2.6, 1.7, -12.2], [-7.0, 1.4, -11.6], 70],
  [48.0, [-5.2, 1.65, -11.6], [-9.0, 1.0, -11.5], 72],
  [51.0, [-9.4, 1.7, -9.0], [-6.0, 0.8, -14], 72],
  [54.0, [-5.5, 1.7, -13.5], [-2.6, 1.7, -11.6], 70],
  [56.0, [-2.6, 1.7, -11.8], [2.0, 1.7, -11.8], 68],
  [58.0, [1.0, 1.75, -11.8], [6.5, 2.6, -4], 68],
  [60.5, [6.0, 1.9, -1.8], [7.5, 3.0, -7], 68],
  [63.0, [7.4, 3.6, -5.6], [7.0, 5.2, -11], 70],
  [65.0, [6.8, 5.4, -9.3], [2.0, 5.3, -11.8], 70],
  [67.0, [2.5, 5.4, -11.8], [-3.0, 5.4, -11.8], 70],
  [69.0, [-1.2, 5.4, -11.7], [-2.9, 5.4, -6], 70],
  [71.0, [-2.9, 5.4, -10.6], [-2.9, 5.3, -4], 70],
  [73.5, [-3.2, 5.4, -7.4], [-6.6, 4.4, -9.6], 72],
  [76.0, [-4.0, 5.5, -3.0], [-7.0, 4.6, -9.0], 70],
  [78.5, [-6.2, 5.4, -4.0], [-6.0, 5.0, 2.0], 66],
  [81.0, [-6.2, 5.3, 0.6], [-6.0, 5.0, 8.0], 60],
  [84.5, [4.8, 4.3, 13], [1.5, 3.9, 0], 56],
  [88.0, [11, 5.5, 29], [0.5, 4.0, 0], 52],
];
const DUR = 88.0;
const posCurve = new THREE.CatmullRomCurve3(K.map(k => new THREE.Vector3(...k[1])), false, 'centripetal');
const lookCurve = new THREE.CatmullRomCurve3(K.map(k => new THREE.Vector3(...k[2])), false, 'centripetal');
function smooth(t) { return t * t * (3 - 2 * t); }
function param(t) {
  // map time to curve parameter piecewise, with eased in/out across the whole tour
  t = Math.min(Math.max(t, 0), DUR);
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i][0], b = K[i + 1][0]; let f = (t - a) / (b - a);
  if (i === 0) f = f * f * (2 - f) * 0.5 + f * 0.5;           // gentle start
  const u = (i + f) / (K.length - 1);
  const fov = K[i][3] + (K[i + 1][3] - K[i][3]) * smooth(f);
  return { u, fov };
}
const pos = new THREE.Vector3(), look = new THREE.Vector3();
function setTour(t) {
  const { u, fov } = param(t);
  posCurve.getPoint(u, pos); lookCurve.getPoint(u, look);
  camera.position.copy(pos);
  const n = (a, b, c) => Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 2.3) * 0.4;   // smooth wobble
  camera.position.x += n(0.9, 2.3, 1) * 0.025; camera.position.y += n(1.3, 2.9, 2) * 0.02;
  camera.lookAt(look);
  camera.rotateZ(n(0.7, 1.9, 3) * 0.004); camera.rotateX(n(1.1, 2.6, 4) * 0.0025); camera.rotateY(n(0.8, 2.1, 5) * 0.003);
  camera.fov = fov * (camera.aspect > 1 ? 0.78 : 1); frame();
  // door swings open as we approach
  const d = smooth(Math.min(Math.max((t - 10.8) / 2.2, 0), 1)) * (Math.max(0, 1 - Math.max(0, t - 17) / 3));
  doorPivot.rotation.y = -1.45 * d;
  rings.rotation.y = t * 0.15; lens.uniforms.time.value = t * 0.37;
  report();
}
// tell the page which room the camera is in (-1 = outside)
let seen = -2;
function report() {
  const r = roomAt(camera.position), i = r ? ROOMS.indexOf(r) : -1;
  if (i !== seen) { seen = i; placeLights(r); cb.room && cb.room(i, r ? r.f : 2); }
}
// on the home page the villa is moved up so the title never covers it
let explore = false;
function frame() {
  if (explore) camera.clearViewOffset();
  else camera.setViewOffset(W, H, 0, H * (W > 900 ? 0.13 : 0.17), W, H);
  camera.updateProjectionMatrix();
}

// ---------- post ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, W, H);
gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.1, samples: 10 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
gtao.blendIntensity = 1.0;
gtao.enabled = !low; composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.32, 0.6, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// camera-lens finish: grade, slight colour fringing, vignette, film grain
const lens = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(W, H) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform vec2 res; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r = length(d * vec2(res.x/res.y, 1.));
      vec2 o = d * 0.0022 * r;
      vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(c * vec3(.94,.99,1.04), c * vec3(1.05,1.0,.93), smoothstep(.15,.75,l));   // cool shadows, warm highlights
      c = mix(vec3(l), c, 1.06);                                                        // a touch more colour
      c = c * .97 + .012;                                                               // lifted film blacks
      c *= mix(1., smoothstep(1.05, .25, r), .5);                                       // vignette
      float g = h(vUv * res + fract(time) * 517.) - .5;
      c += g * .05 * (1. - l * .6);                                                     // grain
      gl_FragColor = vec4(c, 1.);
    }`
});
composer.addPass(lens);

new ResizeObserver(() => {
  const w = host.clientWidth, h = host.clientHeight; if (!w || !h || (w === W && h === H)) return;
  W = w; H = h; camera.aspect = W / H; frame();
  renderer.setSize(W, H); composer.setSize(W, H); lens.uniforms.res.value.set(W, H);
  if (ready && !running) composer.render();
}).observe(host);

// ---------- modes ----------
const START = 3;                       // same moment as the still image shown while loading
const cv = renderer.domElement;
const controls = new OrbitControls(camera, cv);
controls.enabled = false; controls.enableDamping = true; controls.enablePan = false;
controls.maxDistance = 60; controls.maxPolarAngle = Math.PI * 0.49;
let mode = 'tour', time = START, last = 0, fly = null, raf = 0, running = false, ready = false, wanted = false, jump = 0;
const dir = new THREE.Vector3();
// indoors you turn your head on the spot; outdoors you walk around the villa
function hold(inside, target) {
  controls.enableZoom = !inside; controls.rotateSpeed = inside ? -0.4 : 0.7;
  controls.minDistance = inside ? 0 : 6; controls.maxPolarAngle = Math.PI * (inside ? 0.85 : 0.49);
  camera.getWorldDirection(dir);
  if (inside) controls.target.copy(camera.position).addScaledVector(dir, 0.5);
  else if (target) controls.target.copy(target);
}
const outside = p => { const r = roomAt(p); return !r || r.f === 2; };
function setMode(m) {
  if (m === mode) return; mode = m; fly = null;
  controls.enabled = explore && m === 'free';
  if (m === 'free') { const o = outside(camera.position); hold(!o, look.clone()); }
  cb.mode && cb.mode(m);
}
cv.addEventListener('pointerdown', () => { if (explore && mode === 'tour') setMode('free'); fly = null; }, true);
cv.addEventListener('wheel', e => {
  if (!explore || mode !== 'free' || controls.enableZoom) return;
  e.preventDefault(); camera.fov = Math.min(80, Math.max(30, camera.fov + e.deltaY * 0.03)); frame();
}, { passive: false });
function place(v) { camera.position.set(...v[0]); look.set(...v[1]); camera.lookAt(look); camera.fov = camera.aspect > 1 ? 56 : 70; frame(); hold(!outside(camera.position), look); }
function goTo(i) {
  const v = i < 0 ? [[11, 4.5, 26], [0.5, 4, 0]] : ROOMS[i].v;
  const p1 = new THREE.Vector3(...v[0]), was = camera.position.clone();
  if (mode !== 'free') setMode('free');
  controls.enabled = false; clearTimeout(jump);
  if (reduce || !ready) { place(v); controls.enabled = explore; report(); if (ready) composer.render(); return; }
  if (outside(was) && outside(p1) && (was.z > 0) === (p1.z > 0)) {
    hold(false, controls.target); camera.fov = camera.aspect > 1 ? 56 : 70; frame();
    fly = { p0: was, l0: controls.target.clone(), p1, l1: new THREE.Vector3(...v[1]), s: performance.now() };
    controls.enabled = explore; return;
  }
  cv.style.opacity = 0;                // short fade instead of flying through the walls
  jump = setTimeout(() => { place(v); controls.enabled = explore; report(); cv.style.opacity = 1; }, 260);
}

// ---------- loop, with automatic quality ----------
const cuts = [() => { gtao.enabled = false; }, () => { bloom.enabled = false; size(1); }, () => size(0.7)];
function size(r) { renderer.setPixelRatio(r); composer.setPixelRatio(r); }
let n = 0, sum = 0;
function measure(dt) {
  if (dt > 1000) return;               // tab was asleep
  n++; if (n > 6) sum += dt;
  if (n < 36 && sum < 2500) return;
  const ms = sum / Math.max(1, n - 6); n = 0; sum = 0;
  if (ms < 38) return;
  if (cuts.length) cuts.shift()(); else if (ms > 110 && !explore) { cb.slow && cb.slow(); }
}
function tick(now) {
  raf = requestAnimationFrame(tick);
  const dt = last ? now - last : 16; last = now; measure(dt);
  if (mode === 'tour') {
    time += Math.min(dt, 100) / 1000; if (time > DUR) time = 0;
    setTour(time);
    if (!jump) cv.style.opacity = time > DUR - 0.5 || time < 0.1 ? 0 : 1;
  } else {
    if (fly) { const k = smooth(Math.min(1, (now - fly.s) / 1400)); camera.position.lerpVectors(fly.p0, fly.p1, k); controls.target.lerpVectors(fly.l0, fly.l1, k); if (k >= 1) fly = null; }
    if (controls.enabled) controls.update();
    lens.uniforms.time.value = now * 0.00037; rings.rotation.y += dt * 0.00015; report();
  }
  composer.render();
}
function play(on) {
  wanted = on; on = on && ready; if (on === running) return; running = on;
  if (on) { last = 0; n = sum = 0; raf = requestAnimationFrame(tick); } else cancelAnimationFrame(raf);
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); play(false); cb.slow && cb.slow(); });

await allLoaded;
// compile in the background for the exact target the composer draws into, then upload textures one by one:
// the page stays usable while this happens
const breathe = () => new Promise(r => setTimeout(r, 0));
placeLights(null); setTour(START);
renderer.setRenderTarget(composer.renderTarget1);
await renderer.compileAsync(scene, camera);
renderer.setRenderTarget(null);
{
  const done = new Set();
  const maps = []; scene.traverse(o => { if (o.isMesh) for (const k of ['map', 'bumpMap', 'roughnessMap']) { const t = o.material[k]; if (t && !done.has(t.uuid)) { done.add(t.uuid); maps.push(t); } } });
  let t0 = performance.now();
  for (const t of maps) { renderer.initTexture(t); if (performance.now() - t0 > 30) { await breathe(); t0 = performance.now(); } }
}
performance.mark('villa-first-frame');
ready = true; setTour(START); composer.render(); play(wanted);
if (!low && cars) addCars();

return {
  run: play, goTo,
  tour() { clearTimeout(jump); jump = 0; cv.style.opacity = 1; controls.enabled = false; if (mode !== 'tour') { time = START; setMode('tour'); } },
  explore(on) { explore = on; cv.style.touchAction = on ? 'none' : 'pan-y'; controls.enabled = on && mode === 'free'; frame(); },
  at(t) { mode = 'still'; setTour(t); composer.render(); return cv.toDataURL('image/png'); },
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, room: seen, mode, time, left: cuts.length, pos: camera.position.toArray() })
};
}
