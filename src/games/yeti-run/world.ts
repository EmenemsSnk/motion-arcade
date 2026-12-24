/** The static part of the slope: snow, forest, sky and mountains. */
import * as THREE from 'three';
import { HALF_WIDTH, LENGTH, centre, cliff, ground, mulberry } from './course';
import { flat, makeFinish, makeHut, warningPost, treeGeometry, treeGeometryFar } from './models';

export const FOG = 0xe79a9c;
/** Points towards the sun, which sets ahead of the rider and to the left. */
export const SUN = new THREE.Vector3(-0.42, 0.13, -0.9).normalize();
const START = -90, END = LENGTH + 260, CHUNK = 40, ROW = 2.5;

/** World position of a spot on the slope: d metres down, x metres from the piste centre. */
export function place(d: number, x: number, h = 0, out = new THREE.Vector3()) {
  const wx = centre(d) + x;
  return out.set(wx, ground(wx, d) + h, -d);
}
export const slope = (d: number, x: number) => {
  const a = centre(d) + x;
  return Math.atan((ground(a, d + 0.8) - ground(a, d - 0.8)) / 1.6);
};

const SIDE = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.2, 11.8, 14, 17, 21, 26, 33, 43, 58, 80];
const COLS = [...SIDE.slice(1).reverse().map((v) => -v), ...SIDE];

/** Snow with fine groomed ridges on the piste and glitter up close. The `side` attribute is metres from the centre line. */
export function snowMaterial(half = HALF_WIDTH) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; varying float vSide; varying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = side; vAt = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSide; varying vec3 vAt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float far = length(vViewPosition), on = 1. - smoothstep(${(half - 0.6).toFixed(1)}, ${half.toFixed(1)}, abs(vSide));
        float ridge = abs(fract(vSide * 2.4) - .5) * 2.;
        diffuseColor.rgb *= 1. - on * .13 * smoothstep(.35, .95, ridge) * (1. - smoothstep(9., 34., far));
        vec2 cell = floor(vAt.xz * 9.);
        float spark = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb += step(.985, spark) * .5 * (1. - smoothstep(5., 22., far)) * step(length(fract(vAt.xz * 9.) - .5), .3);`);
  };
  return m;
}

function snowChunk(from: number, material: THREE.Material) {
  const rows = CHUNK / ROW + 1, n = COLS.length;
  const pos = new Float32Array(rows * n * 3), col = new Float32Array(rows * n * 3), side = new Float32Array(rows * n), idx: number[] = [];
  const piste = [new THREE.Color(0xffffff), new THREE.Color(0xe4d8ff)], bank = new THREE.Color(0xd9ccf6), c = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    const d = from + r * ROW, band = Math.round(d / ROW) & 1;
    for (let k = 0; k < n; k++) {
      const p = place(d, COLS[k]), i = (r * n + k) * 3;
      pos.set([p.x, p.y, p.z], i); side[r * n + k] = COLS[k];
      const off = Math.abs(COLS[k]) > HALF_WIDTH;
      // Grooming marks run across the piste and make the speed readable.
      c.copy(off ? bank : piste[(band + (k >> 1)) & 1]);
      if (off) c.multiplyScalar(0.94 + 0.09 * Math.sin(d * 1.7 + k * 2.3));
      col.set([c.r, c.g, c.b], i);
      if (r && k) {
        const a = (r - 1) * n + k - 1, b = a + 1, e = a + n, f = e + 1;
        if ((r + k) & 1) idx.push(a, b, f, a, f, e); else idx.push(a, b, e, b, f, e);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('side', new THREE.BufferAttribute(side, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.receiveShadow = true;
  return m;
}

export function sky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec3 v; uniform vec3 sun;
      void main() {
        vec3 n = normalize(v); float h = n.y;
        vec3 c = mix(vec3(1., .62, .36), vec3(.98, .42, .40), smoothstep(-.02, .12, h));
        c = mix(c, vec3(.62, .25, .52), smoothstep(.08, .32, h));
        c = mix(c, vec3(.20, .14, .42), smoothstep(.26, .8, h));
        float s = dot(n, sun);
        c += vec3(1., .55, .25) * pow(max(s, 0.), 22.) * .45;
        c = mix(c, vec3(1., .93, .70), smoothstep(.9978, .9983, s));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  dome.renderOrder = -10; g.add(dome);

  // Three ridges, paler with distance. The far one still catches the sun on its snow.
  const ridge = (r: number, base: number, height: number, color: number, cap: number, seed: number) => {
    const rnd = mulberry(seed), n = 72, pos: number[] = [], col: number[] = [];
    const lo = new THREE.Color(color), hi = new THREE.Color(cap);
    const top = Array.from({ length: n }, (_, i) => base + height * (0.35 + 0.65 * rnd()) * (i % 2 ? 1 : 0.55));
    const at = (i: number, y: number, k = 1) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k]; };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = top[i], b = top[j], snow = 0.6 + rnd() * 0.15;
      const am = base + (a - base) * snow, bm = base + (b - base) * snow;
      const shade = i % 2 ? 1 : 0.86;
      const quad = (p: number[][], c: THREE.Color) => { for (const v of p) { pos.push(...v); col.push(c.r * shade, c.g * shade, c.b * shade); } };
      quad([at(i, am), at(j, bm), at(j, b), at(i, am), at(j, b), at(i, a)], hi);
      quad([at(i, base - 260), at(j, base - 260), at(j, bm), at(i, base - 260), at(j, bm), at(i, am)], lo);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: false }));
    return m;
  };
  [ridge(860, -60, 190, 0xb0608f, 0xffb79a, 3), ridge(760, -90, 150, 0x7d4a8c, 0xe58fa4, 8), ridge(660, -120, 110, 0x553a78, 0x8a5a9b, 21)]
    .forEach((m, i) => { m.renderOrder = -9 + i; g.add(m); });
  return g;
}

export class World extends THREE.Group {
  private sky = sky();
  private chunks: { from: number; g: THREE.Group; near: THREE.InstancedMesh; far: THREE.InstancedMesh }[] = [];

  constructor() {
    super();
    this.add(this.sky);
    const snow = snowMaterial();
    const treeG = treeGeometry(), farG = treeGeometryFar(), treeM = flat();
    const pole = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 5); pole.translate(0, 0.8, 0);
    const poleM = new THREE.MeshStandardMaterial({ color: 0xe23d3d, roughness: 0.8 });
    const warnG = warningPost(), warnM = flat();
    const rnd = mulberry(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let from = START; from < END; from += CHUNK) {
      const g = new THREE.Group();
      g.add(snowChunk(from, snow));
      const spots: THREE.Matrix4[] = [];
      for (let i = 0; i < 52; i++) {
        const side = rnd() < 0.5 ? -1 : 1, d = from + rnd() * CHUNK, off = 13 + rnd() ** 1.5 * 62, size = 0.8 + rnd() * 0.9;
        // Clearings around both huts.
        if ((d < 14 && off < 34) || (d > LENGTH + 5 && off < 34) || cliff(d, side) > 0.05 || cliff(d - 6, side) > 0.05 || cliff(d + 6, side) > 0.05) continue;
        q.setFromAxisAngle(up, rnd() * 6);
        spots.push(new THREE.Matrix4().compose(place(d, side * off, -0.25), q, new THREE.Vector3(size, size * (0.9 + rnd() * 0.4), size)));
      }
      const trees = new THREE.InstancedMesh(treeG, treeM, spots.length);
      spots.forEach((s, i) => trees.setMatrixAt(i, s));
      trees.castShadow = true; trees.computeBoundingSphere();
      const far = new THREE.InstancedMesh(farG, treeM, spots.length);
      far.instanceMatrix = trees.instanceMatrix; far.boundingSphere = trees.boundingSphere; g.add(trees, far);
      const poles = new THREE.InstancedMesh(pole, poleM, 4);
      for (let i = 0; i < 4; i++) poles.setMatrixAt(i, m4.makeTranslation(place(from + (i >> 1) * 20, i % 2 ? 9.6 : -9.6)));
      poles.castShadow = true; poles.computeBoundingSphere(); g.add(poles);
      for (const s of [-1, 1]) {
        const at: THREE.Vector3[] = [];
        for (let d = from; d < from + CHUNK; d += 4) if (cliff(d, s) > 0.3) at.push(place(d, s * 8.7));
        if (!at.length) continue;
        const posts = new THREE.InstancedMesh(warnG, warnM, at.length);
        at.forEach((p, i) => posts.setMatrixAt(i, m4.makeRotationX(slope(-p.z, s * 8.7)).setPosition(p)));
        posts.computeBoundingSphere(); g.add(posts);
      }
      this.chunks.push({ from, g, near: trees, far }); this.add(g);
    }
    const home = makeHut(); home.position.copy(place(-17, -12.5, -0.6)); home.rotation.y = -0.35; this.add(home);
    const shelter = makeHut(); shelter.position.copy(place(LENGTH + 62, 13, -0.6)); shelter.rotation.y = Math.PI - 0.5; this.add(shelter);
    const finish = makeFinish('META'); finish.position.copy(place(LENGTH, 0)); this.add(finish);
  }

  /** Keeps the sky around the camera and only the nearby slope switched on. */
  update(cam: THREE.Vector3, d: number) {
    this.sky.position.copy(cam);
    for (const c of this.chunks) {
      c.g.visible = c.from + CHUNK > d - 75 && c.from < d + 250;
      // Full trees and tree shadows only where the player can tell.
      c.near.visible = c.from < d + 85; c.far.visible = !c.near.visible;
      c.near.castShadow = c.from + CHUNK > d - 12 && c.from < d + 45;
    }
  }
}
