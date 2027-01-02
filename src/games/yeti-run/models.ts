import { BODY, gust, restPose, wardrobe } from './body';
import { L, paint } from '../../ui/i18n';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boardTexture } from '../../engine/textures';
import { barkMaterial, makeBoulder, trunk } from '../../engine/nature';
import type { Arm } from '../../engine/motion';
import { HALF_WIDTH, RAIL, RAIL_H, mulberry } from './course';

type G = THREE.BufferGeometry;
export const flat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const mat = flat();

/** Smooth material for characters, with light from the snow around the outline that makes them stand out as solid. */
export const softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
softMat.onBeforeCompile = (sh) => {
  // Creases and weave, so that cloth, wool and skin do not look like plastic. Drawn into the normals only.
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vOwn;
    float h3(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(1, 0);
      return mix(mix(mix(h3(i), h3(i + e.xyy), f.x), mix(h3(i + e.yxy), h3(i + e.xxy), f.x), f.y), mix(mix(h3(i + e.yyx), h3(i + e.xyx), f.x), mix(h3(i + e.yxx), h3(i + 1.), f.x), f.y), f.z); }
    float crease(vec3 p) { float a = n3(p * vec3(9., 15., 9.)), b = n3(p * vec3(21., 34., 21.) + a * 2.); return (1. - abs(a * 2. - 1.)) * .011 + (1. - abs(b * 2. - 1.)) * .004; }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float near = 1. - smoothstep(7., 16., length(vViewPosition));
        if (near > 0.) {
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); float c0 = crease(vOwn), hx = crease(vOwn + dFdx(vOwn)) - c0, hy = crease(vOwn + dFdy(vOwn)) - c0;
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * near * 1.5);
        } }`);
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

export function makeRock() {
  const g = new THREE.Group(), a = makeBoulder(), b = makeBoulder();
  a.scale.setScalar(0.95); a.position.set(-0.15, -0.35, 0); b.scale.set(0.55, 0.5, 0.55); b.position.set(1.05, -0.2, 0.45); b.rotation.y = 2.2;
  g.add(a, b); return g;
}

/** Snow lying along a trunk from -x to x: thick here, thin there. */
function snowAlong(x: number, r: number, seed: number) {
  const rnd = mulberry(seed), rings: number[][] = [], n = Math.round(x * 2.6);
  for (let i = 0; i <= n; i++) { const k = i === 0 || i === n ? 0.05 : 0.72 + rnd() * 0.5; rings.push([-x + (i / n) * 2 * x, 0.11 * k, r * 0.85 * Math.min(1, k)]); }
  return soft(loft(rings, 0.05, 10).rotateZ(-Math.PI / 2), SNOW);
}
const woody = (parts: G[]) => { const m = new THREE.Mesh(mergeGeometries(parts), barkMaterial()); m.castShadow = m.receiveShadow = true; return m; };

export function makeLog() {
  const g = new THREE.Group(), wide = HALF_WIDTH + 1.5, parts = [at(trunk(0.42, 0.48, wide * 2), 0, 0.4, 0, 0, 0, Math.PI / 2)];
  for (const x of [-8, -1.5, 4, 9]) parts.push(at(trunk(0.05, 0.12, 0.8), x, 0.9, 0.2, 0.7, 0, 0.3));
  g.add(woody(parts), softMesh([
    at(snowAlong(wide - 0.2, 0.42, 5), 0, 0.81, 0),
    ...[-1, 1].map((s) => soft(at(cyl(0.3, 0.3, 0.05, 14), s * (wide + 0.02), 0.4, 0, 0, 0, Math.PI / 2), 0xb88a58)),
  ]));
  return g;
}

export function makeArch() {
  const g = new THREE.Group(), flags: G[] = [];
  // Red pennants mark the height you have to duck under.
  for (let i = -4; i <= 4; i++) flags.push(tint(at(new THREE.ConeGeometry(0.42, 0.75, 3), i * 2.5, 1.62, 0.1, Math.PI, 0, 0), i % 2 ? 0xc92f2f : 0xf0b93a));
  g.add(woody([at(trunk(0.34, 0.42, HALF_WIDTH * 2 + 4), 0, 2.2, 0, 0, 0, Math.PI / 2 - 0.02), ...[-1, 1].map((s) => at(trunk(0.4, 0.55, 4.4), s * (HALF_WIDTH + 1.1), 1.6, 0))]),
    softMesh([at(snowAlong(HALF_WIDTH + 1.8, 0.36, 9), 0, 2.55, 0, 0, 0, -0.02)]), mesh(flags));
  return g;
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

/** Where the lift turns round: a wheel under a roof, open towards -z where the chairs come and go. The origin is at the height of the rope. */
export function makeStation() {
  const g = new THREE.Group(), steel = 0x4d5868, wood = 0x5e412e;
  g.add(softMesh([
    soft(at(cyl(2.1, 2.1, 0.22, 28), 0, 0, 1.2), 0x39414f), soft(at(cyl(2.25, 2.25, 0.08, 28), 0, 0.12, 1.2), 0xb9bec6), soft(at(cyl(0.3, 0.3, 1.5, 10), 0, 0.5, 1.2), steel),
    ...[-3.6, 3.6].flatMap((x) => [-2.2, 4.4].map((z) => soft(at(box(0.34, 9, 0.34), x, -3, z), steel))),
    soft(at(box(8.6, 0.25, 9.4), 0, 1.5, 1.1), steel), soft(at(box(9, 0.45, 9.8), 0, 1.85, 1.1), 0xf3f6fb), soft(at(box(8.6, 0.8, 0.2), 0, 1.15, -3.5), 0xa8322c),
    soft(at(box(7.2, 9, 0.25), 0, -3, 4.5), wood), soft(at(box(0.25, 9, 3), 3.6, -3, 3), wood), soft(at(box(0.25, 9, 3), -3.6, -3, 3), wood),
  ]));
  return g;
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
  const parts = [soft(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(14), 14), 0xd9973f)];
  for (const y of [-0.13, 0, 0.13]) parts.push(soft(at(new THREE.TorusGeometry(0.295, 0.026, 5, 14), 0, y, 0, Math.PI / 2), 0x9a5a22));
  return mergeGeometries(parts);
}

/** A two-segment arm that can copy the player's real one. Hangs from its origin. */
class Limb extends THREE.Group {
  readonly a = new THREE.Group();
  readonly b = new THREE.Group();
  /** Moves with the hand. */
  readonly hand = new THREE.Group();
  constructor(len: number, up?: G, low?: G) {
    super();
    if (up) this.a.add(softMesh([up])); if (low) this.b.add(softMesh([low])); this.b.position.y = -len;
    this.hand.position.set(0, low ? -0.44 : -0.4, -0.08); this.b.add(this.hand); this.a.add(this.b); this.add(this.a);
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

const THIGH = 0.46, SHIN = 0.45;
/** A bone hanging along `down`, its front (-z) towards `front`. */
function aim(o: THREE.Object3D, down: THREE.Vector3, front: THREE.Vector3) {
  const y = down.normalize().negate(), z = front.clone().negate().addScaledVector(y, front.dot(y)).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
}

/** Clothes, and whatever else makes a character. */
export interface Look { jacket?: number; pants?: number; helmet?: number | null; skin?: number; trim?: number; bib?: number; boot?: number; glove?: number; ski?: number; /** Worn on the head and on the back. */ head?: () => G[]; torso?: () => G[] }

export class Rider extends THREE.Group {
  /** Rotates for tricks around the rider's middle. */
  readonly spin = new THREE.Group();
  /** 0..1: hand on the board; board across a rail. */
  grab = 0; slide = 0;
  protected body = new THREE.Group();
  private rig = new THREE.Group();
  protected torso = new THREE.Group();
  protected board = new THREE.Group();
  protected head!: THREE.Object3D;
  private thighs: THREE.Object3D[] = []; private shins: THREE.Object3D[] = [];
  /** Turns with the hips; the trousers hang on it. */
  private pelvis = new THREE.Group();
  protected armL!: Limb; protected armR!: Limb;
  private crouch = 0;
  /** What the body does by itself. edge: the lean the board has caught up with. dip: knees taking a landing. sway: arms catching the balance. */
  private edge = 0; private dip = 0; private dipV = 0; private sway = 0; private swayV = 0; private lastLean = 0; private airK = 0;
  /** Arms a fall throws about, over whatever the player does: -1 none, else 0..1 flailing. */
  flail = 0;
  /** Only for the last scene: half a cheese in the right hand. */
  food!: THREE.Mesh;
  private boardYaw = 0; private hipYaw = 0;
  /** Skis: how far each foot is moved forward. */
  protected step = 0;

  /** Each ski with its boot turns by itself; without the plank only the boot is left. */
  protected feet: THREE.Group[] = []; protected planks: THREE.Mesh[] = [];

  constructor(private skis = false, look: Look = {}) {
    super();
    const JACKET = look.jacket ?? 0x1a4f9c, TRIM = look.trim ?? 0xe9ebee, PANTS = look.pants ?? 0x1b3f7c, DARK = 0x16181f, HELMET = look.helmet ?? 0xd8dadd, SKIN = look.skin ?? 0xd09a76, BOOT = look.boot ?? 0xd5d8dd, BIB = look.bib ?? 0xd6d9dd, SKI = look.ski ?? 0xc9a227;
    // A board has two rounded ends curling up. A jumping ski is flat and cut straight at the back; only its tip (towards -z) is round and rises.
    const plank = (w: number, len: number, x: number, color: number) => {
      const g = new THREE.BoxGeometry(w, 0.035, len, 2, 1, 40), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i) / (len / 2), k = Math.max(0, (skis ? -z : Math.abs(z)) - (skis ? 0.8 : 0.74)) / (skis ? 0.2 : 0.26), waist = skis ? 1 : 0.88 + 0.12 * Math.min(1, z * z * 1.6);
        p.setY(i, p.getY(i) + k * k * (skis ? 0.2 : 0.19)); p.setX(i, x + p.getX(i) * waist * Math.sqrt(Math.max(0.02, 1 - k ** 2.6)));
      }
      return g;
    };
    if (skis) for (const s of [-1, 1]) {
      const f = new THREE.Group(), p = softMesh([soft(at(plank(0.125, 2.5, 0, 0), 0, 0.05, -0.1), SKI), soft(at(rbox(0.11, 0.012, 0.9, 0.004), 0, 0.071, -0.75), 0x1c1e22), soft(at(rbox(0.07, 0.03, 0.36, 0.01), 0, 0.085, 0.02), 0x1c1e22)]);
      f.add(p, softMesh([soft(at(rbox(0.13, 0.13, 0.33, 0.055), 0, 0.145, 0), BOOT), soft(loft([[0.14, 0.075, 0.09, 0.05], [0.3, 0.078, 0.085, 0.045], [0.4, 0.085, 0.09, 0.04]], 0, 12), BOOT), soft(at(rbox(0.135, 0.03, 0.05, 0.012), 0, 0.2, -0.02), 0x1c1e22)]));
      f.position.x = s * 0.17; this.feet.push(f); this.planks.push(p); this.board.add(f);
    }
    else {
      const g = plank(0.42, 2.05, 0, 0), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / 2.05, 0.5 - p.getX(i) / 0.46);
      g.translate(0, 0.05, 0);
      const deck = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.35 })); deck.castShadow = deck.receiveShadow = true;
      this.board.add(deck, ...[-1, 1].map((z) => { const b = wardrobe().piece('boot'); b.position.set(0, 0.09, z * 0.42); b.rotation.y = Math.PI - z * 0.16; return b; }));
      this.outfit(); this.finish(); return;
    }
    const W = 0.8;
    for (let i = 0; i < 2; i++) {
      const thigh = softMesh([soft(loft([[0.06, 0.05, 0.05], [0, 0.135 * W, 0.14 * W], [-0.2, 0.128 * W, 0.135 * W], [-THIGH, 0.1 * W, 0.105 * W], [-THIGH - 0.07, 0.05, 0.05]], 0.05), PANTS)]);
      const shin = softMesh([soft(loft([[0.08, 0.05, 0.05], [0, 0.102 * W, 0.105 * W], [-0.18, 0.105 * W, 0.11 * W], [-SHIN + 0.09, 0.125 * W, 0.125 * W], [-SHIN + 0.04, 0.118 * W, 0.118 * W]], 0.06), PANTS)]);
      this.thighs.push(thigh); this.shins.push(shin); this.rig.add(thigh, shin);
    }
    const coat = [[-0.1, 0.15, 0.13], [0, 0.185, 0.15], [0.2, 0.17, 0.125], [0.42, 0.215, 0.14], [0.55, 0.225, 0.13], [0.64, 0.15, 0.11], [0.72, 0.08, 0.08]];
    this.torso.add(softMesh([
      soft(loft(coat, 0.03, 22), JACKET), soft(at(ball(0.17).scale(1, 0.8, 0.85), 0, -0.04, 0), PANTS),
      soft(loft([[0.22, 0.178, 0.133], [0.24, 0.184, 0.139], [0.42, 0.224, 0.149], [0.52, 0.231, 0.142], [0.53, 0.222, 0.13]], 0.03, 22), BIB), soft(at(rbox(0.17, 0.15, 0.016, 0.005), 0, 0.38, 0.146, -0.03), 0x8e1f1b), soft(at(rbox(0.17, 0.15, 0.016, 0.005), 0, 0.38, -0.146, 0.03), 0x8e1f1b), ...(look.torso?.() ?? []),
    ]));
    const shell = new THREE.SphereGeometry(0.2, 22, 14, 0, Math.PI * 2, 0, 2.05).scale(0.96, 1.06, 1.12);
    this.head = new THREE.Group();
    const lens = new THREE.SphereGeometry(0.19, 18, 10, Math.PI * 1.13, Math.PI * 0.74, 1.18, 0.62).scale(0.98, 0.95, 1.16), lp = lens.attributes.position, lc = new Float32Array(lp.count * 3), c = new THREE.Color();
    for (let i = 0; i < lp.count; i++) c.setHSL(0.05 + 0.1 * THREE.MathUtils.smoothstep(lp.getY(i) + lp.getX(i) * 0.3, -0.07, 0.07), 0.9, 0.5).toArray(lc, i * 3);
    lens.setAttribute('color', new THREE.BufferAttribute(lc, 3));
    this.head.add(softMesh([
      soft(at(ball(0.168, 18).scale(0.92, 1.12, 1), 0, 0.2, -0.01), SKIN), soft(at(ball(0.03, 8), 0, 0.165, -0.18), 0xd9966f),
      ...(look.head?.() ?? []), ...(look.helmet === null ? [] : [soft(at(shell, 0, 0.245, 0.02, -0.16), HELMET)]), soft(at(new THREE.TorusGeometry(0.2, 0.021, 6, 26).scale(0.99, 1.12, 1.5), 0, 0.225, 0.012, Math.PI / 2 - 0.1), 0x1c1e22),
      ...[-1, 1].map((s) => soft(at(ball(0.07, 10).scale(0.5, 1.1, 0.9), s * 0.175, 0.16, 0.02), DARK)),
      soft(at(loft([[-0.03, 0.12, 0.12], [0.04, 0.135, 0.135], [0.1, 0.125, 0.135, -0.01], [0.13, 0.1, 0.11, -0.01]], 0.06), 0, 0, 0), TRIM),
    ]), new THREE.Mesh(at(lens, 0, 0.225, -0.012), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide })));
    this.head.position.y = 0.72; this.torso.add(this.head);
    const limb = () => new Limb(0.34, soft(loft([[0.07, 0.05, 0.05], [0.02, 0.092, 0.096], [-0.15, 0.088, 0.09], [-0.34, 0.075, 0.078], [-0.39, 0.04, 0.04]], 0.07, 12), JACKET),
      mergeGeometries([soft(loft([[0.05, 0.04, 0.04], [0, 0.075, 0.077], [-0.14, 0.078, 0.08], [-0.25, 0.07, 0.072], [-0.27, 0.05, 0.05]], 0.07, 12), JACKET),
        soft(at(new THREE.TorusGeometry(0.06, 0.02, 6, 12), 0, -0.265, 0, Math.PI / 2), TRIM), soft(at(ball(0.068, 12).scale(0.85, 1.3, 1.05), 0, -0.35, 0), DARK), soft(at(pill(0.024, 0.05), 0, -0.33, -0.08, 0.6), DARK)]));
    this.armL = limb(); this.armR = limb();
    this.armL.position.set(-0.215, 0.55, 0); this.armR.position.set(0.215, 0.55, 0);
    this.finish();
  }

  /** The snowboarder's clothes, made in Blender, on the joints below. */
  private outfit() {
    const w = wardrobe(), { shoulder: [sx, sy], elbow, wrist, neck, hip } = BODY;
    this.armL = new Limb(elbow); this.armR = new Limb(elbow); this.armL.position.set(-sx, sy, 0); this.armR.position.set(sx, sy, 0);
    for (const [l, s] of [[this.armL, -1], [this.armR, 1]] as const) { const g = w.piece('glove'); g.position.y = -wrist; g.scale.x = s; l.b.add(g); }
    this.head = new THREE.Group(); const h = w.piece('head'); h.position.y = -hip - neck; this.head.add(h); this.head.position.y = neck; this.torso.add(this.head);
    for (let i = 0; i < 2; i++) { const t = new THREE.Group(), c = new THREE.Group(); this.thighs.push(t); this.shins.push(c); this.rig.add(t, c); }
    const [tl, tr] = this.thighs, [cl, cr] = this.shins, joints = [this.torso, this.armL.a, this.armL.b, this.armR.a, this.armR.b, this.pelvis, tl, cl, tr, cr], rest = restPose();
    this.body.add(this.pelvis); this.rig.add(...['jacket', 'pants', 'pack'].map((k) => w.cloth(k, joints, rest)));
    // The evidence sticking out of the rucksack.
    const cheese = softMesh([cheeseGeometry()]); cheese.scale.setScalar(0.3); cheese.position.set(0.05, 0.53, 0.235); cheese.rotation.set(0.15, 0, -0.42); this.torso.add(cheese);
  }
  private finish() {
    this.torso.add(this.armL, this.armR);
    this.food = new THREE.Mesh(cheeseGeometry().scale(0.5, 0.5, 0.5), softMat); this.food.visible = false; this.armR.hand.add(this.food);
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
    gust.uGust.value = Math.min(0.011, speed * 0.0005); gust.uWave.value = (gust.uWave.value + dt * (8 + speed * 1.6)) % (Math.PI * 200);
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
    this.head.position.x = Math.sin(t * 2.1) * 0.004; this.pelvis.position.y = hip; this.pelvis.rotation.y = yaw;
    if (!this.skis) { left = this.balance(left, -1, t); right = this.balance(right, 1, t); }
    this.armL.pose(left); this.armR.pose(right); this.armL.rotation.x = this.armR.rotation.x = 0;
    if (this.grab > 0.02) { // one hand down to the edge, the other out for balance
      const g = this.grab;
      this.armR.pose({ upper: { x: lerp(right.upper.x, 0.1, g), y: lerp(right.upper.y, -1, g) }, lower: { x: lerp(right.lower.x, -0.1, g), y: lerp(right.lower.y, -1, g) } });
      this.armL.pose({ upper: { x: lerp(left.upper.x, -0.9, g), y: lerp(left.upper.y, 0.45, g) }, lower: { x: lerp(left.lower.x, -0.7, g), y: lerp(left.lower.y, 0.7, g) } });
    }
    this.legs(hip);
  }

  /** Back of the neck in the world, where the scarf is tied. */
  neck(out: THREE.Vector3) { return this.torso.localToWorld(out.set(0.05, this.skis ? 0.7 : 0.62, 0.13)); }

  /** Bends the knees so the boots stay in the bindings. */
  protected legs(hip: number) {
    this.board.updateMatrix(); this.body.updateMatrix();
    const face = new THREE.Vector3(-Math.sin(this.hipYaw), 0, -Math.cos(this.hipYaw)); // where the hips point
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const foot = this.skis ? new THREE.Vector3(0, 0.24, 0.02) : new THREE.Vector3(-0.05, 0.24, s * 0.42);
      if (this.skis) { const f = this.feet[i]; f.position.z = s * this.step * 0.42; f.updateMatrix(); foot.applyMatrix4(f.matrix); }
      foot.applyMatrix4(this.board.matrix);
      const top = new THREE.Vector3(s * 0.1, hip - 0.04, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.skis ? 0 : this.hipYaw).applyMatrix4(this.body.matrix);
      const line = foot.clone().sub(top), len = Math.min(line.length(), THIGH + SHIN - 0.09 - 0.01), low = SHIN - 0.09; line.normalize();
      const a = (THIGH * THIGH - low * low + len * len) / (2 * len), out = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
      // Knees go where the toes point, and apart a little.
      const bend = face.clone().addScaledVector(line, -face.dot(line)).normalize(), knee = top.clone().addScaledVector(line, a).addScaledVector(bend, out);
      this.thighs[i].position.copy(top); aim(this.thighs[i], knee.clone().sub(top), bend);
      this.shins[i].position.copy(knee); aim(this.shins[i], foot.clone().sub(knee), bend);
    }
  }
}

/** Ski jumper's body positions. */
export class Jumper extends Rider {
  /** Where the eyes are in the world. */
  eye(out: THREE.Vector3) { return this.head.localToWorld(out.set(0, 0.24, -0.16)); }
  /** Seen from inside, the head would be in the way. */
  show(head: boolean) { this.head.visible = head; }

  /** tuck: crouched on the in-run. fly: stretched out over the skis, which open into a V. telemark: one foot forward on landing. sit: on the bar. */
  jump(k: { tuck: number; fly: number; telemark: number; tilt: number; sit: number; slope: number }, left: Arm, right: Arm, t: number) {
    const { tuck, fly, telemark, sit } = k, { lerp } = THREE.MathUtils, c = Math.max(tuck, telemark * 0.5), calm = Math.max(fly * 0.72, tuck * (1 - sit) * 0.9);
    // Hands by the hips in the air and behind the back on the in-run; what the player does still shows through.
    const rest = (a: Arm, s: number): Arm => { const x = s * lerp(0.16, 0.34, fly), m = (v: { x: number; y: number }, w: number) => ({ x: lerp(v.x, w, calm), y: lerp(v.y, -1, calm) }); return { upper: m(a.upper, x), lower: m(a.lower, x * 0.8) }; };
    this.pose(0, c, rest(left, -1), rest(right, 1), t, sit);
    this.spin.position.y = 0.9;
    this.spin.rotation.set(-fly * 0.98, 0, -k.tilt * 0.75);
    this.torso.rotation.x = -0.1 - tuck * 1.2 * (1 - sit) - fly * 0.06 + sit * (k.slope * 0.85 - 0.25);
    this.head.rotation.x = tuck * 0.95 * (1 - sit) + fly * 0.72 - sit * 0.15;
    this.armL.rotation.x = this.armR.rotation.x = -tuck * 0.35 * (1 - sit) + sit * 0.35 - fly * 0.06;
    this.armL.position.z = this.armR.position.z = 0;
    this.board.rotation.set(fly * 0.86, 0, 0); this.step = -telemark;
    // The V: tips apart, tails nearly touching, the soles turned out a little.
    this.feet.forEach((f, i) => { const s = i ? 1 : -1; f.rotation.set(0, -s * fly * 0.27, s * fly * 0.24); f.position.x = s * (0.17 + fly * 0.2); });
    this.body.position.z = sit * 0.34; this.legs(this.torso.position.y);
  }
  /** After a fall, `t` seconds in: over and over, then flat on the back, one arm up when `ok`. */
  tumble(t: number, ok: number, clock: number) {
    const { lerp, smoothstep } = THREE.MathUtils, k = Math.min(1, t / 2.1), roll = 1 - (1 - k) ** 2, limp = 1 - k, wave = Math.sin(clock * 7) * 0.25;
    const fling = (s: number): Arm => { const a = clock * 9 + s; return { upper: { x: lerp(s * 0.95, Math.cos(a), limp * 0.6), y: lerp(-0.2, Math.sin(a), limp * 0.6) }, lower: { x: lerp(s, Math.cos(a - 1), limp * 0.6), y: lerp(0.15, Math.sin(a - 1), limp * 0.6) } }; };
    this.pose(0, 0.25 + 0.5 * limp, fling(-1), fling(1), clock);
    // Rolls forward and ends up face to the sky, head up the hill.
    this.spin.rotation.set(lerp(-0.7, Math.PI / 2 - Math.PI * 4, roll), lerp(0, 0.5, roll), Math.sin(roll * 9) * 0.7 * limp);
    this.spin.position.y = lerp(0.62 + 0.35 * Math.abs(Math.sin(roll * 11)), 0.17, smoothstep(k, 0.55, 1));
    this.head.rotation.x = -0.2 * limp; this.board.rotation.set(Math.sin(clock * 11) * 0.5 * limp, 0, 0); this.step = Math.sin(clock * 8) * limp * 0.8 + 0.25;
    this.torso.rotation.x = lerp(-0.7, 0.04, k);
    this.armR.rotation.x = ok * 1.5; if (ok > 0.01) this.armR.pose({ upper: { x: 0.1, y: -1 }, lower: { x: 0.1 + wave * ok, y: -1 } });
    this.feet.forEach((f, i) => { const s = i ? 1 : -1; f.rotation.set(0, -s * 0.5, 0); f.position.x = s * 0.24; }); this.body.position.z = 0; this.legs(this.torso.position.y);
  }
  /** Skis on the feet, or lost. */
  set shod(on: boolean) { this.planks.forEach((p) => { p.visible = on; }); }
  /** A pair of the same skis to slide off by themselves. */
  spare() { return this.planks.map((p) => new THREE.Mesh(p.geometry, p.material)); }
}

const ears = (color: number, x: number, y: number, s: number, tip: number) => [-1, 1].map((k) => soft(at(cyl(0.012, s, 0.26, 10), k * x, y, 0.02, 0, 0, -k * tip), color));
/** The others in the contest, in the order of RIVALS. */
export const COSTUMES: Look[] = [
  // The Yeti: horns, grey face and a coat of his own.
  { jacket: 0x878e96, pants: 0x767d85, helmet: null, skin: 0x4c5158, trim: 0x9aa1a8, bib: 0x9c2b26, boot: 0x4b4f55, glove: 0x565b62, ski: 0x7d2a22,
    head: () => [soft(at(ball(0.215, 16).scale(1, 1.05, 0.95), 0, 0.25, 0.06), 0x9aa1a8), soft(at(ball(0.15, 12).scale(1.25, 0.8, 0.9), 0, 0.07, -0.07), 0x9aa1a8), ...ears(0x2b2724, 0.25, 0.4, 0.07, 1.05)],
    torso: () => [soft(at(ball(0.2, 14).scale(1.45, 0.75, 0.95), 0, 0.56, 0.02), 0x949ba3), soft(at(ball(0.2, 14).scale(1.15, 1, 1), 0, 0.02, 0), 0x7f868e)] },
  // Robot RX-9
  { jacket: 0x8a929b, pants: 0x6d757e, helmet: 0x9aa3ac, skin: 0x3a4047, trim: 0x2b3036, bib: 0xb8741a, boot: 0x3b4148, glove: 0x3b4148, ski: 0x3d8a84,
    head: () => [soft(at(cyl(0.012, 0.012, 0.22, 6), 0.1, 0.55, 0.03), 0x2b3036), soft(at(ball(0.035, 8), 0.1, 0.67, 0.03), 0xd1352b), soft(at(rbox(0.07, 0.16, 0.16, 0.02), 0.2, 0.22, 0.02), 0x2b3036), soft(at(rbox(0.07, 0.16, 0.16, 0.02), -0.2, 0.22, 0.02), 0x2b3036)],
    torso: () => [soft(at(rbox(0.26, 0.3, 0.13, 0.03), 0, 0.32, 0.19), 0x565e67), ...[-1, 1].map((k) => soft(at(cyl(0.04, 0.05, 0.16, 10), k * 0.07, 0.14, 0.2), 0x2b3036))] },
  // Grandma Halina: flowered scarf, cardigan, skirt over the suit.
  { jacket: 0x5a3148, pants: 0x3a3440, helmet: null, skin: 0xd8a98a, trim: 0x7d2a3c, bib: 0x6d7f5b, boot: 0x4a3328, glove: 0x6d4a34, ski: 0x6d3f86,
    head: () => [soft(at(ball(0.205, 16).scale(1, 1.06, 1.02), 0, 0.235, 0.035), 0x9c2f3d), soft(at(ball(0.05, 8).scale(1.4, 0.8, 0.8), 0, 0.03, -0.13), 0x9c2f3d), ...[0.6, 1.5, 2.4, 3.3, 4.2, 5.1].map((a) => soft(at(ball(0.028, 6), Math.sin(a) * 0.17, 0.3 + 0.07 * Math.sin(a * 3), 0.05 + Math.abs(Math.cos(a)) * 0.16), 0xe2c56b))],
    torso: () => [soft(loft([[0.02, 0.19, 0.155], [-0.12, 0.25, 0.22], [-0.3, 0.3, 0.27], [-0.31, 0.27, 0.24]], 0.07, 20), 0x4a5a44)] },
  // The alien
  { jacket: 0x3b4a5e, pants: 0x303c4e, helmet: null, skin: 0x6f9a63, trim: 0x6f9a63, bib: 0x24282f, boot: 0x23272e, glove: 0x6f9a63, ski: 0x56a06a,
    head: () => [soft(at(ball(0.2, 16).scale(1.02, 1.2, 1.05), 0, 0.28, 0.02), 0x6f9a63), ...[-1, 1].flatMap((k) => [soft(at(cyl(0.01, 0.014, 0.24, 6), k * 0.09, 0.58, 0.02, 0, 0, -k * 0.3), 0x5d8453), soft(at(ball(0.032, 8), k * 0.126, 0.7, 0.02), 0xb9d68f)])] },
  // Dolores the Sheep
  { jacket: 0xd8d2c4, pants: 0x2f2b2a, helmet: null, skin: 0x35302e, trim: 0xd8d2c4, bib: 0x35639a, boot: 0x211e1d, glove: 0x211e1d, ski: 0xa64d6a,
    head: () => [...Array.from({ length: 9 }, (_, i) => soft(at(ball(0.085, 8), Math.sin(i * 0.72) * 0.13, 0.35 + Math.cos(i * 1.7) * 0.05, 0.04 + Math.cos(i * 0.72) * 0.09), 0xe2dccd)), ...[-1, 1].map((k) => soft(at(ball(0.06, 8).scale(1.7, 0.6, 0.8), k * 0.22, 0.22, 0.03, 0, 0, -k * 0.4), 0x35302e))],
    torso: () => Array.from({ length: 22 }, (_, i) => soft(at(ball(0.105, 8), Math.sin(i * 2.4) * 0.2, 0.02 + (i / 22) * 0.52, Math.cos(i * 2.4) * 0.13), 0xded8c9)) },
];

export function makeHut() {
  const g = new THREE.Group();
  const walls: G[] = [tint(at(box(9.4, 1.6, 6.6), 0, 0.5, 0), 0x6f7179, 0.25, 8)];
  for (let i = 0; i < 7; i++) walls.push(tint(at(box(9, 0.44, 6.2), 0, 1.5 + i * 0.46, 0), i % 2 ? 0x6b4c36 : 0x5e412e, 0.1, i));
  for (const s of [-1, 1]) {
    walls.push(tint(at(box(11, 0.28, 6.6), 0, 6.55, s * 2.05, s * 0.98), 0x4d3040, 0.15));
    walls.push(tint(at(box(11.2, 0.34, 6.4), 0, 6.82, s * 2.12, s * 0.98), SNOW, 0.04));
  }
  const tri = new THREE.Shape([new THREE.Vector2(-3.1, 0), new THREE.Vector2(3.1, 0), new THREE.Vector2(0, 4.55)]);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: 9, bevelEnabled: false });
  gable.rotateY(Math.PI / 2); gable.translate(-4.5, 4.4, 0);
  walls.push(tint(gable, 0x5e412e, 0.1));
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
