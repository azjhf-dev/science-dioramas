// Pond Life Cycles — an interactive three.js diorama for MOE P3 science.
// Original work (MIT), inspired by offline-rendered diorama techniques described publicly by
// u/evorjh (sine-sum water, instanced leaf cards). No code from that project is used.
import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";

const container = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3f0);
scene.fog = new THREE.Fog(0xbfe3f0, 18, 42);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);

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

// --- lights (one "sun" with soft shadows; a cheap stand-in for the 128-sample averaging) ---
const sun = new THREE.DirectionalLight(0xfff5e0, 2.2);
sun.position.set(6, 10, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -8; sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
scene.add(sun, new THREE.HemisphereLight(0xcfe8ff, 0x3f5a33, 0.9));

const world = new THREE.Group();          // dragged to orbit
scene.add(world);

// --- diorama base (the "physical model" look) ---
const base = new THREE.Mesh(
  new THREE.CylinderGeometry(7, 7.6, 1.2, 48),
  new THREE.MeshStandardMaterial({ color: 0x8a6b4a, roughness: 0.9 }));
base.position.y = -0.6; base.receiveShadow = true;
world.add(base);

const grass = new THREE.Mesh(
  new THREE.CylinderGeometry(7, 7, 0.25, 48),
  new THREE.MeshStandardMaterial({ color: 0x5c9e46, roughness: 1 }));
grass.position.y = 0.12; grass.receiveShadow = true;
world.add(grass);

// --- pond: a dip in the grass + animated sine-sum water ---
const pondFloor = new THREE.Mesh(
  new THREE.CircleGeometry(3.4, 40),
  new THREE.MeshStandardMaterial({ color: 0x8a7a4e, roughness: 1 }));
pondFloor.rotation.x = -Math.PI / 2; pondFloor.position.set(-1.4, 0.26, 0.6);
world.add(pondFloor);

const waterUniforms = { uTime: { value: 0 } };
const waterGeo = new THREE.CircleGeometry(3.3, 64, 64);
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x3f8fbf, transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.1 });
waterMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = waterUniforms.uTime;
  sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
     // sum of a few sine wave trains (heights only), like the reference technique but tiny
     float w = 0.0;
     w += 0.045 * sin(position.x * 3.1 + uTime * 1.6);
     w += 0.035 * sin(position.y * 4.3 - uTime * 1.1);
     w += 0.025 * sin((position.x + position.y) * 6.2 + uTime * 2.3);
     transformed.z += w;`);
  sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
     // cheap moving sparkle: bright bands where the "waves" add up (caustic-ish shimmer)
     float sp = sin(vViewPosition.x * 8.0 + uTime * 2.0) * sin(vViewPosition.y * 8.0 - uTime * 1.7);
     diffuseColor.rgb += 0.06 * smoothstep(0.75, 1.0, sp);`);
};
const water = new THREE.Mesh(waterGeo, waterMat);
water.rotation.x = -Math.PI / 2; water.position.set(-1.4, 0.34, 0.6);
world.add(water);

// --- helpers to build simple low-poly nature ---
const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
function mesh(geo, m, x, y, z, parent = world) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}

// lily pads (flat discs with a notch), floating on the water
function lilyPad(x, z, s) {
  const g = new THREE.CircleGeometry(0.5 * s, 20, 0.35, Math.PI * 1.72);
  const p = mesh(g, mat(0x3f9142), x, 0.36, z);
  p.rotation.x = -Math.PI / 2; p.rotation.z = Math.random() * 6.28;
  return p;
}
lilyPad(-2.4, 1.4, 1); lilyPad(-0.6, 2.0, 0.8); lilyPad(-2.0, -0.5, 1.2); lilyPad(0.2, 0.2, 0.9);

// reeds on the bank
function reed(x, z) {
  const g = new THREE.Group();
  const stem = mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.6, 6), mat(0x4e8a3c), 0, 0.8, 0, g);
  mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8), mat(0x7a5230), 0, 1.75, 0, g);
  stem.castShadow = true; g.position.set(x, 0.24, z);
  g.rotation.z = (Math.random() - 0.5) * 0.12; world.add(g);
}
reed(-4.2, -0.6); reed(-4.5, 0.2); reed(-3.9, 1.0); reed(1.9, -1.6); reed(2.3, -1.1);

// a tuft of grass cards (instanced "leaf card" idea, kept simple)
{
  const cardGeo = new THREE.PlaneGeometry(0.18, 0.7);
  cardGeo.translate(0, 0.35, 0);
  const cardMat = new THREE.MeshStandardMaterial({ color: 0x4f9c3e, side: THREE.DoubleSide, roughness: 1 });
  const tufts = new THREE.InstancedMesh(cardGeo, cardMat, 260);
  const d = new THREE.Object3D();
  for (let i = 0; i < 260; i++) {
    const a = Math.random() * Math.PI * 2, r = 3.2 + Math.random() * 3.4;
    d.position.set(Math.cos(a) * r, 0.24, Math.sin(a) * r);
    d.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI, (Math.random() - 0.5) * 0.5);
    d.updateMatrix(); tufts.setMatrixAt(i, d.matrix);
  }
  tufts.castShadow = true; world.add(tufts);
}

// a flowering plant on the bank (the "plant life cycle" creature)
const plantG = new THREE.Group(); plantG.position.set(3.6, 0.24, 2.2); world.add(plantG);
{
  mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 6), mat(0x3e7d34), 0, 0.5, 0, plantG);
  mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0x4e9c3f), -0.16, 0.45, 0, plantG).scale.set(1.4, 0.5, 0.8);
  mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(0x4e9c3f), 0.16, 0.7, 0, plantG).scale.set(1.4, 0.5, 0.8);
  const petals = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const p = mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(0xf5f0f8, 0.6), 0, 0, 0, petals);
    p.scale.set(1.6, 0.4, 0.9);
    const a = i / 6 * Math.PI * 2; p.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
    p.rotation.y = -a;
  }
  mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(0xf7d154, 0.5), 0, 0.03, 0, petals);
  petals.position.y = 1.06; plantG.add(petals);
}

// --- creatures (procedural low-poly) ---
function makeFrog() {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.34, 12, 10), mat(0x58b04c), 0, 0.3, 0, g).scale.set(1, 0.78, 1.1);
  const eL = mesh(new THREE.SphereGeometry(0.11, 8, 8), mat(0x58b04c), -0.16, 0.52, 0.2, g);
  const eR = mesh(new THREE.SphereGeometry(0.11, 8, 8), mat(0x58b04c), 0.16, 0.52, 0.2, g);
  mesh(new THREE.SphereGeometry(0.055, 8, 8), mat(0x1c1c1c, 0.3), -0.16, 0.55, 0.28, g);
  mesh(new THREE.SphereGeometry(0.055, 8, 8), mat(0x1c1c1c, 0.3), 0.16, 0.55, 0.28, g);
  const legL = mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(0x4a9c40), -0.3, 0.12, -0.1, g); legL.scale.set(1.5, 0.5, 0.9);
  const legR = mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(0x4a9c40), 0.3, 0.12, -0.1, g); legR.scale.set(1.5, 0.5, 0.9);
  g.userData.parts = { legL, legR, eL, eR };
  return g;
}
const frog = makeFrog(); frog.position.set(-2.35, 0.36, 1.35); frog.rotation.y = 0.9; world.add(frog);

function makeDragonfly() {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.05, 0.02, 0.8, 8), mat(0x2f6fb2, 0.4), 0, 0, 0, g);
  body.rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.09, 8, 8), mat(0x1e4d80, 0.4), 0, 0.02, 0.45, g);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.2 });
  const w1 = mesh(new THREE.PlaneGeometry(0.7, 0.16), wingMat, -0.36, 0.06, 0.2, g); w1.rotation.y = 0.25;
  const w2 = mesh(new THREE.PlaneGeometry(0.7, 0.16), wingMat, 0.36, 0.06, 0.2, g); w2.rotation.y = -0.25;
  g.userData.parts = { w1, w2 };
  return g;
}
const dragonfly = makeDragonfly(); dragonfly.position.set(0.6, 2.2, 1.2); world.add(dragonfly);

function makeFish() {
  const g = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(0xe8873a, 0.5), 0, 0, 0, g).scale.set(1.5, 0.8, 0.6);
  const tail = mesh(new THREE.ConeGeometry(0.12, 0.25, 4), mat(0xd9752c, 0.5), -0.35, 0, 0, g);
  tail.rotation.z = Math.PI / 2;
  return g;
}
const fish = makeFish(); fish.position.set(-1.4, 0.28, 0.6); world.add(fish);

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
  controls.update();
  // idle life: fish swims a loop under the water, dragonfly hovers, frog breathes
  fish.position.set(-1.4 + Math.cos(t * 0.5) * 2.1, 0.28, 0.6 + Math.sin(t * 0.5) * 2.1);
  fish.rotation.y = -t * 0.5 + Math.PI;
  dragonfly.position.y = 2.2 + Math.sin(t * 2.2) * 0.18;
  dragonfly.position.x = 0.6 + Math.sin(t * 0.6) * 1.4;
  dragonfly.position.z = 1.2 + Math.cos(t * 0.6) * 1.1;
  if (dragonfly.userData.parts) {
    dragonfly.userData.parts.w1.rotation.z = Math.sin(t * 40) * 0.35;
    dragonfly.userData.parts.w2.rotation.z = -Math.sin(t * 40) * 0.35;
  }
  frog.scale.y = 1 + Math.sin(t * 3) * 0.02;
  renderer.render(scene, camera);
}
tick();
window.__demo = { openSheet, controls, camera };

addEventListener('resize', () => {
  fitCamera();
  renderer.setSize(innerWidth, innerHeight);
});
