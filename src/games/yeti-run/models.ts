import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Arm } from '../../engine/motion';
import { mulberry } from './course';

type G = THREE.BufferGeometry;
export const flat = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
const mat = flat();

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

export function treeGeometry(): G {
  const parts = [tint(at(cyl(0.2, 0.3, 1.2, 5), 0, 0.6), WOOD)];
  for (let i = 0; i < 4; i++) {
    const r = 1.75 - i * 0.38, y = 1.5 + i * 1.05;
    parts.push(tint(at(new THREE.ConeGeometry(r, 1.7, 7), 0, y, 0, 0, i * 0.6), SPRUCE, 0.25, i + 1));
    parts.push(tint(at(new THREE.ConeGeometry(r * 0.66, 1.05, 7), 0, y + 0.38, 0, 0, i * 0.6), SNOW, 0.05, i));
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
  const wool = 0xfff6e6;
  return mesh([
    tint(at(ico(0.62, 1), 0, 0.85, 0).scale(1.3, 1, 1), wool, 0.08),
    tint(at(ico(0.36, 0), -0.5, 1.2, 0.12), wool), tint(at(ico(0.32, 0), 0.3, 1.3, -0.1), wool),
    tint(at(box(0.36, 0.42, 0.34), 0.98, 1.08, 0, 0, 0, -0.2), 0x2b2438),
    tint(at(box(0.08, 0.1, 0.62), 0.9, 1.26, 0), 0x2b2438),
    ...[-1, 1].map((s) => tint(at(box(0.05, 0.12, 0.1), 1.17, 1.14, s * 0.12), 0xffffff)),
    ...[[-0.45, -0.25], [-0.45, 0.25], [0.45, -0.25], [0.45, 0.25]].map(([x, z]) => tint(at(box(0.13, 0.55, 0.13), x, 0.27, z), 0x2b2438)),
  ]);
}

export function cheeseGeometry(): G {
  const pts = [[0, -0.52], [0.09, -0.46], [0.16, -0.3], [0.3, -0.1], [0.3, 0.1], [0.16, 0.3], [0.09, 0.46], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [tint(new THREE.LatheGeometry(pts, 9), 0xf2a93b, 0.12)];
  for (const y of [-0.13, 0, 0.13]) parts.push(tint(at(new THREE.TorusGeometry(0.29, 0.03, 4, 9), 0, y, 0, Math.PI / 2), 0xb8671c));
  return mergeGeometries(parts);
}

/** A two-segment arm that can copy the player's real one. Hangs from its origin. */
class Limb extends THREE.Group {
  private a = new THREE.Group();
  private b = new THREE.Group();
  constructor(len: number, up: G, low: G) {
    super();
    this.a.add(mesh([up])); this.b.add(mesh([low])); this.b.position.y = -len;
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
  private torso = new THREE.Group();
  private legs: THREE.Mesh[] = [];
  private board: THREE.Mesh;
  private armL: Limb; private armR: Limb;
  private head: THREE.Mesh;
  private crouch = 0;

  constructor() {
    super();
    const JACKET = 0xff5a36, PANTS = 0x2a2f5b, SKIN = 0xf0b58c, HAT = 0xffc93c, DARK = 0x231d3a;
    this.board = mesh([
      tint(at(box(0.46, 0.07, 1.7), 0, 0.06, 0), 0x18c2b2),
      tint(at(box(0.44, 0.07, 0.34), 0, 0.12, -0.98, 0.42), 0x18c2b2),
      tint(at(box(0.44, 0.07, 0.34), 0, 0.12, 0.98, -0.42), 0xffc93c),
      tint(at(box(0.47, 0.02, 0.4), 0, 0.105, 0), 0xffc93c),
      ...[-0.42, 0.42].map((z) => tint(at(box(0.4, 0.2, 0.26), 0, 0.2, z), DARK)),
    ]);
    for (let i = 0; i < 2; i++) {
      const leg = mesh([tint(at(box(0.25, 1, 0.27), 0, -0.5, 0), PANTS, 0.1)]);
      this.legs.push(leg); this.body.add(leg);
    }
    this.torso.add(mesh([
      tint(at(box(0.62, 0.68, 0.36), 0, 0.4, 0), JACKET, 0.1),
      tint(at(box(0.64, 0.14, 0.38), 0, 0.42, 0), 0xfff1d6),
      tint(at(box(0.5, 0.2, 0.34), 0, 0.02, 0), PANTS),
      tint(at(box(0.42, 0.46, 0.2), 0, 0.42, 0.27), 0x6b3fa0, 0.1),
      tint(at(box(0.44, 0.12, 0.22), 0, 0.62, 0.27), 0xffc93c),
    ]));
    this.head = mesh([
      tint(at(box(0.36, 0.36, 0.36), 0, 0.2, 0), SKIN),
      tint(at(box(0.41, 0.2, 0.41), 0, 0.38, 0), HAT, 0.08),
      tint(at(ico(0.13), 0, 0.56, 0), 0xffffff),
      tint(at(box(0.4, 0.13, 0.08), 0, 0.22, -0.18), DARK),
      tint(at(box(0.44, 0.13, 0.42), 0, 0.02, 0), 0x18c2b2),
    ]);
    this.head.position.y = 0.8; this.torso.add(this.head);
    const limb = () => new Limb(0.36, tint(at(box(0.19, 0.42, 0.2), 0, -0.17, 0), JACKET),
      mergeGeometries([tint(at(box(0.17, 0.32, 0.18), 0, -0.15, 0), JACKET), tint(at(box(0.21, 0.2, 0.22), 0, -0.38, 0), DARK)]));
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
      const z = i ? 0.42 : -0.42, foot = 0.25, len = Math.hypot(z, hip - foot);
      leg.position.set(0, hip, 0); leg.scale.y = len; leg.rotation.x = Math.atan2(-z, hip - foot);
    });
    this.board.rotation.set(0, -lean * 0.5, -lean * 0.42);
    this.legs[0].rotation.y = Math.sin(t * 20) * 0.01;
    this.armL.pose(left); this.armR.pose(right);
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
    const tufts: G[] = [];
    const rnd = mulberry(5);
    for (let i = 0; i < 46; i++) {
      const y = 1 - (i / 45) * 1.75, r = Math.sqrt(Math.max(0.05, 1 - y * y)), a = i * 2.4;
      const v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const g = new THREE.ConeGeometry(0.2, 0.55 + rnd() * 0.25, 4); g.rotateX(Math.PI);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().add(new THREE.Vector3(0, -1.5, 0)).normalize());
      g.applyQuaternion(q); g.translate(v.x * 0.98, v.y * 1.12, v.z * 0.8);
      tufts.push(tint(g, i % 3 ? FUR : 0xcfc6f7));
    }
    this.body.add(mesh([
      tint(ico(1, 1).scale(1, 1.15, 0.82), FUR, 0.08), ...tufts,
      tint(at(ico(0.62, 1).scale(1, 0.95, 0.5), 0, 0.62, -0.68), FACE, 0.08),
      ...[-1, 1].flatMap((s) => [
        tint(at(ico(0.17, 1), s * 0.24, 0.82, -0.98), 0xffffff), tint(at(ico(0.08), s * 0.22, 0.82, -1.13), DARK),
        tint(at(box(0.34, 0.09, 0.12), s * 0.24, 1.03, -1.02, 0, 0, -s * -0.35), DARK),
        tint(at(new THREE.ConeGeometry(0.13, 0.5, 5), s * 0.5, 1.45, -0.1, 0, 0, -s * 0.4), 0xd9a066),
      ]),
      // He came for dinner: a bib.
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => tint(at(box(0.27, 0.23, 0.06), (i % 3 - 1) * 0.27, 0.02 - Math.floor(i / 3) * 0.22, -0.95, 0.12), i % 2 ? 0xffffff : 0xe23d3d)),
    ]));
    this.jaw = mesh([
      tint(at(box(0.56, 0.24, 0.16), 0, 0, 0), 0x3b1230),
      ...[-0.18, 0, 0.18].map((x) => tint(at(new THREE.ConeGeometry(0.06, 0.14, 4), x, 0.12, -0.08, Math.PI), 0xffffff)),
    ]);
    this.jaw.position.set(0, 0.42, -0.98); this.body.add(this.jaw);
    this.body.position.y = 1.75; this.add(this.body);
    for (const s of [-1, 1]) {
      const arm = mesh([
        tint(at(cyl(0.24, 0.34, 1.35, 6), 0, -0.6, 0), FUR, 0.12), tint(at(ico(0.36), 0, -1.35, 0), FACE),
        ...(s > 0 ? [ // and a fork
          tint(at(cyl(0.05, 0.05, 1.3, 5), 0, -1.45, -0.55, Math.PI / 2), 0xd8dcf0), tint(at(box(0.36, 0.06, 0.08), 0, -1.45, -1.2), 0xd8dcf0),
          ...[-0.15, 0, 0.15].map((x) => tint(at(box(0.05, 0.05, 0.36), x, -1.45, -1.4), 0xd8dcf0))] : []),
      ]);
      arm.position.set(s * 0.95, 0.45, 0); this.body.add(arm); this.arms.push(arm);
      const leg = mesh([tint(at(cyl(0.34, 0.3, 0.8, 6), 0, -0.4, 0), FUR, 0.1), tint(at(box(0.5, 0.2, 0.85), 0, -0.78, -0.18), FACE)]);
      leg.position.set(s * 0.45, 0.88, 0); this.add(leg); this.legs.push(leg);
    }
  }

  animate(t: number, mode: 'run' | 'roar' | 'eat' | 'stand') {
    const k = mode === 'run' ? 1 : 0, w = t * 13;
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(w + i * Math.PI) * 0.95 * k; });
    this.body.position.y = 1.75 + Math.abs(Math.sin(w)) * 0.24 * k + (k ? 0 : Math.sin(t * 2.4) * 0.03);
    this.body.rotation.set(mode === 'run' ? -0.22 : mode === 'roar' ? 0.2 : 0, 0, Math.sin(w) * 0.09 * k);
    const [x, z] = mode === 'run' ? [-1.75, 0.25] : mode === 'roar' ? [-0.2, 2.35] : mode === 'eat' ? [-2.05, -0.45] : [0, 0.22];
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
