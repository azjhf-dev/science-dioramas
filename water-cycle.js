// The Water Cycle - an interactive three.js diorama for MOE P5 science.
// Original work (MIT). Stages: evaporation, condensation, precipitation, collection.
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";

const container = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe6f5);
scene.fog = new THREE.Fog(0xcfe6f5, 26, 60);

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

const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.2);
sunLight.position.set(8, 12, 6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -10; sunLight.shadow.camera.right = 10;
sunLight.shadow.camera.top = 10; sunLight.shadow.camera.bottom = -10;
scene.add(sunLight, new THREE.HemisphereLight(0xcfe8ff, 0x4a5a3f, 0.85));

const world = new THREE.Group();
scene.add(world);
const mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
function mesh(geo, m, x, y, z, parent = world) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}

// diorama base
const base = mesh(new THREE.CylinderGeometry(8, 8.7, 1.2, 48), mat(0x7a6248, 0.95), 0, -0.6, 0);
base.castShadow = false;
// sea (left half) - animated sine water
const seaUniforms = { uTime: { value: 0 } };
const seaMat = new THREE.MeshStandardMaterial({ color: 0x2e7fbf, transparent: true, opacity: 0.9, roughness: 0.2 });
seaMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = seaUniforms.uTime;
  sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    `#include <begin_vertex>
     transformed.z += 0.06 * sin(position.x * 2.0 + uTime * 1.8) + 0.04 * sin(position.y * 3.1 - uTime * 1.2);`);
};
const sea = mesh(new THREE.CircleGeometry(4.6, 48), seaMat, -2.6, 0.14, 0);
sea.rotation.x = -Math.PI / 2; sea.scale.set(1.15, 1, 1);
// land (right half) rising to a mountain
const land = mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.7, 40), mat(0x6aa54e), 3.4, 0.35, 0);
land.scale.set(1, 1, 0.95);
const mountain = mesh(new THREE.ConeGeometry(2.3, 3.4, 24), mat(0x8a8073, 1), 4.6, 2.2, -0.6);
mesh(new THREE.ConeGeometry(0.85, 1.0, 20), mat(0xf5f7f8, 0.6), 4.6, 3.4, -0.6); // snowcap
// a lake + stream on the land
const stream = mesh(new THREE.PlaneGeometry(3.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x4d9fd1, roughness: 0.3 }), 1.9, 0.72, 0.9);
stream.rotation.x = -Math.PI / 2; stream.rotation.z = 0.35;
const lake = mesh(new THREE.CircleGeometry(0.9, 24), mat(0x3f8fbf, 0.25), 0.6, 0.73, 1.6);
lake.rotation.x = -Math.PI / 2;

// sun (emissive, pickable)
const sunBall = mesh(new THREE.SphereGeometry(0.85, 20, 16), new THREE.MeshStandardMaterial({ color: 0xffd23e, emissive: 0xffb300, emissiveIntensity: 0.9, roughness: 0.5 }), -6.4, 5.6, -2.4);
sunBall.castShadow = false;

// cloud: a cluster of soft blobs (pickable), forms during condensation
const cloud = new THREE.Group();
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.95 });
[[0,0,0,1.05],[0.9,0.1,0.2,0.8],[-0.95,0.05,0.1,0.75],[0.3,0.45,-0.2,0.7],[-0.4,0.4,0.25,0.62]].forEach(([x,y,z,s]) => {
  const b = mesh(new THREE.SphereGeometry(s, 14, 10), cloudMat, x, y, z, cloud); b.castShadow = false;
});
cloud.position.set(-1.2, 5.2, 0.4); world.add(cloud);

// vapour wisps rising from the sea (evaporation)
const wisps = new THREE.Group();
const wispMat = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.5, roughness: 1 });
const wispSeeds = [];
for (let i = 0; i < 14; i++) {
  const wsp = mesh(new THREE.SphereGeometry(0.16 + Math.random() * 0.12, 8, 6), wispMat, 0, 0, 0, wisps);
  wsp.castShadow = false;
  wispSeeds.push({ o: wsp, x: -4.6 + Math.random() * 4, z: -1.6 + Math.random() * 3.2, ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 0.5 });
}
world.add(wisps);

// rain under the cloud (precipitation)
const rainGroup = new THREE.Group();
const rainMat = new THREE.MeshBasicMaterial({ color: 0x5aa9dd, transparent: true, opacity: 0.75 });
const rainSeeds = [];
for (let i = 0; i < 60; i++) {
  const d = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 4), rainMat, 0, 0, 0, rainGroup);
  d.castShadow = false;
  rainSeeds.push({ o: d, x: (Math.random() - 0.5) * 2.4, z: (Math.random() - 0.5) * 2.0, ph: Math.random() * 6.28, sp: 2.4 + Math.random() * 1.4 });
}
rainGroup.position.set(4.0, 0, -0.5); // rain falls over the mountain side
world.add(rainGroup);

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
      { icon: '🌊', name: 'Store of water', note: 'Most of Earth\u2019s water is in the seas and oceans.' },
      { icon: '☀️', name: 'Evaporates', note: 'The Sun heats the surface and water vapour rises from it.' } ],
    fact: '💡 Only a tiny fraction of Earth\u2019s water is fresh water we can use - that is why we save water in Singapore.' },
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
  // ease the stage strengths
  for (const k in state) state[k] += (target[k] - state[k]) * 0.03;
  // evaporation: wisps rise from the sea and fade
  wispSeeds.forEach((s) => {
    const cyc = (t * s.sp * 0.25 + s.ph) % 1;
    s.o.position.set(s.x, 0.4 + cyc * 4.2, s.z);
    s.o.material.opacity = 0.55 * state.evap * (1 - cyc);
    s.o.scale.setScalar(0.6 + cyc * 0.9);
  });
  // condensation: cloud grows, drifts from sea to mountain
  const cs = 0.55 + state.cloud * 0.75;
  cloud.scale.setScalar(cs);
  cloud.position.x = -1.2 + state.cloud * 1.6 + Math.sin(t * 0.3) * 0.15;
  cloudMat.opacity = 0.25 + state.cloud * 0.7;
  // precipitation: drops fall under the cloud
  rainSeeds.forEach((s) => {
    const cyc = (t * s.sp * 0.45 + s.ph) % 1;
    s.o.position.set(s.x + (cloud.position.x - 4.0) * 0, 4.6 - cyc * 4.0, s.z);
    s.o.material.opacity = 0.8 * state.rain;
  });
  rainGroup.position.x = cloud.position.x + 3.4;
  rainGroup.visible = state.rain > 0.02;
  wisps.visible = state.evap > 0.02;
  // collection: stream shimmers
  stream.material.color.setHSL(0.56, 0.55, 0.45 + state.flow * 0.12 + Math.sin(t * 2.5) * 0.02 * state.flow);
  // sun glows more during evaporation
  sunBall.material.emissiveIntensity = 0.6 + state.evap * 0.8 + Math.sin(t * 2) * 0.05;
  controls.update();
  renderer.render(scene, camera);
}
applyStage('none', 99); tick();

addEventListener('resize', () => { fitCamera(); renderer.setSize(innerWidth, innerHeight); });
window.__demo = { openSheet, controls, camera };
