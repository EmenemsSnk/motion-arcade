import { L, paint } from '../../ui/i18n';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boardTexture, spruceTexture } from '../../engine/textures';
import type { Arm } from '../../engine/motion';
import { HALF_WIDTH, RAIL, RAIL_H, mulberry } from './course';

type G = THREE.BufferGeometry;
export const flat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const mat = flat();

/** Smooth material for characters, with light from the snow around the outline that makes them stand out as solid. */
export const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
softMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
    float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
    outgoingLight += vec3(.75, .87, 1.) * rim * .3 * (.35 + .65 * clamp(normal.y * .5 + .6, 0., 1.));
    #if NUM_DIR_LIGHTS > 0
      // Against the sun the edges light up, fur and cloth alike.
      vec3 toCam = normalize(vViewPosition), toSun = directionalLights[0].direction; float edge = 1. - clamp(dot(normal, toCam), 0., 1.);
      outgoingLight += directionalLights[0].color * (diffuseColor.rgb * .7 + .3) * edge * edge * max(-dot(toSun, toCam), 0.) * smoothstep(-.35, .5, dot(normal, toSun)) * .34;
    #endif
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
/** How a tree grew: how wide, how high, how far the branches hang, how much snow lies on top. */
interface Habit { wide: number; high: number; droop: number; cap: number }
const HABITS: Habit[] = [{ wide: 1, high: 6.6, droop: 1, cap: 0.5 }, { wide: 0.66, high: 8.3, droop: 1.25, cap: 0.35 }, { wide: 1.12, high: 4.5, droop: 0.85, cap: 1 }];
function spruce(rings: number, seg: number, { wide, high: H, droop, cap }: Habit = HABITS[0]): G {
  const list: G[] = [], rnd = mulberry(rings * 7 + Math.round(H * 10));
  const paint = (g: G, color: number, u?: number) => {
    const n = g.index ? g.toNonIndexed() : g, uv = n.attributes.uv, c = new THREE.Color(color), a = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) { a.set([c.r, c.g, c.b], i * 3); if (u === undefined) uv.setXY(i, 0.012, 0.024); else uv.setX(i, uv.getX(i) + u); }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(n);
  };
  paint(at(cyl(0.12, 0.24, 1.6, 5), 0, 0.6), 0x4a3527);
  paint(at(new THREE.ConeGeometry(0.95 * wide, H - 1.3, seg > 8 ? 7 : 5), 0, 0.9 + (H - 1.3) / 2), 0x14291f);
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1), r = (1.95 * (1 - t) ** 0.85 + 0.42) * wide * (1 + (rnd() - 0.5) * 0.16), h = 1.5 * (1 - t * 0.35) * (rings < 6 ? 1.95 : 1.08) * droop * (H / 6.6) ** 0.5;
    const g = new THREE.ConeGeometry(r, h, seg, 1, true);
    // Light the branches like a rounded crown, not like a paper cone.
    const p = g.attributes.position, n = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      // No two branches reach equally far.
      if (p.getY(k) < 0 && k % (seg + 1) < seg && seg > 8) { const f = 1 + Math.sin(k * 2.7 + i * 1.9) * 0.13; p.setXYZ(k, p.getX(k) * f, p.getY(k) - (f - 1) * 0.5, p.getZ(k) * f); }
      const v = new THREE.Vector3(p.getX(k), p.getY(k) < 0 ? r * 0.35 : r * 1.2, p.getZ(k)).normalize(); n.setXYZ(k, v.x, v.y, v.z);
    }
    paint(at(g, 0, 0.85 + t * (H - 1.55) + h / 2 - 0.2, 0, (rnd() - 0.5) * 0.09, i * 1.3, (rnd() - 0.5) * 0.09), 0xffffff, i * 0.37);
  }
  if (seg > 8) paint(at(new THREE.ConeGeometry(0.13 + 0.16 * cap, 0.55 + 0.25 * cap, 7), 0, H - 0.02, 0), 0xffffff);
  return mergeGeometries(list);
}
export const treeGeometry = (kind = 0) => spruce(HABITS[kind].high > 7 ? 9 : HABITS[kind].high < 5 ? 5.5 | 0 : 7, 10, HABITS[kind]);
export const TREES = HABITS.length;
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
  const parts = [tint(at(cyl(0.42, 0.48, HALF_WIDTH * 2 + 3, 8), 0, 0.4, 0, 0, 0, Math.PI / 2), WOOD, 0.25, 4)];
  for (let i = -4; i <= 4; i++) parts.push(tint(at(box(2.1, 0.16, 0.6), i * 2.6, 0.86, 0), SNOW));
  for (const s of [-1, 1]) parts.push(tint(at(cyl(0.3, 0.3, 0.05, 8), s * (HALF_WIDTH + 1.52), 0.4, 0, 0, 0, Math.PI / 2), 0xd8a56e));
  for (const x of [-8, -1.5, 4, 9]) parts.push(tint(at(cyl(0.05, 0.12, 0.8, 4), x, 0.9, 0.2, 0.7, 0, 0.3), WOOD));
  return mesh(parts);
}

export function makeArch() {
  const parts = [tint(at(cyl(0.34, 0.42, HALF_WIDTH * 2 + 4, 7), 0, 2.2, 0, 0, 0, Math.PI / 2 - 0.02), WOOD, 0.25, 4)];
  for (const s of [-1, 1]) parts.push(tint(at(cyl(0.4, 0.55, 4.4, 7), s * (HALF_WIDTH + 1.1), 1.6, 0), WOOD, 0.2, 2));
  for (let i = -4; i <= 4; i++) {
    parts.push(tint(at(box(2, 0.18, 0.66), i * 2.6, 2.58, 0), SNOW));
    // Red pennants mark the height you have to duck under.
    parts.push(tint(at(new THREE.ConeGeometry(0.42, 0.75, 3), i * 2.5, 1.62, 0.1, Math.PI, 0, 0), i % 2 ? 0xe23d3d : 0xffd257));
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
  /** Moves with the hand. */
  readonly hand = new THREE.Group();
  constructor(len: number, up: G, low: G) {
    super();
    this.a.add(softMesh([up])); this.b.add(softMesh([low])); this.b.position.y = -len;
    this.hand.position.set(0, -0.44, -0.08); this.b.add(this.hand); this.a.add(this.b); this.add(this.a);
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
  /** What the body does by itself. edge: the lean the board has caught up with. dip: knees taking a landing. sway: arms catching the balance. */
  private edge = 0; private dip = 0; private dipV = 0; private sway = 0; private swayV = 0; private lastLean = 0; private airK = 0;
  /** Arms a fall throws about, over whatever the player does: -1 none, else 0..1 flailing. */
  flail = 0;
  /** Only for the last scene: a bib of one's own and half a cheese in the right hand. */
  readonly bib: THREE.Mesh; readonly food: THREE.Mesh;
  private boardYaw = 0; private hipYaw = 0;
  /** Skis: how far each foot is moved forward. */
  protected step = 0;

  constructor(private skis = false) {
    super();
    const JACKET = skis ? 0x1e63d6 : 0xf0572a, TRIM = skis ? 0xffffff : 0x17b0a4, PANTS = skis ? 0x1e63d6 : 0x34407c, DARK = skis ? 0x16181f : 0x20264a, HELMET = skis ? 0xff7a1a : 0x27305c, SKIN = 0xe5a981, BOOT = skis ? 0xf0f2f6 : 0xe9ecf2;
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
        soft(at(rbox(0.34, 0.05, 0.2, 0.02), 0, 0.09, z), DARK), soft(at(rbox(0.4, 0.16, 0.21, 0.075), 0.02, 0.17, z), BOOT), soft(at(loft([[0.12, 0.125, 0.115], [0.3, 0.115, 0.11], [0.38, 0.12, 0.118]], 0, 12), -0.07, 0, z), BOOT),
        soft(at(rbox(0.07, 0.035, 0.21, 0.015), 0.07, 0.215, z), DARK), soft(at(rbox(0.05, 0.26, 0.2, 0.03), -0.17, 0.24, z), DARK),
      ])));
    }
    const W = skis ? 0.8 : 1.2;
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
        // Cream shoulders, a band round the chest.
        soft(loft([[0.44, 0.279, 0.187], [0.5, 0.287, 0.185], [0.6, 0.254, 0.169], [0.67, 0.168, 0.143], [0.72, 0.1, 0.1]], 0.055, 22), 0xfff1d6), soft(loft([[0.405, 0.274, 0.188], [0.41, 0.283, 0.193], [0.445, 0.286, 0.194], [0.45, 0.276, 0.188]], 0.05, 22), TRIM),
        // The rucksack with the evidence sticking out.
        soft(at(rbox(0.33, 0.4, 0.17, 0.07), 0, 0.3, 0.255, -0.04), 0x6b4a86), soft(at(rbox(0.25, 0.17, 0.07, 0.03), 0, 0.2, 0.345, -0.04), 0x8763a6), soft(at(rbox(0.35, 0.1, 0.2, 0.045), 0, 0.475, 0.25, -0.12), 0x553a6e),
        ...[-0.09, 0.09].map((x) => soft(at(rbox(0.03, 0.3, 0.02, 0.008), x, 0.33, 0.345, -0.04), 0xffc93c)), ...[-1, 1].map((s) => soft(at(rbox(0.05, 0.42, 0.03, 0.012), s * 0.15, 0.42, -0.19, 0.08), 0x553a6e)),
        cheeseGeometry().scale(0.62, 0.62, 0.62).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.15, 0, -0.42)).setPosition(0.07, 0.62, 0.25)),
        // Zip and pockets.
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
    this.head.position.y = 0.72; if (!skis) this.head.scale.setScalar(1.14); this.torso.add(this.head);
    const limb = () => new Limb(0.34, soft(loft([[0.07, 0.05, 0.05], [0.02, 0.092, 0.096], [-0.15, 0.088, 0.09], [-0.34, 0.075, 0.078], [-0.39, 0.04, 0.04]], 0.07, 12), JACKET),
      mergeGeometries([soft(loft([[0.05, 0.04, 0.04], [0, 0.075, 0.077], [-0.14, 0.078, 0.08], [-0.25, 0.07, 0.072], [-0.27, 0.05, 0.05]], 0.07, 12), JACKET),
        soft(at(new THREE.TorusGeometry(0.06, 0.02, 6, 12), 0, -0.265, 0, Math.PI / 2), TRIM), soft(at(ball(skis ? 0.068 : 0.085, 12).scale(0.85, 1.3, 1.05), 0, -0.35, 0), skis ? DARK : TRIM), soft(at(pill(skis ? 0.024 : 0.03, 0.05), 0, -0.33, -0.08, 0.6), skis ? DARK : TRIM)]));
    this.armL = limb(); this.armR = limb();
    this.armL.position.set(skis ? -0.215 : -0.25, 0.55, 0); this.armR.position.set(skis ? 0.215 : 0.25, 0.55, 0);
    this.torso.add(this.armL, this.armR);
    this.bib = softMesh(Array.from({ length: 12 }, (_, i) => { const x = i % 3 - 1, y = Math.floor(i / 3); return soft(at(rbox(0.125, 0.125, 0.03, 0.01), x * 0.122, 0.53 - y * 0.122, -0.205 + Math.abs(x) * 0.025, 0.04), (i % 3 + y) % 2 ? 0xffffff : 0xe23d3d); })); this.bib.visible = false;
    this.food = new THREE.Mesh(cheeseGeometry().scale(0.55, 0.55, 0.55), softMat); this.food.visible = false; this.armR.hand.add(this.food);
    this.torso.add(this.bib);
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

  /** Springs of the body. Call before `pose`, with what the ride is doing. */
  live(dt: number, lean: number, speed: number, air: boolean, t: number) {
    if (dt <= 0) return;
    const { damp, clamp } = THREE.MathUtils;
    this.airK = damp(this.airK, air ? 1 : 0, 10, dt);
    // Shoulders go first, the board follows a moment later.
    this.edge = damp(this.edge, lean, 8, dt);
    const change = clamp((lean - this.lastLean) / dt, -8, 8); this.lastLean = lean;
    for (let n = Math.ceil(dt / 0.02), h = dt / n; n--;) {
      this.dipV += (-150 * this.dip - 15 * this.dipV) * h; this.dip += this.dipV * h;
      this.swayV += (-70 * this.sway - 7 * this.swayV - change * 5) * h; this.sway += this.swayV * h;
    }
    this.rumble = air ? 0 : Math.sin(t * 31) * Math.min(0.016, speed * 0.0007);
  }
  private rumble = 0;
  /** The knees take a landing at this speed downwards. */
  absorb(v: number) { this.dipV += Math.min(9, v * 1.15); this.swayV += (Math.random() < 0.5 ? -1 : 1) * Math.min(5, v * 0.5); }
  reset() { this.edge = this.dip = this.dipV = this.sway = this.swayV = this.lastLean = this.flail = this.airK = 0; }

  /** The player's arm with the body's own balancing added. The less the player does with it, the more it joins in. */
  private balance(arm: Arm, side: number, t: number): Arm {
    const { clamp } = THREE.MathUtils, hang = clamp((-arm.upper.y - 0.35) * 2, 0, 1), f = this.flail;
    // The arm on the outside of a turn rises, both spread in the air and on landing.
    const out = clamp(0.34 + Math.max(0, -side * this.edge) * 0.75 + Math.max(0, side * this.edge) * 0.22 + this.airK * 0.55 + Math.abs(this.dip) * 1.6 + side * this.sway * 0.5, 0.1, 1.5) * hang;
    const turn = (v: Arm['upper'], a: number) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) });
    const r = { upper: turn(arm.upper, side * out), lower: turn(arm.lower, side * out * 1.35) };
    if (f <= 0) return r;
    const a = t * 17 + side * 1.3, wild = (k: number) => ({ x: side * (0.55 + 0.45 * Math.cos(a + k)), y: Math.sin(a + k) }), mix = (u: Arm['upper'], v: Arm['upper']) => ({ x: u.x + (v.x - u.x) * f, y: u.y + (v.y - u.y) * f });
    return { upper: mix(r.upper, wild(0)), lower: mix(r.lower, wild(-0.9)) };
  }

  pose(lean: number, crouch: number, left: Arm, right: Arm, t: number, sit = 0) {
    this.crouch += (crouch - this.crouch) * 0.6;
    const { lerp, clamp } = THREE.MathUtils, e = this.skis ? lean : this.edge, c = clamp(this.crouch + Math.abs(e) * 0.3 - Math.abs(lean - e) * 0.22 + this.dip + this.rumble, -0.12, 1.25), hip = lerp((this.skis ? 1.02 : 0.95) - c * 0.4, 0.4, sit), yaw = this.hipYaw;
    // On edge the whole body tips into the turn and the board swings with it.
    // The hips drop inside the turn, the chest stays more upright and already looks at the next one.
    this.body.rotation.z = -e * 0.4; this.body.position.x = e * 0.14;
    this.board.rotation.set(0, this.boardYaw - e * 0.55 + this.slide * 1.25, -e * 0.5);
    const turned = this.skis ? 0 : yaw * 0.62 + this.slide * 0.5 - lean * 0.5;
    this.torso.position.set(0, hip, 0);
    this.torso.rotation.set(-0.16 - c * 0.55 + sit * 0.4 - this.grab * 0.3, turned, (e - lean) * 0.5 + e * 0.08 + this.sway * 0.1 + this.grab * 0.35, 'YXZ');
    this.head.rotation.set(c * 0.45 + this.grab * 0.3, clamp(-turned, -1.35, 1.35), lean * 0.2, 'YXZ');
    this.head.position.x = Math.sin(t * 2.1) * 0.004;
    if (!this.skis) { left = this.balance(left, -1, t); right = this.balance(right, 1, t); }
    this.armL.pose(left); this.armR.pose(right);
    if (this.grab > 0.02) { // one hand down to the edge, the other out for balance
      const g = this.grab;
      this.armR.pose({ upper: { x: lerp(right.upper.x, 0.1, g), y: lerp(right.upper.y, -1, g) }, lower: { x: lerp(right.lower.x, -0.1, g), y: lerp(right.lower.y, -1, g) } });
      this.armL.pose({ upper: { x: lerp(left.upper.x, -0.9, g), y: lerp(left.upper.y, 0.45, g) }, lower: { x: lerp(left.lower.x, -0.7, g), y: lerp(left.lower.y, 0.7, g) } });
    }
    this.legs(hip);
  }

  /** Back of the neck in the world, where the scarf is tied. */
  neck(out: THREE.Vector3) { return this.torso.localToWorld(out.set(0.05, 0.7, 0.14)); }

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

export function makeFinish() {
  const g = new THREE.Group();
  g.add(mesh([-1, 1].flatMap((s) => [
    tint(at(cyl(0.35, 0.45, 7.5, 7), s * (HALF_WIDTH + 0.6), 3.2, 0), WOOD, 0.2), tint(at(ico(0.8), s * (HALF_WIDTH + 0.6), 7.1, 0).scale(1, 1, 1), SNOW)])));
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const x = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  paint(() => {
  x.fillStyle = '#e23d3d'; x.fillRect(0, 0, 1024, 128);
  x.fillStyle = '#fff6e6'; x.font = "italic 800 100px 'Barlow Condensed', sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(L('META', 'FINISH'), 512, 70);
  for (let i = 0; i < 16; i++) for (const s of [0, 1]) if ((i + s) % 2) { x.fillRect(i % 8 * 16, s * 16 + (i > 7 ? 64 : 0), 16, 16); x.fillRect(1008 - i % 8 * 16, s * 16 + (i > 7 ? 64 : 0), 16, 16); }
  tex.needsUpdate = true;
  });
  const b = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH * 2 + 1.2, 2.8), new THREE.MeshBasicMaterial({ map: tex }));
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
