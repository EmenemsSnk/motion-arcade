/** The static part of the slope: snow, forest, sky and mountains. */
import * as THREE from 'three';
import { AURORA, MORNING, groundNormals, snowMaterial } from '../../engine/outdoors';
import { makeCave, seracs } from '../../engine/ice';
import { HALF_WIDTH, Route, mulberry } from './course';
import { plant } from '../../engine/nature';
import { chairGeometry, flat, makeFinish, makeHut, pylonGeometry, softMat, warningPost } from './models';

const START = -90, CHUNK = 40, ROW = 2.5;

/** World position of a spot on the slope: d metres down, x metres from the piste centre. */
export function place(r: Route, d: number, x: number, h = 0, out = new THREE.Vector3()) {
  const wx = r.centre(d) + x;
  return out.set(wx, r.ground(wx, d) + h, -d);
}
export const slope = (r: Route, d: number, x: number) => {
  const a = r.centre(d) + x;
  return Math.atan((r.ground(a, d + 0.8) - r.ground(a, d - 0.8)) / 1.6);
};

const SIDE = [0, 1.8, 3.6, 5.4, 7.2, 9, 10.4, HALF_WIDTH + 0.5, HALF_WIDTH + 1.7, 14.3, 16.5, 19.5, 23.5, 28.5, 36, 46, 60, 82];
const COLS = [...SIDE.slice(1).reverse().map((v) => -v), ...SIDE];

function snowChunk(route: Route, from: number, material: THREE.Material) {
  const rows = CHUNK / ROW + 1, n = COLS.length;
  const pos = new Float32Array(rows * n * 3), col = new Float32Array(rows * n * 3), side = new Float32Array(rows * n), idx: number[] = [];
  const c = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    const d = from + r * ROW;
    for (let k = 0; k < n; k++) {
      const p = place(route, d, COLS[k]), i = (r * n + k) * 3;
      pos.set([p.x, p.y, p.z], i); side[r * n + k] = COLS[k];
      // Broad, uneven patches: they make the speed readable without drawing a pattern.
      c.set(0xffffff).multiplyScalar(0.965 + 0.022 * Math.sin(d * 0.31 + Math.sin(COLS[k] * 0.4) * 2) + 0.013 * Math.sin(d * 0.83 + COLS[k] * 0.7));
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
  g.setIndex(idx); groundNormals(g, (x, z) => route.ground(x, -z));
  const m = new THREE.Mesh(g, material); m.receiveShadow = true;
  return m;
}

/** The chairlift runs beside the course. `side` picks the rope going down or up. */
const LIFT = -27.5;
const cableAt = (r: Route, d: number, side: number) => new THREE.Vector3(LIFT + side * 2.1, -r.shape.pitch * d + 15 - 0.9 * Math.abs(Math.sin((d / 70) * Math.PI)), -d);
function lift(route: Route) {
  const END = route.length + 260;
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x4d5868, roughness: 0.6 }), towers: number[] = [];
  for (let d = 0; d < END - 60; d += 70) towers.push(d);
  const posts = new THREE.InstancedMesh(pylonGeometry(), dark, towers.length), m = new THREE.Matrix4();
  towers.forEach((d, i) => {
    const foot = route.ground(LIFT, d) - 1, top = -route.shape.pitch * d + 15;
    posts.setMatrixAt(i, m.makeScale(1, top - foot, 1).setPosition(LIFT, foot, -d));
  });
  posts.frustumCulled = false; g.add(posts);
  const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(5.4, 0.3, 0.4), dark, towers.length);
  towers.forEach((d, i) => arm.setMatrixAt(i, m.makeTranslation(LIFT, -route.shape.pitch * d + 15.1, -d))); arm.frustumCulled = false; g.add(arm);
  for (const side of [-1, 1]) {
    const p: number[] = [];
    for (let d = 0; d < END - 60; d += 7) { const a = cableAt(route, d, side); p.push(a.x, a.y, a.z); }
    const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.add(new THREE.Line(l, new THREE.LineBasicMaterial({ color: 0x2b3340 })));
  }
  return g;
}

export class World extends THREE.Group {
  private chairs = new THREE.InstancedMesh(chairGeometry(), softMat, 26);
  /** 0..1: how far inside a cave the rider is. */
  lit = 0;
  private chunks: { from: number; g: THREE.Group; trees: THREE.Object3D }[] = [];

  constructor(private route: Route) {
    super();
    const LENGTH = route.length, END = LENGTH + 260, cliff = (d: number, side: number) => route.cliff(d, side);
    const ice = !!route.shape.ice;
    if (!ice) this.add(this.chairs, lift(route));
    this.chairs.frustumCulled = false;
    const snow = snowMaterial(HALF_WIDTH, 0, ice ? AURORA : MORNING, ice);
    const pole = new THREE.CylinderGeometry(0.06, 0.06, 1.9, 5); pole.translate(0, 0.8, 0);
    const poleM = new THREE.MeshStandardMaterial({ color: 0xe23d3d, roughness: 0.8 });
    const warnG = warningPost(), warnM = flat();
    const rnd = mulberry(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let from = START; from < END; from += CHUNK) {
      const g = new THREE.Group();
      g.add(snowChunk(route, from, snow));
      const spots: { m: THREE.Matrix4; color: THREE.Color }[] = [];
      for (let i = 0; i < route.shape.trees; i++) {
        const side = rnd() < 0.5 ? -1 : 1, d = from + rnd() * CHUNK, off = HALF_WIDTH + 4.5 + rnd() ** 1.5 * 62, size = ice ? 0.6 + rnd() ** 2 * 2.1 : 0.8 + rnd() * 0.9;
        // Clearings around both huts.
        if ((d < 14 && off < 34) || (d > LENGTH + 5 && off < 34) || cliff(d, side) > 0.05 || cliff(d - 6, side) > 0.05 || cliff(d + 6, side) > 0.05) continue;
        if (ice && route.shape.caves!.some((c) => d > c.from - 5 && d < c.to + 5 && off < 24)) continue;
        q.setFromAxisAngle(up, rnd() * 6);
        const k = 0.82 + rnd() * 0.3;
        spots.push({ m: new THREE.Matrix4().compose(place(route, d, side * off, -0.25), q, new THREE.Vector3(size, size * (0.9 + rnd() * 0.35), size)), color: new THREE.Color(k * (0.95 + rnd() * 0.1), k, k * (0.94 + rnd() * 0.12)) });
      }
      const trees = ice ? seracs(spots.map((s) => s.m)) : plant(spots); g.add(trees);
      const poles = new THREE.InstancedMesh(pole, poleM, 4);
      for (let i = 0; i < 4; i++) poles.setMatrixAt(i, m4.makeTranslation(place(route, from + (i >> 1) * 20, (i % 2 ? 1 : -1) * (HALF_WIDTH + 1.1))));
      poles.castShadow = true; poles.computeBoundingSphere(); g.add(poles);
      for (const s of [-1, 1]) {
        const at: THREE.Vector3[] = [];
        for (let d = from; d < from + CHUNK; d += 4) if (cliff(d, s) > 0.3) at.push(place(route, d, s * (HALF_WIDTH + 0.2)));
        if (!at.length) continue;
        const posts = new THREE.InstancedMesh(warnG, warnM, at.length);
        at.forEach((p, i) => posts.setMatrixAt(i, m4.makeRotationX(slope(route, -p.z, s * (HALF_WIDTH + 0.2))).setPosition(p)));
        posts.computeBoundingSphere(); g.add(posts);
      }
      this.chunks.push({ from, g, trees }); this.add(g);
    }
    for (const c of route.shape.caves ?? []) for (let d = c.from; d < c.to; d += 47) { // in lengths, so the unseen ones are skipped
      this.add(makeCave(d, Math.min(c.to, d + 47), (a, x, h) => place(route, a, 0, h).add(new THREE.Vector3(x, 0, 0))));
    }
    const home = makeHut(); home.position.copy(place(route, -17, -12.5, -0.6)); home.rotation.y = -0.35; this.add(home);
    const shelter = makeHut(); shelter.position.copy(place(route, LENGTH + 62, 15.5, -0.6)); shelter.rotation.y = Math.PI - 0.5; this.add(shelter);
    const finish = makeFinish(); finish.position.copy(place(route, LENGTH, 0)); this.add(finish);
  }

  /** Keeps only the nearby slope switched on and the lift turning. */
  update(d: number, t: number) {
    this.lit = (this.route.shape.caves ?? []).reduce((m, c) => Math.max(m, THREE.MathUtils.smoothstep(d, c.from - 4, c.from + 14) * (1 - THREE.MathUtils.smoothstep(d, c.to - 14, c.to + 4))), 0);
    const m = new THREE.Matrix4(), first = Math.floor((d - 40) / 13);
    for (let i = 0; i < this.chairs.count; i++) {
      const up = i & 1, at = up ? (first + (i >> 1) * 2) * 13 - (t * 4) % 26 : (first + (i >> 1) * 2) * 13 + (t * 4) % 26;
      this.chairs.setMatrixAt(i, m.makeRotationZ(Math.sin(t * 1.3 + i) * 0.04).setPosition(cableAt(this.route, at, up ? 1 : -1)));
    }
    this.chairs.instanceMatrix.needsUpdate = true;
    for (const c of this.chunks) {
      c.g.visible = c.from + CHUNK > d - 75 && c.from < d + 250;
      const near = c.from + CHUNK > d - 12 && c.from < d + 45; c.trees.castShadow = near; for (const t of c.trees.children) t.castShadow = near; // only where the player can tell
    }
  }
}
