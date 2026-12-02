// TripTrack landingpage: 3D-telefoon (Pixel-achtig model, opgebouwd in Three.js) + GSAP-scrollverhaal.
// Elke [data-step] in de pagina is een functie: de telefoon kantelt naar een eigen houding
// en het scherm wisselt naar de screenshot uit data-shot.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { gsap, ScrollTrigger } = window;
gsap.registerPlugin(ScrollTrigger);

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = document.getElementById('stage');
const canvas = document.getElementById('phone-canvas');
const fallback = document.getElementById('phone-fallback');
const steps = [...document.querySelectorAll('[data-step]')];
const shots = steps.map((s) => s.dataset.shot);
const titles = steps.map((s) => s.dataset.title);
// Een stap kan een tweede scherm hebben (data-alt), bv. snelheid ↔ g-kracht tijdens de rit.
// Wisselen gaat halverwege de stap bij het scrollen, of met de knoppen [data-gauge] in die stap.
const alts = steps.map((s) => s.dataset.alt || null);
const altOn = steps.map(() => false);
const shotFor = (i) => (altOn[i] && alts[i]) || shots[i];
let applyAlt = () => {};

function setAlt(i, on) {
  if (altOn[i] === on) return;
  altOn[i] = on;
  steps[i].querySelectorAll('[data-gauge]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.gauge === '1') === on)));
  applyAlt(i);
}
steps.forEach((s, i) => {
  if (!alts[i]) return;
  s.querySelectorAll('[data-gauge]').forEach((b) => b.addEventListener('click', () => setAlt(i, b.dataset.gauge === '1')));
  ScrollTrigger.create({
    trigger: s,
    start: () => (innerWidth < 1024 ? 'center 78%' : 'center center'),
    onEnter: () => setAlt(i, true),
    onLeaveBack: () => setAlt(i, false),
  });
});

// Houding per stap: afwisselend naar de tekst toe en ervan af, steeds een tikje anders.
const POSES = steps.map((_, i) => {
  if (i === 0) return { x: -0.08, y: -0.38, z: 0.05 };
  const side = i % 2 ? 1 : -1;
  return {
    x: -0.04 - (i % 3) * 0.05,
    y: side * (0.34 + (i % 4) * 0.05),
    z: -side * (0.04 + (i % 3) * 0.025),
  };
});

/* ------------------------------------------------------------------ gauge */
// De wijzerplaat uit het logo als voortgangsmeter achter de telefoon.
const gauge = document.getElementById('gauge');
const TICKS = 46;
const tickEls = [];
if (gauge) {
  const ns = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < TICKS; i++) {
    const t = i / (TICKS - 1);
    const a = ((135 + 270 * t) * Math.PI) / 180;
    const major = i % 5 === 0;
    const r1 = major ? 80 : 85;
    const r2 = 94;
    const l = document.createElementNS(ns, 'line');
    l.setAttribute('x1', (Math.cos(a) * r1).toFixed(2));
    l.setAttribute('y1', (Math.sin(a) * r1).toFixed(2));
    l.setAttribute('x2', (Math.cos(a) * r2).toFixed(2));
    l.setAttribute('y2', (Math.sin(a) * r2).toFixed(2));
    l.setAttribute('stroke-width', major ? 2.4 : 1.4);
    l.setAttribute('stroke-linecap', 'round');
    gauge.appendChild(l);
    tickEls.push({ el: l, t });
  }
}
const gaugeState = { v: 0 };
function paintGauge() {
  for (const { el, t } of tickEls) {
    const lit = t <= gaugeState.v + 0.0001;
    el.setAttribute('stroke', lit ? (t > 0.8 ? '#FF4D6A' : '#33D1FF') : '#1D3670');
  }
}
paintGauge();

const stepLabel = document.getElementById('step-label');
function setLabel(i) {
  if (!stepLabel) return;
  const n = String(i + 1).padStart(2, '0');
  const total = String(steps.length).padStart(2, '0');
  gsap.to(stepLabel, {
    autoAlpha: 0, y: -6, duration: 0.15, overwrite: true,
    onComplete() {
      stepLabel.innerHTML = `<span class="text-cyan">${n}</span><span class="text-stroke mx-1.5">/</span>${total}<span class="ml-3 text-text">${titles[i]}</span>`;
      gsap.fromTo(stepLabel, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3 });
    },
  });
}

/* ------------------------------------------------------------------ three */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  renderer = null;
}

// Zonder WebGL: platte screenshot in een CSS-frame, wel nog wisselend per stap.
if (!renderer) {
  canvas.remove();
  fallback.hidden = false;
  const img = fallback.querySelector('img');
  let active = 0;
  applyAlt = (i) => { if (i === active) img.src = shotFor(i); };
  steps.forEach((s, i) =>
    ScrollTrigger.create({
      trigger: s, start: 'top 60%', end: 'bottom 60%',
      onToggle: (st) => st.isActive && ((active = i), (img.src = shotFor(i)), setLabel(i), gsap.to(gaugeState, { v: (i + 1) / steps.length, onUpdate: paintGauge })),
    }),
  );
  throw new Error('WebGL niet beschikbaar, fallback actief');
}

renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.85;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

// Merkkleur-strijklicht: cyaan van links, warm van rechtsboven.
const rimCyan = new THREE.DirectionalLight(0x33d1ff, 2.4);
rimCyan.position.set(-6, 2, -3);
const rimWarm = new THREE.DirectionalLight(0xffd27a, 1.4);
rimWarm.position.set(6, 6, 2);
const key = new THREE.DirectionalLight(0xffffff, 0.6);
key.position.set(0, 2, 8);
scene.add(rimCyan, rimWarm, key);

/* --- maten (1 eenheid ≈ 2 cm) --- */
const W = 3.6, H = 7.8, D = 0.44;
const BEVEL_S = 0.07, BEVEL_T = 0.09;
const CAP_W = W - 2 * BEVEL_S, CAP_H = H - 2 * BEVEL_S, CAP_R = 0.5;
const SCREEN_W = 3.36, SCREEN_H = SCREEN_W * (2012 / 900);

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/* --- materialen --- */
const frameMat = new THREE.MeshStandardMaterial({ color: 0xd9b45a, metalness: 1, roughness: 0.3 });
const backMat = new THREE.MeshPhysicalMaterial({ color: 0xffc83d, roughness: 0.55, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 });
const blackGlass = new THREE.MeshStandardMaterial({ color: 0x040509, roughness: 0.12, metalness: 0.1 });
const visorGlass = new THREE.MeshPhysicalMaterial({ color: 0x07090f, roughness: 0.08, metalness: 0.2, clearcoat: 1 });
const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1226, roughness: 0.04, metalness: 0.4, clearcoat: 1 });
const lensGlint = new THREE.MeshBasicMaterial({ color: 0x1b3f8a });
const ringMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, metalness: 1, roughness: 0.25 });
const flashMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.4, emissive: 0x332a10 });
const glossMat = new THREE.MeshStandardMaterial({
  color: 0x000000, roughness: 0.05, metalness: 0,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});

/* --- scherm: crossfade tussen twee screenshots, ronde hoeken en camera-gaatje in de shader --- */
const screenMat = new THREE.ShaderMaterial({
  toneMapped: false,
  uniforms: {
    uFrom: { value: null },
    uTo: { value: null },
    uMix: { value: 1 },
    uOn: { value: reduce ? 1 : 0 },
    uSize: { value: new THREE.Vector2(SCREEN_W, SCREEN_H) },
    uRadius: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uFrom; uniform sampler2D uTo;
    uniform float uMix; uniform float uOn; uniform vec2 uSize; uniform float uRadius;
    varying vec2 vUv;
    float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    void main() {
      vec2 p = (vUv - 0.5) * uSize;
      float d = sdRound(p, uSize * 0.5, uRadius);
      float aa = fwidth(d) * 1.2;
      if (d > aa) discard; // rechthoekig vlak: hoeken buiten het afgeronde scherm weglaten
      float inside = 1.0 - smoothstep(-aa, aa, d);
      vec2 hp = p - vec2(0.0, uSize.y * 0.5 - uSize.y * 0.026);
      float hole = length(hp) - uSize.x * 0.028;
      float notHole = smoothstep(-aa, aa, hole);
      vec3 a = texture2D(uFrom, vUv).rgb;
      vec3 b = texture2D(uTo, vUv).rgb;
      // korte dip in helderheid midden in de wissel, alsof het scherm ververst
      float dip = 1.0 - 0.35 * sin(uMix * 3.14159);
      vec3 c = mix(a, b, smoothstep(0.0, 1.0, uMix)) * dip * uOn;
      gl_FragColor = vec4(c * inside * notHole, 1.0);
      #include <colorspace_fragment>
    }
  `,
});

/* --- opbouw --- */
const rig = new THREE.Group();   // GSAP draait deze
const float = new THREE.Group(); // zweven + muis-parallax
const phone = new THREE.Group();
rig.add(float);
float.add(phone);
scene.add(rig);

const bodyDepth = D - 2 * BEVEL_T;
const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(CAP_W, CAP_H, CAP_R), {
  depth: bodyDepth, bevelEnabled: true, bevelThickness: BEVEL_T, bevelSize: BEVEL_S, bevelSegments: 8, curveSegments: 40,
});
bodyGeo.translate(0, 0, -bodyDepth / 2);
phone.add(new THREE.Mesh(bodyGeo, [backMat, frameMat]));

const frontZ = D / 2;
const frontGeo = new THREE.ShapeGeometry(roundedRect(CAP_W, CAP_H, CAP_R), 40);
const front = new THREE.Mesh(frontGeo, blackGlass);
front.position.z = frontZ + 0.002;
phone.add(front);

const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), screenMat);
screen.position.z = frontZ + 0.004;
phone.add(screen);

const gloss = new THREE.Mesh(frontGeo, glossMat);
gloss.position.z = frontZ + 0.006;
phone.add(gloss);

// Camerabalk ("visor") op de achterkant, zoals bij Pixel.
const VIS_W = 3.02, VIS_H = 0.8, VIS_DEPTH = 0.06, VIS_BT = 0.05;
const visorGeo = new THREE.ExtrudeGeometry(roundedRect(VIS_W, VIS_H, VIS_H / 2), {
  depth: VIS_DEPTH, bevelEnabled: true, bevelThickness: VIS_BT, bevelSize: 0.05, bevelSegments: 6, curveSegments: 32,
});
const visor = new THREE.Mesh(visorGeo, [visorGlass, frameMat]);
const visorY = H / 2 - 1.25;
visor.position.set(0, visorY, -D / 2 + 0.01 - (VIS_DEPTH + VIS_BT));
phone.add(visor);
const visorOuterZ = visor.position.z - VIS_BT - 0.004;

function addLens(x, r) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.74, r, 48), ringMat);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r * 0.75, 48), lensMat);
  const glint = new THREE.Mesh(new THREE.CircleGeometry(r * 0.22, 32), lensGlint);
  glint.position.set(r * 0.18, r * 0.18, -0.002);
  g.add(ring, glass, glint);
  g.rotation.y = Math.PI;
  g.position.set(x, visorY, visorOuterZ);
  phone.add(g);
}
// Achteraanzicht is gespiegeld: positieve x hier is links als je naar de achterkant kijkt.
addLens(1.0, 0.29);
addLens(0.36, 0.29);
addLens(-0.28, 0.29);
const flash = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), flashMat);
flash.rotation.y = Math.PI;
flash.position.set(-0.92, visorY, visorOuterZ);
const sensor = new THREE.Mesh(new THREE.CircleGeometry(0.055, 24), lensMat);
sensor.rotation.y = Math.PI;
sensor.position.set(-1.18, visorY, visorOuterZ);
phone.add(flash, sensor);

// Knoppen rechts, USB-C onder.
const power = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.75, 0.14, 2, 0.025), frameMat);
power.position.set(W / 2 + 0.005, 1.55, 0);
const volume = new THREE.Mesh(new RoundedBoxGeometry(0.06, 1.25, 0.14, 2, 0.025), frameMat);
volume.position.set(W / 2 + 0.005, 0.25, 0);
const usb = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.06, 0.13, 2, 0.03), blackGlass);
usb.position.set(0, -H / 2 + 0.01, 0);
phone.add(power, volume, usb);

/* --- textures --- */
const loader = new THREE.TextureLoader();
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const textures = new Map();
for (const src of [...shots, ...alts.filter(Boolean)]) {
  if (textures.has(src)) continue;
  const t = loader.load(src);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  textures.set(src, t);
}
const texFor = (i) => textures.get(shotFor(i));
screenMat.uniforms.uFrom.value = texFor(0);
screenMat.uniforms.uTo.value = texFor(0);

/* ------------------------------------------------------------------ sizing */
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needH = H * 1.16, needW = W * 1.9;
  camera.position.set(0, 0, Math.max(needH / 2 / half, needW / 2 / (half * camera.aspect)));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

/* ------------------------------------------------------------------ loop */
let visible = true;
new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(stage);

const pointer = { x: 0, y: 0 };
if (!reduce && matchMedia('(pointer: fine)').matches) {
  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / innerWidth - 0.5;
    pointer.y = e.clientY / innerHeight - 0.5;
  });
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  if (!visible) return;
  const t = clock.getElapsedTime();
  if (!reduce) {
    float.position.y = Math.sin(t * 0.9) * 0.08;
    float.rotation.x += (pointer.y * 0.16 + Math.sin(t * 0.6) * 0.015 - float.rotation.x) * 0.06;
    float.rotation.y += (pointer.x * 0.28 - float.rotation.y) * 0.06;
  }
  renderer.render(scene, camera);
});

/* ------------------------------------------------------------------ story */
let current = 0;
const u = screenMat.uniforms;

function swapScreen(i) {
  if (u.uMix.value > 0.5) u.uFrom.value = u.uTo.value;
  u.uTo.value = texFor(i);
  u.uMix.value = 0;
  gsap.to(u.uMix, { value: 1, duration: reduce ? 0.2 : 0.7, delay: reduce ? 0 : 0.25, ease: 'power2.inOut', overwrite: true });
}

function activate(i) {
  if (i === current) return;
  const dir = i > current ? 1 : -1;
  current = i;
  const p = POSES[i];
  swapScreen(i);
  setLabel(i);
  gsap.to(gaugeState, { v: (i + 1) / steps.length, duration: reduce ? 0 : 0.9, ease: 'power2.out', onUpdate: paintGauge, overwrite: true });
  if (reduce) {
    rig.rotation.set(p.x, p.y, p.z);
    return;
  }
  // Kantelen naar de nieuwe houding, met een korte zwaai in z en een duikje naar achteren.
  gsap.timeline({ overwrite: 'auto' })
    .to(rig.rotation, { x: p.x, y: p.y, duration: 1.25, ease: 'power3.inOut' }, 0)
    .to(rig.rotation, { z: p.z - dir * 0.12, duration: 0.55, ease: 'power2.out' }, 0)
    .to(rig.rotation, { z: p.z, duration: 0.8, ease: 'power3.out' }, 0.55)
    .to(rig.position, { z: -1.1, y: dir * 0.15, duration: 0.55, ease: 'power2.out' }, 0)
    .to(rig.position, { z: 0, y: 0, duration: 0.8, ease: 'power3.out' }, 0.55);
}

// Tweede scherm binnen dezelfde stap: alleen het scherm wisselt, met een klein knikje van de telefoon.
applyAlt = (i) => {
  if (i !== current) return;
  swapScreen(i);
  if (reduce) return;
  const p = POSES[i];
  gsap.timeline({ overwrite: 'auto' })
    .to(rig.rotation, { y: p.y + 0.18, z: p.z + 0.04, duration: 0.35, ease: 'power2.out' })
    .to(rig.rotation, { y: p.y, z: p.z, duration: 0.7, ease: 'power3.out' });
};

// Intro: de telefoon draait vanaf de achterkant (camerabalk in beeld) naar voren en het scherm gaat aan.
const p0 = POSES[0];
if (reduce) {
  rig.rotation.set(p0.x, p0.y, p0.z);
} else {
  rig.rotation.set(0.25, -Math.PI * 1.15, -0.25);
  rig.position.set(0, -0.8, -2);
  gsap.timeline({ delay: 0.2 })
    .to(rig.rotation, { x: p0.x, y: p0.y, z: p0.z, duration: 2.4, ease: 'expo.out' }, 0)
    .to(rig.position, { x: 0, y: 0, z: 0, duration: 2.0, ease: 'expo.out' }, 0)
    .to(u.uOn, { value: 1, duration: 0.9, ease: 'power2.out' }, 1.0);
}
setLabel(0);
gsap.to(gaugeState, { v: 1 / steps.length, duration: reduce ? 0 : 1.6, delay: reduce ? 0 : 0.8, ease: 'power2.out', onUpdate: paintGauge });

const mobile = () => innerWidth < 1024;
steps.forEach((s, i) => {
  ScrollTrigger.create({
    trigger: s,
    start: () => (mobile() ? 'top 78%' : 'top center'),
    end: () => (mobile() ? 'bottom 78%' : 'bottom center'),
    onToggle: (st) => st.isActive && activate(i),
  });
});
