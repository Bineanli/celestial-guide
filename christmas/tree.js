// Cool-toned particle Christmas tree: ice-white needles, a thin gold spiral, glass baubles, four-point sparkles,
// a glowing bow and concentric ground rings. Every element has a chaos position and a tree position; the scene
// starts scattered, forms itself shortly after load, and a click (not a drag) toggles the two states.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';

const TREE = { height: 20, radius: 7.2, tiers: 7, baseY: -8 };
const FORM_DELAY_S = 1.1;
const BAUBLE_COLORS = ['#d7e6f2', '#c9b48a', '#8fb4c8', '#e7d7c4', '#9eb8c9'];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chaosPoint = (radius) => new THREE.Vector3().randomDirection().multiplyScalar(radius * Math.cbrt(Math.random()));

/** Radius of the tiered silhouette at height fraction h (0 at the base, 1 at the tip). */
const tierRadius = (h) => TREE.radius * (1 - h) * (1 - 0.38 * ((h * TREE.tiers) % 1));

const treePoint = (h, radial) => {
  const r = tierRadius(h) * radial;
  const a = Math.random() * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * r, TREE.baseY + h * TREE.height, Math.sin(a) * r);
};

const surfacePoint = (inset) => treePoint(rand(0.04, 0.94), inset);

const rimPoint = () => {
  const tier = Math.floor(Math.random() * TREE.tiers);
  return treePoint((tier + rand(0.02, 0.08)) / TREE.tiers, 1.02);
};

const spiralPoint = (t, turns, lift) => {
  const h = t * 0.92;
  const a = t * turns * Math.PI * 2;
  const r = tierRadius(h) + 0.18;
  return new THREE.Vector3(Math.cos(a) * r, TREE.baseY + h * TREE.height + lift, Math.sin(a) * r);
};

const fillAttr = (n, size, fn) => new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => fn(i)).flat()), size);

const POINT_VERT = /* glsl */`
  uniform float uTime, uProgress, uSize, uPixel;
  attribute vec3 aChaos, aColor;
  attribute float aSize, aPhase;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float t = uProgress * uProgress * (3.0 - 2.0 * uProgress);
    vec3 pos = mix(aChaos, position, t);
    pos += (1.0 - t) * 0.35 * vec3(sin(uTime + aPhase), cos(uTime * 0.7 + aPhase), sin(uTime * 1.1 + aPhase));
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + aPhase * 4.0);
    vColor = aColor * twinkle;
    vAlpha = 0.35 + 0.45 * t;
    gl_PointSize = uSize * aSize * uPixel / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const POINT_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

const STAR_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float cross = max(0.0, 1.0 - abs(p.x) * 14.0) * max(0.0, 1.0 - abs(p.y) * 2.2)
                + max(0.0, 1.0 - abs(p.y) * 14.0) * max(0.0, 1.0 - abs(p.x) * 2.2);
    float core = smoothstep(0.18, 0.0, d);
    float a = clamp(cross * 0.85 + core, 0.0, 1.0) * smoothstep(0.5, 0.2, d);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

const pointMaterial = (pixelRatio, size, fragment) => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uProgress: { value: 0 }, uSize: { value: size }, uPixel: { value: pixelRatio } },
  vertexShader: POINT_VERT,
  fragmentShader: fragment,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

const needleCloud = (pixelRatio) => {
  const n = 28000;
  const g = new THREE.BufferGeometry();
  const target = [], chaos = [], color = [], size = [], phase = [];
  Array.from({ length: n }, () => {
    const h = Math.random();
    const p = treePoint(h, 0.55 + 0.45 * Math.sqrt(Math.random()));
    const frost = Math.random();
    const c = frost > 0.82 ? new THREE.Color('#f4f7fb') : new THREE.Color('#9ebfd4').lerp(new THREE.Color('#e7f1f7'), frost);
    target.push(p.x, p.y, p.z);
    chaos.push(...chaosPoint(22).toArray());
    color.push(c.r * 0.62, c.g * 0.62, c.b * 0.62);
    size.push(rand(1.15, 1.9));
    phase.push(Math.random() * 20);
  });
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(target), 3));
  g.setAttribute('aChaos', new THREE.BufferAttribute(new Float32Array(chaos), 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(color), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(size), 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(phase), 1));
  return new THREE.Points(g, pointMaterial(pixelRatio, 48, POINT_FRAG));
};

const spiralLights = (pixelRatio) => {
  const n = 900;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', fillAttr(n, 3, (i) => spiralPoint(i / n, 5.5, 0).toArray()));
  g.setAttribute('aChaos', fillAttr(n, 3, () => chaosPoint(20).toArray()));
  g.setAttribute('aColor', fillAttr(n, 3, () => {
    const c = new THREE.Color('#e6d3a4').multiplyScalar(0.95);
    return [c.r, c.g, c.b];
  }));
  g.setAttribute('aSize', fillAttr(n, 1, () => [rand(0.9, 1.4)]));
  g.setAttribute('aPhase', fillAttr(n, 1, () => [Math.random() * 20]));
  return new THREE.Points(g, pointMaterial(pixelRatio, 30, POINT_FRAG));
};

const sparkles = (pixelRatio) => {
  const n = 110;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', fillAttr(n, 3, () => {
    const p = Math.random() < 0.55 ? surfacePoint(rand(0.7, 1.15)) : chaosPoint(16).setY(rand(-2, 12));
    return p.toArray();
  }));
  g.setAttribute('aChaos', fillAttr(n, 3, () => chaosPoint(24).toArray()));
  g.setAttribute('aColor', fillAttr(n, 3, () => {
    const c = new THREE.Color(Math.random() < 0.45 ? '#f0e2b8' : '#f7fbff');
    return [c.r, c.g, c.b];
  }));
  g.setAttribute('aSize', fillAttr(n, 1, () => [rand(3.2, 6.0)]));
  g.setAttribute('aPhase', fillAttr(n, 1, () => [Math.random() * 20]));
  return new THREE.Points(g, pointMaterial(pixelRatio, 70, STAR_FRAG));
};

const groundRings = (pixelRatio) => {
  const rings = [
    { r: 7.6, n: 800, color: '#e2cc96' },
    { r: 9.3, n: 1000, color: '#d4a8bc' },
    { r: 11.2, n: 1200, color: '#8eb4d0' },
  ];
  const pts = rings.flatMap(({ r, n, color }) => Array.from({ length: n }, () => {
    const a = Math.random() * Math.PI * 2;
    const rr = r + rand(-0.18, 0.18);
    return { p: [Math.cos(a) * rr, TREE.baseY + 0.05, Math.sin(a) * rr], color };
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flatMap((x) => x.p)), 3));
  g.setAttribute('aChaos', fillAttr(pts.length, 3, () => chaosPoint(18).setY(TREE.baseY).toArray()));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(pts.flatMap((x) => {
    const c = new THREE.Color(x.color).multiplyScalar(0.9);
    return [c.r, c.g, c.b];
  })), 3));
  g.setAttribute('aSize', fillAttr(pts.length, 1, () => [rand(1.0, 1.8)]));
  g.setAttribute('aPhase', fillAttr(pts.length, 1, () => [Math.random() * 20]));
  return new THREE.Points(g, pointMaterial(pixelRatio, 28, POINT_FRAG));
};

const baubles = () => {
  const geo = new THREE.SphereGeometry(0.2, 16, 16);
  return Array.from({ length: 56 }, () => {
    const color = pick(BAUBLE_COLORS);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color, roughness: 0.18, metalness: 0.72, emissive: color, emissiveIntensity: 0.12,
    }));
    const chaos = chaosPoint(18);
    mesh.position.copy(chaos);
    mesh.scale.setScalar(rand(0.75, 1.25));
    return { mesh, chaos, target: Math.random() < 0.45 ? rimPoint() : surfacePoint(1.0) };
  });
};

const bow = () => {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#f3e6c4', emissive: '#f0e2b8', emissiveIntensity: 0.9, roughness: 0.22, metalness: 0.28,
  });
  const loop = (side) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.2, 10, 28, Math.PI * 1.15), mat);
    mesh.rotation.set(0.35, side * 0.7, side * 0.9);
    mesh.position.set(side * 0.85, 0.15, 0);
    return mesh;
  };
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), mat);
  const tail = (side) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.08), mat);
    mesh.position.set(side * 0.28, -0.85, 0.05);
    mesh.rotation.z = side * 0.25;
    return mesh;
  };
  group.add(loop(-1), loop(1), knot, tail(-1), tail(1));
  group.position.set(0, TREE.baseY + TREE.height + 0.15, 0);
  group.rotation.x = 0.25;
  group.scale.setScalar(0);
  return group;
};

const sky = () => {
  const n = 1800;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', fillAttr(n, 3, () => new THREE.Vector3().randomDirection().multiplyScalar(rand(70, 120)).toArray()));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: '#c9d7e6', size: 0.18, transparent: true, opacity: 0.55, depthWrite: false }));
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
const pixelRatio = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#070b14');
scene.add(new THREE.AmbientLight('#8aa0b8', 0.35));
const key = new THREE.DirectionalLight('#d5e4f2', 0.7);
key.position.set(8, 16, 10);
scene.add(key);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 2.2, 46 / Math.min(1, camera.aspect / 0.72));
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, -1.0, 0);
controls.enablePan = false;
controls.minDistance = 18;
controls.maxDistance = 70;
controls.autoRotateSpeed = 0.28;
controls.maxPolarAngle = Math.PI / 1.85;

const needles = needleCloud(pixelRatio);
const spiral = spiralLights(pixelRatio);
const stars = sparkles(pixelRatio);
const rings = groundRings(pixelRatio);
const ornaments = baubles();
const top = bow();
scene.add(needles, spiral, stars, rings, top, sky(), ...ornaments.map((o) => o.mesh));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.26, 0.22, 0.78));
const vignette = new ShaderPass(VignetteShader);
vignette.uniforms.offset.value = 0.18;
vignette.uniforms.darkness.value = 1.05;
composer.addPass(vignette);
composer.addPass(new OutputPass());

let formed = false;
let toggledByUser = false;
const down = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => down.set(e.clientX, e.clientY));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (down.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) >= 6) return;
  toggledByUser = true;
  formed = !formed;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.position.z = 46 / Math.min(1, camera.aspect / 0.72);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

const clouds = [needles, spiral, stars, rings];
let last = performance.now() / 1000;
const start = last;
const bowScale = new THREE.Vector3();
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000, delta = Math.min(time - last, 0.05);
  last = time;
  if (!toggledByUser && !formed && time - start > FORM_DELAY_S) formed = true;
  const progress = formed ? 1 : 0;
  clouds.forEach((cloud) => {
    const u = cloud.material.uniforms;
    u.uTime.value = time;
    u.uProgress.value = THREE.MathUtils.damp(u.uProgress.value, progress, 1.6, delta);
  });
  ornaments.forEach(({ mesh, chaos, target }) => mesh.position.lerp(formed ? target : chaos, delta * 1.6));
  top.scale.lerp(bowScale.setScalar(formed ? 1.05 : 0), delta * 2.4);
  top.rotation.y = Math.sin(time * 0.6) * 0.08;
  controls.autoRotate = formed;
  controls.update(delta);
  composer.render();
});
