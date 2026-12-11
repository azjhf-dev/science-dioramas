// Light and Shadows — an interactive three.js diorama for MOE P3 science ("Energy: Light").
// Original work (MIT), same diorama language as the pond and water-cycle pages:
// painted canvas textures, gradient sky, soft lighting, wooden base, mobile-first.
// Experiments: move the sun (shadow direction + length), move a torch at night
// (shadow size + position on a screen), swap the object material (opaque / translucent /
// transparent — how much light passes through decides how dark the shadow is).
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
scene.fog = new THREE.Fog(0xcfe6f2, 26, 55);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);

function fitCamera() {
  const aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  camera.fov = aspect < 0.8 ? 62 : 42;
  camera.updateProjectionMatrix();
  const v = camera.fov * Math.PI / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return Math.max(13.5, Math.min(30, 7.8 / Math.tan(Math.min(v, h) / 2)));
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// --- sky: gradient dome whose colours follow the time of day / night ---
const skyU = {
  top: { value: new THREE.Color(0x6fa8dd) },
  mid: { value: new THREE.Color(0xbcd9ee) },
  bot: { value: new THREE.Color(0xf6e7c8) },
};
{
  const skyGeo = new THREE.SphereGeometry(90, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = normalize(vP).y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}

// stars (night only): simple points on the dome
const starMat = new THREE.PointsMaterial({ color: 0xfff8e0, size: 0.7, transparent: true, opacity: 0, fog: false, depthWrite: false });
{
  const n = 220, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.3, r = 80;
    pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
    pos[i * 3 + 1] = Math.sin(e) * r;
    pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, starMat));
}

// sun glow sprite (rides the sun arc) and moon sprite (night)
const glowTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(0.25, 'rgba(255,244,200,0.55)'); r.addColorStop(1, 'rgba(255,244,200,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
});
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
sunSprite.scale.setScalar(20); scene.add(sunSprite);
const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({
  map: canvasTex(64, 64, (g) => { g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); }),
  transparent: true, depthWrite: false, fog: false }));
sunCore.scale.setScalar(7); scene.add(sunCore);

const moonTex = canvasTex(128, 128, (g) => {
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = '#f4f0e2'; g.beginPath(); g.arc(64, 64, 34, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(84, 54, 32, 0, 7); g.fill();
});
const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, opacity: 0, depthWrite: false, fog: false }));
moonSprite.scale.setScalar(6); moonSprite.position.set(-12, 14, 30); scene.add(moonSprite);

// drifting clouds (day only)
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

// --- lights: one warm sun (day) + one torch spotlight (night); only one casts at a time ---
const sun = new THREE.DirectionalLight(0xfff2dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
sun.shadow.bias = -0.0005;
scene.add(sun);

const hemi = new THREE.HemisphereLight(0xbfdcff, 0x44582f, 1.0);
scene.add(hemi);

const spot = new THREE.SpotLight(0xffe9b8, 0, 30, 0.62, 0.45, 1.2);
spot.castShadow = false;                 // turned on only while night is fully active
spot.shadow.mapSize.set(1024, 1024);
spot.shadow.bias = -0.0004;
scene.add(spot, spot.target);

const world = new THREE.Group();
scene.add(world);

const mat = (c, r = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
function mesh(geo, m, x, y, z, parent = world) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}

// --- diorama base: wood + painted grass top (same recipe as the pond) ---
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
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.6, 1.2, 48),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 }));
  base.position.y = -0.6; base.receiveShadow = true; world.add(base);
}
const grassTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5c9e46'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const shades = ['#549141', '#67ab4f', '#4e8a3c', '#71b356', '#5a9844'];
    g.fillStyle = shades[Math.random() * shades.length | 0];
    g.globalAlpha = 0.25 + Math.random() * 0.4;
    g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 1 + Math.random() * 3);
  }
  g.globalAlpha = 1;
});
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(4, 4);
const grassTop = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.25, 48),
  new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
grassTop.position.y = 0.12; grassTop.receiveShadow = true; world.add(grassTop);

// a sandy garden path curving from the front edge towards the centre
{
  const pathTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#cbb27e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      g.fillStyle = ['#bfa66e', '#d6c08e', '#b39b60'][Math.random() * 3 | 0];
      g.globalAlpha = 0.3 + Math.random() * 0.4;
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 0, 7); g.fill();
    }
  });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 6.2, 1, 8),
    new THREE.MeshStandardMaterial({ map: pathTex, roughness: 1 }));
  const pp = path.geometry.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const y = pp.getY(i);
    pp.setX(i, pp.getX(i) * (1 - (y + 3.1) * 0.09) + Math.sin(y * 0.9) * 0.5);
  }
  path.geometry.computeVertexNormals();
  path.rotation.x = -Math.PI / 2; path.rotation.z = 2.55;
  path.position.set(2.9, 0.26, 3.3); path.receiveShadow = true;
  world.add(path);
}

// --- cottage (painted bricks + tiled roof), a leafy tree, bushes, flowers ---
const cottage = new THREE.Group(); cottage.position.set(-3.7, 0.24, -2.6); cottage.rotation.y = 0.7; world.add(cottage);
{
  const brickTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d9b08c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(150,100,70,0.5)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 0, r = 0; y < h; y += 16, r++)
      for (let x = (r % 2) * 16; x <= w; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); }
  });
  mesh(new THREE.BoxGeometry(1.9, 1.4, 1.6), new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 }), 0, 0.7, 0, cottage);
  const roofTex = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#a5503c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,50,40,0.6)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 0, r = 0; y < h; y += 12, r++)
      for (let x = (r % 2) * 10; x <= w; x += 20) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 12); g.stroke(); }
  });
  const roof = mesh(new THREE.ConeGeometry(1.65, 1.0, 4), new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85 }), 0, 1.9, 0, cottage);
  roof.rotation.y = Math.PI / 4;
  mesh(new THREE.BoxGeometry(0.34, 0.6, 0.06), mat(0x6b4a2e, 0.9), 0.3, 0.3, 0.81, cottage);            // door
  const winMat = mat(0xfff0b8, 0.3, { emissive: 0xffe9a0, emissiveIntensity: 0.25 });
  mesh(new THREE.BoxGeometry(0.4, 0.4, 0.06), winMat, -0.45, 0.85, 0.81, cottage);                     // window
  mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.5, 6), mat(0x9a8a80, 0.95), -0.55, 2.15, -0.3, cottage); // chimney
}

const bigTree = new THREE.Group(); bigTree.position.set(3.9, 0.24, -2.9); world.add(bigTree);
{
  const barkTex = canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#7a5a38'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(60,42,24,${0.15 + Math.random() * 0.25})`; g.lineWidth = 1 + Math.random() * 2;
      g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.lineTo(x + (Math.random() - 0.5) * 10, h); g.stroke();
    }
  });
  mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.7, 8), new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95 }), 0, 0.85, 0, bigTree);
  const leafMat = mat(0x4e8a3c, 0.9);
  mesh(new THREE.SphereGeometry(0.95, 12, 10), leafMat, 0, 2.15, 0, bigTree).scale.set(1.15, 0.95, 1.1);
  mesh(new THREE.SphereGeometry(0.7, 10, 8), mat(0x5c9e46, 0.9), 0.6, 1.8, 0.35, bigTree);
  mesh(new THREE.SphereGeometry(0.6, 10, 8), mat(0x447a34, 0.9), -0.55, 1.9, -0.3, bigTree);
}
function bush(x, z, s) {
  const b = mesh(new THREE.SphereGeometry(0.4, 10, 8), mat(0x549141, 0.95), x, 0.24 + 0.24 * s, z);
  b.scale.set(s, s * 0.75, s);
  return b;
}
bush(-1.8, -3.4, 1.1); bush(1.6, -3.6, 0.9); bush(4.6, 0.8, 1.0); bush(-4.6, 1.4, 0.85);
{
  const flowerMat = [mat(0xf2a7c3, 0.6), mat(0xf7d154, 0.6), mat(0xffffff, 0.6)];
  [[-2.6, 2.6], [2.2, 1.6], [-3.4, 0.2], [1.2, 3.4], [-0.9, 2.2], [3.4, 2.2]].forEach(([x, z], i) => {
    const f = new THREE.Group(); f.position.set(x, 0.24, z); world.add(f);
    mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.3, 5), mat(0x3e7d34), 0, 0.15, 0, f);
    const head = mesh(new THREE.SphereGeometry(0.07, 8, 6), flowerMat[i % 3], 0, 0.32, 0, f);
    head.scale.set(1.3, 0.6, 1.3);
  });
}

// --- the experiment object: a little paper-tree cutout on a craft-stick stand ---
// Swappable material teaches opaque / translucent / transparent. Its shadow is a
// controlled fake (real shadow maps can't do faint translucent shadows), so it never
// casts into the shadow map itself.
const CUT_H = 1.7;                       // cutout height in world units
const objG = new THREE.Group(); objG.position.set(0, 0.25, 0); world.add(objG);

function treeSilhouette(g, w, h, fill, stroke) {
  g.clearRect(0, 0, w, h);
  g.fillStyle = fill; g.strokeStyle = stroke || fill; g.lineWidth = 4;
  // canopy: three stacked blobs
  g.beginPath(); g.ellipse(w / 2, h * 0.30, w * 0.34, h * 0.22, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(w * 0.36, h * 0.44, w * 0.22, h * 0.15, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(w * 0.64, h * 0.44, w * 0.22, h * 0.15, 0, 0, 7); g.fill();
  // trunk
  g.fillRect(w * 0.455, h * 0.52, w * 0.09, h * 0.38);
}
const cutoutTex = canvasTex(128, 128, (g, w, h) => treeSilhouette(g, w, h, '#4e8a3c'));
const cutoutFront = new THREE.MeshStandardMaterial({ map: cutoutTex, transparent: true, alphaTest: 0.4, roughness: 0.85, side: THREE.DoubleSide });
const cutoutPaper = new THREE.MeshStandardMaterial({ map: cutoutTex, transparent: true, opacity: 0.55, roughness: 0.9, side: THREE.DoubleSide, depthWrite: false });
const cutoutClear = new THREE.MeshStandardMaterial({ map: cutoutTex, transparent: true, opacity: 0.16, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false });
const cutout = new THREE.Mesh(new THREE.PlaneGeometry(1.35, CUT_H), cutoutFront);
cutout.position.y = CUT_H / 2 + 0.1; objG.add(cutout);
// craft-stick stand
const stickMat = mat(0xc9a86a, 0.9);
mesh(new THREE.BoxGeometry(0.5, 0.07, 0.16), stickMat, 0, 0.035, 0, objG);
mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), stickMat, 0, 0.2, -0.05, objG);

// soft fake shadow for the cutout, one quad for the ground (day) and one for the screen (night)
const shadowTexDay = canvasTex(128, 128, (g, w, h) => {
  g.filter = 'blur(3px)';
  treeSilhouette(g, w, h, 'rgba(20,26,18,1)');
});
const shadowTexNight = canvasTex(128, 128, (g, w, h) => {
  g.filter = 'blur(2px)';
  treeSilhouette(g, w, h, 'rgba(10,10,14,1)');
});
const groundShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: shadowTexDay, transparent: true, opacity: 0.55, depthWrite: false }));
groundShadow.rotation.x = -Math.PI / 2; groundShadow.position.y = 0.27;
groundShadow.renderOrder = 2; world.add(groundShadow);

// --- the white screen (night experiment) ---
const SCREEN_Z = 2.6;
const screenG = new THREE.Group(); screenG.position.set(0, 0.25, SCREEN_Z); screenG.visible = false; world.add(screenG);
{
  const cardTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(210,200,180,0.25)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  const panel = mesh(new THREE.PlaneGeometry(3.2, 4.2), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.95, side: THREE.DoubleSide }), 0, 2.1, 0, screenG);
  panel.castShadow = false;
  mesh(new THREE.BoxGeometry(3.35, 0.1, 0.1), stickMat, 0, 4.25, 0, screenG);   // top bar
  mesh(new THREE.BoxGeometry(0.09, 0.9, 0.09), stickMat, -1.5, 0.25, 0, screenG); // legs
  mesh(new THREE.BoxGeometry(0.09, 0.9, 0.09), stickMat, 1.5, 0.25, 0, screenG);
  mesh(new THREE.BoxGeometry(3.2, 0.12, 0.35), stickMat, 0, 0.06, 0, screenG);     // base rail
}
const screenShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.35, CUT_H),
  new THREE.MeshBasicMaterial({ map: shadowTexNight, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
screenShadow.renderOrder = 2; screenShadow.visible = false;
screenG.add(screenShadow);

// --- the torch (night experiment): body, lens glow and a visible light cone ---
const torchG = new THREE.Group(); torchG.visible = false; world.add(torchG);
{
  const body = mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.42, 10), mat(0xd8b23c, 0.35, { metalness: 0.5 }), 0, 0, 0, torchG);
  body.rotation.x = Math.PI / 2;
  const head = mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.16, 10), mat(0xb08c28, 0.3, { metalness: 0.6 }), 0, 0, 0.26, torchG);
  head.rotation.x = Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.115, 12), new THREE.MeshBasicMaterial({ color: 0xfff6cc }), 0, 0, 0.345, torchG);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0.9, depthWrite: false }));
  glow.scale.setScalar(1.5); glow.position.z = 0.4; torchG.add(glow);
  // light cone: additive, fades along its length
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uA: { value: 0.16 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float uA; void main(){ gl_FragColor = vec4(1.0, 0.95, 0.75, uA * vUv.y); }',
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.05, 3.4, 24, 1, true), coneMat);
  cone.rotation.x = -Math.PI / 2; cone.position.z = 0.35 + 1.7;
  torchG.add(cone);
  torchG.userData.cone = cone;
}

// --- experiment state ---
const state = {
  mode: 'day',          // 'day' | 'night'
  nightT: 0,            // 0 = full day, 1 = full night (animated)
  tod: 0.30,            // time of day 0..1 (morning .. evening)
  torchAngle: 0.5,      // 0..1 left .. right
  torchDist: 0.45,      // 0 = near .. 1 = far
  material: 'opaque',   // 'opaque' | 'translucent' | 'transparent'
  animSun: false,
};
const SHADOW_OPACITY = { opaque: 1, translucent: 0.38, transparent: 0 };

const lerp = (a, b, k) => a + (b - a) * k;
const cMorning = { top: new THREE.Color(0x6f9fd8), mid: new THREE.Color(0xc3dcea), bot: new THREE.Color(0xffd9a0) };
const cNoon    = { top: new THREE.Color(0x4a9be0), mid: new THREE.Color(0xa8d4f0), bot: new THREE.Color(0xf2ecdc) };
const cEvening = { top: new THREE.Color(0x5a6fb8), mid: new THREE.Color(0xd89a78), bot: new THREE.Color(0xff9a60) };
const cNight   = { top: new THREE.Color(0x101a33), mid: new THREE.Color(0x1d2c4d), bot: new THREE.Color(0x2c3a5a) };
const sunDir = new THREE.Vector3();

function sunPosition(t) {
  // t: 0 = morning (sun low in the east), 0.5 = noon (high), 1 = evening (low in the west)
  const elev = lerp(0.26, 1.15, Math.sin(t * Math.PI));         // ~15deg .. ~66deg
  const azim = lerp(1.25, -1.25, t);                            // east .. west around +z
  return sunDir.set(Math.sin(azim) * Math.cos(elev), Math.sin(elev), Math.cos(azim) * Math.cos(elev) * 0.55);
}

function torchXZ() {
  const x = lerp(-1.5, 1.5, state.torchAngle);
  const z = -lerp(1.5, 4.6, state.torchDist);
  return { x, z };
}

function updateDayLook() {
  const p = sunPosition(state.tod);
  sun.position.copy(p).multiplyScalar(12);
  sunSprite.position.copy(p).multiplyScalar(60);
  sunCore.position.copy(p).multiplyScalar(58);
  const lowSun = 1 - Math.sin(state.tod * Math.PI);             // 1 at morning/evening, 0 at noon
  sunSprite.material.color.setRGB(1, lerp(1, 0.82, lowSun), lerp(1, 0.55, lowSun));
  // sky: blend morning -> noon -> evening by time of day
  const k = state.tod;
  const mixTo = (key) => {
    const c = k < 0.5
      ? cMorning[key].clone().lerp(cNoon[key], k * 2)
      : cNoon[key].clone().lerp(cEvening[key], (k - 0.5) * 2);
    return c.lerp(cNight[key], state.nightT);
  };
  skyU.top.value.copy(mixTo('top')); skyU.mid.value.copy(mixTo('mid')); skyU.bot.value.copy(mixTo('bot'));
  // ground shadow: stretch the silhouette away from the sun; longer when the sun is low
  const elev = Math.asin(p.y);
  const len = Math.min(CUT_H / Math.tan(Math.max(elev, 0.22)), 4.6);
  const ang = Math.atan2(-p.x, -p.z);                            // direction shadow falls
  groundShadow.scale.set(1.5, len, 1);
  groundShadow.rotation.z = ang + Math.PI;                       // plane is rotated x=-90deg already
  groundShadow.position.set(
    objG.position.x + Math.sin(ang) * len * 0.5,
    0.27,
    objG.position.z + Math.cos(ang) * len * 0.5);
  const base = 0.62 * (1 - lowSun * 0.35);                       // softer when the sun is weak
  groundShadow.material.opacity = base * SHADOW_OPACITY[state.material] * (1 - state.nightT);
}

function updateNightLook() {
  const { x, z } = torchXZ();
  torchG.position.set(x, 0.62, z);
  torchG.lookAt(objG.position.x, CUT_H * 0.55, objG.position.z);
  spot.position.set(x, 0.62, z);
  spot.target.position.set(objG.position.x, CUT_H * 0.5, objG.position.z);
  // shadow cast on the screen behind the object: similar triangles, screen is parallel to the cutout
  const dObj = objG.position.z - z;                              // torch -> object distance (along z)
  const dScr = SCREEN_Z - z;                                     // torch -> screen distance
  const mag = Math.min(dScr / dObj, 2.35);                       // clamp so the shadow stays on the card
  screenShadow.scale.setScalar(mag);
  const sx = Math.max(-1.45, Math.min(1.45, x + (objG.position.x - x) * mag));   // shadow centre on the screen
  const quadH = CUT_H * mag;
  const sy = Math.max(0.15 + quadH / 2, Math.min(4.05 - quadH / 2, 0.62 + (CUT_H * 0.55 - 0.62) * mag));
  screenShadow.position.set(sx, sy, -0.06);                      // torch-facing side of the card
  screenShadow.material.opacity = 0.9 * SHADOW_OPACITY[state.material] * state.nightT;
  // widen/narrow the visible cone to match the throw
  const cone = torchG.userData.cone;
  const len = Math.min(dObj + 1.2, 3.4);
  cone.scale.set(1, 1, len / 3.4);
  cone.position.z = 0.35 + len / 2;
}

function updateModeLook() {
  const n = state.nightT;
  sun.intensity = 2.6 * (1 - n);
  sun.castShadow = n < 0.5;
  spot.intensity = 260 * n;                                      // physical units falloff
  spot.castShadow = n >= 0.5;
  hemi.intensity = lerp(1.0, 0.22, n);
  hemi.color.set(0xbfdcff).lerp(new THREE.Color(0x223355), n);
  hemi.groundColor.set(0x44582f).lerp(new THREE.Color(0x101822), n);
  scene.fog.color.set(0xcfe6f2).lerp(new THREE.Color(0x131c30), n);
  sunSprite.material.opacity = 1 - n; sunCore.material.opacity = 1 - n;
  moonSprite.material.opacity = n;
  starMat.opacity = 0.9 * n;
  for (const c of clouds) c.material.opacity = 0.85 * (1 - n);
  torchG.visible = n > 0.03;
  screenG.visible = n > 0.03;
  screenG.position.y = 0.25 - (1 - n) * 3.9;                     // screen rises as night falls
  groundShadow.visible = n < 0.97;
  screenShadow.visible = n > 0.03;
  updateDayLook();
  updateNightLook();
}

function setMaterial(m) {
  state.material = m;
  cutout.material = m === 'opaque' ? cutoutFront : m === 'translucent' ? cutoutPaper : cutoutClear;
  updateModeLook();
}

// --- camera: full orbit controls, framed like the other dioramas ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 3.5; controls.maxDistance = 45;
controls.maxPolarAngle = 1.45;
controls.autoRotate = true; controls.autoRotateSpeed = 0.55;
controls.addEventListener('start', () => { controls.autoRotate = false; });
{
  const yaw0 = Math.PI + 0.35, pitch0 = 0.42, r0 = fitCamera();   // from the torch side, so the night screen faces us
  camera.position.set(Math.sin(yaw0) * r0 * Math.cos(pitch0), 3.2 + Math.sin(pitch0) * r0 * 0.55, Math.cos(yaw0) * r0 * Math.cos(pitch0));
  controls.update();
}
let px = 0, py = 0, dragging = false, moved = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { dragging = true; px = e.clientX; py = e.clientY; moved = 0; });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py); px = e.clientX; py = e.clientY;
});
addEventListener('pointerup', (e) => { dragging = false; if (moved < 8) pick(e); });

// --- picking + facts (MOE P3: light sources, how shadows form, shadow size and shape) ---
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), labelEl = document.getElementById('label');

const FACTS = {
  sun: {
    name: 'The Sun', sub: 'A natural light source',
    stages: [
      { icon: '☀️', name: 'Gives light', note: 'The Sun is a natural light source. It gives out its own light and heat.' },
      { icon: '🌅', name: 'Morning', note: 'In the morning the Sun is low in the sky, so shadows are long and point away from the Sun.' },
      { icon: '🕛', name: 'Noon', note: 'At noon the Sun is high overhead, so shadows are at their shortest.' },
      { icon: '🌇', name: 'Evening', note: 'In the evening the Sun is low again, so shadows grow long once more, in the opposite direction.' } ],
    fact: '💡 The Sun only looks like it moves across the sky. It is really the Earth spinning that makes the Sun seem to change position!' },
  moon: {
    name: 'The Moon', sub: 'NOT a light source!',
    stages: [
      { icon: '🌙', name: 'Reflected light', note: 'The Moon does not give out its own light. It shines because it reflects light from the Sun.' },
      { icon: '🔍', name: 'True or false?', note: 'True or false: the Moon is a light source. False! A light source gives out its own light.' } ],
    fact: '💡 A mirror is not a light source either. Like the Moon, it only reflects light.' },
  torch: {
    name: 'The torch', sub: 'A man-made light source',
    stages: [
      { icon: '🔦', name: 'Man-made', note: 'A torch is a man-made light source. Its bulb gives out light when the circuit is complete.' },
      { icon: '👆', name: 'Move it nearer', note: 'Slide the torch nearer to the object: the shadow on the screen grows BIGGER.' },
      { icon: '✋', name: 'Move it further', note: 'Slide the torch further away: the shadow becomes SMALLER.' },
      { icon: '↔️', name: 'Move it sideways', note: 'Move the torch to the side and the shadow shifts to the opposite side.' } ],
    fact: '💡 The size of a shadow depends on how near the light source is to the object.' },
  tree: {
    name: 'The object', sub: 'Opaque, translucent or transparent?',
    stages: [
      { icon: '🌳', name: 'Opaque', note: 'Cardboard is opaque: no light passes through, so it makes a dark, clear shadow.' },
      { icon: '📄', name: 'Translucent', note: 'Tracing paper is translucent: some light passes through, so the shadow is faint.' },
      { icon: '🔍', name: 'Transparent', note: 'Clear plastic is transparent: nearly all the light passes through, so there is almost no shadow.' } ],
    fact: '💡 A shadow forms when an opaque object blocks light. The shadow has a similar shape to the object. Use the Object buttons to swap materials!' },
  screen: {
    name: 'The screen', sub: 'Where the shadow appears',
    stages: [
      { icon: '📋', name: 'Catches light', note: 'The screen catches the light that passes the object. Where light is blocked, we see a shadow.' },
      { icon: '📐', name: 'Shape', note: 'The shadow on the screen has a similar shape to the object, but its size depends on the torch position.' } ],
    fact: '💡 In a real science room you can do this experiment with a torch, an object and a white screen.' },
};

const pickables = new Map([[sunSprite, 'sun'], [sunCore, 'sun'], [moonSprite, 'moon'], [torchG, 'torch'], [objG, 'tree'], [screenG, 'screen']]);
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

const sheet = document.getElementById('sheet');
function openSheet(id) {
  current = FACTS[id]; current.id = id; stageIdx = 0;
  document.getElementById('cname').textContent = current.name;
  document.getElementById('csub').textContent = current.sub;
  renderStages(); sheet.classList.add('open');
}
function renderStages() {
  const box = document.getElementById('stages'); box.innerHTML = '';
  current.stages.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'stage' + (i === stageIdx ? ' active' : '');
    el.innerHTML = `<div class="num">Fact ${i + 1}</div><div class="icon">${s.icon}</div><div class="name">${s.name}</div>`;
    el.onclick = () => { stageIdx = i; stopPlay(); renderStages(); };
    box.appendChild(el);
  });
  document.getElementById('fact').textContent = current.stages[stageIdx].note + '  ' + current.fact;
}
function closeSheet() { sheet.classList.remove('open'); stopPlay(); }
function stopPlay() { playing = false; clearInterval(playTimer); document.getElementById('play').textContent = '▶ Try it'; }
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
  }, 2400);
};

// --- control bar wiring ---
const $ = (id) => document.getElementById(id);
const todSlider = $('todSlider'), angleSlider = $('angleSlider'), distSlider = $('distSlider');
const todLabel = $('tod');
function todText() {
  const t = state.tod;
  if (t < 0.22) return 'Morning — long shadow pointing west';
  if (t < 0.45) return 'Late morning — shadow getting shorter';
  if (t < 0.6) return 'Noon — shortest shadow of the day';
  if (t < 0.82) return 'Afternoon — shadow getting longer';
  return 'Evening — long shadow pointing east';
}
todSlider.oninput = () => { state.tod = todSlider.value / 100; state.animSun = false; $('animBtn').textContent = '▶ Move the sun'; todLabel.textContent = todText(); updateDayLook(); };
angleSlider.oninput = () => { state.torchAngle = angleSlider.value / 100; updateNightLook(); };
distSlider.oninput = () => { state.torchDist = distSlider.value / 100; updateNightLook(); };
function setMode(mode) {
  state.mode = mode;
  $('mDay').classList.toggle('on', mode === 'day');
  $('mNight').classList.toggle('on', mode === 'night');
  $('dayRow').style.display = mode === 'day' ? '' : 'none';
  $('nightRow').style.display = mode === 'night' ? '' : 'none';
  $('animBtn').textContent = mode === 'day' ? '▶ Move the sun' : '▶ Sweep the torch';
}
$('mDay').onclick = () => setMode('day');
$('mNight').onclick = () => setMode('night');
document.querySelectorAll('#matSeg button').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('#matSeg button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    setMaterial(b.dataset.m);
  };
});
$('animBtn').onclick = () => {
  state.animSun = !state.animSun;
  $('animBtn').textContent = state.animSun
    ? '⏸ Stop'
    : (state.mode === 'day' ? '▶ Move the sun' : '▶ Sweep the torch');
};

// --- animation ---
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  // getElapsedTime() internally calls getDelta(), so calling getDelta() right
  // after it returns ~0 and the day/night ease (and sun sweep) never advances.
  // Take the delta first, then read the accumulated elapsed time.
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  // ease day/night towards the chosen mode
  const target = state.mode === 'night' ? 1 : 0;
  if (Math.abs(state.nightT - target) > 0.001) {
    state.nightT += Math.sign(target - state.nightT) * dt * 1.4;
    state.nightT = Math.max(0, Math.min(1, state.nightT));
    updateModeLook();
  }
  // auto-play: sweep the sun across the sky, or the torch side to side
  if (state.animSun) {
    if (state.mode === 'day') {
      state.tod = (state.tod + dt * 0.09) % 1;
      todSlider.value = state.tod * 100;
      todLabel.textContent = todText();
      updateDayLook();
    } else {
      state.torchAngle = 0.5 + Math.sin(t * 0.9) * 0.48;
      angleSlider.value = state.torchAngle * 100;
      updateNightLook();
    }
  }
  controls.update();
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    c.position.x += 0.004 * (i % 2 ? 1 : -1);
    if (c.position.x > 45) c.position.x = -45;
    if (c.position.x < -45) c.position.x = 45;
  }
  renderer.render(scene, camera);
}
updateModeLook();
// deep links for teachers (and testing): ?mode=night&tod=0.85&angle=0.7&dist=0.2&mat=translucent
{
  const q = new URLSearchParams(location.search);
  if (q.get('mode') === 'night') { setMode('night'); state.nightT = 1; }
  if (q.has('tod')) { state.tod = Math.max(0, Math.min(1, parseFloat(q.get('tod')) || 0)); todSlider.value = state.tod * 100; todLabel.textContent = todText(); }
  if (q.has('angle')) { state.torchAngle = Math.max(0, Math.min(1, parseFloat(q.get('angle')) || 0)); angleSlider.value = state.torchAngle * 100; }
  if (q.has('dist')) { state.torchDist = Math.max(0, Math.min(1, parseFloat(q.get('dist')) || 0)); distSlider.value = state.torchDist * 100; }
  if (q.has('mat')) { const m = q.get('mat'); if (SHADOW_OPACITY[m] != null) setMaterial(m); }
  // hold the camera still only for deep-linked views, not every page load
  if ([...q.keys()].length > 0) controls.autoRotate = false;
  updateModeLook();
}
tick();
window.__demo = { openSheet, controls, camera, state, setMode };

addEventListener('resize', () => {
  fitCamera();
  renderer.setSize(innerWidth, innerHeight);
});
