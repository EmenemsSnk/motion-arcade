/** Glacier ice: towers, chunks, the roof of a cave and the inside of a crevasse. All of it is drawn in code. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NOISE = `
  float ih(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float in3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(ih(i), ih(i + vec3(1, 0, 0)), f.x), mix(ih(i + vec3(0, 1, 0)), ih(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ih(i + vec3(0, 0, 1)), ih(i + vec3(1, 0, 1)), f.x), mix(ih(i + vec3(0, 1, 1)), ih(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;

/** Old ice is blue because light travels far inside it. `glow` is how much comes through from behind. */
function make(glow: number, snow: boolean) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, side: glow > 0.5 ? THREE.DoubleSide : THREE.FrontSide });
  m.customProgramCacheKey = () => `ice ${glow} ${snow}`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUpN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 stand = modelMatrix;
      #ifdef USE_INSTANCING
        stand = modelMatrix * instanceMatrix;
      #endif
      vAt = (stand * vec4(position, 1.)).xyz; vUpN = normalize(mat3(stand) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt, vUpN; vec3 ice; float lie; ${NOISE}`)
      .replace('#include <map_fragment>', `
        vec3 q = vAt * .55; float a = in3(q), b = in3(q * 3.1 + 5.), c = in3(q * vec3(8., 15., 8.));
        // Layers of old winters, and white cracks running across them.
        float layer = smoothstep(.35, .65, in3(vec3(vAt.x * .12, vAt.y * 2.4 + a * 2., vAt.z * .12))), frost = smoothstep(.42, .75, in3(q * .7 + 30.)), crack = smoothstep(.016, 0., abs(a - .5)) * frost * .8 + smoothstep(.02, 0., abs(b - .52)) * frost * .3;
        ice = mix(vec3(.07, .21, .36), vec3(.44, .66, .78), a * .4 + b * .25 + layer * .45); ice = mix(ice, vec3(.84, .92, .97), clamp(crack + c * .2 + frost * .38, 0., 1.));
        lie = ${snow ? 'smoothstep(.45, .72, vUpN.y + (b - .5) * .3)' : '0.'}; diffuseColor.rgb = mix(ice, vec3(.93, .96, 1.), lie);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .95, lie);')
      .replace('#include <normal_fragment_maps>', `vec3 dn = vec3(in3(q * 2.3 + 1.) - .5, in3(q * 2.3 + 9.) - .5, in3(q * 2.3 + 17.) - .5); normal = normalize(normal + (viewMatrix * vec4(dn, 0.)).xyz * .9 * (1. - lie));`)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
        outgoingLight += (ice * vec3(.4, .7, .95) * ${glow.toFixed(2)} + vec3(.35, .6, .8) * rim * .22) * (1. - lie);
        #include <opaque_fragment>`);
  };
  return m;
}
let solid: THREE.Material | undefined, roof: THREE.Material | undefined, bare: THREE.Material | undefined;
export const iceMaterial = () => solid ??= make(0.2, true);
/** Without snow on top: fresh breaks, chunks and icicles. */
export const freshIce = () => bare ??= make(0.28, false);
const roofMaterial = () => roof ??= make(0.55, false);

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** A tower of ice, broken off along flat faces: a prism cut by random planes. Stands on the origin, about `h` high. */
export function seracGeometry(seed: number, r = 1.1, h = 4.6) {
  const g = new THREE.CylinderGeometry(r * 0.7, r, h, 20, 9).toNonIndexed(), p = g.attributes.position, v = new THREE.Vector3();
  const planes = Array.from({ length: 11 }, (_, i) => {
    const a = hash(seed + i) * Math.PI * 2, up = i < 8 ? (hash(seed + i + 40) - 0.35) * 0.55 : 0.9 + hash(seed + i + 9) * 0.9;
    return { n: new THREE.Vector3(Math.cos(a), up, Math.sin(a)).normalize(), d: i < 8 ? r * (0.58 + hash(seed + i + 70) * 0.32) : h * (0.28 + hash(seed + i + 21) * 0.14) };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const k of planes) { const over = v.dot(k.n) - k.d; if (over > 0) v.addScaledVector(k.n, -over); }
    v.y += h / 2 - 0.3; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
export function makeSerac() { const m = new THREE.Mesh(seracGeometry(3), iceMaterial()); m.castShadow = m.receiveShadow = true; return m; }
/** Towers in a few draw calls. */
export function seracs(list: THREE.Matrix4[]) {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const mine = list.filter((_, i) => i % 3 === k); if (!mine.length) continue;
    const m = new THREE.InstancedMesh(seracGeometry(k * 31 + 5, 1.3, 5.4), iceMaterial(), mine.length); mine.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
  }
  return g;
}

/** Icicles of different lengths hanging from a line. */
function icicles(n: number, wide: number, long: number, seed: number) {
  return Array.from({ length: n }, (_, i) => {
    const l = long * (0.25 + hash(seed + i) ** 2), g = new THREE.ConeGeometry(0.05 + l * 0.07, l, 7).toNonIndexed(); g.deleteAttribute('uv');
    return g.rotateX(Math.PI).translate(-wide + ((i + hash(seed + i + 9) * 0.8) / n) * wide * 2, -l / 2, (hash(seed + i + 5) - 0.5) * 0.4);
  });
}
/** A bridge of ice to duck under. */
export function makeIceArch(half: number) {
  const beam = new THREE.CylinderGeometry(0.55, 0.55, half * 2 + 5, 9, 26).toNonIndexed().rotateZ(Math.PI / 2), p = beam.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = 0.75 + 0.4 * hash(Math.round(x * 2)) + Math.max(0, Math.abs(x) - half) * 0.35; p.setXYZ(i, x, 2.45 + p.getY(i) * k + Math.sin(x * 1.3) * 0.12, p.getZ(i) * k); }
  beam.deleteAttribute('uv'); beam.computeVertexNormals();
  const legs = [-1, 1].map((s) => seracGeometry(s * 7 + 20, 1.5, 5).translate(s * (half + 1.9), -0.6, 0));
  const m = new THREE.Mesh(mergeGeometries([beam, ...legs]), iceMaterial()), drops = new THREE.Mesh(mergeGeometries(icicles(34, half + 0.6, 0.75, 4)).translate(0, 2.05, 0), freshIce());
  m.castShadow = m.receiveShadow = true; m.add(drops); return m;
}

/** A stretch of cave: a vault of ice over the piste from d = a to b. `place` gives the world position of a spot beside the centre line. */
export function makeCave(a: number, b: number, place: (d: number, x: number, h: number) => THREE.Vector3) {
  const STEP = 3, rows = Math.ceil((b - a) / STEP) + 1, N = 26, pos: number[] = [], idx: number[] = [], out: number[] = [];
  const W = 15.5, H = 11.5, at = (i: number, k: number, thick: number) => {
    const d = Math.min(b, a + i * STEP), t = (k / N) * Math.PI, rough = (hash(i * 31 + k) - 0.5) * 1.5 + Math.sin(d * 0.13 + k) * 0.7, edge = (i === 0 || i === rows - 1 ? 1.2 : 0) * hash(k + i);
    return place(d, -Math.cos(t) * (W + rough * 0.5 + thick), Math.max(-1, Math.sin(t) ** 0.72 * (H + rough + edge) + thick * Math.sin(t) - 0.8));
  };
  for (const thick of [0, 2.6]) for (let i = 0; i < rows; i++) for (let k = 0; k <= N; k++) { const p = at(i, k, thick); (thick ? out : pos).push(p.x, p.y, p.z); }
  const n = N + 1;
  for (let i = 1; i < rows; i++) for (let k = 1; k <= N; k++) { const q = (i - 1) * n + k - 1, r = q + 1, s = q + n, u = s + 1; idx.push(q, r, u, q, u, s); }
  const shell = (list: number[], m: THREE.Material) => { let g: THREE.BufferGeometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return new THREE.Mesh(g, m); };
  const g = new THREE.Group(), inside = shell(pos, roofMaterial()), top = shell(out, capMaterial()); g.add(inside, top);
  // The thickness of the roof shows at both mouths.
  for (const i of [0, rows - 1]) {
    const rim: number[] = [], o = i * n * 3; for (let k = 0; k < N; k++) { const v = (l: number[], j: number) => l.slice(o + j * 3, o + j * 3 + 3); rim.push(...v(pos, k), ...v(pos, k + 1), ...v(out, k + 1), ...v(pos, k), ...v(out, k + 1), ...v(out, k)); }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3)); r.computeVertexNormals(); g.add(new THREE.Mesh(r, roofMaterial()));
  }
  const drops: THREE.BufferGeometry[] = [];
  for (let d = a + 1; d < b; d += 2.2) for (let j = 0; j < (d < a + 4 || d > b - 4 ? 9 : 2); j++) {
    const k = 4 + Math.floor(hash(d * 3 + j * 17) * (N - 8)), i = Math.min(rows - 1, Math.round((d - a) / STEP)), p = at(i, k, 0), l = 0.5 + hash(d + j) ** 2 * 2.1, c = new THREE.ConeGeometry(0.08 + l * 0.07, l, 7).toNonIndexed(); c.deleteAttribute('uv');
    drops.push(c.rotateX(Math.PI).translate(p.x, p.y - l / 2 + 0.2, p.z));
  }
  g.add(new THREE.Mesh(mergeGeometries(drops), freshIce()));
  return g;
}
let cap: THREE.Material | undefined;
const capMaterial = () => cap ??= new THREE.MeshLambertMaterial({ color: 0xeaf1ff, side: THREE.DoubleSide });

/** A crevasse across the piste. It is a flat piece of ground that shows the walls below it, worked out per pixel from where the eye is. Starts at the origin and gapes `len` metres downhill. */
export function makeCrack(half: number, len: number) {
  const W = half + 14, g = new THREE.PlaneGeometry(W * 2, len + 1.2, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.045, -len / 2);
  const m = new THREE.ShaderMaterial({
    fog: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), len: { value: len }, wide: { value: half } },
    vertexShader: 'varying vec3 vP, vE, vA; \n#include <fog_pars_vertex>\n void main() { vP = position; vA = (modelMatrix * vec4(position, 1.)).xyz; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition; \n#include <fog_vertex>\n }',
    fragmentShader: `varying vec3 vP, vE, vA; uniform float len, wide; \n#include <fog_pars_fragment>\n ${NOISE}
      float near(float x) { return (in3(vec3(x * .9, 1., vA.z * .0)) - .5) * .9 + (in3(vec3(x * 3.1, 4., 0.)) - .5) * .35; }
      void main() {
        float taper = smoothstep(wide + 13., wide + 1., abs(vP.x));
        float a = near(vP.x) * .55, b = len * taper + near(vP.x + 40.) * .55; // the two lips, as distances downhill
        float z = -vP.z, in_ = min(z - a, b - z); if (in_ < -.28) discard;
        vec3 dir = normalize(vP - vE); dir.y = min(dir.y, -.02);
        // Down to whichever wall the eye meets first.
        float t = dir.z < 0. ? (-b - vP.z) / dir.z : (-a - vP.z) / dir.z; t = max(t, 0.); vec3 hit = vP + dir * t; float shard = in3(vec3(vP.x * 1.1, 0., 2.)) * .8 + in3(vec3(vP.x * 4., 0., 5.)) * .35, deep = -hit.y * (.55 + shard) * (1. + length(vP - vE) * .14); // darker from afar than it would be, to be seen in time
        float n = in3(hit * vec3(1.3, .8, 1.) + 3.), l = in3(vec3(hit.x * .2, hit.y * 3. + n * 1.5, 1.)), v = smoothstep(.05, 0., abs(in3(hit * 1.7) - .5));
        vec3 c = mix(vec3(.30, .58, .76), vec3(.03, .17, .36), smoothstep(0., 1.1, deep)); c = mix(c, vec3(.003, .012, .04), smoothstep(.5, 3.4, deep));
        c *= .72 + .36 * l + .3 * v * exp(-deep * .4); c = mix(c, vec3(.9, .95, 1.), smoothstep(.5, .0, deep + (in3(vec3(hit.x * 2.2, 3., 7.)) - .5) * 1.6) * .6);
        float lip = smoothstep(.02, -.1, b - z) + smoothstep(-.14, -.2, z - a); c = mix(c, vec3(.74, .81, .95), min(lip, 1.));
        gl_FragColor = vec4(c, smoothstep(-.28, -.08, in_)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n }`,
  });
  return new THREE.Mesh(g, m);
}
