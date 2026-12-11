// Pond Life Cycles — an interactive three.js diorama for MOE P3 science.
// Original work (MIT), inspired by offline-rendered diorama techniques described publicly by
// u/evorjh (sine-sum water, instanced leaf cards). No code from that project is used.
// Realism pass: gradient sky + drifting clouds, fresnel water with sun glint and ripple rings,
// textured models (canvas-painted), swaying vegetation, butterfly. Mobile-fit + orbit kept.
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";

const container = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe6f2, 22, 48);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);

// frame the whole diorama for any screen: widen the lens on portrait phones and
// dolly out until the wooden base fits the narrower of the two view axes
function fitCamera() {
  const aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  camera.fov = aspect < 0.8 ? 62 : 42;
  camera.updateProjectionMatrix();
  const v = camera.fov * Math.PI / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return Math.max(13.5, Math.min(30, 7.8 / Math.tan(Math.min(v, h) / 2)));
}

// --- canvas texture helper (all "textures" are painted in-page, no downloads) ---
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// --- sky: painted gradient dome + sun glow + drifting cloud blobs ---
{
  const skyGeo = new THREE.SphereGeometry(90, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x5da9e6) },
      mid: { value: new THREE.Color(0xa8d4f0) },
      bot: { value: new THREE.Color(0xf2ecdc) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = normalize(vP).y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}
const sunDir = new THREE.Vector3(6, 9, 4).normalize();
{ // soft sun glow sprite, sits where the light comes from
  const glowTex = canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(0.25, 'rgba(255,244,200,0.55)'); r.addColorStop(1, 'rgba(255,244,200,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
  glow.position.copy(sunDir).multiplyScalar(70); glow.scale.setScalar(22);
  scene.add(glow);
}
const cloudTex = canvasTex(256, 128, (g) => {
  g.clearRect(0, 0, 256, 128);
  const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  blob(80, 80, 46, 0.9); blob(130, 66, 56, 0.95); blob(180, 82, 42, 0.85); blob(105, 90, 50, 0.7); blob(155, 92, 46, 0.7);
});
const clouds = [];
for (let i = 0; i < 4; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
  const a = i * 1.7 + 0.4;
  sp.position.set(Math.cos(a) * 38, 16 + (i % 2) * 5, Math.sin(a) * 38);
  sp.scale.set(20 + (i % 2) * 8, 9 + (i % 2) * 3, 1);
  clouds.push(sp); scene.add(sp);
}

// --- lights (one warm late-morning sun with soft shadows) ---
const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
sun.position.set(6, 9, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
sun.shadow.bias = -0.0005;
scene.add(sun, new THREE.HemisphereLight(0xbfdcff, 0x44582f, 1.0));

const world = new THREE.Group();          // dragged to orbit
scene.add(world);

// --- helpers ---
const mat = (c, r = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
function mesh(geo, m, x, y, z, parent = world) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}

// --- diorama base (the "physical model" look): wood + painted grass top ---
{
  const woodTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#8a6b4a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = `rgba(${60 + Math.random() * 30 | 0},${40 + Math.random() * 20 | 0},25,${0.12 + Math.random() * 0.2})`;
      g.lineWidth = 1 + Math.random() * 2.5;
      g.beginPath();
      const y = Math.random() * h;
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 2.5);
      g.stroke();
    }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(3, 1);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 7.6, 1.2, 48),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 }));
  base.position.y = -0.6; base.receiveShadow = true;
  world.add(base);
}
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5c9e46'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const shades = ['#549141', '#67ab4f', '#4e8a3c', '#71b356', '#5a9844'];
    g.fillStyle = shades[Math.random() * shades.length | 0];
    g.globalAlpha = 0.25 + Math.random() * 0.4;
    const x = Math.random() * w, y = Math.random() * h;
    g.fillRect(x, y, 2 + Math.random() * 4, 1 + Math.random() * 3);
  }
  g.globalAlpha = 1;
});
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(4, 4);
const grass = new THREE.Mesh(
  new THREE.CylinderGeometry(7, 7, 0.25, 48),
  new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
grass.position.y = 0.12; grass.receiveShadow = true;
world.add(grass);

// --- pond: mud dip, wet rim, then animated water ---
const pondC = new THREE.Vector2(-1.4, 0.6);   // pond centre in world x/z
{
  const mudTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#7d6b42'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = ['#6e5d38', '#8a774c', '#75653f'][Math.random() * 3 | 0];
      g.globalAlpha = 0.3 + Math.random() * 0.4;
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 0, 7); g.fill();
    }
  });
  const pondFloor = new THREE.Mesh(new THREE.CircleGeometry(3.5, 40), new THREE.MeshStandardMaterial({ map: mudTex, roughness: 1 }));
  pondFloor.rotation.x = -Math.PI / 2; pondFloor.position.set(pondC.x, 0.26, pondC.y);
  pondFloor.receiveShadow = true;
  world.add(pondFloor);
  // darker "wet mud" ring at the waterline
  const rim = new THREE.Mesh(new THREE.RingGeometry(3.15, 3.55, 48),
    new THREE.MeshStandardMaterial({ color: 0x5d4c2c, roughness: 1 }));
  rim.rotation.x = -Math.PI / 2; rim.position.set(pondC.x, 0.265, pondC.y);
  rim.receiveShadow = true;
  world.add(rim);
}

const waterUniforms = { uTime: { value: 0 }, uSunDir: { value: sunDir } };
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x2e7ca8, transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.05 });
waterMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = waterUniforms.uTime;
  sh.uniforms.uSunDir = waterUniforms.uSunDir;
  sh.vertexShader = 'uniform float uTime;\nvarying vec3 vWp;\n' + sh.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
     float w = 0.0;
     w += 0.045 * sin(position.x * 3.1 + uTime * 1.6);
     w += 0.035 * sin(position.y * 4.3 - uTime * 1.1);
     w += 0.025 * sin((position.x + position.y) * 6.2 + uTime * 2.3);
     transformed.z += w;
     vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
  sh.fragmentShader = 'uniform float uTime;\nuniform vec3 uSunDir;\nvarying vec3 vWp;\n' + sh.fragmentShader
    .replace('#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
       // procedural ripple normals: two crossing wave trains perturb the normal
       float r1 = sin(vWp.x * 9.0 + uTime * 2.2) * cos(vWp.z * 7.0 - uTime * 1.6);
       float r2 = sin(vWp.x * 5.0 - vWp.z * 11.0 + uTime * 1.9);
       normal = normalize(normal + vec3(r1 * 0.09, 0.0, r2 * 0.09));`)
    .replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 V = normalize(vViewPosition);
       float fres = pow(1.0 - abs(dot(V, normal)), 2.5);
       totalEmissiveRadiance += vec3(0.62, 0.78, 0.9) * fres * 0.34;  // sky reflected at grazing angles
       vec3 R = reflect(-V, normal);
       float glint = pow(max(dot(R, normalize(uSunDir)), 0.0), 90.0);
       totalEmissiveRadiance += vec3(1.0, 0.97, 0.85) * glint * 1.6;    // sun sparkle streak
       float sp = sin(vWp.x * 22.0 + uTime * 3.0) * sin(vWp.z * 19.0 - uTime * 2.4);
       totalEmissiveRadiance += vec3(0.35, 0.5, 0.55) * 0.08 * smoothstep(0.8, 1.0, sp);`);
};
const water = new THREE.Mesh(new THREE.CircleGeometry(3.3, 64), waterMat);
water.rotation.x = -Math.PI / 2; water.position.set(pondC.x, 0.34, pondC.y);
world.add(water);

// expanding ripple rings on the water (where the frog sits, where the fish swims)
const rippleMat = (a) => new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: a, side: THREE.DoubleSide, depthWrite: false });
const ripples = [];
for (let i = 0; i < 6; i++) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 32), rippleMat(0.3));
  r.rotation.x = -Math.PI / 2; r.position.y = 0.36;
  r.userData.phase = i / 6;
  world.add(r); ripples.push(r);
}
const rippleAnchors = [new THREE.Vector2(-2.35, 1.35), new THREE.Vector2(-1.4, 0.6), new THREE.Vector2(-2.4, 1.4), new THREE.Vector2(0.2, 0.2)];

// --- pebbles scattered round the pond rim and bank ---
{
  const pebGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const pebMat = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.95 });
  const pebs = new THREE.InstancedMesh(pebGeo, pebMat, 42);
  const d = new THREE.Object3D(); const col = new THREE.Color();
  for (let i = 0; i < 42; i++) {
    const nearPond = i < 26;
    const a = Math.random() * Math.PI * 2;
    const rr = nearPond ? 3.5 + Math.random() * 0.5 : 4.2 + Math.random() * 2.4;
    const cx = nearPond ? pondC.x : 0, cz = nearPond ? pondC.y : 0;
    d.position.set(cx + Math.cos(a) * rr, 0.28, cz + Math.sin(a) * rr);
    d.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    d.scale.set(0.5 + Math.random() * 0.9, 0.4 + Math.random() * 0.5, 0.5 + Math.random() * 0.9);
    d.updateMatrix(); pebs.setMatrixAt(i, d.matrix);
    col.setHSL(0.08 + Math.random() * 0.06, 0.06 + Math.random() * 0.1, 0.45 + Math.random() * 0.25);
    pebs.setColorAt(i, col);
  }
  pebs.castShadow = true; pebs.receiveShadow = true; world.add(pebs);
}

// --- lily pads: painted veins, curled rim, one blooming water lily ---
const lilyTex = canvasTex(128, 128, (g) => {
  g.fillStyle = '#3f9142'; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  gr.addColorStop(0, 'rgba(120,190,90,0.9)'); gr.addColorStop(0.75, 'rgba(64,145,66,0.4)'); gr.addColorStop(1, 'rgba(38,100,44,0.85)');
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
  g.strokeStyle = 'rgba(30,80,34,0.55)'; g.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke();
  }
});
const lilyPads = [];
function lilyPad(x, z, s) {
  const g = new THREE.CircleGeometry(0.5 * s, 24, 0.35, Math.PI * 1.72);
  const p = mesh(g, new THREE.MeshStandardMaterial({ map: lilyTex, roughness: 0.6 }), x, 0.365, z);
  p.rotation.x = -Math.PI / 2; p.rotation.z = Math.random() * 6.28;
  p.userData.bobPhase = Math.random() * 6.28;
  lilyPads.push(p);
  return p;
}
lilyPad(-2.4, 1.4, 1); lilyPad(-0.6, 2.0, 0.8); lilyPad(-2.0, -0.5, 1.2); lilyPad(0.2, 0.2, 0.9);
{ // pink water lily on the biggest pad
  const fl = new THREE.Group(); fl.position.set(-2.0, 0.42, -0.5);
  const petalMat = mat(0xf2a7c3, 0.55);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 7 : 6, rr = ring ? 0.13 : 0.085;
    for (let i = 0; i < n; i++) {
      const p = mesh(new THREE.SphereGeometry(0.09, 8, 6), petalMat, 0, 0.02 + ring * 0.035, 0, fl);
      p.scale.set(1.7, 0.42, 0.85);
      const a = (i / n) * Math.PI * 2 + ring * 0.4;
      p.position.set(Math.cos(a) * rr, p.position.y, Math.sin(a) * rr);
      p.rotation.y = -a; p.rotation.x = -0.25 - ring * 0.3;
    }
  }
  mesh(new THREE.SphereGeometry(0.06, 8, 6), mat(0xf7d154, 0.5), 0, 0.09, 0, fl);
  world.add(fl);
}

// --- reeds: curved blades + cattail heads, swaying ---
const swayUniforms = { uTime: { value: 0 } };
function addSway(m, amp = 0.12) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = swayUniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
       #else
         vec2 ip = vec2(modelMatrix[3][0], modelMatrix[3][2]);
       #endif
       float sway = sin(uTime * 1.4 + ip.x * 1.7 + ip.y * 2.3) * ${amp.toFixed(3)};
       transformed.x += sway * max(transformed.y, 0.0) * 0.55;
       transformed.z += sway * 0.4 * max(transformed.y, 0.0);`);
  };
  return m;
}
const reedBladeMat = addSway(new THREE.MeshStandardMaterial({ color: 0x4e8a3c, roughness: 0.9, side: THREE.DoubleSide }));
function reedBlade(h, w) {
  const g = new THREE.PlaneGeometry(w, h, 1, 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + h / 2;
    const k = y / h;
    pos.setX(i, pos.getX(i) * (1 - k * 0.75));   // taper
    pos.setZ(i, k * k * 0.22);                    // gentle arc
  }
  g.translate(0, h / 2, 0);
  g.computeVertexNormals();
  return g;
}
function reed(x, z) {
  const g = new THREE.Group();
  const stem = mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.6, 6), addSway(mat(0x4e8a3c)), 0, 0.8, 0, g);
  mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 8), mat(0x6f4a28, 0.85), 0, 1.78, 0, g);
  mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), mat(0x8fae62, 0.9), 0, 2.12, 0, g);
  for (let i = 0; i < 3; i++) {
    const b = mesh(reedBlade(1.1 + Math.random() * 0.5, 0.09), reedBladeMat, 0, 0, 0, g);
    b.rotation.y = Math.random() * Math.PI * 2;
    b.position.x = (Math.random() - 0.5) * 0.15; b.position.z = (Math.random() - 0.5) * 0.15;
  }
  stem.castShadow = true; g.position.set(x, 0.24, z);
  g.rotation.z = (Math.random() - 0.5) * 0.12; world.add(g);
}
reed(-4.2, -0.6); reed(-4.5, 0.2); reed(-3.9, 1.0); reed(1.9, -1.6); reed(2.3, -1.1); reed(-4.35, -1.15);

// --- grass tufts: tapered two-tone blades, instanced, swaying in the breeze ---
{
  const bladeGeo = new THREE.PlaneGeometry(0.16, 0.7, 1, 3);
  const pos = bladeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 0.35, k = y / 0.7;
    pos.setX(i, pos.getX(i) * (1 - k * 0.8));
    pos.setZ(i, k * k * 0.12);
  }
  bladeGeo.translate(0, 0.35, 0);
  bladeGeo.computeVertexNormals();
  const bladeMat = addSway(new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 1 }), 0.09);
  const tufts = new THREE.InstancedMesh(bladeGeo, bladeMat, 420);
  const d = new THREE.Object3D(); const col = new THREE.Color();
  let placed = 0;
  while (placed < 420) {
    const a = Math.random() * Math.PI * 2, r = 3.2 + Math.random() * 3.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - pondC.x, z - pondC.y) < 3.6) continue;   // keep blades out of the pond
    d.position.set(x, 0.24, z);
    d.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI, (Math.random() - 0.5) * 0.4);
    d.scale.setScalar(0.7 + Math.random() * 0.7);
    d.updateMatrix(); tufts.setMatrixAt(placed, d.matrix);
    col.setHSL(0.26 + Math.random() * 0.06, 0.5 + Math.random() * 0.2, 0.32 + Math.random() * 0.14);
    tufts.setColorAt(placed, col);
    placed++;
  }
  tufts.castShadow = true; world.add(tufts);
}

// --- the flowering plant on the bank (the "plant life cycle" creature) ---
const plantG = new THREE.Group(); plantG.position.set(3.6, 0.24, 2.2); world.add(plantG);
{
  mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 6), mat(0x3e7d34), 0, 0.5, 0, plantG);
  const leafMat = mat(0x4e9c3f, 0.8, { side: THREE.DoubleSide });
  const leaf = (x, y, ry, s) => {
    const l = mesh(reedBlade(0.5, 0.16), leafMat, x, y, 0, plantG);
    l.rotation.set(0.9, ry, 0.5); l.scale.setScalar(s);
  };
  leaf(-0.12, 0.42, 0.6, 1); leaf(0.12, 0.62, -2.4, 0.9); leaf(0, 0.82, 2.0, 0.75);
  const petals = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const p = mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(0xf5f0f8, 0.6), 0, 0, 0, petals);
    p.scale.set(1.6, 0.4, 0.9);
    const a = i / 6 * Math.PI * 2; p.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
    p.rotation.y = -a; p.rotation.x = -0.18;
  }
  mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(0xf7d154, 0.5), 0, 0.03, 0, petals);
  petals.position.y = 1.06; plantG.add(petals);
}

// --- creatures (procedural, textured) ---
const frogTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#58b04c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(46,110,42,0.5)';
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 0, 7); g.fill();
  }
  for (let i = 0; i < 26; i++) {
    g.fillStyle = 'rgba(140,200,110,0.45)';
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 3, 0, 7); g.fill();
  }
});
function makeFrog() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ map: frogTex, roughness: 0.55 });
  mesh(new THREE.SphereGeometry(0.34, 16, 12), skin, 0, 0.3, 0, g).scale.set(1, 0.78, 1.1);
  mesh(new THREE.SphereGeometry(0.3, 12, 10), mat(0xcfe8b0, 0.6), 0, 0.17, 0.09, g).scale.set(0.82, 0.5, 0.9); // pale belly
  const eL = mesh(new THREE.SphereGeometry(0.11, 10, 8), skin, -0.16, 0.52, 0.2, g);
  const eR = mesh(new THREE.SphereGeometry(0.11, 10, 8), skin, 0.16, 0.52, 0.2, g);
  mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0x1c1c1c, 0.25), -0.16, 0.55, 0.27, g);
  mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0x1c1c1c, 0.25), 0.16, 0.55, 0.27, g);
  mesh(new THREE.SphereGeometry(0.018, 6, 6), mat(0xffffff, 0.15), -0.175, 0.575, 0.315, g);  // eye glints
  mesh(new THREE.SphereGeometry(0.018, 6, 6), mat(0xffffff, 0.15), 0.145, 0.575, 0.315, g);
  mesh(new THREE.SphereGeometry(0.016, 6, 6), mat(0x2c5a26, 0.5), -0.045, 0.42, 0.4, g);     // nostrils
  mesh(new THREE.SphereGeometry(0.016, 6, 6), mat(0x2c5a26, 0.5), 0.045, 0.42, 0.4, g);
  const throat = mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0xd8eebc, 0.55), 0, 0.24, 0.3, g);
  throat.scale.set(1.1, 0.7, 0.8);
  const legL = mesh(new THREE.SphereGeometry(0.14, 8, 6), skin, -0.3, 0.12, -0.1, g); legL.scale.set(1.5, 0.5, 0.9);
  const legR = mesh(new THREE.SphereGeometry(0.14, 8, 6), skin, 0.3, 0.12, -0.1, g); legR.scale.set(1.5, 0.5, 0.9);
  const armL = mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.3, 6), skin, -0.2, 0.16, 0.28, g); armL.rotation.x = 0.5; armL.rotation.z = 0.35;
  const armR = mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.3, 6), skin, 0.2, 0.16, 0.28, g); armR.rotation.x = 0.5; armR.rotation.z = -0.35;
  g.userData.parts = { legL, legR, eL, eR, throat };
  return g;
}
const frog = makeFrog(); frog.position.set(-2.35, 0.36, 1.35); frog.rotation.y = 0.9; world.add(frog);

const wingTex = canvasTex(128, 32, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,160,200,0.8)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(2, h / 2); g.lineTo(w - 2, h / 2); g.stroke();
  for (let i = 1; i < 10; i++) {
    const x = (i / 10) * w;
    g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 6, 3); g.stroke();
    g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 6, h - 3); g.stroke();
  }
});
function makeDragonfly() {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.085, 10, 8), mat(0x1e4d80, 0.35, { metalness: 0.3 }), 0, 0.02, 0.42, g); // head
  mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0x2a6ab0, 0.3, { metalness: 0.3 }), -0.045, 0.05, 0.48, g); // compound eyes
  mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0x2a6ab0, 0.3, { metalness: 0.3 }), 0.045, 0.05, 0.48, g);
  mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.22, 8), mat(0x2f6fb2, 0.4, { metalness: 0.25 }), 0, 0, 0.28, g).rotation.x = Math.PI / 2; // thorax
  for (let i = 0; i < 6; i++) { // segmented abdomen, tapering
    const seg = mesh(new THREE.CylinderGeometry(0.038 - i * 0.004, 0.034 - i * 0.004, 0.12, 8),
      mat(i % 2 ? 0x2f6fb2 : 0x27598c, 0.35, { metalness: 0.3 }), 0, 0, 0.1 - i * 0.115, g);
    seg.rotation.x = Math.PI / 2;
  }
  const wingMat = new THREE.MeshStandardMaterial({ map: wingTex, transparent: true, opacity: 0.5, side: THREE.DoubleSide, roughness: 0.25, depthWrite: false });
  const w1 = mesh(new THREE.PlaneGeometry(0.66, 0.15), wingMat, -0.34, 0.06, 0.26, g); w1.rotation.y = 0.22;
  const w2 = mesh(new THREE.PlaneGeometry(0.66, 0.15), wingMat, 0.34, 0.06, 0.26, g); w2.rotation.y = -0.22;
  const w3 = mesh(new THREE.PlaneGeometry(0.56, 0.13), wingMat, -0.3, 0.05, 0.1, g); w3.rotation.y = -0.14;
  const w4 = mesh(new THREE.PlaneGeometry(0.56, 0.13), wingMat, 0.3, 0.05, 0.1, g); w4.rotation.y = 0.14;
  g.userData.parts = { w1, w2, w3, w4 };
  return g;
}
const dragonfly = makeDragonfly(); dragonfly.position.set(0.6, 2.2, 1.2); world.add(dragonfly);

function makeFish() {
  const g = new THREE.Group();
  const scaleTex = canvasTex(64, 64, (gg, w, h) => {
    gg.fillStyle = '#e8873a'; gg.fillRect(0, 0, w, h);
    gg.strokeStyle = 'rgba(180,90,30,0.5)';
    for (let y = 6; y < h; y += 9) for (let x = 0; x < w; x += 9) {
      gg.beginPath(); gg.arc(x + (y % 18 ? 4 : 0), y, 5, 0.2, Math.PI - 0.2); gg.stroke();
    }
  });
  const bodyMat = new THREE.MeshStandardMaterial({ map: scaleTex, roughness: 0.45 });
  mesh(new THREE.SphereGeometry(0.2, 12, 10), bodyMat, 0, 0, 0, g).scale.set(1.5, 0.8, 0.6);
  const tail = mesh(new THREE.ConeGeometry(0.13, 0.28, 4), mat(0xd9752c, 0.45), -0.38, 0, 0, g);
  tail.rotation.z = Math.PI / 2; tail.scale.z = 0.4;
  const dorsal = mesh(new THREE.ConeGeometry(0.09, 0.16, 4), mat(0xd9752c, 0.45), -0.02, 0.16, 0, g);
  dorsal.scale.z = 0.3;
  mesh(new THREE.SphereGeometry(0.035, 6, 6), mat(0x1c1c1c, 0.3), 0.22, 0.04, 0.1, g);
  mesh(new THREE.SphereGeometry(0.035, 6, 6), mat(0x1c1c1c, 0.3), 0.22, 0.04, -0.1, g);
  g.userData.parts = { tail };
  return g;
}
const fish = makeFish(); fish.position.set(-1.4, 0.28, 0.6); world.add(fish);

// a small butterfly wandering between the flower and the reeds
const butterfly = new THREE.Group();
{
  mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.16, 6), mat(0x3a2e22, 0.6), 0, 0, 0, butterfly).rotation.x = Math.PI / 2;
  const bwTex = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#f6a63b';
    g.beginPath(); g.ellipse(32, 32, 28, 20, 0, 0, 7); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(40, 22, 9, 6, 0.4, 0, 7); g.fill();
    g.beginPath(); g.ellipse(22, 40, 7, 5, 0.4, 0, 7); g.fill();
    g.strokeStyle = '#8a4d10'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(32, 32, 28, 20, 0, 0, 7); g.stroke();
  });
  const bwMat = new THREE.MeshStandardMaterial({ map: bwTex, transparent: true, side: THREE.DoubleSide, roughness: 0.6 });
  const bw1 = mesh(new THREE.PlaneGeometry(0.3, 0.24), bwMat, -0.13, 0.03, 0, butterfly);
  const bw2 = mesh(new THREE.PlaneGeometry(0.3, 0.24), bwMat, 0.13, 0.03, 0, butterfly);
  butterfly.userData.parts = { bw1, bw2 };
}
butterfly.position.set(2.6, 1.6, 1.4); world.add(butterfly);

// tadpole (for the frog's early stages): tiny dark comma
const tadpole = new THREE.Group();
mesh(new THREE.SphereGeometry(0.12, 8, 8), mat(0x2c2c2c, 0.4), 0, 0, 0, tadpole);
{ const t = mesh(new THREE.ConeGeometry(0.06, 0.3, 6), mat(0x2c2c2c, 0.4), -0.2, 0, 0, tadpole); t.rotation.z = Math.PI / 2; }
tadpole.position.set(-2.0, 0.3, 1.0); tadpole.visible = false; world.add(tadpole);

// eggs (frogspawn clump) for stage 1
const eggs = new THREE.Group();
for (let i = 0; i < 8; i++)
  mesh(new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.3, transparent: true, opacity: 0.9 }),
    (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.4, eggs);
eggs.position.set(-2.1, 0.34, 0.9); eggs.visible = false; world.add(eggs);

// seed + seedling (plant stages)
const seed = mesh(new THREE.SphereGeometry(0.12, 8, 8), mat(0x8a5a2e), 3.6, 0.3, 2.2); seed.visible = false;
const seedling = new THREE.Group();
mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.3, 6), mat(0x58a34a), 0, 0.15, 0, seedling);
mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0x5fb054), -0.07, 0.3, 0, seedling).scale.set(1.3, 0.4, 0.7);
mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0x5fb054), 0.07, 0.3, 0, seedling).scale.set(1.3, 0.4, 0.7);
seedling.position.set(3.6, 0.24, 2.2); seedling.visible = false; world.add(seedling);

// nymph (dragonfly young): wingless brown version, in the water
const nymph = new THREE.Group();
mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.5, 8), mat(0x7a6238, 0.6), 0, 0, 0, nymph).rotation.x = Math.PI / 2;
mesh(new THREE.SphereGeometry(0.1, 8, 8), mat(0x6b542e, 0.6), 0, 0, 0.3, nymph);
nymph.position.set(-0.9, 0.3, 0.2); nymph.visible = false; world.add(nymph);

// --- camera: full orbit controls (drag to spin, scroll/pinch to zoom, two-finger drag to pan) ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.4, 0);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 3.5; controls.maxDistance = 45;
controls.maxPolarAngle = 1.45;               // don't dive under the base
controls.autoRotate = true; controls.autoRotateSpeed = 0.55;
controls.addEventListener('start', () => { controls.autoRotate = false; });
{ // initial framing: fitted start distance for this screen, then hands off
  const yaw0 = 0.6, pitch0 = 0.42, r0 = fitCamera();
  camera.position.set(Math.sin(yaw0) * r0 * Math.cos(pitch0), 3.2 + Math.sin(pitch0) * r0 * 0.55, Math.cos(yaw0) * r0 * Math.cos(pitch0));
  controls.update();
}
// tap-to-pick: a press that barely moves counts as a tap, not an orbit
let px = 0, py = 0, dragging = false, moved = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { dragging = true; px = e.clientX; py = e.clientY; moved = 0; });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py); px = e.clientX; py = e.clientY;
});
addEventListener('pointerup', (e) => { dragging = false; if (moved < 8) pick(e); });

// --- picking + life-cycle data (MOE P3: 3-stage and 4-stage life cycles) ---
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), labelEl = document.getElementById('label');

const CYCLES = {
  frog: {
    name: 'Frog', sub: '4-stage life cycle · amphibian', group: frog,
    stages: [
      { icon: '🥚', name: 'Eggs', note: 'Frog eggs are laid in water, in a jelly-like clump called frogspawn.' },
      { icon: '🟤', name: 'Tadpole', note: 'The tadpole hatches and lives in water. It breathes with gills and swims with a tail.' },
      { icon: '🐸', name: 'Young frog', note: 'Legs grow, the tail shrinks, and lungs develop. Now it can leave the water!' },
      { icon: '🌿', name: 'Adult frog', note: 'The adult lives on land and in water, and lays eggs to start the cycle again.' } ],
    fact: '💡 A frog has a 4-stage life cycle. A cockroach and a grasshopper have only 3 stages: egg, nymph, adult.' },
  dragonfly: {
    name: 'Dragonfly', sub: '3-stage life cycle · insect', group: dragonfly,
    stages: [
      { icon: '🥚', name: 'Eggs', note: 'Dragonfly eggs are laid in or near pond water.' },
      { icon: '🟫', name: 'Nymph', note: 'The nymph lives underwater and hunts small water animals. It looks like the adult but has no wings.' },
      { icon: '🪰', name: 'Adult', note: 'The nymph climbs out, sheds its skin, and flies away as a winged adult.' } ],
    fact: '💡 A 3-stage life cycle has egg, nymph, adult. The nymph looks like a small adult without wings.' },
  plant: {
    name: 'Flowering plant', sub: 'Plant life cycle · from seed to seed', group: plantG,
    stages: [
      { icon: '🌰', name: 'Seed', note: 'A seed holds a baby plant and a store of food, waiting for water and warmth.' },
      { icon: '🌱', name: 'Young plant', note: 'The seed germinates: a root grows down and a shoot grows up towards the light.' },
      { icon: '🌸', name: 'Adult plant', note: 'The adult plant makes flowers. Flowers become fruits with seeds, and the cycle begins again.' } ],
    fact: '💡 Plants need air, water, light and nutrients to grow and stay healthy.' },
  fish: {
    name: 'Fish', sub: 'Egg, young, adult', group: fish,
    stages: [
      { icon: '🥚', name: 'Eggs', note: 'Fish eggs are laid in the water.' },
      { icon: '🐟', name: 'Young fish', note: 'The young fish (a fry) hatches and grows, feeding on tiny water plants and animals.' },
      { icon: '🐠', name: 'Adult fish', note: 'The adult fish lays eggs, and the life cycle repeats.' } ],
    fact: '💡 All living things reproduce so that their kind can continue.' }
};

const pickables = new Map([[frog, 'frog'], [dragonfly, 'dragonfly'], [plantG, 'plant'], [fish, 'fish']]);
let current = null, stageIdx = 0, playing = false, playTimer = null;

function pick(e) {
  ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const roots = [...pickables.keys()];
  const hit = ray.intersectObjects(roots, true)[0];
  if (!hit) { closeSheet(); return; }
  let o = hit.object; while (o && !pickables.has(o)) o = o.parent;
  if (o) openSheet(pickables.get(o));
}

function setStageVisual(id, i) {
  // hide all stage props, then show the ones this stage calls for
  eggs.visible = tadpole.visible = seed.visible = seedling.visible = nymph.visible = false;
  frog.visible = dragonfly.visible = plantG.visible = true;
  frog.scale.setScalar(1); dragonfly.scale.setScalar(1); plantG.scale.setScalar(1);
  if (id === 'frog') {
    if (i === 0) { frog.visible = false; eggs.visible = true; }
    if (i === 1) { frog.visible = false; tadpole.visible = true; }
    if (i === 2) { frog.scale.setScalar(0.6); }
  }
  if (id === 'dragonfly') {
    if (i === 0) { dragonfly.visible = false; eggs.visible = true; eggs.position.set(-0.9, 0.34, 0.2); }
    else eggs.position.set(-2.1, 0.34, 0.9);
    if (i === 1) { dragonfly.visible = false; nymph.visible = true; }
  }
  if (id === 'plant') {
    if (i === 0) { plantG.visible = false; seed.visible = true; }
    if (i === 1) { plantG.visible = false; seedling.visible = true; }
  }
  if (id === 'fish') { fish.scale.setScalar(i === 0 ? 0.001 : i === 1 ? 0.5 : 1); }
}

const sheet = document.getElementById('sheet');
function openSheet(id) {
  current = CYCLES[id]; current.id = id; stageIdx = 0;
  document.getElementById('cname').textContent = current.name;
  document.getElementById('csub').textContent = current.sub;
  renderStages(); sheet.classList.add('open');
}
function renderStages() {
  const box = document.getElementById('stages'); box.innerHTML = '';
  current.stages.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'stage' + (i === stageIdx ? ' active' : '');
    el.innerHTML = `<div class="num">Stage ${i + 1}</div><div class="icon">${s.icon}</div><div class="name">${s.name}</div>`;
    el.onclick = () => { stageIdx = i; stopPlay(); renderStages(); };
    box.appendChild(el);
  });
  document.getElementById('fact').textContent = current.stages[stageIdx].note + '  ' + current.fact;
  setStageVisual(current.id, stageIdx);
}
function closeSheet() { sheet.classList.remove('open'); stopPlay(); ['frog','dragonfly','plant','fish'].forEach((id) => setStageVisual(id, 99)); }
function stopPlay() { playing = false; clearInterval(playTimer); document.getElementById('play').textContent = '▶ Watch it grow'; }
document.getElementById('close').onclick = closeSheet;
document.getElementById('again').onclick = closeSheet;
document.getElementById('play').onclick = () => {
  if (playing) { stopPlay(); return; }
  playing = true; document.getElementById('play').textContent = '⏸ Stop';
  stageIdx = 0; renderStages();
  playTimer = setInterval(() => {
    stageIdx++;
    if (stageIdx >= current.stages.length) { stopPlay(); stageIdx = current.stages.length - 1; }
    renderStages();
  }, 1900);
};

// --- animation ---
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const t = clock.getElapsedTime();
  waterUniforms.uTime.value = t;
  swayUniforms.uTime.value = t;
  controls.update();
  // idle life: fish swims a loop under the water, dragonfly hovers, frog breathes, butterfly wanders
  fish.position.set(pondC.x + Math.cos(t * 0.5) * 2.1, 0.28, pondC.y + Math.sin(t * 0.5) * 2.1);
  fish.rotation.y = -t * 0.5 + Math.PI;
  if (fish.userData.parts) fish.userData.parts.tail.rotation.y = Math.sin(t * 6) * 0.5;
  dragonfly.position.y = 2.2 + Math.sin(t * 2.2) * 0.18;
  dragonfly.position.x = 0.6 + Math.sin(t * 0.6) * 1.4;
  dragonfly.position.z = 1.2 + Math.cos(t * 0.6) * 1.1;
  if (dragonfly.userData.parts) {
    const p = dragonfly.userData.parts, f = Math.sin(t * 40) * 0.3;
    p.w1.rotation.z = f; p.w2.rotation.z = -f; p.w3.rotation.z = -f * 0.8; p.w4.rotation.z = f * 0.8;
  }
  frog.scale.y = 1 + Math.sin(t * 3) * 0.02;
  if (frog.userData.parts) frog.userData.parts.throat.scale.setScalar(0.85 + Math.abs(Math.sin(t * 1.5)) * 0.3);
  { // butterfly: lazy figure-eight between the flower and the reeds
    const u = t * 0.45;
    butterfly.position.set(2.6 + Math.sin(u) * 1.6, 1.5 + Math.sin(u * 2.3) * 0.35, 1.4 + Math.sin(u * 2) * 1.1);
    butterfly.rotation.y = Math.atan2(Math.cos(u) * 1.6, Math.cos(u * 2) * 2.2);
    const bp = butterfly.userData.parts, f = Math.sin(t * 18) * 0.9;
    bp.bw1.rotation.y = f * 0.9 + 0.2; bp.bw2.rotation.y = -f * 0.9 - 0.2;
  }
  // lily pads bob gently on the swell
  for (const p of lilyPads) p.position.y = 0.365 + Math.sin(t * 1.4 + p.userData.bobPhase) * 0.015;
  // ripple rings: expand and fade on a loop, cycling round the anchor points
  for (let i = 0; i < ripples.length; i++) {
    const r = ripples[i];
    const k = (t * 0.35 + r.userData.phase) % 1;
    const a = rippleAnchors[i % rippleAnchors.length];
    r.position.x = a.x; r.position.z = a.y;
    r.scale.setScalar(0.2 + k * 1.6);
    r.material.opacity = 0.28 * (1 - k);
  }
  // clouds drift
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    c.position.x += 0.004 * (i % 2 ? 1 : -1);
    if (c.position.x > 45) c.position.x = -45;
    if (c.position.x < -45) c.position.x = 45;
  }
  renderer.render(scene, camera);
}
tick();
window.__demo = { openSheet, controls, camera };

addEventListener('resize', () => {
  fitCamera();
  renderer.setSize(innerWidth, innerHeight);
});
