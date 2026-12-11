// The Water Cycle - an interactive three.js diorama for MOE P5 science.
// Original work (MIT). Stages: evaporation, condensation, precipitation, collection.
// Realism pass: gradient sky + drifting clouds, fresnel sea with sun glint, textured
// land/mountain/stream, flowing stream (collection stage reads clearly now), birds.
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
scene.fog = new THREE.Fog(0xd4e8f4, 30, 70);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
function fitCamera() {
  const aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  camera.fov = aspect < 0.8 ? 62 : 42;
  camera.updateProjectionMatrix();
  const v = camera.fov * Math.PI / 180;
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  return Math.max(16, Math.min(38, 9.5 / Math.tan(Math.min(v, h) / 2)));
}

// --- canvas texture helper (all textures painted in-page, no downloads) ---
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// --- sky: gradient dome + sun glow + drifting far clouds ---
{
  const skyGeo = new THREE.SphereGeometry(90, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x5da9e6) },
      mid: { value: new THREE.Color(0xa9d6f2) },
      bot: { value: new THREE.Color(0xf4efe2) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h = normalize(vP).y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, h)) : mix(bot, mid, smoothstep(-0.08, 0.12, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}
const sunDir = new THREE.Vector3(8, 11, 6).normalize();
{
  const glowTex = canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(0.25, 'rgba(255,244,200,0.5)'); r.addColorStop(1, 'rgba(255,244,200,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
  glow.position.copy(sunDir).multiplyScalar(72); glow.scale.setScalar(26);
  scene.add(glow);
}
const farCloudTex = canvasTex(256, 128, (g) => {
  g.clearRect(0, 0, 256, 128);
  const blob = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  blob(80, 80, 46, 0.9); blob(130, 66, 56, 0.95); blob(180, 82, 42, 0.85); blob(105, 90, 50, 0.7); blob(155, 92, 46, 0.7);
});
const farClouds = [];
for (let i = 0; i < 3; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: farCloudTex, transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
  const a = i * 2.1 + 0.8;
  sp.position.set(Math.cos(a) * 44, 20 + (i % 2) * 6, Math.sin(a) * 44);
  sp.scale.set(24 + (i % 2) * 8, 10 + (i % 2) * 3, 1);
  farClouds.push(sp); scene.add(sp);
}

const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.5);
sunLight.position.set(8, 11, 6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -10; sunLight.shadow.camera.right = 10;
sunLight.shadow.camera.top = 10; sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight, new THREE.HemisphereLight(0xbfdcff, 0x44583a, 1.0));

const world = new THREE.Group();
scene.add(world);
const mat = (c, r = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
function mesh(geo, m, x, y, z, parent = world) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}

// diorama base: wood grain
{
  const woodTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#7a6248'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = `rgba(${50 + Math.random() * 25 | 0},${34 + Math.random() * 16 | 0},22,${0.12 + Math.random() * 0.2})`;
      g.lineWidth = 1 + Math.random() * 2.5;
      g.beginPath();
      const y = Math.random() * h;
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 2.5);
      g.stroke();
    }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(3, 1);
  const base = mesh(new THREE.CylinderGeometry(8, 8.7, 1.2, 48),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 }), 0, -0.6, 0);
  base.castShadow = false;
}

// sea (left half): animated water with fresnel + sun glint
const seaUniforms = { uTime: { value: 0 }, uSunDir: { value: sunDir } };
const seaMat = new THREE.MeshStandardMaterial({ color: 0x2a74ab, transparent: true, opacity: 0.92, roughness: 0.14, metalness: 0.05 });
seaMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = seaUniforms.uTime;
  sh.uniforms.uSunDir = seaUniforms.uSunDir;
  sh.vertexShader = 'uniform float uTime;\nvarying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    `#include <begin_vertex>
     transformed.z += 0.06 * sin(position.x * 2.0 + uTime * 1.8) + 0.04 * sin(position.y * 3.1 - uTime * 1.2);
     vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
  sh.fragmentShader = 'uniform float uTime;\nuniform vec3 uSunDir;\nvarying vec3 vWp;\n' + sh.fragmentShader
    .replace('#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
       float r1 = sin(vWp.x * 4.0 + uTime * 1.8) * cos(vWp.z * 3.4 - uTime * 1.3);
       float r2 = sin(vWp.x * 2.2 - vWp.z * 5.0 + uTime * 1.5);
       normal = normalize(normal + vec3(r1 * 0.1, 0.0, r2 * 0.1));`)
    .replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       vec3 V = normalize(vViewPosition);
       float fres = pow(1.0 - abs(dot(V, normal)), 2.5);
       totalEmissiveRadiance += vec3(0.6, 0.76, 0.9) * fres * 0.32;
       vec3 R = reflect(-V, normal);
       float glint = pow(max(dot(R, normalize(uSunDir)), 0.0), 80.0);
       totalEmissiveRadiance += vec3(1.0, 0.97, 0.85) * glint * 1.4;
       float sp = sin(vWp.x * 9.0 + uTime * 2.2) * sin(vWp.z * 8.0 - uTime * 1.9);
       totalEmissiveRadiance += vec3(0.4, 0.55, 0.6) * 0.07 * smoothstep(0.8, 1.0, sp);`);
};
const sea = mesh(new THREE.CircleGeometry(4.6, 48), seaMat, -2.6, 0.14, 0);
sea.rotation.x = -Math.PI / 2; sea.scale.set(1.15, 1, 1);
// sandy shoreline ring under the sea edge
{
  const sandTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d9c489'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = ['#cbb877', '#e3d09a', '#c2af6e'][Math.random() * 3 | 0];
      g.globalAlpha = 0.3 + Math.random() * 0.4;
      g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
  });
  const shore = mesh(new THREE.RingGeometry(4.45, 5.15, 48), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }), -2.6, 0.09, 0);
  shore.rotation.x = -Math.PI / 2; shore.scale.set(1.15, 1, 1);
  shore.castShadow = false;
}

// land (right half) rising to a mountain
const landTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6aa54e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 800; i++) {
    const shades = ['#609a46', '#75b257', '#589040', '#7dba60'];
    g.fillStyle = shades[Math.random() * shades.length | 0];
    g.globalAlpha = 0.25 + Math.random() * 0.4;
    g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 1 + Math.random() * 3);
  }
  g.globalAlpha = 1;
});
landTex.wrapS = landTex.wrapT = THREE.RepeatWrapping; landTex.repeat.set(3, 3);
const land = mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.7, 40), new THREE.MeshStandardMaterial({ map: landTex, roughness: 1 }), 3.4, 0.35, 0);
land.scale.set(1, 1, 0.95);

// mountain: painted rock strata + irregular snowcap
const rockTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a8073'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = `rgba(${88 + Math.random() * 18 | 0},${82 + Math.random() * 14 | 0},${74 + Math.random() * 10 | 0},${0.16 + Math.random() * 0.18})`;
    g.lineWidth = 3 + Math.random() * 6;
    g.beginPath();
    const y = Math.random() * h;
    g.moveTo(0, y);
    for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x * 0.09 + i * 2) * 4);
    g.stroke();
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = 'rgba(150,142,130,0.35)';
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 0, 7); g.fill();
  }
});
rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping; rockTex.repeat.set(3, 2);
const mountain = mesh(new THREE.ConeGeometry(2.3, 3.4, 24, 4), new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1 }), 4.6, 2.2, -0.6);
{ // Follow the slope of the underlying cone so the snow sits flush.
  const capHeight = 1.32;
  const capGeo = new THREE.ConeGeometry(2.3 * capHeight / 3.4 * 1.027, capHeight, 24, 4, true);
  const pos = capGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const depth = capHeight / 2 - pos.getY(i);
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const wave = Math.pow(depth / capHeight, 3) * (0.16 * Math.sin(a * 5) + 0.09 * Math.sin(a * 9 + 1.7));
    if (depth > 0.001) {
      const scale = (depth + wave) / depth;
      pos.setXYZ(i, pos.getX(i) * scale, pos.getY(i) - wave, pos.getZ(i) * scale);
    }
  }
  capGeo.computeVertexNormals();
  mesh(capGeo, mat(0xf5f7f8, 0.55), 4.6, 3.916 - capHeight / 2, -0.6);
}

// pine trees on the land
function pine(x, z, s) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 0.5 * s, 6), mat(0x6b4a2c, 1), 0, 0.25 * s, 0, g);
  mesh(new THREE.ConeGeometry(0.34 * s, 0.62 * s, 8), mat(0x2e6b34, 0.9), 0, 0.62 * s, 0, g);
  mesh(new THREE.ConeGeometry(0.26 * s, 0.5 * s, 8), mat(0x35803c, 0.9), 0, 0.95 * s, 0, g);
  mesh(new THREE.ConeGeometry(0.17 * s, 0.38 * s, 8), mat(0x3f9142, 0.9), 0, 1.22 * s, 0, g);
  g.position.set(x, 0.68, z); g.rotation.y = Math.random() * 6.28;
  world.add(g);
}
pine(2.2, -1.7, 1); pine(3.0, -2.3, 0.8); pine(1.7, -2.6, 0.9); pine(2.7, 2.5, 0.85); pine(3.6, 2.2, 0.7); pine(1.4, 2.9, 0.75);

// stream with flowing stripes (speed + brightness driven by the collection stage)
const streamUniforms = { uTime: { value: 0 }, uFlow: { value: 0.15 } };
const streamMat = new THREE.MeshStandardMaterial({ color: 0x4d9fd1, roughness: 0.2, transparent: true, opacity: 0.95 });
streamMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = streamUniforms.uTime;
  sh.uniforms.uFlow = streamUniforms.uFlow;
  sh.vertexShader = 'varying vec2 vUv;\n' + sh.vertexShader.replace('#include <uv_vertex>',
    '#include <uv_vertex>\n vUv = uv;');
  sh.fragmentShader = 'uniform float uTime;\nuniform float uFlow;\nvarying vec2 vUv;\n' + sh.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
     float run = fract(vUv.x * 6.0 - uTime * (0.25 + uFlow * 1.6));
     float stripe = smoothstep(0.0, 0.12, run) * smoothstep(0.3, 0.18, run);
     totalEmissiveRadiance += vec3(0.75, 0.9, 1.0) * stripe * (0.12 + uFlow * 0.55);
     float edge = smoothstep(0.5, 0.42, abs(vUv.y - 0.5));  // soft banks
     totalEmissiveRadiance += vec3(0.9, 0.97, 1.0) * (1.0 - edge) * 0.18 * uFlow;`);
};
const stream = mesh(new THREE.PlaneGeometry(3.9, 0.66, 24, 1), streamMat, 1.6, 0.72, 1.35);
stream.rotation.x = -Math.PI / 2; stream.rotation.z = 0.42;
stream.castShadow = false;
// lake: gentle shimmer, brightens and swells at collection
const lakeUniforms = { uTime: { value: 0 }, uFlow: { value: 0.15 } };
const lakeMat = new THREE.MeshStandardMaterial({ color: 0x3f8fbf, roughness: 0.15, transparent: true, opacity: 0.95 });
lakeMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = lakeUniforms.uTime;
  sh.uniforms.uFlow = lakeUniforms.uFlow;
  sh.vertexShader = 'varying vec2 vUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vUv = uv;');
  sh.fragmentShader = 'uniform float uTime;\nuniform float uFlow;\nvarying vec2 vUv;\n' + sh.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
     float rip = sin(vUv.x * 28.0 + uTime * 2.0) * sin(vUv.y * 24.0 - uTime * 1.7);
     totalEmissiveRadiance += vec3(0.5, 0.65, 0.75) * 0.1 * smoothstep(0.7, 1.0, rip) * (0.5 + uFlow);
     totalEmissiveRadiance += vec3(0.3, 0.45, 0.55) * uFlow * 0.25;`);
};
const lake = mesh(new THREE.CircleGeometry(0.9, 24), lakeMat, 0.6, 0.73, 1.6);
lake.rotation.x = -Math.PI / 2;
lake.castShadow = false;

// sun (emissive, pickable) with a corona
const sunBall = mesh(new THREE.SphereGeometry(0.85, 20, 16), new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffb300, emissiveIntensity: 0.9, roughness: 0.5 }), -6.4, 5.6, -2.4);
sunBall.castShadow = false;
{
  const corTex = canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    r.addColorStop(0, 'rgba(255,230,140,0.9)'); r.addColorStop(0.5, 'rgba(255,200,90,0.35)'); r.addColorStop(1, 'rgba(255,200,90,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: corTex, transparent: true, depthWrite: false }));
  corona.scale.setScalar(4.2);
  corona.position.copy(sunBall.position);
  world.add(corona);
  sunBall.userData.corona = corona;
}

// cloud: organic cluster with a flat greyish base (pickable), grows during condensation
const cloud = new THREE.Group();
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.95 });
const cloudBaseMat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 1, transparent: true, opacity: 0.95 });
[[0,0,0,1.05],[0.9,0.1,0.2,0.8],[-0.95,0.05,0.1,0.75],[0.3,0.45,-0.2,0.7],[-0.4,0.4,0.25,0.62],[0.75,0.32,-0.25,0.55],[-0.8,0.3,-0.3,0.5]].forEach(([x,y,z,s]) => {
  const b = mesh(new THREE.SphereGeometry(s, 14, 10), cloudMat, x, y, z, cloud); b.castShadow = false;
});
{ // flat underside
  const ub = mesh(new THREE.SphereGeometry(1.05, 14, 10), cloudBaseMat, 0, -0.28, 0, cloud);
  ub.scale.set(1.35, 0.4, 1.1); ub.castShadow = false;
}
cloud.position.set(-1.2, 5.2, 0.4); world.add(cloud);

// vapour wisps rising from the sea (evaporation): stretched, wobbling
const wisps = new THREE.Group();
const wispMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
const wispSeeds = [];
for (let i = 0; i < 16; i++) {
  const wsp = mesh(new THREE.SphereGeometry(0.15 + Math.random() * 0.1, 8, 6), wispMat, 0, 0, 0, wisps);
  wsp.castShadow = false;
  wsp.scale.set(0.7, 1.6, 0.7);
  wispSeeds.push({ o: wsp, x: -4.6 + Math.random() * 4, z: -1.6 + Math.random() * 3.2, ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 0.5 });
}
world.add(wisps);

// rain under the cloud (precipitation): slanted streaks
const rainGroup = new THREE.Group();
const rainMat = new THREE.MeshBasicMaterial({ color: 0x6ab2e2, transparent: true, opacity: 0.75 });
const rainSeeds = [];
for (let i = 0; i < 70; i++) {
  const d = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 4), rainMat, 0, 0, 0, rainGroup);
  d.castShadow = false; d.rotation.z = 0.1;
  rainSeeds.push({ o: d, x: (Math.random() - 0.5) * 2.4, z: (Math.random() - 0.5) * 2.0, ph: Math.random() * 6.28, sp: 2.4 + Math.random() * 1.4 });
}
rainGroup.position.set(4.0, 0, -0.5); // rain falls over the mountain side
world.add(rainGroup);

// two circling birds for life
const birdMat = mat(0x3a3a3a, 0.9, { side: THREE.DoubleSide });
const birds = [];
for (let i = 0; i < 2; i++) {
  const b = new THREE.Group();
  const w1 = mesh(new THREE.PlaneGeometry(0.3, 0.1), birdMat, -0.14, 0, 0, b);
  const w2 = mesh(new THREE.PlaneGeometry(0.3, 0.1), birdMat, 0.14, 0, 0, b);
  w1.rotation.z = 0.35; w2.rotation.z = -0.35;
  b.userData = { w1, w2, ph: i * 2.6 };
  birds.push(b); world.add(b);
}

// --- controls ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 6; controls.maxDistance = 46;
controls.maxPolarAngle = 1.45;
controls.autoRotate = true; controls.autoRotateSpeed = 0.5;
controls.addEventListener('start', () => { controls.autoRotate = false; });
{
  const yaw0 = 0.55, pitch0 = 0.38, r0 = fitCamera();
  camera.position.set(Math.sin(yaw0) * r0 * Math.cos(pitch0), 2.5 + Math.sin(pitch0) * r0 * 0.55, Math.cos(yaw0) * r0 * Math.cos(pitch0));
  controls.update();
}

// --- content: MOE P5 water cycle ---
const CYCLES = {
  cycle: {
    name: 'The Water Cycle', sub: '4 stages, driven by the Sun', group: cloud,
    stages: [
      { icon: '☀️', name: 'Evaporation', note: 'The Sun heats water in the seas and lakes. The water gains heat and evaporates: it changes from a liquid into water vapour, a gas.' },
      { icon: '☁️', name: 'Condensation', note: 'High up, the air is cooler. The water vapour loses heat and condenses into tiny droplets. Millions of droplets together form clouds.' },
      { icon: '🌧️', name: 'Precipitation', note: 'When the droplets grow too heavy, they fall back down as rain (or snow, hail). Rain over land is precipitation.' },
      { icon: '🏞️', name: 'Collection', note: 'Rainwater collects in streams, rivers, lakes and seas, or soaks into the ground. From there the Sun can evaporate it again - the cycle repeats.' } ],
    fact: '💡 The water cycle has no start or end. The Sun provides the heat that keeps it going.' },
  sun: {
    name: 'The Sun', sub: 'The engine of the cycle', group: sunBall,
    stages: [
      { icon: '☀️', name: 'Heat source', note: 'The Sun heats the water in seas, rivers and lakes.' },
      { icon: '💨', name: 'Water becomes vapour', note: 'With enough heat, liquid water evaporates into water vapour and rises.' } ],
    fact: '💡 Evaporation = liquid water gains heat and becomes a gas. It is happening over every sea, lake and puddle right now.' },
  sea: {
    name: 'Sea', sub: 'Where most water lives', group: sea,
    stages: [
      { icon: '🌊', name: 'Store of water', note: 'Most of Earth’s water is in the seas and oceans.' },
      { icon: '☀️', name: 'Evaporates', note: 'The Sun heats the surface and water vapour rises from it.' } ],
    fact: '💡 Only a tiny fraction of Earth’s water is fresh water we can use - that is why we save water in Singapore.' },
  rain: {
    name: 'Rain and streams', sub: 'Precipitation and collection', group: rainGroup,
    stages: [
      { icon: '🌧️', name: 'Rain falls', note: 'Heavy cloud droplets fall as precipitation: rain, snow or hail.' },
      { icon: '🏞️', name: 'Water collects', note: 'The water flows into streams and rivers and back to the sea, ready to evaporate again.' } ],
    fact: '💡 Collection is the stage where rainwater gathers in bodies of water - and the cycle starts over.' }
};
const pickables = new Map([[cloud, 'cycle'], [sunBall, 'sun'], [sea, 'sea'], [rainGroup, 'rain']]);
let current = null, stageIdx = 0, playing = false, playTimer = null;

// --- stage visuals ---
const state = { evap: 0, cloud: 0.25, rain: 0, flow: 0 }; // animated strengths 0..1
const target = { ...state };
function applyStage(id, i) {
  target.evap = 0; target.cloud = 0.25; target.rain = 0; target.flow = 0.15;
  if (id === 'cycle' || id === 'sun' || id === 'sea') {
    const evapOn = (id === 'cycle' && i === 0) || (id === 'sun') || (id === 'sea' && i === 1);
    const cloudOn = (id === 'cycle' && (i === 1 || i === 2));
    const rainOn = (id === 'cycle' && i === 2) || (id === 'rain' && i === 0);
    const flowOn = (id === 'cycle' && i === 3) || (id === 'rain' && i === 1);
    if (evapOn) { target.evap = 1; target.cloud = 0.35; }
    if (cloudOn) { target.evap = 0.7; target.cloud = 1; }
    if (rainOn) { target.cloud = 1; target.rain = 1; }
    if (flowOn) { target.flow = 1; target.rain = 0.35; target.cloud = 0.8; }
  }
}

// --- picking + sheet ---
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
const sheet = document.getElementById('sheet');
function pick(e) {
  ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects([...pickables.keys()], true)[0];
  if (!hit) { closeSheet(); return; }
  let o = hit.object; while (o && !pickables.has(o)) o = o.parent;
  if (o) openSheet(pickables.get(o));
}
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
  applyStage(current.id, stageIdx);
}
function closeSheet() { sheet.classList.remove('open'); stopPlay(); applyStage('none', 99); }
function stopPlay() { playing = false; clearInterval(playTimer); document.getElementById('play').textContent = '▶ Watch the cycle'; }
document.getElementById('close').onclick = closeSheet;
document.getElementById('again').onclick = closeSheet;
document.getElementById('play').onclick = () => {
  if (playing) { stopPlay(); return; }
  if (current?.id !== 'cycle') openSheet('cycle');
  playing = true; document.getElementById('play').textContent = '⏸ Stop';
  stageIdx = 0; renderStages();
  playTimer = setInterval(() => {
    stageIdx++;
    if (stageIdx >= current.stages.length) { stopPlay(); stageIdx = current.stages.length - 1; }
    renderStages();
  }, 2100);
};

let px = 0, py = 0, dragging = false, moved = 0;
renderer.domElement.addEventListener('pointerdown', (e) => { dragging = true; px = e.clientX; py = e.clientY; moved = 0; });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py); px = e.clientX; py = e.clientY;
});
addEventListener('pointerup', (e) => { dragging = false; if (moved < 8) pick(e); });

// --- animation ---
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const t = clock.getElapsedTime();
  seaUniforms.uTime.value = t;
  streamUniforms.uTime.value = t;
  lakeUniforms.uTime.value = t;
  // ease the stage strengths
  for (const k in state) state[k] += (target[k] - state[k]) * 0.03;
  streamUniforms.uFlow.value = state.flow;
  lakeUniforms.uFlow.value = state.flow;
  // evaporation: wisps rise from the sea, wobble and fade
  wispSeeds.forEach((s) => {
    const cyc = (t * s.sp * 0.25 + s.ph) % 1;
    s.o.position.set(s.x + Math.sin(t * 1.5 + s.ph * 7) * 0.2, 0.4 + cyc * 4.2, s.z);
    s.o.material.opacity = 0.55 * state.evap * (1 - cyc);
    s.o.scale.set(0.7 + cyc * 0.5, 1.6 + cyc * 1.1, 0.7 + cyc * 0.5);
  });
  // condensation: cloud grows, drifts from sea to mountain
  const cs = 0.55 + state.cloud * 0.75;
  cloud.scale.setScalar(cs);
  cloud.position.x = -1.2 + state.cloud * 1.6 + Math.sin(t * 0.3) * 0.15;
  cloudMat.opacity = 0.25 + state.cloud * 0.7;
  cloudBaseMat.opacity = 0.2 + state.cloud * 0.75;
  // precipitation: drops fall under the cloud
  rainSeeds.forEach((s) => {
    const cyc = (t * s.sp * 0.45 + s.ph) % 1;
    s.o.position.set(s.x, 4.6 - cyc * 4.0, s.z);
    s.o.material.opacity = 0.8 * state.rain;
  });
  rainGroup.position.x = cloud.position.x + 3.4;
  rainGroup.visible = state.rain > 0.02;
  wisps.visible = state.evap > 0.02;
  // collection: lake swells a little, stream already brightens via uFlow
  lake.scale.setScalar(1 + state.flow * 0.1);
  // sun glows more during evaporation
  sunBall.material.emissiveIntensity = 0.6 + state.evap * 0.8 + Math.sin(t * 2) * 0.05;
  sunBall.userData.corona.scale.setScalar(4.2 + state.evap * 1.6 + Math.sin(t * 2) * 0.15);
  // birds circle the mountain
  for (const b of birds) {
    const u = t * 0.35 + b.userData.ph;
    b.position.set(4.6 + Math.cos(u) * 2.6, 4.4 + Math.sin(t * 0.8 + b.userData.ph) * 0.3, -0.6 + Math.sin(u) * 2.6);
    b.rotation.y = -u;
    const f = Math.sin(t * 10 + b.userData.ph) * 0.45;
    b.userData.w1.rotation.z = 0.35 + f; b.userData.w2.rotation.z = -0.35 - f;
  }
  // far clouds drift
  for (let i = 0; i < farClouds.length; i++) {
    const c = farClouds[i];
    c.position.x += 0.005 * (i % 2 ? 1 : -1);
    if (c.position.x > 50) c.position.x = -50;
    if (c.position.x < -50) c.position.x = 50;
  }
  controls.update();
  renderer.render(scene, camera);
}
applyStage('none', 99); tick();
// test hook: open a stage directly, e.g. water-cycle.html#stage3
if (location.hash.startsWith('#stage')) { openSheet('cycle'); stageIdx = Math.min(3, parseInt(location.hash.slice(6)) || 0); renderStages(); }

addEventListener('resize', () => { fitCamera(); renderer.setSize(innerWidth, innerHeight); });
window.__demo = { openSheet, controls, camera };
