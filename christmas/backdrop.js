// Polar-night snowscape behind the tree: a gradient sky dome, a layered starfield with rare meteors, a soft aurora,
// three mountain ridges, cedar silhouettes, low mist, three depths of snowfall and ice crystals at the screen edges.
// The landscape group turns with the camera's azimuth, so ridges and cedars always frame the tree from the sides and
// the aurora always hangs behind it; snow and ice crystals are positioned in screen space at fixed view depths.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const COLORS = {
  midnight: new THREE.Color('#050B18'),
  deepSea: new THREE.Color('#0B1729'),
  ice: new THREE.Color('#8BD9E8'),
  mist: new THREE.Color('#B9D9F0'),
  lilac: new THREE.Color('#A9A6E8'),
  snow: new THREE.Color('#DCEEFF'),
};

const rand = (a, b) => a + Math.random() * (b - a);
const side = () => (Math.random() < 0.5 ? -1 : 1);
const floatAttr = (values, size) => new THREE.BufferAttribute(new Float32Array(values.flat()), size);

const NOISE_GLSL = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }`;

const UV_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const SKY_FRAG = /* glsl */`
  uniform vec3 uTop, uHorizon, uGlow;
  varying vec3 vDir;
  void main() {
    float h = vDir.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(-0.05, 0.55, h));
    col += uGlow * exp(-abs(h - 0.03) * 10.0);
    gl_FragColor = vec4(col, 1.0);
  }`;

const STARS_VERT = /* glsl */`
  uniform float uTime, uPixel;
  attribute vec3 aColor;
  attribute float aSize, aPhase, aTwinkle;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float pulse = 0.5 + 0.5 * sin(uTime * (0.6 + fract(aPhase) * 1.6) + aPhase);
    vColor = aColor;
    vAlpha = 1.0 - aTwinkle + aTwinkle * pulse * pulse;
    gl_PointSize = aSize * uPixel;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const DOT_FRAG = /* glsl */`
  uniform float uSoft;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(smoothstep(0.5, 0.0, d), uSoft);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

const AURORA_FRAG = /* glsl */`
  uniform float uTime, uOpacity;
  uniform vec3 uMist, uIce, uLilac;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    float t = uTime * 0.04;
    float x = vUv.x;
    float wave = fbm(vec2(x * 2.5 + t, t * 0.7));
    float y = vUv.y - (0.16 + 0.24 * wave);
    float curtain = smoothstep(0.0, 0.05, y) * exp(-max(y, 0.0) * 3.4);
    float rays = 0.5 + 0.5 * fbm(vec2(x * 30.0 + wave * 3.0, t * 2.0));
    float bands = smoothstep(0.3, 0.75, fbm(vec2(x * 4.0 - t * 1.3, 3.1)));
    float breathe = 0.7 + 0.3 * sin(uTime * 0.22 + x * 6.0);
    float edges = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.78, x);
    vec3 col = mix(uMist, uIce, smoothstep(0.0, 0.12, y));
    col = mix(col, uLilac, smoothstep(0.12, 0.42, y));
    gl_FragColor = vec4(col, curtain * rays * bands * breathe * edges * uOpacity);
  }`;

const RIDGE_FRAG = /* glsl */`
  uniform vec3 uRock, uSnowCap, uHaze;
  uniform float uSeed, uBase, uAmp, uSoft, uCenterDip, uFloor, uWidth, uValley;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    if (vUv.y < uFloor) discard;
    float x = (vUv.x - 0.5) * uWidth;
    float sides = smoothstep(uValley * 0.5, uValley * 1.8, abs(x));
    float h = uBase + uAmp * fbm(vec2(x * 0.09 + uSeed, uSeed)) * mix(uCenterDip, 1.0, sides);
    float alpha = smoothstep(h + uSoft, h - uSoft, vUv.y);
    if (alpha <= 0.0) discard;
    float streaks = fbm(vec2(x * 0.25 + uSeed, vUv.y * 6.0));
    float cap = smoothstep(h - 0.08, h - 0.01, vUv.y) * smoothstep(0.4, 0.75, streaks);
    vec3 col = mix(uRock, uSnowCap, cap * 0.4);
    col = mix(uHaze, col, smoothstep(h - 0.3, h, vUv.y) * 0.5 + 0.5);
    gl_FragColor = vec4(col, alpha);
  }`;

const GROUND_FRAG = /* glsl */`
  uniform vec3 uNear, uFar;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    gl_FragColor = vec4(mix(uNear, uFar, smoothstep(0.08, 0.9, r)), smoothstep(1.0, 0.92, r));
  }`;

const MIST_FRAG = /* glsl */`
  uniform float uTime, uOpacity, uSeed;
  uniform vec3 uColor;
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    float drift = fbm(vec2(vUv.x * 5.0 + uTime * 0.015 + uSeed, vUv.y * 1.5 + uSeed));
    float fade = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    gl_FragColor = vec4(uColor, fade * (0.35 + 0.65 * drift) * uOpacity);
  }`;

const METEOR_FRAG = /* glsl */`
  uniform float uFade;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float width = 1.0 - abs(vUv.y - 0.5) * 2.0;
    gl_FragColor = vec4(uColor, pow(vUv.x, 3.0) * width * width * uFade);
  }`;

// Screen-space particles: position holds (x, y) in [-1.2, 1.2] view units and the view depth.
const SCREEN_SNOW_VERT = /* glsl */`
  uniform float uTime, uPixel, uAspect, uTanHalf, uYaw, uSize, uSpeed, uSway, uParallax, uOpacity;
  uniform vec3 uColor;
  attribute float aSize, aPhase, aSpeed;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float depth = position.z;
    float sy = mod(position.y + 1.2 - uTime * uSpeed * aSpeed, 2.4) - 1.2;
    float sx = position.x + sin(uTime * 0.45 * aSpeed + aPhase) * uSway + uYaw * uParallax;
    sx = mod(sx + 1.2, 2.4) - 1.2;
    gl_Position = projectionMatrix * vec4(sx * depth * uTanHalf * uAspect, sy * depth * uTanHalf, -depth, 1.0);
    gl_PointSize = uSize * aSize * uPixel / depth;
    vColor = uColor;
    vAlpha = uOpacity * smoothstep(1.2, 1.0, abs(sy));
  }`;

const ICE_VERT = /* glsl */`
  uniform float uTime, uPixel, uAspect, uTanHalf;
  uniform vec3 uColor;
  attribute float aSize, aPhase, aSpeed;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float depth = position.z;
    float sy = position.y + sin(uTime * 0.05 * aSpeed + aPhase) * 0.08;
    gl_Position = projectionMatrix * vec4(position.x * depth * uTanHalf * uAspect, sy * depth * uTanHalf, -depth, 1.0);
    float glint = pow(max(0.0, sin(uTime * aSpeed + aPhase)), 6.0);
    gl_PointSize = aSize * uPixel * (0.6 + 0.4 * glint);
    vColor = uColor;
    vAlpha = 0.5 * glint;
  }`;

const ICE_FRAG = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float rays = pow(abs(cos(atan(p.y, p.x) * 3.0)), 30.0) * smoothstep(0.5, 0.05, d);
    float core = smoothstep(0.12, 0.0, d);
    gl_FragColor = vec4(vColor, clamp(rays * 0.8 + core, 0.0, 1.0) * vAlpha);
  }`;

const backdropMaterial = (uniforms, vertexShader, fragmentShader, blending) => new THREE.ShaderMaterial({
  uniforms, vertexShader, fragmentShader, blending, transparent: true, depthWrite: false,
});

const ordered = (object, renderOrder) => {
  object.renderOrder = renderOrder;
  return object;
};

const skyDome = () => ordered(new THREE.Mesh(
  new THREE.SphereGeometry(190, 32, 16),
  new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: COLORS.midnight },
      uHorizon: { value: COLORS.deepSea },
      uGlow: { value: COLORS.lilac.clone().lerp(COLORS.mist, 0.5).multiplyScalar(0.012) },
    },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
  }),
), -30);

/** Dense faint stars plus a few brighter twinkling ones, all above the horizon. */
const starfield = (pixelRatio) => {
  const star = (bright) => {
    const dir = new THREE.Vector3().randomDirection();
    dir.y = Math.abs(dir.y) * 0.95 + 0.05;
    return {
      position: dir.normalize().multiplyScalar(rand(150, 180)).toArray(),
      color: COLORS.snow.clone().lerp(COLORS.ice, Math.random() * 0.4).multiplyScalar(bright ? rand(0.7, 1.0) : rand(0.25, 0.5)).toArray(),
      size: bright ? rand(2.2, 3.2) : rand(0.9, 1.6),
      twinkle: bright ? rand(0.6, 0.95) : rand(0, 0.3),
    };
  };
  const stars = [...Array.from({ length: 2200 }, () => star(false)), ...Array.from({ length: 70 }, () => star(true))];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', floatAttr(stars.map((s) => s.position), 3));
  g.setAttribute('aColor', floatAttr(stars.map((s) => s.color), 3));
  g.setAttribute('aSize', floatAttr(stars.map((s) => [s.size]), 1));
  g.setAttribute('aTwinkle', floatAttr(stars.map((s) => [s.twinkle]), 1));
  g.setAttribute('aPhase', floatAttr(stars.map(() => [Math.random() * 30]), 1));
  return ordered(new THREE.Points(g, backdropMaterial(
    { uTime: { value: 0 }, uPixel: { value: pixelRatio }, uSoft: { value: 1.4 } },
    STARS_VERT, DOT_FRAG, THREE.AdditiveBlending,
  )), -28);
};

const aurora = () => {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(160, 160, 72, 64, 1, true, Math.PI - 0.95, 1.9),
    backdropMaterial({
      uTime: { value: 0 }, uOpacity: { value: 0.3 },
      uMist: { value: COLORS.mist }, uIce: { value: COLORS.ice }, uLilac: { value: COLORS.lilac },
    }, UV_VERT, AURORA_FRAG, THREE.AdditiveBlending),
  );
  mesh.material.side = THREE.DoubleSide;
  mesh.position.y = 24;
  return ordered(mesh, -27);
};

const RIDGE_HEIGHT = 50;
const RIDGE_BOTTOM_Y = -40;

/** A mountain ridge drawn procedurally on a vertical plane, cut off at ground level; peaks rise toward the sides
 * and dip behind the tree. */
const ridge = (p) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(p.width, RIDGE_HEIGHT),
    backdropMaterial({
      uRock: { value: new THREE.Color(p.rock) }, uSnowCap: { value: new THREE.Color(p.snowCap) },
      uHaze: { value: COLORS.deepSea }, uSeed: { value: p.seed }, uBase: { value: p.base },
      uAmp: { value: p.amp }, uSoft: { value: p.soft }, uCenterDip: { value: 0.3 },
      uFloor: { value: (p.groundY - RIDGE_BOTTOM_Y) / RIDGE_HEIGHT }, uWidth: { value: p.width }, uValley: { value: p.valley },
    }, UV_VERT, RIDGE_FRAG, THREE.NormalBlending),
  );
  mesh.position.set(0, RIDGE_BOTTOM_Y + RIDGE_HEIGHT / 2, p.z);
  return ordered(mesh, p.renderOrder);
};

const snowfield = (groundY) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    backdropMaterial({ uNear: { value: new THREE.Color('#0e1b2e') }, uFar: { value: COLORS.deepSea } }, UV_VERT, GROUND_FRAG, THREE.NormalBlending),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = groundY - 0.06;
  return ordered(mesh, -29);
};

/** One fir silhouette: stacked tiers whose lower edges carry a frost tint, hazed toward the sky by distance. */
const cedarGeometry = (x, z, height, groundY, nearness) => {
  const tierBases = [0.12, 0.32, 0.52, 0.72].map((f) => f * height);
  const v2 = (a, b) => new THREE.Vector2(a, b);
  const trunk = new THREE.Shape([v2(-0.03 * height, 0), v2(0.03 * height, 0), v2(0.03 * height, 0.14 * height), v2(-0.03 * height, 0.14 * height)]);
  const tiers = tierBases.map((y0, i) => {
    const half = height * 0.3 * (1 - i * 0.2);
    return new THREE.Shape([v2(-half, y0), v2(half, y0), v2(0, y0 + height * (i === 3 ? 0.28 : 0.3))]);
  });
  const g = new THREE.ShapeGeometry([trunk, ...tiers]);
  const needle = new THREE.Color('#08141c').lerp(new THREE.Color('#132a33'), nearness);
  const frost = needle.clone().lerp(COLORS.mist, 0.03);
  const haze = 0.45 + 0.4 * nearness;
  const ys = Array.from(g.attributes.position.array).filter((_, i) => i % 3 === 1);
  g.setAttribute('color', floatAttr(ys.map((y) => {
    const ledge = tierBases.some((b) => Math.abs(b - y) < 1e-4);
    return COLORS.deepSea.clone().lerp(ledge ? frost : needle, haze).toArray();
  }), 3));
  g.translate(x, groundY - 0.3, z);
  return g;
};

const cedars = (groundY) => {
  const trees = Array.from({ length: 30 }, () => {
    const z = rand(-60, -16);
    return { x: side() * rand(20 - z * 0.25, 62), z, height: rand(4, 11) };
  }).sort((a, b) => a.z - b.z);
  const geometry = mergeGeometries(trees.map((t) => cedarGeometry(t.x, t.z, t.height, groundY, (t.z + 60) / 44)));
  return ordered(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })), -19);
};

const mistBand = (p) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(p.width, p.height),
    backdropMaterial({
      uTime: { value: 0 }, uOpacity: { value: p.opacity }, uSeed: { value: p.seed }, uColor: { value: COLORS.mist },
    }, UV_VERT, MIST_FRAG, THREE.NormalBlending),
  );
  mesh.position.set(0, p.groundY + p.height / 2, p.z);
  return ordered(mesh, -18);
};

const meteor = () => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    backdropMaterial({ uFade: { value: 0 }, uColor: { value: COLORS.snow } }, UV_VERT, METEOR_FRAG, THREE.AdditiveBlending),
  );
  mesh.scale.set(16, 0.22, 1);
  return ordered(mesh, -26);
};

/** Snow in screen space at fixed view depths: far and mid sit behind the tree, near passes the screen edges. */
const snowLayer = (pixelRatio, p) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', floatAttr(Array.from({ length: p.count }, () => [p.x(), rand(-1.2, 1.2), rand(p.depth[0], p.depth[1])]), 3));
  g.setAttribute('aSize', floatAttr(Array.from({ length: p.count }, () => [rand(0.6, 1.4)]), 1));
  g.setAttribute('aPhase', floatAttr(Array.from({ length: p.count }, () => [Math.random() * 30]), 1));
  g.setAttribute('aSpeed', floatAttr(Array.from({ length: p.count }, () => [rand(0.7, 1.3)]), 1));
  const points = new THREE.Points(g, backdropMaterial({
    uTime: { value: 0 }, uPixel: { value: pixelRatio }, uAspect: { value: 1 }, uTanHalf: { value: 1 }, uYaw: { value: 0 },
    uSize: { value: p.size }, uSpeed: { value: p.speed }, uSway: { value: p.sway }, uParallax: { value: p.parallax },
    uOpacity: { value: p.opacity }, uColor: { value: p.color }, uSoft: { value: p.soft },
  }, SCREEN_SNOW_VERT, DOT_FRAG, THREE.AdditiveBlending));
  points.frustumCulled = false;
  return ordered(points, p.renderOrder);
};

const iceCrystals = (pixelRatio) => {
  const n = 14;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', floatAttr(Array.from({ length: n }, () => [side() * rand(0.74, 1.0), rand(-0.75, 0.8), rand(14, 26)]), 3));
  g.setAttribute('aSize', floatAttr(Array.from({ length: n }, () => [rand(10, 18)]), 1));
  g.setAttribute('aPhase', floatAttr(Array.from({ length: n }, () => [Math.random() * 30]), 1));
  g.setAttribute('aSpeed', floatAttr(Array.from({ length: n }, () => [rand(0.25, 0.55)]), 1));
  const points = new THREE.Points(g, backdropMaterial({
    uTime: { value: 0 }, uPixel: { value: pixelRatio }, uAspect: { value: 1 }, uTanHalf: { value: 1 },
    uColor: { value: COLORS.snow.clone().lerp(COLORS.ice, 0.35) },
  }, ICE_VERT, ICE_FRAG, THREE.AdditiveBlending));
  points.frustumCulled = false;
  return ordered(points, 10);
};

export const createBackdrop = (pixelRatio, groundY) => {
  const landscape = new THREE.Group();
  const mists = [
    mistBand({ width: 200, height: 9, z: -14, opacity: 0.04, seed: 1.3, groundY }),
    mistBand({ width: 260, height: 12, z: -40, opacity: 0.05, seed: 4.1, groundY }),
    mistBand({ width: 340, height: 16, z: -75, opacity: 0.06, seed: 7.7, groundY }),
  ];
  const curtain = aurora();
  const streak = meteor();
  landscape.add(
    curtain,
    streak,
    ridge({ width: 520, z: -130, valley: 26, base: 0.63, amp: 0.28, soft: 0.008, seed: 2.0, rock: '#0a1526', snowCap: '#243954', renderOrder: -25, groundY }),
    ridge({ width: 420, z: -100, valley: 20, base: 0.62, amp: 0.3, soft: 0.005, seed: 5.0, rock: '#0f1e33', snowCap: '#3a5272', renderOrder: -24, groundY }),
    ridge({ width: 340, z: -72, valley: 14, base: 0.61, amp: 0.3, soft: 0.004, seed: 9.0, rock: '#14253c', snowCap: '#55708f', renderOrder: -23, groundY }),
    snowfield(groundY),
    cedars(groundY),
    ...mists,
  );
  const stars = starfield(pixelRatio);
  const snow = [
    snowLayer(pixelRatio, {
      count: 2600, x: () => rand(-1.2, 1.2), depth: [70, 100], size: 150, speed: 0.11, sway: 0.01, parallax: 0.05,
      opacity: 0.55, color: COLORS.snow.clone().lerp(COLORS.ice, 0.3), soft: 2.0, renderOrder: -17,
    }),
    snowLayer(pixelRatio, {
      count: 900, x: () => rand(-1.2, 1.2), depth: [52, 72], size: 170, speed: 0.06, sway: 0.03, parallax: 0.12,
      opacity: 0.6, color: COLORS.snow, soft: 1.5, renderOrder: -16,
    }),
    snowLayer(pixelRatio, {
      count: 36, x: () => side() * rand(0.6, 1.2), depth: [9, 16], size: 95, speed: 0.035, sway: 0.04, parallax: 0,
      opacity: 0.22, color: COLORS.snow, soft: 0.7, renderOrder: 10,
    }),
  ];
  const ice = iceCrystals(pixelRatio);
  return {
    objects: [skyDome(), stars, landscape, ...snow, ice],
    landscape, curtain, streak, stars, mists, snow, ice,
    meteor: { start: -100, next: rand(4, 9), origin: new THREE.Vector3(), angle: 0 },
  };
};

/** Advances every animated backdrop element and keeps the landscape facing the camera. */
export const updateBackdrop = (backdrop, time, camera, target) => {
  const yaw = Math.atan2(camera.position.x - target.x, camera.position.z - target.z);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  backdrop.landscape.rotation.y = yaw;
  backdrop.curtain.material.uniforms.uTime.value = time;
  backdrop.stars.material.uniforms.uTime.value = time;
  backdrop.mists.forEach((m) => { m.material.uniforms.uTime.value = time; });
  [...backdrop.snow, backdrop.ice].forEach((p) => {
    const u = p.material.uniforms;
    u.uTime.value = time;
    u.uAspect.value = camera.aspect;
    u.uTanHalf.value = tanHalf;
  });
  backdrop.snow.forEach((p) => { p.material.uniforms.uYaw.value = yaw; });

  const m = backdrop.meteor;
  if (time > m.next) {
    m.start = time;
    m.next = time + rand(10, 22);
    m.angle = side() > 0 ? -0.35 : Math.PI + 0.35;
    m.origin.set(rand(-70, 70), rand(32, 52), -150);
  }
  const k = (time - m.start) / 0.9;
  const visible = k >= 0 && k <= 1;
  backdrop.streak.visible = visible;
  if (!visible) return;
  backdrop.streak.position.copy(m.origin).add(new THREE.Vector3(Math.cos(m.angle), Math.sin(m.angle), 0).multiplyScalar(k * 40));
  backdrop.streak.rotation.z = m.angle;
  backdrop.streak.material.uniforms.uFade.value = Math.sin(Math.PI * k) * 0.8;
};
