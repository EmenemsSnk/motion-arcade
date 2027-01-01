import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boardTexture, spruceTexture } from '../../engine/textures';
import type { Arm } from '../../engine/motion';
import { RAIL, RAIL_H, mulberry } from './course';

type G = THREE.BufferGeometry;
export const flat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const mat = flat();

/** Smooth material for characters, with light from the snow around the outline that makes them stand out as solid. */
export const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
softMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
    float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
    outgoingLight += vec3(.75, .87, 1.) * rim * .3 * (.35 + .65 * clamp(normal.y * .5 + .6, 0., 1.));
    #include <opaque_fragment>`);
};
/** Like tint, but keeps the rounded normals. */
export function soft(g: G, color: number): G {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  const c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}
export const softMesh = (parts: G[]) => { const m = new THREE.Mesh(mergeGeometries(parts), softMat); m.castShadow = m.receiveShadow = true; return m; };
export const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);
export const ball = (r: number, s = 14) => new THREE.SphereGeometry(r, s, Math.round(s * 0.7));
export const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);

/** Colours a primitive and drops attributes that would stop it merging. */
function tint(g: G, color: number, jitter = 0, seed = 1): G {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  const c = new THREE.Color(color), rnd = mulberry(seed), count = n.attributes.position.count;
  const a = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    const k = 1 + (rnd() - 0.5) * jitter;
    for (let j = 0; j < 3; j++) a.set([c.r * k, c.g * k, c.b * k], (i + j) * 3);
  }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  n.computeVertexNormals();
  return n;
}
export const at = (g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a: number, b: number, h: number, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
export const mesh = (parts: G[]) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = m.receiveShadow = true; return m; };

const WOOD = 0x86613f, SNOW = 0xffffff;

/** Spruce: rings of painted branches around a dark core. */
export const treeMat = () => new THREE.MeshLambertMaterial({ map: spruceTexture(), alphaTest: 0.45, vertexColors: true });
function spruce(rings: number, seg: number): G {
  const list: G[] = [], H = 6.6;
  const paint = (g: G, color: number, u?: number) => {
    const n = g.index ? g.toNonIndexed() : g, uv = n.attributes.uv, c = new THREE.Color(color), a = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) { a.set([c.r, c.g, c.b], i * 3); if (u === undefined) uv.setXY(i, 0.012, 0.024); else uv.setX(i, uv.getX(i) + u); }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(n);
  };
  paint(at(cyl(0.12, 0.24, 1.6, 5), 0, 0.6), 0x4a3527);
  paint(at(new THREE.ConeGeometry(0.95, H - 1.3, seg > 8 ? 7 : 5), 0, 0.9 + (H - 1.3) / 2), 0x14291f);
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1), r = 1.95 * (1 - t) ** 0.85 + 0.42, h = 1.5 * (1 - t * 0.35) * (rings < 6 ? 1.95 : 1.08);
    const g = new THREE.ConeGeometry(r, h, seg, 1, true);
    // Light the branches like a rounded crown, not like a paper cone.
    const p = g.attributes.position, n = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { const v = new THREE.Vector3(p.getX(k), p.getY(k) < 0 ? r * 0.35 : r * 1.2, p.getZ(k)).normalize(); n.setXYZ(k, v.x, v.y, v.z); }
    paint(at(g, 0, 0.85 + t * (H - 1.55) + h / 2 - 0.2, 0, 0, i * 1.3), 0xffffff, i * 0.37);
  }
  return mergeGeometries(list);
}
export const treeGeometry = () => spruce(7, 10);
/** The same tree from far away. */
export const treeGeometryFar = () => spruce(3, 6);
export const makeTree = () => { const m = new THREE.Mesh(treeGeometry(), treeMat()); m.castShadow = true; return m; };

/** Craggy stone, with snow lying wherever it is flat enough. */
function boulder(r: number, seed: number, x: number, y: number, z: number): G {
  const g = ico(r, 4), p = g.attributes.position, v = new THREE.Vector3(), rnd = mulberry(seed);
  // Cutting planes give it faces and edges.
  const cuts = Array.from({ length: 15 }, () => ({ n: new THREE.Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize(), d: r * (0.62 + rnd() * 0.25) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const c of cuts) { const o = v.dot(c.n) - c.d; if (o > 0) v.addScaledVector(c.n, -o); }
    v.multiplyScalar(1 + 0.03 * Math.sin(v.x * 17 + v.y * 23) * Math.sin(v.z * 19)); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const n = tint(g, 0x6b6660, 0.25, seed), nn = n.attributes.normal, col = n.attributes.color, q = n.attributes.position;
  for (let i = 0; i < q.count; i += 3) if (nn.getY(i) > 0.62) for (let k = i; k < i + 3; k++) { col.setXYZ(k, 1, 1, 1); q.setY(k, q.getY(k) + 0.05 * r); }
  return n.translate(x, y, z);
}
export function makeRock() {
  return mesh([
    boulder(1.25, 3, 0, 0.5, 0), boulder(0.75, 8, 0.95, 0.25, 0.35),
  ]);
}

export function makeLog() {
  const parts = [tint(at(cyl(0.42, 0.48, 20, 8), 0, 0.4, 0, 0, 0, Math.PI / 2), WOOD, 0.25, 4)];
  for (let i = -4; i <= 4; i++) parts.push(tint(at(box(1.7, 0.16, 0.6), i * 2.1, 0.86, 0), SNOW));
  for (const s of [-1, 1]) parts.push(tint(at(cyl(0.3, 0.3, 0.05, 8), s * 10.02, 0.4, 0, 0, 0, Math.PI / 2), 0xd8a56e));
  for (const x of [-6, -1.5, 3, 7]) parts.push(tint(at(cyl(0.05, 0.12, 0.8, 4), x, 0.9, 0.2, 0.7, 0, 0.3), WOOD));
  return mesh(parts);
}

export function makeArch() {
  const parts = [tint(at(cyl(0.34, 0.42, 21, 7), 0, 2.2, 0, 0, 0, Math.PI / 2 - 0.02), WOOD, 0.25, 4)];
  for (const s of [-1, 1]) parts.push(tint(at(cyl(0.4, 0.55, 4.4, 7), s * 9.6, 1.6, 0), WOOD, 0.2, 2));
  for (let i = -4; i <= 4; i++) {
    parts.push(tint(at(box(1.6, 0.18, 0.66), i * 2.1, 2.58, 0), SNOW));
    // Red pennants mark the height you have to duck under.
    parts.push(tint(at(new THREE.ConeGeometry(0.42, 0.75, 3), i * 1.95, 1.62, 0.1, Math.PI, 0, 0), i % 2 ? 0xe23d3d : 0xffd257));
  }
  return mesh(parts);
}

export function makeRamp() {
  const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(5, 0), new THREE.Vector2(5, 1.35), new THREE.Vector2(3, 0.55)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 3.6, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-1.8, -0.1, 5);
  const parts = [tint(g, 0xe6eefb, 0.06)];
  for (const x of [-1.9, 1.9]) {
    for (let i = 0; i < 4; i++) parts.push(tint(at(box(0.14, 0.22, 0.75), x, 0.3 + i * 0.32, 2.9 - i * 0.92, 0.33), i % 2 ? SNOW : 0xe23d3d));
  }
  parts.push(tint(at(box(3.7, 0.12, 0.16), 0, 1.3, 0), 0xe23d3d));
  return mesh(parts);
}

/** A slide rail like the ones in a snow park. Starts at the origin and runs downhill. */
export function makeRail() {
  const v = (y: number, z: number) => new THREE.Vector3(0, y, -z), L = RAIL, y = RAIL_H - 0.14, tube = (p: THREE.Vector3[], n: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'catmullrom', 0.1), n, 0.17, 10);
  const m = softMesh([
    soft(tube([v(-0.4, -0.5), v(y - 0.25, 0.05), v(y, 0.7)], 10), 0xff7a1a), soft(tube([v(y, 0.7), v(y, L - 0.7)], 2), 0x20242c), soft(tube([v(y, L - 0.7), v(y - 0.25, L - 0.05), v(-0.4, L + 0.5)], 10), 0xff7a1a),
    ...[2.5, L / 2, L - 2.5].map((z) => soft(at(cyl(0.09, 0.09, y + 0.5), 0, (y - 0.5) / 2, -z), 0x20242c)),
    soft(at(new THREE.SphereGeometry(1, 16, 8).scale(1, 0.42, 2.4), 0, -0.12, 1.5, 0.12), 0xffffff), // the kicker of snow in front
  ]);
  return m;
}

/** One metre of lift tower, stretched to fit. */
export const pylonGeometry = () => cyl(0.32, 0.5, 1, 8).translate(0, 0.5, 0);
export function chairGeometry() {
  return mergeGeometries([
    soft(at(cyl(0.05, 0.05, 2.6, 5), 0, -1.3, 0), 0x39414f), soft(at(rbox(2, 0.12, 0.6, 0.05), 0, -3, -0.1), 0xd8342f), soft(at(rbox(2, 0.75, 0.1, 0.04), 0, -2.65, 0.22), 0xd8342f),
    ...[-0.95, 0.95].map((x) => soft(at(cyl(0.04, 0.04, 0.9, 5), x, -2.75, 0.05), 0x39414f)), soft(at(cyl(0.04, 0.04, 2, 5), 0, -2.35, 0.05, 0, 0, Math.PI / 2), 0x39414f),
  ]);
}

export function makeSheep() {
  const wool = 0xfff6e6, dark = 0x2b2438, parts = [soft(at(ball(0.6).scale(1.25, 1, 1), 0, 0.85, 0), wool)];
  for (let i = 0; i < 26; i++) { // curls
    const y = 1 - (i / 25) * 1.7, q = Math.sqrt(1 - y * y), a = i * 2.4;
    parts.push(soft(at(ball(0.2 + (i % 3) * 0.03, 8), Math.cos(a) * q * 0.68, 0.87 + y * 0.52, Math.sin(a) * q * 0.54), i % 4 ? wool : 0xf0e2d8));
  }
  parts.push(
    soft(at(ball(0.27).scale(1.25, 1, 0.9), 0.98, 1.08, 0, 0, 0, -0.35), dark), soft(at(ball(0.24, 10), 0.82, 1.36, 0), wool),
    ...[-1, 1].flatMap((s) => [
      soft(at(ball(0.1, 8).scale(0.7, 0.6, 1.8), 0.84, 1.22, s * 0.32, s * 0.4), dark),
      soft(at(ball(0.085, 10), 1.13, 1.18, s * 0.14), 0xffffff), soft(at(ball(0.042, 8), 1.2, 1.18, s * 0.15), 0x120d20),
    ]),
    ...[[-0.42, -0.24], [-0.42, 0.24], [0.42, -0.24], [0.42, 0.24]].map(([x, z]) => soft(at(pill(0.075, 0.4), x, 0.27, z), dark)));
  return softMesh(parts);
}

export function cheeseGeometry(): G {
  const pts = [[0, -0.52], [0.09, -0.46], [0.16, -0.3], [0.3, -0.1], [0.3, 0.1], [0.16, 0.3], [0.09, 0.46], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [soft(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(14), 14), 0xf5ad3f)];
  for (const y of [-0.13, 0, 0.13]) parts.push(soft(at(new THREE.TorusGeometry(0.295, 0.026, 5, 14), 0, y, 0, Math.PI / 2), 0xb8671c));
  return mergeGeometries(parts);
}

/** A two-segment arm that can copy the player's real one. Hangs from its origin. */
class Limb extends THREE.Group {
  private a = new THREE.Group();
  private b = new THREE.Group();
  constructor(len: number, up: G, low: G) {
    super();
    this.a.add(softMesh([up])); this.b.add(softMesh([low])); this.b.position.y = -len;
    this.a.add(this.b); this.add(this.a);
  }
  pose(arm: Arm) {
    const u = Math.atan2(arm.upper.x, -arm.upper.y), l = Math.atan2(arm.lower.x, -arm.lower.y);
    this.a.rotation.z = u; this.b.rotation.z = l - u;
  }
}

/** A tube through elliptical rings [y, half width, half depth, z shift], with folds like in cloth. */
export function loft(rings: number[][], folds = 0, seg = 16): G {
  const pos: number[] = [], idx: number[] = [], n = rings.length;
  rings.forEach(([y, rx, rz, cz = 0], r) => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, k = 1 + folds * (Math.sin(a * 3 + y * 19) * 0.6 + Math.sin(a * 2 - y * 33 + r) * 0.4);
      pos.push(Math.sin(a) * rx * k, y, cz + Math.cos(a) * rz * k);
      if (r) { const j = (i + 1) % seg, b = (r - 1) * seg; idx.push(b + i, b + j, r * seg + i, b + j, r * seg + j, r * seg + i); }
    }
  });
  if (rings[0][0] > rings[n - 1][0]) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const DOWN = new THREE.Vector3(0, -1, 0), THIGH = 0.46, SHIN = 0.45;

export class Rider extends THREE.Group {
  /** Rotates for tricks around the rider's middle. */
  readonly spin = new THREE.Group();
  /** 0..1: hand on the board; board across a rail. */
  grab = 0; slide = 0;
  private body = new THREE.Group();
  private rig = new THREE.Group();
  protected torso = new THREE.Group();
  protected board = new THREE.Group();
  protected head: THREE.Object3D;
  private thighs: THREE.Mesh[] = []; private shins: THREE.Mesh[] = [];
  private armL: Limb; private armR: Limb;
  private crouch = 0;
  private boardYaw = 0; private hipYaw = 0;
  /** Skis: how far each foot is moved forward. */
  protected step = 0;

  constructor(private skis = false) {
    super();
    const JACKET = skis ? 0x1e63d6 : 0x7a4231, TRIM = skis ? 0xffffff : 0xff5f57, PANTS = skis ? 0x1e63d6 : 0x20232b, DARK = 0x16181f, HELMET = skis ? 0xff7a1a : 0x1b1d24, SKIN = 0xe5a981, BOOT = skis ? 0xf0f2f6 : 0xe9ecf2;
    // Rounded outline, both ends curling up.
    const plank = (w: number, len: number, x: number, color: number) => {
      const g = new THREE.BoxGeometry(w, 0.035, len, 2, 1, 40), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i) / (len / 2), k = Math.max(0, Math.abs(z) - 0.74) / 0.26, waist = skis ? 1 : 0.88 + 0.12 * Math.min(1, z * z * 1.6);
        p.setY(i, p.getY(i) + k * k * (skis ? 0.16 : 0.19)); p.setX(i, x + p.getX(i) * waist * Math.sqrt(Math.max(0.02, 1 - k ** 2.6)));
      }
      return g;
    };
    if (skis) this.board.add(softMesh([-1, 1].flatMap((s) => [soft(at(plank(0.13, 2.5, s * 0.17, 0), 0, 0.05), 0xffd21f), soft(at(rbox(0.15, 0.2, 0.34, 0.06), s * 0.17, 0.17, 0.03), BOOT)])));
    else {
      const g = plank(0.42, 2.05, 0, 0), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / 2.05, 0.5 - p.getX(i) / 0.46);
      g.translate(0, 0.05, 0);
      const deck = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.35 })); deck.castShadow = deck.receiveShadow = true;
      this.board.add(deck, softMesh([-0.42, 0.42].flatMap((z) => [
        soft(at(rbox(0.34, 0.05, 0.2, 0.02), 0, 0.09, z), DARK), soft(at(rbox(0.36, 0.13, 0.17, 0.06), 0.02, 0.16, z), BOOT), soft(at(loft([[0.12, 0.1, 0.095], [0.36, 0.085, 0.085]], 0, 12), -0.07, 0, z), BOOT),
        soft(at(rbox(0.07, 0.035, 0.21, 0.015), 0.07, 0.215, z), DARK), soft(at(rbox(0.05, 0.26, 0.2, 0.03), -0.17, 0.24, z), DARK),
      ])));
    }
    const W = skis ? 0.8 : 1;
    for (let i = 0; i < 2; i++) {
      const thigh = softMesh([soft(loft([[0.06, 0.05, 0.05], [0, 0.135 * W, 0.14 * W], [-0.2, 0.128 * W, 0.135 * W], [-THIGH, 0.1 * W, 0.105 * W], [-THIGH - 0.07, 0.05, 0.05]], 0.05), PANTS)]);
      const shin = softMesh([soft(loft([[0.08, 0.05, 0.05], [0, 0.102 * W, 0.105 * W], [-0.18, 0.105 * W, 0.11 * W], [-SHIN + 0.09, 0.125 * W, 0.125 * W], [-SHIN + 0.04, 0.118 * W, 0.118 * W]], 0.06), PANTS)]);
      this.thighs.push(thigh); this.shins.push(shin); this.rig.add(thigh, shin);
    }
    const coat = skis
      ? [[-0.1, 0.15, 0.13], [0, 0.185, 0.15], [0.2, 0.17, 0.125], [0.42, 0.215, 0.14], [0.55, 0.225, 0.13], [0.64, 0.15, 0.11], [0.72, 0.08, 0.08]]
      : [[-0.15, 0.02, 0.02], [-0.17, 0.25, 0.2], [-0.12, 0.262, 0.212], [0.02, 0.25, 0.2], [0.18, 0.238, 0.178], [0.36, 0.262, 0.182], [0.5, 0.278, 0.176], [0.6, 0.245, 0.16], [0.67, 0.16, 0.135], [0.73, 0.1, 0.1]];
    this.torso.add(softMesh([
      soft(loft(coat, skis ? 0.03 : 0.055, 22), JACKET), soft(at(ball(0.17).scale(1, 0.8, 0.85), 0, -0.04, 0), PANTS),
      ...(skis ? [soft(at(rbox(0.3, 0.3, 0.02, 0.008), 0, 0.4, 0.14, -0.05), 0xffffff), soft(at(rbox(0.3, 0.3, 0.02, 0.008), 0, 0.4, -0.145, 0.05), 0xffffff), soft(at(rbox(0.16, 0.16, 0.02, 0.005), 0, 0.4, 0.152, -0.05), 0xd8342f)] : [
        soft(loft([[-0.215, 0.235, 0.187], [-0.21, 0.258, 0.21], [-0.15, 0.262, 0.214], [-0.14, 0.24, 0.2]], 0.03, 20), TRIM),
        // Hood lying on the back, zip and pockets.
        soft(at(ball(0.17, 16).scale(1.12, 0.85, 0.62), 0, 0.62, 0.15, -0.35), TRIM), soft(at(ball(0.12, 14).scale(1.1, 0.7, 0.5), 0, 0.7, 0.16, -0.35), 0xc23f3d),
        soft(at(rbox(0.022, 0.72, 0.02, 0.008), 0, 0.22, -0.196, 0.03), TRIM), ...[-1, 1].map((s) => soft(at(rbox(0.016, 0.16, 0.02, 0.006), s * 0.14, 0.06, -0.178, 0, -s * 0.5, s * 0.35), TRIM))]),
    ]));
    const shell = new THREE.SphereGeometry(0.2, 22, 14, 0, Math.PI * 2, 0, 2.05).scale(0.96, 1.06, 1.12);
    this.head = new THREE.Group();
    const lens = new THREE.SphereGeometry(0.19, 18, 10, Math.PI * 1.13, Math.PI * 0.74, 1.18, 0.62).scale(0.98, 0.95, 1.16), lp = lens.attributes.position, lc = new Float32Array(lp.count * 3), c = new THREE.Color();
    for (let i = 0; i < lp.count; i++) c.setHSL(0.05 + 0.1 * THREE.MathUtils.smoothstep(lp.getY(i) + lp.getX(i) * 0.3, -0.07, 0.07), 0.9, 0.5).toArray(lc, i * 3);
    lens.setAttribute('color', new THREE.BufferAttribute(lc, 3));
    this.head.add(softMesh([
      soft(at(ball(0.168, 18).scale(0.92, 1.12, 1), 0, 0.2, -0.01), SKIN), soft(at(ball(0.03, 8), 0, 0.165, -0.18), 0xd9966f),
      soft(at(shell, 0, 0.245, 0.02, -0.16), HELMET), soft(at(new THREE.TorusGeometry(0.2, 0.021, 6, 26).scale(0.99, 1.12, 1.5), 0, 0.225, 0.012, Math.PI / 2 - 0.1), skis ? 0xffffff : TRIM),
      ...[-1, 1].map((s) => soft(at(ball(0.07, 10).scale(0.5, 1.1, 0.9), s * 0.175, 0.16, 0.02), DARK)),
      soft(at(loft([[-0.03, 0.12, 0.12], [0.04, 0.135, 0.135], [0.1, 0.125, 0.135, -0.01], [0.13, 0.1, 0.11, -0.01]], 0.06), 0, 0, 0), TRIM),
    ]), new THREE.Mesh(at(lens, 0, 0.225, -0.012), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide })));
    this.head.position.y = 0.72; this.torso.add(this.head);
    const limb = () => new Limb(0.34, soft(loft([[0.07, 0.05, 0.05], [0.02, 0.092, 0.096], [-0.15, 0.088, 0.09], [-0.34, 0.075, 0.078], [-0.39, 0.04, 0.04]], 0.07, 12), JACKET),
      mergeGeometries([soft(loft([[0.05, 0.04, 0.04], [0, 0.075, 0.077], [-0.14, 0.078, 0.08], [-0.25, 0.07, 0.072], [-0.27, 0.05, 0.05]], 0.07, 12), JACKET),
        soft(at(new THREE.TorusGeometry(0.06, 0.02, 6, 12), 0, -0.265, 0, Math.PI / 2), TRIM), soft(at(ball(0.068, 12).scale(0.8, 1.35, 1.05), 0, -0.35, 0), DARK), soft(at(pill(0.024, 0.05), 0, -0.33, -0.07, 0.6), DARK)]));
    this.armL = limb(); this.armR = limb();
    this.armL.position.set(skis ? -0.215 : -0.25, 0.55, 0); this.armR.position.set(skis ? 0.215 : 0.25, 0.55, 0);
    this.torso.add(this.armL, this.armR);
    this.body.add(this.torso); this.rig.add(this.body, this.board); this.rig.position.y = -0.9;
    this.spin.add(this.rig); this.spin.position.y = 0.9;
    this.add(this.spin);
    this.stance(1);
  }

  /** Which foot leads: 1 normal, -1 riding backwards. `p` runs through a 180 to the other side, `dir` says which way round. */
  stance(side: number, p = 0, dir = 1) {
    if (this.skis) return;
    this.boardYaw = (side > 0 ? 0 : Math.PI) + dir * Math.PI * p;
    // Hips stand sideways on the board. One way round the body has much further to go.
    const from = -side * 1.05, to = side * 1.05 + (dir > 0 ? (side < 0 ? Math.PI * 2 : 0) : (side > 0 ? -Math.PI * 2 : 0));
    this.hipYaw = THREE.MathUtils.lerp(from, to, p);
  }

  pose(lean: number, crouch: number, left: Arm, right: Arm, t: number, sit = 0) {
    this.crouch += (crouch - this.crouch) * 0.6;
    const { lerp, clamp } = THREE.MathUtils, c = this.crouch, hip = lerp((this.skis ? 1.02 : 0.97) - c * 0.4, 0.4, sit), yaw = this.hipYaw;
    // On edge the whole body tips into the turn and the board swings with it.
    this.body.rotation.z = -lean * 0.36; this.body.position.x = lean * 0.1;
    this.board.rotation.set(0, this.boardYaw - lean * 0.45 + this.slide * 1.25, -lean * 0.42);
    const turned = this.skis ? 0 : yaw * 0.62 + this.slide * 0.5 - lean * 0.25;
    this.torso.position.set(0, hip, 0);
    this.torso.rotation.set(-0.16 - c * 0.55 + sit * 0.4 - this.grab * 0.3, turned, -lean * 0.1 + this.grab * 0.35, 'YXZ');
    this.head.rotation.set(c * 0.45 + this.grab * 0.3, clamp(-turned, -1.35, 1.35), lean * 0.2, 'YXZ');
    this.head.position.x = Math.sin(t * 2.1) * 0.004;
    this.armL.pose(left); this.armR.pose(right);
    if (this.grab > 0.02) { // one hand down to the edge, the other out for balance
      const g = this.grab;
      this.armR.pose({ upper: { x: lerp(right.upper.x, 0.1, g), y: lerp(right.upper.y, -1, g) }, lower: { x: lerp(right.lower.x, -0.1, g), y: lerp(right.lower.y, -1, g) } });
      this.armL.pose({ upper: { x: lerp(left.upper.x, -0.9, g), y: lerp(left.upper.y, 0.45, g) }, lower: { x: lerp(left.lower.x, -0.7, g), y: lerp(left.lower.y, 0.7, g) } });
    }
    this.legs(hip);
  }

  /** Bends the knees so the boots stay in the bindings. */
  protected legs(hip: number) {
    this.board.updateMatrix(); this.body.updateMatrix();
    const face = new THREE.Vector3(-Math.sin(this.hipYaw), 0, -Math.cos(this.hipYaw)); // where the hips point
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const foot = new THREE.Vector3(this.skis ? s * 0.17 : -0.05, 0.24, this.skis ? s * this.step * 0.42 : s * 0.42).applyMatrix4(this.board.matrix);
      const top = new THREE.Vector3(s * 0.1, hip - 0.04, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.skis ? 0 : this.hipYaw).applyMatrix4(this.body.matrix);
      const line = foot.clone().sub(top), len = Math.min(line.length(), THIGH + SHIN - 0.09 - 0.01), low = SHIN - 0.09; line.normalize();
      const a = (THIGH * THIGH - low * low + len * len) / (2 * len), out = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
      // Knees go where the toes point, and apart a little.
      const bend = face.clone().addScaledVector(line, -face.dot(line)).normalize(), knee = top.clone().addScaledVector(line, a).addScaledVector(bend, out);
      this.thighs[i].position.copy(top); this.thighs[i].quaternion.setFromUnitVectors(DOWN, knee.clone().sub(top).normalize());
      this.shins[i].position.copy(knee); this.shins[i].quaternion.setFromUnitVectors(DOWN, foot.clone().sub(knee).normalize());
    }
  }
}

/** Ski jumper's body positions. */
export class Jumper extends Rider {
  /** Where the eyes are in the world. */
  eye(out: THREE.Vector3) { return this.head.localToWorld(out.set(0, 0.24, -0.16)); }
  /** Seen from inside, the head would be in the way. */
  show(head: boolean) { this.head.visible = head; }

  /** tuck: crouched on the in-run. fly: leaning out over the skis. telemark: one foot forward on landing. */
  jump(tuck: number, fly: number, telemark: number, tilt: number, left: Arm, right: Arm, t: number) {
    const c = Math.max(tuck, telemark * 0.5);
    this.pose(0, c, left, right, t);
    this.spin.rotation.set(-fly * 0.62, 0, -tilt * 0.7);
    this.torso.rotation.x = -0.12 - tuck * 1.05 - fly * 0.35;
    this.head.rotation.x = tuck * 0.95 + fly * 0.75;
    this.board.rotation.set(fly * 0.5, 0, 0); this.step = -telemark;
    this.legs(this.torso.position.y);
  }
}

export class Yeti extends THREE.Group {
  private legs: THREE.Object3D[] = [];
  private arms: THREE.Object3D[] = [];
  private body = new THREE.Group();
  private jaw: THREE.Mesh;

  constructor() {
    super();
    const FUR = 0xf4f7ff, FACE = 0x6f8fd8, DARK = 0x231d3a;
    const tufts: G[] = [], rnd = mulberry(5), N = 150;
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 1.85, r = Math.sqrt(Math.max(0.03, 1 - y * y)), a = i * 2.39996;
      const v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      if (v.z < -0.45 && y > -0.1 && Math.abs(v.x) < 0.62) continue; // leave the face free
      const g = new THREE.ConeGeometry(0.17, 0.5 + rnd() * 0.22, 6, 1, true); g.rotateX(Math.PI);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().add(new THREE.Vector3(0, -1.35, 0)).normalize());
      g.applyQuaternion(q); g.translate(v.x * 0.98, v.y * 1.12, v.z * 0.82);
      tufts.push(soft(g, [FUR, 0xffffff, 0xcfdcf2][i % 3]));
    }
    this.body.add(softMesh([
      soft(ball(1, 24).scale(1, 1.15, 0.84), FUR), ...tufts,
      soft(at(ball(0.62, 22).scale(1.02, 0.95, 0.5), 0, 0.62, -0.68), FACE),
      soft(at(ball(0.3, 14).scale(1.35, 0.7, 0.6), 0, 0.5, -0.9), 0x86a4e6), soft(at(ball(0.1, 10).scale(1.3, 0.8, 0.8), 0, 0.68, -1.08), 0x3f5597),
      ...[-1, 1].flatMap((s) => [
        soft(at(ball(0.185, 16), s * 0.24, 0.88, -0.95), 0xffffff), soft(at(ball(0.085, 12), s * 0.215, 0.87, -1.09), DARK), soft(at(ball(0.03, 8), s * 0.215 + 0.03, 0.91, -1.16), 0xffffff),
        soft(at(pill(0.06, 0.26), s * 0.25, 1.09, -1.02, 0, 0, Math.PI / 2 + s * 0.35), DARK),
        // Curved horns
        soft(at(new THREE.TorusGeometry(0.3, 0.1, 8, 10, 1.5).rotateZ(s > 0 ? -0.2 : 1.84), s * 0.36, 1.2, -0.1), 0xd9a066),
        soft(at(new THREE.ConeGeometry(0.1, 0.24, 8), s * 0.36 + s * (s > 0 ? Math.cos(1.3) : Math.cos(1.3)) * 0.3, 1.2 + Math.sin(1.3) * 0.3 + 0.03, -0.1, 0, 0, s * 1.3), 0xf6dcb0),
      ]),
      // He came for dinner: a bib.
      ...Array.from({ length: 16 }, (_, i) => { const x = i % 4 - 1.5, y = Math.floor(i / 4); return soft(at(rbox(0.205, 0.205, 0.05, 0.015), x * 0.2, 0.1 - y * 0.2, -0.97 + Math.abs(x) * 0.035 + (y > 2 ? 0.03 : 0), 0.05 + y * 0.03, -x * 0.12), (i + y) % 2 ? 0xffffff : 0xe23d3d); }),
    ]));
    this.jaw = softMesh([
      soft(rbox(0.56, 0.24, 0.16, 0.07), 0x3b1230), soft(at(ball(0.12, 10).scale(1.3, 0.4, 0.6), 0, -0.07, -0.05), 0xe2607a),
      ...[-0.18, 0.18].map((x) => soft(at(new THREE.ConeGeometry(0.06, 0.15, 7), x, 0.1, -0.08, Math.PI), 0xffffff)),
    ]);
    this.jaw.position.set(0, 0.36, -1.0); this.body.add(this.jaw);
    this.body.position.y = 1.75; this.add(this.body);
    const sleeve = (n: number, top: number, len: number, r: number) => Array.from({ length: n }, (_, i) => {
      const a = i * 2.39996, y = top - (i / n) * len;
      return soft(at(new THREE.ConeGeometry(0.13, 0.36, 5, 1, true), Math.cos(a) * r, y, Math.sin(a) * r, Math.PI + Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35), i % 3 ? FUR : 0xcfdcf2);
    });
    for (const s of [-1, 1]) {
      const arm = softMesh([
        soft(at(pill(0.25, 0.95), 0, -0.6, 0), FUR), ...sleeve(22, -0.1, 1.05, 0.25), soft(at(ball(0.3, 14).scale(1, 1.05, 0.8), 0, -1.35, 0), FACE),
        ...[-0.16, 0, 0.16].map((x) => soft(at(pill(0.08, 0.14), x, -1.6, -0.06, 0.3), FACE)),
        ...(s > 0 ? [ // and a fork
          soft(at(pill(0.045, 1.3), 0, -1.45, -0.55, Math.PI / 2), 0xd8dcf0), soft(at(pill(0.045, 0.3), 0, -1.45, -1.2, 0, 0, Math.PI / 2), 0xd8dcf0),
          ...[-0.15, 0, 0.15].map((x) => soft(at(pill(0.03, 0.34), x, -1.45, -1.4, Math.PI / 2), 0xd8dcf0))] : []),
      ]);
      arm.position.set(s * 0.95, 0.45, 0); this.body.add(arm); this.arms.push(arm);
      const leg = softMesh([soft(at(pill(0.31, 0.4), 0, -0.36, 0), FUR), ...sleeve(12, -0.2, 0.4, 0.3), soft(at(ball(0.3, 14).scale(0.95, 0.42, 1.5), 0, -0.77, -0.18), FACE),
        ...[-0.16, 0, 0.16].map((x) => soft(at(ball(0.1, 8), x, -0.79, -0.6), 0x86a4e6))]);
      leg.position.set(s * 0.45, 0.88, 0); this.add(leg); this.legs.push(leg);
    }
  }

  /** Goes up each time a foot comes down. */
  steps = 0;
  /** An arm drawn back (wind 0..1) and swung (hit 0..1). arm: -1 his left, 1 his right, 0 both over the top. */
  blow = { arm: 0, wind: 0, hit: 0 };

  animate(t: number, mode: 'run' | 'roar' | 'eat' | 'stand') {
    const k = mode === 'run' ? 1 : 0, w = t * 13;
    if (k) this.steps = Math.floor(w / Math.PI);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(w + i * Math.PI) * 0.95 * k; });
    this.body.position.y = 1.75 + Math.abs(Math.sin(w)) * 0.24 * k + (k ? 0 : Math.sin(t * 2.4) * 0.03);
    this.body.rotation.set(mode === 'run' ? -0.22 : mode === 'roar' ? 0.2 : 0, 0, Math.sin(w) * 0.09 * k);
    const [x, z] = mode === 'run' ? [1.75, 0.25] : mode === 'roar' ? [0.2, 2.35] : mode === 'eat' ? [1.9, -0.4] : [0, 0.22];
    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      a.rotation.x += (x + Math.sin(w + i * Math.PI) * 0.45 * k + (mode === 'eat' ? Math.sin(t * 16) * 0.12 : 0) - a.rotation.x) * 0.25;
      a.rotation.z += (s * z - a.rotation.z) * 0.25;
      const { arm, wind, hit } = this.blow, e = Math.sin(Math.min(1, hit) * Math.PI * 0.5);
      if (wind <= 0 || (arm && arm !== s)) { a.rotation.y = 0; return; }
      // Back and out, then across in front of him; or up over the head, then down.
      const to = arm ? [1.5 - 0.3 * e, s * (1.5 - 2.1 * e)] : [3 - 1.7 * e, s * 0.25], q = Math.min(1, wind * 1.6);
      a.rotation.x += (to[0] - a.rotation.x) * q; a.rotation.z += (to[1] - a.rotation.z) * q;
    });
    this.jaw.scale.y = mode === 'roar' ? 2.2 + Math.sin(t * 40) * 0.25 : mode === 'eat' ? 0.6 + Math.abs(Math.sin(t * 16)) : 1;
  }
}

export function makeHut() {
  const g = new THREE.Group();
  const walls: G[] = [tint(at(box(9.4, 1.6, 6.6), 0, 0.5, 0), 0x6f7179, 0.25, 8)];
  for (let i = 0; i < 7; i++) walls.push(tint(at(box(9, 0.44, 6.2), 0, 1.5 + i * 0.46, 0), i % 2 ? 0x8a5636 : 0x7a4a2e, 0.1, i));
  for (const s of [-1, 1]) {
    walls.push(tint(at(box(11, 0.28, 6.6), 0, 6.55, s * 2.05, s * 0.98), 0x4d3040, 0.15));
    walls.push(tint(at(box(11.2, 0.34, 6.4), 0, 6.82, s * 2.12, s * 0.98), SNOW, 0.04));
  }
  const tri = new THREE.Shape([new THREE.Vector2(-3.1, 0), new THREE.Vector2(3.1, 0), new THREE.Vector2(0, 4.55)]);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: 9, bevelEnabled: false });
  gable.rotateY(Math.PI / 2); gable.translate(-4.5, 4.4, 0);
  walls.push(tint(gable, 0x7a4a2e, 0.1));
  walls.push(tint(at(box(1, 2.6, 1), 2.7, 8.6, 1), 0x6f7179, 0.2), tint(at(box(1.3, 0.3, 1.3), 2.7, 9.95, 1), SNOW));
  walls.push(tint(at(box(1.7, 2.7, 0.2), 0, 1.7, -3.28), 0x3d2433));
  g.add(mesh(walls));
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const pane = (x: number, y: number, z: number, ry = 0) => {
    const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry;
    f.add(new THREE.Mesh(box(1.3, 1.1, 0.12), glow), mesh([
      tint(at(box(0.1, 1.2, 0.1), 0, 0, -0.08), 0x3d2433), tint(at(box(1.4, 0.1, 0.1), 0, 0, -0.08), 0x3d2433)]));
    g.add(f);
  };
  for (const x of [-3, 3]) pane(x, 3, -3.14);
  for (const s of [-1, 1]) for (const [y, z] of [[3, -1.4], [3, 1.4], [5.5, 0]]) pane(s * 4.55, y, z, -s * Math.PI / 2);
  return g;
}

export function makeFinish(text: string) {
  const g = new THREE.Group();
  g.add(mesh([-1, 1].flatMap((s) => [
    tint(at(cyl(0.35, 0.45, 7.5, 7), s * 9, 3.2, 0), WOOD, 0.2), tint(at(ico(0.8), s * 9, 7.1, 0).scale(1, 1, 1), SNOW)])));
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e23d3d'; x.fillRect(0, 0, 1024, 128);
  x.fillStyle = '#fff6e6'; x.font = "italic 800 100px 'Barlow Condensed', sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 512, 70);
  for (let i = 0; i < 16; i++) for (const s of [0, 1]) if ((i + s) % 2) { x.fillRect(i % 8 * 16, s * 16 + (i > 7 ? 64 : 0), 16, 16); x.fillRect(1008 - i % 8 * 16, s * 16 + (i > 7 ? 64 : 0), 16, 16); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const b = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.25), new THREE.MeshBasicMaterial({ map: tex }));
  b.position.y = 5.6;
  const back = b.clone(); back.rotation.y = Math.PI; g.add(b, back);
  return g;
}

/** Marks the edge above a drop. */
export function warningPost(): G {
  return mergeGeometries([
    ...[0, 1, 2, 3].map((i) => tint(at(box(0.14, 0.32, 0.14), 0, 0.1 + i * 0.32), i % 2 ? 0x231d3a : 0xffc93c)),
    tint(at(box(0.05, 0.1, 4), 0, 1.05, -2), 0xe23d3d), tint(at(box(0.05, 0.1, 4), 0, 0.6, -2), 0xffc93c),
  ]);
}
