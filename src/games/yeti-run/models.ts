import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Arm } from '../../engine/motion';
import { mulberry } from './course';

type G = THREE.BufferGeometry;
export const flat = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
const mat = flat();

/** Smooth material for characters, with a sunset glow around the outline that makes them stand out as solid. */
export const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
softMat.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
    float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
    outgoingLight += vec3(1., .62, .5) * rim * .42 * (.35 + .65 * clamp(normal.y * .5 + .6, 0., 1.));
    #include <opaque_fragment>`);
};
/** Like tint, but keeps the rounded normals. */
function soft(g: G, color: number): G {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  const c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}
const softMesh = (parts: G[]) => { const m = new THREE.Mesh(mergeGeometries(parts), softMat); m.castShadow = m.receiveShadow = true; return m; };
const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);
const ball = (r: number, s = 14) => new THREE.SphereGeometry(r, s, Math.round(s * 0.7));
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 2, r);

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
const at = (g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (a: number, b: number, h: number, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
export const mesh = (parts: G[]) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = m.receiveShadow = true; return m; };

const WOOD = 0x6b4430, SNOW = 0xf3ecff, SPRUCE = 0x1f5a55;

/** A cone whose rim is cut into drooping branches. */
function bough(r: number, h: number, dip: number): G {
  const g = new THREE.ConeGeometry(r, h, 12, 1, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) continue;
    const a = Math.round((Math.atan2(p.getX(i), p.getZ(i)) / Math.PI) * 6), tip = a & 1;
    p.setXYZ(i, p.getX(i) * (tip ? 1.08 : 0.74), p.getY(i) + (tip ? -dip : dip * 0.7), p.getZ(i) * (tip ? 1.08 : 0.74));
  }
  return g;
}
export function treeGeometry(): G {
  const parts = [tint(at(cyl(0.18, 0.3, 1.3, 5), 0, 0.6), WOOD)];
  for (let i = 0; i < 4; i++) {
    const r = 1.8 - i * 0.4, y = 1.55 + i * 1.05;
    parts.push(tint(at(bough(r, 1.75, 0.2), 0, y, 0, 0, i * 0.8), [0x174a4a, 0x1c5551, 0x216059, 0x276b61][i], 0.2, i + 1));
    parts.push(tint(at(bough(r * 0.74, 1.2, 0.13), 0, y + 0.36, 0, 0, i * 0.8 + 0.26), SNOW, 0.05, i));
  }
  return mergeGeometries(parts);
}

export const makeTree = () => mesh([treeGeometry()]);

export function makeRock() {
  return mesh([
    tint(at(new THREE.DodecahedronGeometry(1.15), 0, 0.45, 0, 0.4, 0.3), 0x5d5876, 0.2, 3),
    tint(at(new THREE.DodecahedronGeometry(0.7), 0.8, 0.25, 0.3, 0.9), 0x6a6485, 0.2, 5),
    tint(at(ico(0.92, 1).scale(1, 0.42, 1), -0.05, 1.32, 0, 0, 0, 0.1), SNOW),
    tint(at(ico(0.55, 1).scale(1, 0.4, 1), 0.88, 0.82, 0.3, 0, 0, -0.2), SNOW),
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
  const parts = [tint(g, 0xc9c0ff, 0.06)];
  for (const x of [-1.9, 1.9]) {
    for (let i = 0; i < 4; i++) parts.push(tint(at(box(0.14, 0.22, 0.75), x, 0.3 + i * 0.32, 2.9 - i * 0.92, 0.33), i % 2 ? SNOW : 0xe23d3d));
  }
  parts.push(tint(at(box(3.7, 0.12, 0.16), 0, 1.3, 0), 0xe23d3d));
  return mesh(parts);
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

export class Rider extends THREE.Group {
  /** Rotates for tricks around the rider's middle. */
  readonly spin = new THREE.Group();
  private body = new THREE.Group();
  protected torso = new THREE.Group();
  protected legs: THREE.Mesh[] = [];
  protected board: THREE.Mesh;
  private armL: Limb; private armR: Limb;
  protected head: THREE.Mesh;
  private crouch = 0;

  constructor(private skis = false) {
    super();
    const JACKET = 0xff5a36, PANTS = 0x2a2f5b, SKIN = 0xf0b58c, HAT = 0xffc93c, DARK = 0x231d3a;
    // Both plank ends curl up, like the real thing.
    const plank = (w: number, len: number, x = 0, yaw = 0, colour = 0x18c2b2, tip = 0xffc93c) => {
      const g = new THREE.BoxGeometry(w, 0.07, len, 1, 1, 24), p = g.attributes.position;
      const f = new THREE.PlaneGeometry(w * 0.97, len, 1, 24).rotateX(-Math.PI / 2);
      for (const q of [p, f.attributes.position]) for (let i = 0; i < q.count; i++) {
        const k = Math.max(0, Math.abs(q.getZ(i)) / (len / 2) - 0.72) / 0.28;
        q.setY(i, q.getY(i) + k * k * 0.2 + (q === p ? 0 : 0.038)); q.setX(i, q.getX(i) * (1 - k * k * 0.35));
      }
      return [soft(at(g, x, 0.06, 0, 0, yaw), colour), soft(at(f, x, 0.06, 0, 0, yaw), tip)];
    };
    this.board = softMesh(skis
      ? [-1, 1].flatMap((s) => [...plank(0.13, 2.5, s * 0.17, 0, 0xffc93c, 0xe23d3d), soft(at(rbox(0.17, 0.24, 0.36, 0.06), s * 0.17, 0.2, 0.05), DARK)])
      : [...plank(0.46, 2.15), ...[-0.42, 0.42].map((z) => soft(at(rbox(0.42, 0.24, 0.26, 0.08), 0, 0.2, z), DARK))]);
    for (let i = 0; i < 2; i++) {
      const leg = softMesh([soft(at(pill(0.145, 0.74), 0, -0.5, 0), PANTS)]);
      this.legs.push(leg); this.body.add(leg);
    }
    this.torso.add(softMesh([
      soft(at(rbox(0.62, 0.72, 0.4, 0.17), 0, 0.4, 0), JACKET),
      soft(at(rbox(0.635, 0.13, 0.415, 0.06), 0, 0.42, 0), 0xfff1d6),
      soft(at(rbox(0.5, 0.3, 0.38, 0.13), 0, 0.04, 0), PANTS),
      ...(skis ? [soft(at(rbox(0.3, 0.3, 0.03, 0.01), 0, 0.42, 0.21), 0xffffff)] : [
        soft(at(rbox(0.44, 0.5, 0.24, 0.1), 0, 0.42, 0.28), 0x6b3fa0),
        soft(at(pill(0.09, 0.34), 0, 0.72, 0.29, 0, 0, Math.PI / 2), 0xffc93c),
        ...[-1, 1].map((s) => soft(at(rbox(0.08, 0.52, 0.46, 0.035), s * 0.19, 0.46, 0.02), 0x6b3fa0))]),
    ]));
    this.head = softMesh([
      soft(at(ball(0.21), 0, 0.2, 0), SKIN),
      ...(skis ? [soft(at(new THREE.SphereGeometry(0.245, 18, 10, 0, Math.PI * 2, 0, 1.75), 0, 0.23, 0.01), HAT), soft(at(rbox(0.05, 0.03, 0.42, 0.01), 0, 0.47, 0.03), 0xe23d3d)] : [
        soft(at(new THREE.SphereGeometry(0.235, 18, 9, 0, Math.PI * 2, 0, 1.5), 0, 0.25, 0.01), HAT),
        soft(at(new THREE.TorusGeometry(0.215, 0.055, 8, 20), 0, 0.29, 0.01, Math.PI / 2), 0xe8a92a), soft(at(ball(0.1, 10), 0, 0.53, 0), 0xffffff)]),
      soft(at(new THREE.TorusGeometry(0.205, 0.03, 6, 20), 0, 0.21, 0, Math.PI / 2), DARK),
      soft(at(rbox(0.33, 0.14, 0.12, 0.055), 0, 0.21, -0.17), DARK), soft(at(rbox(0.28, 0.09, 0.05, 0.022), 0, 0.215, -0.22), 0xff8a4c),
      soft(at(ball(0.04, 8), 0, 0.12, -0.215), 0xe59a74),
      soft(at(new THREE.TorusGeometry(0.17, 0.075, 8, 18), 0, 0.03, 0, Math.PI / 2), 0x18c2b2),
    ]);
    this.head.position.y = 0.8; this.torso.add(this.head);
    const limb = () => new Limb(0.36, soft(at(pill(0.105, 0.27), 0, -0.17, 0), JACKET),
      mergeGeometries([soft(at(pill(0.09, 0.2), 0, -0.13, 0), JACKET), soft(at(new THREE.TorusGeometry(0.085, 0.035, 6, 12), 0, -0.27, 0, Math.PI / 2), 0xfff1d6), soft(at(ball(0.125, 10), 0, -0.37, 0), DARK)]));
    this.armL = limb(); this.armR = limb();
    this.armL.position.set(-0.38, 0.66, 0); this.armR.position.set(0.38, 0.66, 0);
    this.torso.add(this.armL, this.armR);
    this.body.add(this.torso);
    this.body.position.y = this.board.position.y = -0.9;
    this.spin.add(this.body, this.board); this.spin.position.y = 0.9;
    this.add(this.spin);
  }

  pose(lean: number, crouch: number, left: Arm, right: Arm, t: number, sit = 0) {
    this.crouch += (crouch - this.crouch) * 0.3;
    const hip = THREE.MathUtils.lerp(1.0 - this.crouch * 0.42, 0.45, sit);
    this.body.rotation.z = -lean * 0.32;
    this.torso.position.set(0, hip, 0);
    this.torso.rotation.set(-0.18 - this.crouch * 0.5 + sit * 0.4, -lean * 0.25, -lean * 0.12);
    this.head.rotation.set(this.crouch * 0.45, 0, lean * 0.2);
    this.legs.forEach((leg, i) => {
      const z = this.skis ? 0 : i ? 0.42 : -0.42, foot = 0.25, len = Math.hypot(z, hip - foot);
      leg.position.set(this.skis ? (i ? 0.17 : -0.17) : 0, hip, 0); leg.scale.y = len; leg.rotation.x = Math.atan2(-z, hip - foot);
    });
    this.board.rotation.set(0, -lean * 0.5, -lean * 0.42);
    this.legs[0].rotation.y = Math.sin(t * 20) * 0.01;
    this.armL.pose(left); this.armR.pose(right);
  }
}

/** Ski jumper's body positions. */
export class Jumper extends Rider {
  /** tuck: crouched on the in-run. fly: leaning out over the skis. telemark: one foot forward on landing. */
  jump(tuck: number, fly: number, telemark: number, tilt: number, left: Arm, right: Arm, t: number) {
    this.pose(0, Math.max(tuck, telemark * 0.55), left, right, t);
    this.spin.rotation.set(-fly * 0.62, 0, -tilt * 0.7);
    this.torso.rotation.x = -0.12 - tuck * 1.05 - fly * 0.35;
    this.head.rotation.x = tuck * 0.95 + fly * 0.75;
    this.board.rotation.set(fly * 0.8, 0, 0);
    this.legs[0].rotation.x += telemark * 0.45; this.legs[1].rotation.x -= telemark * 0.45;
  }
}

export class Yeti extends THREE.Group {
  private legs: THREE.Object3D[] = [];
  private arms: THREE.Object3D[] = [];
  private body = new THREE.Group();
  private jaw: THREE.Mesh;

  constructor() {
    super();
    const FUR = 0xe9e4ff, FACE = 0x6f8fd8, DARK = 0x231d3a;
    const tufts: G[] = [], rnd = mulberry(5), N = 150;
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 1.85, r = Math.sqrt(Math.max(0.03, 1 - y * y)), a = i * 2.39996;
      const v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      if (v.z < -0.45 && y > -0.1 && Math.abs(v.x) < 0.62) continue; // leave the face free
      const g = new THREE.ConeGeometry(0.17, 0.5 + rnd() * 0.22, 6, 1, true); g.rotateX(Math.PI);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().add(new THREE.Vector3(0, -1.35, 0)).normalize());
      g.applyQuaternion(q); g.translate(v.x * 0.98, v.y * 1.12, v.z * 0.82);
      tufts.push(soft(g, [FUR, 0xf6f2ff, 0xd8cff8][i % 3]));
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
      return soft(at(new THREE.ConeGeometry(0.13, 0.36, 5, 1, true), Math.cos(a) * r, y, Math.sin(a) * r, Math.PI + Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35), i % 3 ? FUR : 0xd8cff8);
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

  animate(t: number, mode: 'run' | 'roar' | 'eat' | 'stand') {
    const k = mode === 'run' ? 1 : 0, w = t * 13;
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(w + i * Math.PI) * 0.95 * k; });
    this.body.position.y = 1.75 + Math.abs(Math.sin(w)) * 0.24 * k + (k ? 0 : Math.sin(t * 2.4) * 0.03);
    this.body.rotation.set(mode === 'run' ? -0.22 : mode === 'roar' ? 0.2 : 0, 0, Math.sin(w) * 0.09 * k);
    const [x, z] = mode === 'run' ? [1.75, 0.25] : mode === 'roar' ? [0.2, 2.35] : mode === 'eat' ? [1.9, -0.4] : [0, 0.22];
    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      a.rotation.x += (x + Math.sin(w + i * Math.PI) * 0.45 * k + (mode === 'eat' ? Math.sin(t * 16) * 0.12 : 0) - a.rotation.x) * 0.25;
      a.rotation.z += (s * z - a.rotation.z) * 0.25;
    });
    this.jaw.scale.y = mode === 'roar' ? 2.2 + Math.sin(t * 40) * 0.25 : mode === 'eat' ? 0.6 + Math.abs(Math.sin(t * 16)) : 1;
  }
}

export function makeHut() {
  const g = new THREE.Group();
  const walls: G[] = [tint(at(box(9.4, 1.6, 6.6), 0, 0.5, 0), 0x6d6788, 0.25, 8)];
  for (let i = 0; i < 7; i++) walls.push(tint(at(box(9, 0.44, 6.2), 0, 1.5 + i * 0.46, 0), i % 2 ? 0x8a5636 : 0x7a4a2e, 0.1, i));
  for (const s of [-1, 1]) {
    walls.push(tint(at(box(11, 0.28, 6.6), 0, 6.55, s * 2.05, s * 0.98), 0x4d3040, 0.15));
    walls.push(tint(at(box(11.2, 0.34, 6.4), 0, 6.82, s * 2.12, s * 0.98), SNOW, 0.04));
  }
  const tri = new THREE.Shape([new THREE.Vector2(-3.1, 0), new THREE.Vector2(3.1, 0), new THREE.Vector2(0, 4.55)]);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: 9, bevelEnabled: false });
  gable.rotateY(Math.PI / 2); gable.translate(-4.5, 4.4, 0);
  walls.push(tint(gable, 0x7a4a2e, 0.1));
  walls.push(tint(at(box(1, 2.6, 1), 2.7, 8.6, 1), 0x6d6788, 0.2), tint(at(box(1.3, 0.3, 1.3), 2.7, 9.95, 1), SNOW));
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

/** The same tree from far away, at a fifth of the triangles. */
export function treeGeometryFar(): G {
  return mergeGeometries([
    tint(at(new THREE.ConeGeometry(1.6, 3, 5), 0, 2, 0), SPRUCE, 0.2, 2),
    tint(at(new THREE.ConeGeometry(1.05, 2.9, 5), 0, 4, 0, 0, 0.6), 0x86a5ad, 0.15, 3),
  ]);
}

/** Marks the edge above a drop. */
export function warningPost(): G {
  return mergeGeometries([
    ...[0, 1, 2, 3].map((i) => tint(at(box(0.14, 0.32, 0.14), 0, 0.1 + i * 0.32), i % 2 ? 0x231d3a : 0xffc93c)),
    tint(at(box(0.05, 0.1, 4), 0, 1.05, -2), 0xe23d3d), tint(at(box(0.05, 0.1, 4), 0, 0.6, -2), 0xffc93c),
  ]);
}
