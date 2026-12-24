/** The static part of the slope: snow, forest, sky and mountains. */
import * as THREE from 'three';
import { HALF_WIDTH, LENGTH, centre, ground, mulberry } from './course';
import { flat, makeFinish, makeHut, treeGeometry } from './models';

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

function snowChunk(from: number, material: THREE.Material) {
  const rows = CHUNK / ROW + 1, n = COLS.length;
  const pos = new Float32Array(rows * n * 3), col = new Float32Array(rows * n * 3), idx: number[] = [];
  const piste = [new THREE.Color(0xffffff), new THREE.Color(0xe4d8ff)], bank = new THREE.Color(0xd9ccf6), c = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    const d = from + r * ROW, band = Math.round(d / ROW) & 1;
    for (let k = 0; k < n; k++) {
      const p = place(d, COLS[k]), i = (r * n + k) * 3;
      pos.set([p.x, p.y, p.z], i);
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
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.receiveShadow = true;
  return m;
}

function sky() {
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
  private chunks: { from: number; g: THREE.Group }[] = [];

  constructor() {
    super();
    this.add(this.sky);
    const snow = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
    const treeG = treeGeometry(), treeM = flat();
    const pole = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 5); pole.translate(0, 0.8, 0);
    const poleM = new THREE.MeshStandardMaterial({ color: 0xe23d3d, roughness: 0.8 });
    const rnd = mulberry(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let from = START; from < END; from += CHUNK) {
      const g = new THREE.Group();
      g.add(snowChunk(from, snow));
      const spots: THREE.Matrix4[] = [];
      for (let i = 0; i < 62; i++) {
        const side = rnd() < 0.5 ? -1 : 1, d = from + rnd() * CHUNK, off = 13 + rnd() ** 1.5 * 62, size = 0.8 + rnd() * 0.9;
        // Clearings around both huts.
        if ((d < 14 && off < 34) || (d > LENGTH + 5 && off < 34)) continue;
        q.setFromAxisAngle(up, rnd() * 6);
        spots.push(new THREE.Matrix4().compose(place(d, side * off, -0.25), q, new THREE.Vector3(size, size * (0.9 + rnd() * 0.4), size)));
      }
      const trees = new THREE.InstancedMesh(treeG, treeM, spots.length);
      spots.forEach((s, i) => trees.setMatrixAt(i, s));
      trees.castShadow = true; trees.computeBoundingSphere(); g.add(trees);
      const poles = new THREE.InstancedMesh(pole, poleM, 4);
      for (let i = 0; i < 4; i++) poles.setMatrixAt(i, m4.makeTranslation(place(from + (i >> 1) * 20, i % 2 ? 9.6 : -9.6)));
      poles.castShadow = true; poles.computeBoundingSphere(); g.add(poles);
      this.chunks.push({ from, g }); this.add(g);
    }
    const home = makeHut(); home.position.copy(place(-17, -12.5, -0.6)); home.rotation.y = -0.35; this.add(home);
    const shelter = makeHut(); shelter.position.copy(place(LENGTH + 62, 13, -0.6)); shelter.rotation.y = Math.PI - 0.5; this.add(shelter);
    const finish = makeFinish('META'); finish.position.copy(place(LENGTH, 0)); this.add(finish);
  }

  /** Keeps the sky around the camera and only the nearby slope switched on. */
  update(cam: THREE.Vector3, d: number) {
    this.sky.position.copy(cam);
    for (const c of this.chunks) c.g.visible = c.from + CHUNK > d - 75 && c.from < d + 250;
  }
}
