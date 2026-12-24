// Magic particle Christmas tree: seven tiers of drooping emerald branches built from needle particles, a gold spiral
// ribbon, warm breathing lights, glass baubles, an extruded gold star and a snowy base with gifts, set in the
// polar-night snowscape from backdrop.js.
// One timeline (seconds, 0..FORM_END_S) drives everything: forming plays it forward in stages (wake, tiers bottom-up,
// ribbon, baubles, star) and scattering plays it backward, so the tree dissolves top-down and a click mid-animation
// simply reverses direction without stacking timelines.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createBackdrop, updateBackdrop } from './backdrop.js';

const TREE = { height: 20, radius: 7.2, tiers: 7, baseY: -8 };
const TIP_Y = TREE.baseY + TREE.height;
const TIER_GAP = 2.3;
const FORM_END_S = 5.8;
const SCATTER_RATE = 0.85;
const STAGE = { tiers: 0.8, tierStep: 0.22, ribbon: 3.0, lights: 3.0, baubles: 4.0, star: 5.0 };
const NEEDLE_COUNT = 24000;

const PALETTE = {
  deep: new THREE.Color('#0a2f1f'),
  emerald: new THREE.Color('#178a55'),
  jade: new THREE.Color('#3fbf7f'),
  mint: new THREE.Color('#a8f5cf'),
  bark: new THREE.Color('#2a1a10'),
  champagne: new THREE.Color('#f0cf8a'),
  goldSpark: new THREE.Color('#fff0c8'),
  warm: new THREE.Color('#ffd9a0'),
  warmWhite: new THREE.Color('#fff4e0'),
};
const BAUBLE_COLORS = [
  { color: '#8e1328', weight: 0.45 },
  { color: '#d8b56d', weight: 0.35 },
  { color: '#efe7d6', weight: 0.2 },
];

const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeInOutCubic = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const easeOutBack = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const stageProgress = (tl, start, duration) => clamp01((tl - start) / duration);
const pickWeighted = (items) => {
  const roll = Math.random() * items.reduce((sum, item) => sum + item.weight, 0);
  const index = items.findIndex((_, i) => items.slice(0, i + 1).reduce((sum, item) => sum + item.weight, 0) >= roll);
  return items[index];
};

/** Approximate outer radius of the tree at height y, used to wrap the ribbon and place sparkles. */
const silhouette = (y) => 0.3 + (TREE.radius + 0.3) * clamp01((TIP_Y - y) / (TIP_Y - TREE.baseY - 0.8));

/** Where a particle rests while scattered: pushed outward and upward from its tree spot, swung around the trunk. */
const scatterFrom = (p) => {
  const angle = Math.atan2(p.z, p.x) + rand(0.3, 1.2);
  const radius = Math.hypot(p.x, p.z) + rand(6, 18);
  return new THREE.Vector3(Math.cos(angle) * radius, p.y + rand(-1, 9), Math.sin(angle) * radius)
    .add(new THREE.Vector3().randomDirection().multiplyScalar(rand(0, 3)));
};

const TIERS = Array.from({ length: TREE.tiers }, (_, k) => ({
  k,
  rootY: TREE.baseY + 3.0 + k * TIER_GAP,
  length: TREE.radius * (1 - k / 7.8),
  branches: Math.round(15 - k * 1.4),
}));
const SPIRE_BASE_Y = TIERS[TREE.tiers - 1].rootY - 0.4;

/** Main branches of a tier alternate with shorter filler branches that sit slightly higher and close the gaps. */
const tierBranches = (tier) => Array.from({ length: tier.branches * 2 }, (_, i) => {
  const main = i % 2 === 0;
  return {
    tier,
    angle: tier.k * 0.61 + (i / (tier.branches * 2)) * Math.PI * 2 + rand(-0.12, 0.12),
    length: tier.length * (main ? rand(0.9, 1.05) : rand(0.6, 0.75)),
    rootY: tier.rootY + (main ? 0 : 0.4),
  };
});
const BRANCHES = TIERS.flatMap(tierBranches);

/** Point on a branch axis; s runs from 0 at the trunk to 1 at the tip, rising slightly then drooping. */
const branchPoint = (branch, s) => {
  const r = 0.25 + branch.length * s;
  const y = branch.rootY + branch.length * (0.1 * s - 0.4 * s * s);
  return new THREE.Vector3(Math.cos(branch.angle) * r, y, Math.sin(branch.angle) * r);
};

/** A needle on a fishbone twig growing off the branch axis, angled forward and drooping. */
const twigPoint = (branch, s, t, side) => {
  const out = new THREE.Vector3(Math.cos(branch.angle), 0, Math.sin(branch.angle));
  const across = new THREE.Vector3(-out.z, 0, out.x);
  const reach = t * (0.25 + 0.75 * s) * Math.min(1.2, 0.35 + branch.length * 0.13);
  return branchPoint(branch, s)
    .addScaledVector(across, side * reach)
    .addScaledVector(out, reach * 0.5)
    .add(new THREE.Vector3(gauss() * 0.06, gauss() * 0.12 - reach * 0.3, gauss() * 0.06));
};

/** Needle colour: dark inside the crown, emerald further out, jade on the outer twigs. */
const needleColor = (depth) => PALETTE.deep.clone()
  .lerp(PALETTE.emerald, depth)
  .lerp(PALETTE.jade, clamp01((depth - 0.7) / 0.3) * Math.random())
  .multiplyScalar(rand(0.65, 1.0));

const needleParticle = (target, depth, tierIndex) => {
  const highlight = depth > 0.5 && Math.random() < 0.05;
  return {
    target,
    chaos: scatterFrom(target),
    color: highlight ? PALETTE.mint.clone().multiplyScalar(rand(0.7, 1.0)) : needleColor(depth),
    size: highlight ? rand(1.6, 2.2) : rand(0.8, 1.3),
    phase: Math.random() * 30,
    delay: STAGE.tiers + tierIndex * STAGE.tierStep + rand(0, 0.18) + depth * 0.12,
  };
};

const branchNeedles = (branch, count) => Array.from({ length: count }, () => {
  const s = Math.random() ** 0.55;
  const t = Math.random();
  return needleParticle(twigPoint(branch, s, t, Math.random() < 0.5 ? -1 : 1), s * (0.55 + 0.45 * t), branch.tier.k);
});

const spireNeedle = () => {
  const h = Math.random() ** 0.8;
  const spread = (1 - h) * 1.25;
  const r = spread * Math.sqrt(Math.random());
  const a = Math.random() * Math.PI * 2;
  const target = new THREE.Vector3(Math.cos(a) * r, SPIRE_BASE_Y + h * (TIP_Y - SPIRE_BASE_Y) - r * 0.25, Math.sin(a) * r);
  return needleParticle(target, spread > 0 ? r / spread : 1, TREE.tiers);
};

const trunkParticle = () => {
  const a = Math.random() * Math.PI * 2;
  const y = rand(TREE.baseY, TIERS[4].rootY);
  const target = new THREE.Vector3(Math.cos(a) * 0.3, y, Math.sin(a) * 0.3);
  return {
    target,
    chaos: scatterFrom(target),
    color: PALETTE.bark.clone().multiplyScalar(rand(0.6, 1.0)),
    size: rand(1.0, 1.4),
    phase: Math.random() * 30,
    delay: STAGE.tiers + ((y - TREE.baseY) / TREE.height) * 1.6,
  };
};

const treeParticles = () => {
  const weights = BRANCHES.map((b) => b.length ** 1.6);
  const total = weights.reduce((sum, w) => sum + w, 0);
  return [
    ...BRANCHES.flatMap((b, i) => branchNeedles(b, Math.round((NEEDLE_COUNT * weights[i]) / total))),
    ...Array.from({ length: 1100 }, spireNeedle),
    ...Array.from({ length: 400 }, trunkParticle),
  ];
};

const RIBBON = { turns: 4.5, fromY: TREE.baseY + 1.0, toY: TIP_Y - 1.6, tubular: 700, radial: 6 };

/** Point on the gold spiral; t runs from 0 at the base to 1 near the top. */
const ribbonPoint = (t) => {
  const y = RIBBON.fromY + t * (RIBBON.toY - RIBBON.fromY);
  const a = t * RIBBON.turns * Math.PI * 2 + 0.4;
  const r = silhouette(y) + 0.25;
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
};
const ribbonDelay = (t) => STAGE.ribbon + t * 0.75;

/** Gold ribbon particles start out orbiting the scene centre, then wind onto the spiral from the bottom up. */
const ribbonParticles = () => Array.from({ length: 2800 }, () => {
  const t = Math.random();
  const target = ribbonPoint(t).add(new THREE.Vector3(gauss() * 0.05, gauss() * 0.16, gauss() * 0.05));
  const spark = Math.random() < 0.08;
  const a = Math.random() * Math.PI * 2;
  const r = rand(8, 15);
  return {
    target,
    chaos: new THREE.Vector3(Math.cos(a) * r, rand(-7, 11), Math.sin(a) * r),
    color: spark ? PALETTE.goldSpark.clone() : PALETTE.champagne.clone().multiplyScalar(rand(0.55, 0.9)),
    size: spark ? rand(1.6, 2.1) : rand(0.9, 1.3),
    phase: -t * 80 + Math.random() * 0.5,
    delay: ribbonDelay(t),
  };
});

const lightParticle = (target, delay) => ({
  target,
  chaos: scatterFrom(target),
  color: PALETTE.warm.clone().lerp(PALETTE.warmWhite, Math.random()).multiplyScalar(0.85),
  size: rand(1.2, 2.0),
  phase: Math.random() * 30,
  delay,
});

/** Warm lights on the outer branches light up bottom to top, then along the ribbon right behind its gold. */
const lightParticles = () => [
  ...Array.from({ length: 360 }, () => {
    const branch = BRANCHES[Math.floor(Math.random() * BRANCHES.length)];
    const target = twigPoint(branch, rand(0.45, 1), rand(0, 0.4), Math.random() < 0.5 ? -1 : 1);
    return lightParticle(target, STAGE.lights + ((target.y - TREE.baseY) / TREE.height) * 1.0);
  }),
  ...Array.from({ length: 150 }, () => {
    const t = Math.random();
    return lightParticle(ribbonPoint(t), ribbonDelay(t) + 0.2);
  }),
];

const cloudGeometry = (particles) => {
  const g = new THREE.BufferGeometry();
  const attr = (size, fn) => new THREE.BufferAttribute(new Float32Array(particles.flatMap(fn)), size);
  g.setAttribute('position', attr(3, (p) => p.target.toArray()));
  g.setAttribute('aChaos', attr(3, (p) => p.chaos.toArray()));
  g.setAttribute('aColor', attr(3, (p) => p.color.toArray()));
  g.setAttribute('aSize', attr(1, (p) => [p.size]));
  g.setAttribute('aPhase', attr(1, (p) => [p.phase]));
  g.setAttribute('aDelay', attr(1, (p) => [p.delay]));
  return g;
};

const CLOUD_VERT = /* glsl */`
  uniform float uTime, uTl, uDur, uDirMix, uSize, uPixel, uSwirl, uOrbit, uChaosAlpha, uTwinkle, uSpeed, uJitter, uGlow;
  attribute vec3 aChaos, aColor;
  attribute float aSize, aPhase, aDelay;
  varying vec3 vColor;
  varying float vAlpha;

  vec3 rotateY(vec3 p, float a) {
    float c = cos(a), s = sin(a);
    return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  }

  float easeInOutCubic(float k) {
    return k < 0.5 ? 4.0 * k * k * k : 1.0 - pow(-2.0 * k + 2.0, 3.0) * 0.5;
  }

  void main() {
    float e = easeInOutCubic(clamp((uTl - aDelay) / uDur, 0.0, 1.0));
    float loose = 1.0 - e;
    float arc = 4.0 * e * loose;
    vec3 chaos = rotateY(aChaos, uTime * uOrbit * (0.6 + 0.8 * fract(aPhase * 0.37)));
    // Forming swirls inward onto the target; scattering swings the other way, drifting outward and upward.
    vec3 pos = rotateY(mix(chaos, position, e), loose * uSwirl * (1.0 - 1.8 * uDirMix));
    pos.xz *= 1.0 + arc * mix(-0.12, 0.22, uDirMix);
    pos.y += arc * uDirMix * 2.4;
    vec3 drift = vec3(sin(uTime * 0.55 + aPhase), cos(uTime * 0.43 + aPhase * 1.3), sin(uTime * 0.5 + aPhase * 0.7));
    pos += drift * (loose * 0.5 + uJitter);
    float twinkle = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * uSpeed + aPhase));
    vColor = aColor * twinkle * (1.0 + uGlow * arc);
    vAlpha = mix(uChaosAlpha, 1.0, e);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = uSize * aSize * uPixel / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const NEEDLE_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.42) discard;
    gl_FragColor = vec4(vColor * (1.15 - d), vAlpha);
  }`;

const GLOW_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(smoothstep(0.5, 0.0, d), 1.6);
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
    float core = smoothstep(0.16, 0.0, d);
    float a = clamp(cross * 0.85 + core, 0.0, 1.0) * smoothstep(0.5, 0.2, d);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

const SPARKLE_VERT = /* glsl */`
  uniform float uTime, uShow, uSize, uPixel;
  attribute vec3 aColor;
  attribute float aSize, aPhase, aSpeed;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float flash = pow(max(0.0, sin(uTime * aSpeed + aPhase)), 30.0);
    vColor = aColor;
    vAlpha = flash * uShow;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uSize * aSize * (0.4 + 0.6 * flash) * uPixel / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const BURST_VERT = /* glsl */`
  uniform float uTime, uAge, uRadius, uSize, uPixel;
  uniform vec3 uOrigin;
  attribute vec3 aColor;
  attribute float aSize, aPhase;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float spread = 1.0 - exp(-uAge * 1.8);
    vec3 pos = uOrigin + position * spread * uRadius + vec3(0.0, -0.35 * uAge, 0.0);
    pos += 0.15 * uAge * vec3(sin(uTime + aPhase), 0.0, cos(uTime + aPhase));
    vColor = aColor;
    vAlpha = smoothstep(0.0, 0.08, uAge) * exp(-uAge * 0.9);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = uSize * aSize * uPixel / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

/** Timeline-driven particle material; every tuning value is explicit per cloud. */
const cloudMaterial = (p) => new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uTl: { value: 0 }, uDirMix: { value: 0 }, uPixel: { value: p.pixelRatio },
    uSize: { value: p.size }, uDur: { value: p.duration }, uSwirl: { value: p.swirl }, uOrbit: { value: p.orbit },
    uChaosAlpha: { value: p.chaosAlpha }, uTwinkle: { value: p.twinkle }, uSpeed: { value: p.speed },
    uJitter: { value: p.jitter }, uGlow: { value: p.glow },
  },
  vertexShader: CLOUD_VERT,
  fragmentShader: p.fragment,
  transparent: true,
  depthWrite: p.depthWrite,
  blending: p.blending,
});

/** Particles that never move with the timeline: their delay sits far in the past, so they always rest on target. */
const restingParticles = (count, fn) => Array.from({ length: count }, () => {
  const { target, color, size } = fn();
  return { target, chaos: target.clone(), color, size, phase: Math.random() * 30, delay: -100 };
});

const groundSnow = () => restingParticles(2200, () => {
  const a = Math.random() * Math.PI * 2;
  const r = 12 * Math.sqrt(Math.random());
  return {
    target: new THREE.Vector3(Math.cos(a) * r, TREE.baseY + 0.03 + Math.random() * 0.06, Math.sin(a) * r),
    color: new THREE.Color('#dfe8f2').multiplyScalar(rand(0.25, 0.5)),
    size: rand(0.8, 1.4),
  };
});

const floatingMotes = () => restingParticles(160, () => {
  const a = Math.random() * Math.PI * 2;
  const r = rand(3, 12);
  return {
    target: new THREE.Vector3(Math.cos(a) * r, TREE.baseY + rand(0.3, 5), Math.sin(a) * r),
    color: PALETTE.champagne.clone().lerp(PALETTE.warmWhite, Math.random()).multiplyScalar(0.7),
    size: rand(0.8, 1.6),
  };
});

const sparkles = (pixelRatio) => {
  const n = 30;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => {
    const y = rand(-6, 11);
    const r = silhouette(y) * rand(0.85, 1.15);
    const a = Math.random() * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  }).flat()), 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => (Math.random() < 0.5 ? PALETTE.goldSpark : PALETTE.warmWhite).toArray()).flat()), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => rand(3, 5.5))), 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => Math.random() * 30)), 1));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => rand(0.3, 0.7))), 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uSize: { value: 70 }, uPixel: { value: pixelRatio } },
    vertexShader: SPARKLE_VERT, fragmentShader: STAR_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
};

const stardust = (pixelRatio) => {
  const n = 220;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => new THREE.Vector3().randomDirection().multiplyScalar(rand(0.3, 1)).toArray()).flat()), 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => (Math.random() < 0.7 ? PALETTE.champagne : PALETTE.goldSpark).toArray()).flat()), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => rand(0.8, 1.8))), 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => Math.random() * 30)), 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uAge: { value: 100 }, uRadius: { value: 0 }, uSize: { value: 60 },
      uPixel: { value: pixelRatio }, uOrigin: { value: new THREE.Vector3(0, TIP_Y + 1, 0) },
    },
    vertexShader: BURST_VERT, fragmentShader: GLOW_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
};

/** Canvas texture with a radial gradient, for soft glows and ground discs. */
const radialTexture = (stops) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

const groundDisc = (radius, texture, opacity, blending) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthWrite: false, blending }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = TREE.baseY;
  return mesh;
};

const ribbonTube = () => {
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 400 }, (_, i) => ribbonPoint(i / 399)));
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, RIBBON.tubular, 0.06, RIBBON.radial, false),
    new THREE.MeshStandardMaterial({ color: '#e8c27a', metalness: 0.9, roughness: 0.3, emissive: '#b8862f', emissiveIntensity: 0.35 }),
  );
  mesh.geometry.setDrawRange(0, 0);
  return mesh;
};

const baubleMaterials = BAUBLE_COLORS.map(({ color }) => new THREE.MeshPhysicalMaterial({
  color, metalness: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: color, emissiveIntensity: 0.06,
}));
const capMaterial = new THREE.MeshStandardMaterial({ color: '#d9b25f', metalness: 0.95, roughness: 0.3 });

/** Hanging spots near branch tips, kept apart so the baubles scatter naturally rather than in rows. */
const baubleSpots = (count) => Array.from({ length: count * 40 }).reduce((spots) => {
  if (spots.length >= count) return spots;
  const branch = BRANCHES[Math.floor(Math.random() * BRANCHES.length)];
  if (branch.tier.k > 5 || branch.length < branch.tier.length * 0.85) return spots;
  const spot = branchPoint(branch, rand(0.72, 0.95)).add(new THREE.Vector3(0, -0.35, 0));
  return spots.every((s) => s.spot.distanceTo(spot) > 1.5) ? [...spots, { spot, tier: branch.tier.k }] : spots;
}, []);

const baubles = () => {
  const sphere = new THREE.SphereGeometry(1, 24, 24);
  const cap = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12);
  return baubleSpots(40)
    .sort((a, b) => a.spot.y - b.spot.y)
    .map(({ spot, tier }, i) => {
      const material = baubleMaterials[BAUBLE_COLORS.indexOf(pickWeighted(BAUBLE_COLORS))];
      const mesh = new THREE.Mesh(sphere, material);
      const capMesh = new THREE.Mesh(cap, capMaterial);
      capMesh.position.y = 1.0;
      mesh.add(capMesh);
      const a = Math.random() * Math.PI * 2;
      const r = rand(11, 17);
      return {
        mesh,
        target: spot,
        chaos: new THREE.Vector3(Math.cos(a) * r, rand(-4, 12), Math.sin(a) * r),
        size: rand(0.36, 0.6) * (1 - tier * 0.07),
        spin: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)),
        phase: Math.random() * 30,
        delay: STAGE.baubles + Math.floor(i / 10) * 0.18 + rand(0, 0.15),
      };
    });
};

/** Bauble flight: an arc that swings around the trunk, spinning down to rest as it lands. */
const baublePose = (b, tl, time) => {
  const e = easeInOutCubic(stageProgress(tl, b.delay, 0.85));
  const loose = 1 - e;
  const position = new THREE.Vector3().lerpVectors(b.chaos, b.target, e)
    .applyAxisAngle(THREE.Object3D.DEFAULT_UP, loose * 0.9)
    .add(new THREE.Vector3(0, Math.sin(Math.PI * e) * 1.8 + loose * Math.sin(time * 0.7 + b.phase) * 0.4, 0));
  return {
    position,
    rotation: new THREE.Euler(b.spin.x * loose * 6, b.spin.y * loose * 6, b.spin.z * loose * 6),
    scale: b.size * (0.35 + 0.65 * e),
  };
};

const goldStar = () => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 1 : 0.42;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points), {
    depth: 0.22, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 3,
  });
  geometry.center();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: '#f5d77a', metalness: 0.8, roughness: 0.25, emissive: '#ffcf6b', emissiveIntensity: 0,
  }));
  mesh.position.set(0, TIP_Y + 1.0, 0);
  mesh.scale.setScalar(0);
  return mesh;
};

const gift = (size, wrap, ribbon, angle, radius) => {
  const group = new THREE.Group();
  const [w, h, d] = size;
  const ribbonMat = new THREE.MeshStandardMaterial({ color: ribbon, metalness: 0.6, roughness: 0.35 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: wrap, roughness: 0.55, metalness: 0.1 }));
  const bandX = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.14), ribbonMat);
  const bandZ = new THREE.Mesh(new THREE.BoxGeometry(0.14, h + 0.02, d + 0.02), ribbonMat);
  const loop = (side) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 20), ribbonMat);
    mesh.position.set(side * 0.14, h / 2 + 0.12, 0);
    mesh.rotation.set(0, Math.PI / 2, side * 0.6);
    return mesh;
  };
  group.add(box, bandX, bandZ, loop(-1), loop(1));
  group.position.set(Math.cos(angle) * radius, TREE.baseY + h / 2, Math.sin(angle) * radius);
  group.rotation.y = rand(0, Math.PI);
  group.scale.setScalar(0);
  return group;
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
const pixelRatio = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#050b18');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.add(new THREE.AmbientLight('#2a3f66', 0.55), new THREE.HemisphereLight('#3a5b8c', '#1a1410', 0.35));
const key = new THREE.DirectionalLight('#ffe6c4', 1.4);
key.position.set(8, 16, 10);
const rim = new THREE.DirectionalLight('#8bd9e8', 0.9);
rim.position.set(-10, 8, -12);
const starLight = new THREE.PointLight('#ffcf80', 0, 22, 1.6);
starLight.position.set(0, TIP_Y + 1.0, 0);
scene.add(key, rim, starLight);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 2.2, 46 / Math.min(1, camera.aspect / 0.72));
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, -0.5, 0);
controls.enablePan = false;
controls.minDistance = 18;
controls.maxDistance = 70;
controls.autoRotateSpeed = 0.18;
controls.maxPolarAngle = Math.PI / 1.85;

const needles = new THREE.Points(cloudGeometry(treeParticles()), cloudMaterial({
  pixelRatio, size: 60, duration: 0.9, swirl: 1.1, orbit: 0.04, chaosAlpha: 0.2, twinkle: 0.12, speed: 0.8,
  jitter: 0.015, glow: 0.6, fragment: NEEDLE_FRAG, depthWrite: true, blending: THREE.NormalBlending,
}));
const ribbonDust = new THREE.Points(cloudGeometry(ribbonParticles()), cloudMaterial({
  pixelRatio, size: 46, duration: 0.5, swirl: 1.2, orbit: 0.22, chaosAlpha: 0.85, twinkle: 0.45, speed: 2.2,
  jitter: 0.01, glow: 1.2, fragment: GLOW_FRAG, depthWrite: false, blending: THREE.AdditiveBlending,
}));
const lights = new THREE.Points(cloudGeometry(lightParticles()), cloudMaterial({
  pixelRatio, size: 70, duration: 0.6, swirl: 0.8, orbit: 0.06, chaosAlpha: 0.4, twinkle: 0.7, speed: 1.4,
  jitter: 0.0, glow: 0.8, fragment: GLOW_FRAG, depthWrite: false, blending: THREE.AdditiveBlending,
}));
const ground = new THREE.Points(cloudGeometry([...groundSnow(), ...floatingMotes()]), cloudMaterial({
  pixelRatio, size: 40, duration: 1, swirl: 0, orbit: 0, chaosAlpha: 1, twinkle: 0.5, speed: 0.9,
  jitter: 0.12, glow: 0, fragment: GLOW_FRAG, depthWrite: false, blending: THREE.AdditiveBlending,
}));
needles.renderOrder = -1;
const clouds = [needles, ribbonDust, lights, ground];

const tube = ribbonTube();
const flashes = sparkles(pixelRatio);
const burst = stardust(pixelRatio);
const backdrop = createBackdrop(pixelRatio, TREE.baseY);
const ornaments = baubles();
const star = goldStar();
const halo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: radialTexture([[0, '#fff3cf'], [0.25, '#ffd98088'], [1, '#ffc96000']]),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
}));
halo.position.copy(star.position);
const gifts = [
  gift([1.3, 1.1, 1.3], '#8c1a22', '#d8b56d', 0.35, 8.8),
  gift([1.0, 0.8, 1.0], '#c9a45c', '#efe7d6', 2.6, 8.6),
  gift([1.1, 1.3, 1.1], '#134a32', '#d8b56d', 4.0, 8.4),
];
const snowBase = groundDisc(14, radialTexture([[0, '#dfe8f2aa'], [0.55, '#9fb2c844'], [1, '#9fb2c800']]), 0.28, THREE.NormalBlending);
const goldGlow = groundDisc(11, radialTexture([[0, '#ffd98000'], [0.55, '#ffd98030'], [0.7, '#ffcf7040'], [1, '#ffcf7000']]), 0.6, THREE.AdditiveBlending);
const coldFog = groundDisc(24, radialTexture([[0, '#b9d9f000'], [0.4, '#b9d9f000'], [0.55, '#dceeff2e'], [0.75, '#8bd9e81a'], [1, '#8bd9e800']]), 0.35, THREE.NormalBlending);
scene.add(...backdrop.objects, coldFog, snowBase, goldGlow, ...clouds, tube, flashes, burst, star, halo, ...gifts, ...ornaments.map((o) => o.mesh));

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.45, 0.4, 0.72);
composer.addPass(bloom);
const vignette = new ShaderPass(VignetteShader);
vignette.uniforms.offset.value = 0.18;
vignette.uniforms.darkness.value = 1.05;
composer.addPass(vignette);
composer.addPass(new OutputPass());

let forming = true;
const down = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => down.set(e.clientX, e.clientY));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (down.distanceTo(new THREE.Vector2(e.clientX, e.clientY)) >= 6) return;
  forming = !forming;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.position.z = 46 / Math.min(1, camera.aspect / 0.72);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

/** Star burst radius when the star crosses a lighting threshold this frame: a short flare when it lights, a wide
 * dissolve into gold dust when it goes out while scattering; 0 when nothing crossed. */
const starBurstRadius = (prev, now) => {
  if (prev < 0.5 && now >= 0.5) return 3.2;
  if (prev > 0.25 && now <= 0.25) return 9;
  return 0;
};

let tl = 0;
let dirMix = 0;
let starPrev = 0;
let burstStart = -100;
let last = performance.now() / 1000;
renderer.setAnimationLoop((ms) => {
  const time = ms / 1000;
  const delta = Math.min(time - last, 0.05);
  last = time;
  tl = forming ? Math.min(FORM_END_S, tl + delta) : Math.max(0, tl - delta * SCATTER_RATE);
  dirMix = THREE.MathUtils.damp(dirMix, forming ? 0 : 1, 3, delta);

  clouds.forEach((cloud) => {
    const u = cloud.material.uniforms;
    u.uTime.value = time;
    u.uTl.value = tl;
    u.uDirMix.value = dirMix;
  });
  updateBackdrop(backdrop, time, camera, controls.target);
  flashes.material.uniforms.uTime.value = time;
  flashes.material.uniforms.uShow.value = THREE.MathUtils.smoothstep(tl, STAGE.star, FORM_END_S);

  const reveal = stageProgress(tl, STAGE.ribbon + 0.05, 0.85);
  tube.geometry.setDrawRange(0, Math.floor(reveal * RIBBON.tubular) * RIBBON.radial * 6);
  tube.material.emissiveIntensity = 0.3 + 0.1 * Math.sin(time * 1.5);

  ornaments.forEach((b) => {
    const pose = baublePose(b, tl, time);
    b.mesh.position.copy(pose.position);
    b.mesh.rotation.copy(pose.rotation);
    b.mesh.scale.setScalar(pose.scale);
  });

  const giftScale = easeOutBack(stageProgress(tl, STAGE.tiers + 0.2, 0.8));
  gifts.forEach((g) => g.scale.setScalar(giftScale));
  goldGlow.material.opacity = 0.2 + 0.25 * stageProgress(tl, STAGE.tiers, 2.4);

  const starP = easeInOutCubic(stageProgress(tl, STAGE.star, 0.6));
  const blink = dirMix > 0.5 ? 0.5 + 0.5 * Math.cos(Math.PI * 4 * (1 - starP)) : 1;
  const flare = 4 * starP * (1 - starP) * (1 - dirMix);
  star.scale.setScalar(starP > 0 ? easeOutBack(starP) : 0);
  star.rotation.y = (1 - starP) * Math.PI * 2 + time * 0.4;
  star.material.emissiveIntensity = starP * (0.9 + 0.15 * Math.sin(time * 2)) * blink;
  starLight.intensity = starP * 18 * blink;
  halo.material.opacity = 0.22 * stageProgress(tl, 0, 0.5) * (1 - starP) + starP * 0.5 * blink + flare * 0.6;
  halo.scale.setScalar(3 + 2 * starP + 5 * flare);

  const radius = starBurstRadius(starPrev, starP);
  if (radius > 0) {
    burstStart = time;
    burst.material.uniforms.uRadius.value = radius;
  }
  starPrev = starP;
  burst.material.uniforms.uTime.value = time;
  burst.material.uniforms.uAge.value = time - burstStart;

  controls.autoRotate = forming && tl >= FORM_END_S;
  controls.update(delta);
  composer.render();
});
