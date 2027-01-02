import { L, paint } from '../../ui/i18n';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { at, ball, cyl, loft, pill, rbox, soft, softMat, softMesh } from '../yeti-run/models';
import type { Who } from './sim';

type G = THREE.BufferGeometry;
type V = THREE.Vector3;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DOWN = v(0, -1, 0), { clamp, lerp } = THREE.MathUtils;
const DARK = 0x16181f, SKIN = 0xe5a981, WHITE = 0xffffff;

/** Two bones between two points, with the joint pushed out towards `bend`. Bones never stretch: what is out of reach stays out of reach. Returns where the end got to. */
class Limb {
  private a: THREE.Mesh; private b: THREE.Mesh;
  /** Direction of the lower bone. */
  readonly along = v(0, -1, 0);
  constructor(parent: THREE.Object3D, up: G[], low: G[], private l1: number, private l2: number) { this.a = softMesh(up); this.b = softMesh(low); parent.add(this.a, this.b); }
  set(top: V, want: V, bend: V) {
    const { l1, l2 } = this, line = want.clone().sub(top), long = line.length() || 0.01, far = Math.min(long, l1 + l2 - 0.005); line.divideScalar(long);
    const end = top.clone().addScaledVector(line, far);
    const p = clamp((l1 * l1 - l2 * l2 + far * far) / (2 * far), -l1, l1), out = Math.sqrt(Math.max(0, l1 * l1 - p * p));
    const joint = top.clone().addScaledVector(line, p).addScaledVector(bend.clone().addScaledVector(line, -bend.dot(line)).normalize(), out);
    this.a.position.copy(top); this.a.quaternion.setFromUnitVectors(DOWN, joint.clone().sub(top).normalize());
    this.b.position.copy(joint); this.b.quaternion.setFromUnitVectors(DOWN, end.clone().sub(joint).normalize());
    this.along.copy(end).sub(joint).normalize(); return end;
  }
}

interface Look {
  body: G[]; head: G[]; arm: [G[], G[]]; leg: [G[], G[]]; hand: (s: number) => G[]; foot: (s: number) => G[];
  hip: number; hipX: number; shoulder: [number, number]; neck: number; bones: [number, number, number, number]; scale: number; /** Gloves: made with the fingers up, so they turn with the forearm. */ gloves?: boolean;
}
/** What a body is doing. Everything in the character's own space, facing -z. */
export interface Pose { /** Sideways shift of the hips. */ side?: number; /** Turn of the feet with the body. */ roll?: number; lift: number; tilt: number; pitch: number; twist: number; hands: [V, V]; feet: [V, V]; look: number; nod: number }

/** Any character with two arms and two legs. */
export class Person extends THREE.Group {
  readonly torso = new THREE.Group(); readonly head = new THREE.Group();
  readonly hands: THREE.Group[] = []; private feet: THREE.Group[] = []; private arms: Limb[] = []; private legs: Limb[] = [];
  constructor(readonly look: Look) {
    super();
    this.torso.add(softMesh(look.body), this.head); this.head.add(softMesh(look.head)); this.head.position.y = look.neck; this.add(this.torso);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, h = new THREE.Group(), f = new THREE.Group(), [a, b, c, d] = look.bones;
      h.add(softMesh(look.hand(s))); f.add(softMesh(look.foot(s))); this.hands.push(h); this.feet.push(f); this.add(h, f);
      this.arms.push(new Limb(this, look.arm[0], look.arm[1], a, b)); this.legs.push(new Limb(this, look.leg[0], look.leg[1], c, d));
    }
    this.scale.setScalar(look.scale); this.set(standing(this));
  }
  set(p: Pose) {
    const { look } = this;
    this.torso.position.set(p.side ?? 0, look.hip + p.lift, 0); this.torso.rotation.set(p.pitch, p.twist, p.tilt, 'YXZ'); this.head.rotation.set(p.nod, p.look, 0, 'YXZ');
    this.torso.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      this.hands[i].position.copy(this.arms[i].set(v(s * look.shoulder[0], look.shoulder[1]).applyMatrix4(this.torso.matrix), p.hands[i], v(s * 0.7, -0.6, 0.5)));
      this.feet[i].position.copy(this.legs[i].set(v(s * look.hipX, -0.02).applyMatrix4(this.torso.matrix), p.feet[i], v(s * 0.15, 0, -1))); this.feet[i].rotation.z = p.roll ?? 0;
      if (look.gloves) { const a = this.arms[i].along; this.hands[i].rotation.set(0, 0, Math.atan2(-a.x, a.y)); this.hands[i].position.addScaledVector(a, 0.1); }
    }
  }
}

export const standing = (p: Person, t = 0): Pose => {
  const { look } = p, reach = look.bones[0] + look.bones[1], y = look.hip + look.shoulder[1] - reach * 0.93, x = look.shoulder[0] + 0.1;
  return { lift: -0.03 + Math.sin(t * 2.2) * 0.012, tilt: 0, pitch: 0, twist: 0, look: 0, nod: 0, hands: [v(-x, y, -0.08), v(x, y, -0.08)], feet: [v(-look.hipX - 0.04, 0.08), v(look.hipX + 0.04, 0.08)] };
};
/** Running on the spot; `phase` in steps. */
export function running(p: Person, phase: number): Pose {
  const q = standing(p), a = phase * Math.PI;
  for (let i = 0; i < 2; i++) { const k = a + i * Math.PI; q.feet[i].z = -Math.sin(k) * 0.42; q.feet[i].y = 0.08 + Math.max(0, Math.cos(k)) * 0.32; q.hands[i].z = Math.sin(k) * 0.4 - 0.12; q.hands[i].y += 0.22; }
  q.pitch = -0.2; q.lift = -0.08 + Math.abs(Math.cos(a)) * 0.07; return q;
}
/** The shot: k 0 = leg drawn back, 0.4 = at the ball, 1 = followed through. */
export function kicking(p: Person, k: number): Pose {
  const q = standing(p), s = k < 0.4 ? lerp(0.62, -0.25, k / 0.4) : lerp(-0.25, -0.75, Math.min(1, (k - 0.4) / 0.35)), back = clamp((k - 0.75) / 0.25, 0, 1);
  q.feet[1].z = s * (1 - back); q.feet[1].y = 0.1 + Math.abs(s) * 0.55 * (1 - back); q.lift = -0.07; q.pitch = lerp(0.12, -0.12, k); q.twist = lerp(-0.4, 0.35, Math.min(1, k * 1.5)) * (1 - back);
  q.hands[0].set(-0.62, p.look.hip + 0.35, -0.15 - s * 0.3); q.hands[1].set(0.55, p.look.hip + 0.2, 0.1 + s * 0.3); return q;
}
/**
 * A save as it would look from outside, `m` seconds from the touch (negative before it): a step towards the ball, the push-off, the flight, the fall.
 * `ball` is where the hands meet it. One hand (-1 left, 1 right, 0 both) does the work.
 */
export function diving(p: Person, ball: { x: number; y: number }, m: number, one: number): Pose {
  const { look } = p, s = Math.sign(ball.x) || 1, far = Math.abs(ball.x), smooth = THREE.MathUtils.smoothstep, q = standing(p);
  // How far the body lies down: not at all in the middle, flat for the low corners.
  const lie = smooth(far, 0.45, 1.9) * lerp(1.42, 0.85, smooth(ball.y, 0.5, 2.1)), up = look.shoulder[1] + (look.bones[0] + look.bones[1]) * 0.96 + 0.06;
  const at = (a: number) => ({ x: Math.sin(a) * s, y: Math.cos(a) }), d = at(lie), dives = smooth(lie, 0.25, 0.6);
  // Hips at the touch, so that the arms just reach. Near the middle they stay under the ball and the arms bend.
  const touch = { x: lerp(ball.x * 0.85, ball.x - d.x * up, dives), y: clamp(ball.y - lerp(0.62, d.y * up, dives), lerp(0.66, 0.3, dives), lerp(1.2, 1.45, dives)) };
  const ready = smooth(m, -0.85, -0.6), step = smooth(m, -0.58, -0.3), fly = clamp((m + 0.32) / 0.32, 0, 1), air = 1 - (1 - fly) ** 1.7, after = Math.max(0, m);
  const from = { x: s * Math.min(0.42, far * 0.3) * step, y: look.hip - 0.17 * ready - 0.12 * step * (1 - air) };
  const hip = { x: lerp(from.x, touch.x, air), y: lerp(from.y, touch.y, air) + Math.sin(Math.PI * fly) * 0.1 * dives }; let a = lie * (0.18 * step + 0.82 * smooth(fly, 0, 0.85));
  // Down on the side and a short slide, or back on both feet.
  const down = Math.max(0, hip.y - 5 * after * after - 0.4 * after), floor = lerp(look.hip - 0.12, 0.2, dives); if (after) { hip.y = hip.y > floor ? Math.max(floor, down) : lerp(hip.y, floor, smooth(after, 0, 0.5)); hip.x += s * 0.42 * (1 - Math.exp(-3 * after)) * dives; a = lerp(a, lerp(0, 1.5, dives), smooth(after, 0, 0.3)); }
  const b = at(a), side = { x: b.y, y: -b.x }, world = (along: number, across: number, z = 0) => v(hip.x + b.x * along + side.x * across, hip.y + b.y * along + side.y * across, z);
  q.side = hip.x; q.lift = hip.y - look.hip; q.tilt = -a * s; q.roll = -a * s * air * dives; q.pitch = -0.16 * ready * (1 - dives * air); q.look = -s * 0.45 * step * (1 - dives * air); q.nod = 0.05;
  const reachT = smooth(m, -0.34, -0.03), hold = smooth(after, 0.05, 0.45), top = up - 0.05;
  for (let i = 0; i < 2; i++) {
    const k = i ? 1 : -1, works = !one || one === k, rest = v(hip.x + k * 0.42, hip.y + 0.28, -0.34), goal = v(ball.x + (one ? 0 : k * 0.13), ball.y - (one ? 0 : Math.abs(b.x) * k * s * 0.1), lerp(-0.42, -0.2, dives));
    const idle = world(0.34, k * 0.42, -0.25), hands = works ? goal : idle; q.hands[i].copy(rest).lerp(hands, reachT);
    if (after) { const h = one ? (works ? world(top * 0.92, k * 0.08, -0.16) : world(0.25, k * 0.35, -0.3)) : world(lerp(0.62, 0.34, 1 - dives * 0.6), k * 0.13, -0.34); q.hands[i].lerp(h, one ? smooth(after, 0, 0.25) : hold); if (!one && hold < 1) q.hands[i].x += (hip.x - touch.x) * (1 - hold); }
    // The far leg pushes off and trails; the near one comes up with a bent knee.
    const near = k === s, ground = v(from.x * (near ? 1.5 : 0.55) + k * (look.hipX + 0.13 * ready), 0.08, 0), trail = world(-(near ? 0.56 : 0.82), k * (near ? 0.16 : 0.2), near ? -0.16 : 0.16);
    const land = v(hip.x + k * 0.2, 0.08, 0); q.feet[i].copy(ground).lerp(land.lerp(trail, smooth(dives, 0.1, 0.9)), smooth(fly, near ? 0 : 0.25, near ? 0.5 : 0.8)); q.feet[i].y = Math.max(0.08, q.feet[i].y);
  }
  for (const h of q.hands) h.y = Math.max(0.1, h.y);
  return q;
}
/** During play: the body goes wherever the gloves have gone, as if it had just got there; a far corner lays it out flat. */
export function guarding(p: Person, l: { x: number; y: number }, r: { x: number; y: number }, z: number): Pose {
  const x = (l.x + r.x) / 2, q = diving(p, { x, y: (l.y + r.y) / 2 }, 0, 0); q.hands = [v(l.x, l.y, z), v(r.x, r.y, z)]; q.look = -clamp(x, -1, 1) * 0.35; return q;
}
export function cheering(p: Person, t: number): Pose {
  const q = standing(p), top = p.look.hip + p.look.shoulder[1] + (p.look.bones[0] + p.look.bones[1]) * 0.8, h = Math.abs(Math.sin(t * 5));
  q.hands = [v(-0.42 + Math.sin(t * 9) * 0.08, top, -0.12), v(0.42 + Math.sin(t * 9) * 0.08, top, -0.12)]; q.nod = -0.2; q.lift = h * 0.2 - 0.05; q.feet.forEach((f) => { f.y += h * 0.2; }); return q;
}
export function despair(p: Person, t: number): Pose {
  const q = standing(p), y = p.look.hip + p.look.neck + 0.22; q.hands = [v(-0.24, y, -0.22), v(0.24, y, -0.22)]; q.nod = 0.35; q.look = Math.sin(t * 2.4) * 0.3; q.pitch = -0.18; return q;
}

const sleeve = (r: number, len: number, color: number, r2 = r * 0.85, folds = 0.05) => soft(loft([[0.05, r * 0.5, r * 0.5], [0, r, r], [-len * 0.5, (r + r2) / 2, (r + r2) / 2], [-len, r2, r2], [-len - 0.05, r2 * 0.5, r2 * 0.5]], folds, 12), color);
const eyes = (x: number, y: number, z: number, r = 0.035) => [-1, 1].flatMap((s) => [soft(at(ball(r, 10), s * x, y, z), WHITE), soft(at(ball(r * 0.52, 8), s * x, y, z - r * 0.72), DARK)]);
const fist = (color: number) => () => [soft(at(ball(0.068, 12).scale(0.85, 1.2, 1), 0, -0.02, 0), color), soft(at(pill(0.022, 0.05), 0, 0, -0.06, 0.6), color)];
const shoe = (color: number, sole = WHITE) => () => [soft(at(rbox(0.13, 0.11, 0.3, 0.05), 0, 0, -0.06), color), soft(at(rbox(0.135, 0.035, 0.31, 0.015), 0, -0.055, -0.06), sole)];
const HUMAN = { hip: 0.94, hipX: 0.1, shoulder: [0.24, 0.5] as [number, number], neck: 0.64, bones: [0.31, 0.3, 0.45, 0.43] as [number, number, number, number], scale: 1 };

/** Goalkeeper's glove, palm towards -z, fingers up. */
export function glove(s: number): G[] {
  const RED = 0xa92f29, CREAM = 0xe9e4d8, TEAL = 0x2b6d68;
  return [
    soft(at(rbox(0.23, 0.22, 0.09, 0.04), 0, 0, 0), RED), soft(at(rbox(0.18, 0.16, 0.03, 0.012), 0, 0, 0.045), CREAM), soft(at(rbox(0.19, 0.17, 0.03, 0.012), 0, 0.005, -0.043), CREAM),
    ...[-1.5, -0.5, 0.5, 1.5].flatMap((i) => [soft(at(pill(0.03, 0.12 - Math.abs(i + s * 0.3) * 0.018), i * 0.057, 0.17 - Math.abs(i) * 0.008, 0, 0, 0, -i * 0.07), RED), soft(at(pill(0.02, 0.09), i * 0.057, 0.17, -0.017, 0, 0, -i * 0.07), CREAM)]),
    soft(at(pill(0.034, 0.09), -s * 0.145, 0.03, -0.01, 0, 0, s * 0.75), RED),
    soft(at(loft([[0, 0.085, 0.06], [-0.1, 0.09, 0.066], [-0.13, 0.08, 0.06]], 0, 14), 0, -0.09, 0), TEAL), soft(at(rbox(0.19, 0.045, 0.14, 0.02), 0, -0.145, 0), CREAM),
  ];
}
export const makeGlove = (s: number) => { const g = new THREE.Group(), m = softMesh(glove(s)); g.add(m); return g; };

/** You: sold sausages in row 7 a minute ago. */
export function makeKeeper() {
  const SHIRT = 0xb98a25, APRON = 0xe6e0d2, RED = 0x9c2b26, JEANS = 0x2b3c5c;
  return new Person({ ...HUMAN,
    body: [soft(loft([[-0.12, 0.17, 0.14], [0, 0.2, 0.155], [0.2, 0.2, 0.145], [0.4, 0.235, 0.15], [0.52, 0.235, 0.135], [0.6, 0.15, 0.115], [0.67, 0.07, 0.07]], 0.03, 20), SHIRT),
      ...Array.from({ length: 30 }, (_, i) => { const c = i % 5 - 2, r = Math.floor(i / 5); return soft(at(rbox(0.082, 0.115, 0.03, 0.01), c * 0.08, 0.4 - r * 0.11, -0.158 + Math.abs(c) * 0.012 - (r > 2 ? 0.006 : 0), 0, -c * 0.16), (c + r) % 2 ? RED : APRON); }),
      soft(at(new THREE.TorusGeometry(0.2, 0.014, 6, 20).scale(1, 0.78, 1), 0, 0.02, 0, Math.PI / 2), APRON)],
    head: [soft(at(ball(0.165, 18).scale(0.92, 1.1, 1), 0, 0.17, 0), SKIN), soft(at(ball(0.032, 8), 0, 0.15, -0.17), 0xd9966f), ...eyes(0.062, 0.2, -0.138), soft(at(ball(0.172, 16).scale(0.95, 0.75, 1), 0, 0.235, 0.03), 0x5a3a22),
      soft(at(rbox(0.09, 0.016, 0.02, 0.006), 0, 0.09, -0.155), 0x8c3b34), soft(at(rbox(0.3, 0.13, 0.3, 0.05), 0, 0.34, 0.01), WHITE), soft(at(rbox(0.315, 0.05, 0.315, 0.02), 0, 0.29, 0.01), RED),
      // The sausage badge
      soft(at(pill(0.022, 0.1), 0, 0.36, -0.155, 0, 0, Math.PI / 2 - 0.3), 0xa8442a)],
    arm: [[sleeve(0.082, 0.31, SHIRT)], [sleeve(0.07, 0.3, SHIRT, 0.055)]], leg: [[sleeve(0.115, 0.45, JEANS)], [sleeve(0.092, 0.43, JEANS, 0.085)]], hand: glove, foot: shoe(0x23262c), gloves: true,
  });
}

const LED = new THREE.MeshBasicMaterial({ color: 0x2a3140 });
export class Rival extends Person {
  /** The robot's lamps: three across, two up. */
  lamps: THREE.Mesh[] = [];
}
export function makeRival(who: Who): Rival {
  if (who === 'halina') {
    const COAT = 0x8a3f7a, SCARF = 0xe23d3d, SKIRT = 0x3d5a4a, HAIR = 0xe9e6ee, SOCK = 0xd9b48f;
    return new Rival({ ...HUMAN, hip: 0.8, scale: 1.6, bones: [0.27, 0.26, 0.38, 0.36],
      body: [soft(loft([[-0.42, 0.33, 0.29], [-0.4, 0.34, 0.3], [-0.15, 0.27, 0.24], [0.02, 0.22, 0.19]], 0.05, 22), SKIRT), soft(loft([[-0.08, 0.25, 0.22], [0.05, 0.25, 0.22], [0.25, 0.25, 0.22], [0.42, 0.25, 0.18], [0.52, 0.23, 0.15], [0.6, 0.13, 0.11]], 0.03, 20), COAT),
        ...[0.02, 0.15, 0.28].map((y) => soft(at(ball(0.022, 8), 0, y, -0.225), 0xffc93c)), ...[-1, 1].map((s) => soft(at(ball(0.11, 12).scale(1, 0.8, 0.7), s * 0.09, 0.33, -0.13), COAT)),
        soft(at(new THREE.TorusGeometry(0.13, 0.05, 8, 18).scale(1.1, 1, 0.7), 0, 0.58, 0, Math.PI / 2), SCARF)],
      head: [soft(at(ball(0.17, 18).scale(0.98, 1.02, 1), 0, 0.15, 0), 0xf0bd98), ...eyes(0.065, 0.17, -0.142), soft(at(ball(0.036, 8), 0, 0.12, -0.175), 0xe09a7a), ...[-1, 1].map((s) => soft(at(ball(0.04, 8), s * 0.09, 0.1, -0.14), 0xf29a86)),
        ...[-1, 1].map((s) => soft(at(new THREE.TorusGeometry(0.055, 0.009, 6, 16), s * 0.066, 0.17, -0.178), DARK)), soft(at(rbox(0.03, 0.01, 0.01, 0.003), 0, 0.17, -0.18), DARK),
        soft(at(ball(0.1, 12).scale(1.5, 0.6, 0.7), 0, 0.27, -0.1), HAIR), soft(at(rbox(0.09, 0.016, 0.02, 0.006), 0, 0.065, -0.155), 0xb8323c),
        // Headscarf with dots, tied under the chin
        soft(at(new THREE.SphereGeometry(0.2, 20, 14, 0, Math.PI * 2, 0, 1.95), 0, 0.17, 0.035, 0.42), SCARF), ...Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, h = 0.15 + (i % 8) * 0.1, r = Math.sin(h * 1.7); return soft(at(ball(0.017, 6), Math.cos(a) * r * 0.2, 0.18 + Math.cos(h * 1.7) * 0.19, 0.06 + Math.abs(Math.sin(a)) * r * 0.18), WHITE); }),
        ...[-1, 1].map((s) => soft(at(new THREE.ConeGeometry(0.045, 0.12, 6), s * 0.05, -0.02, -0.13, 0, 0, s * 1.1), SCARF))],
      arm: [[sleeve(0.085, 0.27, COAT)], [sleeve(0.075, 0.26, COAT, 0.06)]], leg: [[sleeve(0.09, 0.38, SOCK)], [sleeve(0.075, 0.36, SOCK, 0.06, 0.12)]],
      hand: (s) => [...fist(0xf0bd98)(), ...(s < 0 ? [soft(at(rbox(0.1, 0.22, 0.3, 0.05), 0, -0.28, 0), 0x6b2f1f), soft(at(new THREE.TorusGeometry(0.09, 0.012, 6, 16), 0, -0.12, 0, 0, Math.PI / 2), 0x6b2f1f), soft(at(rbox(0.11, 0.03, 0.05, 0.01), 0, -0.2, 0), 0xffc93c)] : [])],
      // Slippers with pompoms
      foot: () => [soft(at(rbox(0.13, 0.1, 0.27, 0.05), 0, 0, -0.05), 0x4a7fd0), soft(at(ball(0.045, 8), 0, 0.06, -0.14), WHITE)],
    });
  }
  if (who === 'robot') {
    const STEEL = 0xb9c4d4, BLUE = 0x2d5fc4, JOINT = 0x39414f, YEL = 0xffc93c, tube = (r: number, len: number, c: number) => [soft(at(cyl(r, r, len, 12), 0, -len / 2, 0), c), soft(ball(r * 1.45, 12), JOINT)];
    const r = new Rival({ hip: 1, hipX: 0.17, shoulder: [0.46, 0.56], neck: 0.82, bones: [0.36, 0.36, 0.48, 0.44], scale: 1.75,
      body: [soft(at(rbox(0.78, 0.78, 0.46, 0.09), 0, 0.38, 0), STEEL), soft(at(rbox(0.66, 0.46, 0.04, 0.02), 0, 0.42, -0.225), 0x141a26), soft(at(rbox(0.44, 0.16, 0.36, 0.05), 0, -0.05, 0), JOINT), soft(at(rbox(0.8, 0.07, 0.48, 0.03), 0, 0.09, 0), BLUE),
        ...[-1, 1].flatMap((s) => [soft(at(ball(0.16, 16), s * 0.46, 0.6, 0), BLUE), soft(at(cyl(0.05, 0.05, 0.5, 8), s * 0.2, 0.45, 0.28), JOINT)]), soft(at(cyl(0.09, 0.11, 0.12, 12), 0, 0.8, 0), JOINT)],
      head: [soft(at(rbox(0.44, 0.34, 0.36, 0.1), 0, 0.2, 0), STEEL), soft(at(rbox(0.36, 0.13, 0.05, 0.03), 0, 0.23, -0.175), 0x141a26), ...[-1, 1].flatMap((s) => [soft(at(ball(0.045, 12), s * 0.09, 0.23, -0.19), 0xff5a3c), soft(at(cyl(0.06, 0.06, 0.06, 12), s * 0.24, 0.2, 0, 0, 0, Math.PI / 2), BLUE)]),
        soft(at(cyl(0.012, 0.012, 0.2, 6), 0, 0.46, 0), JOINT), soft(at(ball(0.04, 10), 0, 0.57, 0), 0xe23d3d), ...[-1.5, -0.5, 0.5, 1.5].map((i) => soft(at(rbox(0.04, 0.05, 0.02, 0.005), i * 0.055, 0.09, -0.178), JOINT))],
      arm: [tube(0.065, 0.36, STEEL), tube(0.06, 0.36, STEEL)], leg: [tube(0.085, 0.48, STEEL), tube(0.08, 0.44, STEEL)],
      hand: () => [soft(ball(0.09, 12), JOINT), ...[-1, 0, 1].map((i) => soft(at(pill(0.026, 0.09), i * 0.06, -0.1, 0, 0, 0, i * 0.3), YEL))], foot: () => [soft(at(rbox(0.24, 0.14, 0.42, 0.05), 0, 0, -0.07), BLUE), soft(at(rbox(0.2, 0.09, 0.12, 0.03), 0, 0.02, -0.27), YEL)],
    });
    // Seen by the player the rows and columns are those of the goal: the robot faces them, so its x is mirrored.
    for (let row = 0; row < 2; row++) for (let col = -1; col <= 1; col++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.082, 20).rotateY(Math.PI), LED.clone()); m.position.set(-col * 0.21, 0.32 + row * 0.2, -0.252); r.lamps.push(m); r.torso.add(m); }
    return r;
  }
  if (who === 'alien') {
    const GREEN = 0x58c26a, DEEP = 0x2f8a55, SUIT = 0x7a3fd0;
    return new Rival({ hip: 0.86, hipX: 0.1, shoulder: [0.2, 0.42], neck: 0.56, bones: [0.38, 0.38, 0.42, 0.4], scale: 1.5,
      body: [soft(loft([[-0.12, 0.14, 0.12], [0, 0.18, 0.15], [0.2, 0.15, 0.12], [0.4, 0.19, 0.13], [0.5, 0.13, 0.1], [0.6, 0.05, 0.05]], 0.02, 18), SUIT), soft(at(new THREE.TorusGeometry(0.175, 0.022, 8, 20).scale(1, 0.82, 1), 0, 0.02, 0, Math.PI / 2), 0xffc93c), soft(at(ball(0.05, 12), 0, 0.33, -0.12), 0x7ff5e6)],
      head: [soft(at(ball(0.3, 24).scale(1.1, 0.95, 0.9), 0, 0.3, 0), GREEN), soft(at(ball(0.16, 14).scale(1, 0.8, 0.9), 0, 0.1, -0.06), GREEN),
        ...[[-0.15, 0.31, 0.09], [0, 0.4, 0.1], [0.15, 0.31, 0.09]].flatMap(([x, y, r]) => [soft(at(ball(r, 16), x, y, -0.22), WHITE), soft(at(ball(r * 0.5, 12), x, y - 0.01, -0.22 - r * 0.68), DARK), soft(at(ball(r * 0.16, 6), x + 0.02, y + 0.03, -0.22 - r * 1.12), WHITE)]),
        soft(at(ball(0.07, 12).scale(1.3, 0.45, 0.5), 0, 0.1, -0.2), 0x2a1030), ...[-1, 1].flatMap((s) => [soft(at(cyl(0.012, 0.02, 0.26, 6), s * 0.16, 0.64, 0, 0, 0, -s * 0.35), DEEP), soft(at(ball(0.045, 10), s * 0.205, 0.77, 0), 0xff6ad5), soft(at(ball(0.05, 8), s * 0.22, 0.42, 0.12), DEEP)])],
      arm: [[sleeve(0.05, 0.38, GREEN, 0.042, 0)], [sleeve(0.044, 0.38, GREEN, 0.04, 0)]], leg: [[sleeve(0.075, 0.42, SUIT, 0.06)], [sleeve(0.06, 0.4, SUIT, 0.055)]],
      hand: () => [soft(ball(0.05, 10), GREEN), ...[-1, 0, 1].flatMap((i) => [soft(at(pill(0.016, 0.1), i * 0.045, 0.08, 0, 0, 0, -i * 0.45), GREEN), soft(at(ball(0.026, 8), i * 0.085, 0.15, 0), DEEP)])], foot: () => [soft(at(ball(0.1, 12).scale(0.9, 0.6, 1.6), 0, 0, -0.05), DEEP)],
    });
  }
  const SUIT = 0x2a62b8, STRIPE = 0xffc93c, CAP = 0xe23d3d;
  return new Rival({ ...HUMAN, scale: 1.55,
    body: [soft(loft([[-0.14, 0.2, 0.17], [0, 0.26, 0.24, -0.03], [0.15, 0.27, 0.25, -0.035], [0.36, 0.26, 0.18], [0.52, 0.25, 0.14], [0.6, 0.15, 0.115], [0.66, 0.08, 0.08]], 0.03, 22), SUIT), soft(at(rbox(0.02, 0.56, 0.02, 0.006), 0, 0.28, -0.235, 0.17), STRIPE),
      soft(at(new THREE.TorusGeometry(0.13, 0.011, 6, 20).scale(1, 1.5, 0.8), 0, 0.44, -0.12, 0.35), 0x7a3fd0), soft(at(ball(0.035, 10).scale(1, 0.8, 1.3), 0, 0.25, -0.265), 0xd9dde6)],
    head: [soft(at(ball(0.172, 18).scale(1, 1.05, 1), 0, 0.17, 0), 0xe0946f), ...eyes(0.066, 0.2, -0.145), ...[-1, 1].map((s) => soft(at(pill(0.017, 0.06), s * 0.068, 0.255, -0.158, 0, 0, Math.PI / 2 - s * 0.35), 0x3a2a20)), soft(at(ball(0.043, 10), 0, 0.145, -0.18), 0xcf7355),
      ...[-1, 1].map((s) => soft(at(pill(0.03, 0.08), s * 0.052, 0.095, -0.168, 0, 0, Math.PI / 2 + s * 0.35), 0x3a2a20)),
      soft(at(new THREE.SphereGeometry(0.185, 18, 10, 0, Math.PI * 2, 0, 1.5), 0, 0.225, 0.005, -0.08), CAP), soft(at(cyl(0.13, 0.14, 0.02, 18).scale(1, 1, 1.1), 0, 0.25, -0.18, -0.12), CAP), soft(at(ball(0.02, 6), 0, 0.41, 0), WHITE)],
    arm: [[sleeve(0.09, 0.31, SUIT)], [sleeve(0.078, 0.3, SUIT, 0.062)]], leg: [[sleeve(0.12, 0.45, SUIT)], [sleeve(0.098, 0.43, SUIT, 0.085)]],
    // The betting slip
    hand: (s) => [...fist(0xe0946f)(), ...(s < 0 ? [soft(at(rbox(0.16, 0.24, 0.015, 0.004), 0, -0.02, -0.1, 0.2), WHITE), ...[0, 1, 2].map((i) => soft(at(rbox(0.11, 0.018, 0.017, 0.003), 0, 0.04 - i * 0.045, -0.103 - i * 0.008, 0.2), i > 1 ? 0xe23d3d : DARK))] : [])],
    foot: shoe(0xe9ecf2, DARK),
  });
}

export function makeBall() {
  const g = new THREE.IcosahedronGeometry(0.2, 5), p = g.attributes.position, c = new Float32Array(p.count * 3), ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, spots: V[] = [], q = v();
  for (let i = 0; i < ico.count; i++) { q.fromBufferAttribute(ico, i); if (!spots.some((s) => s.distanceTo(q) < 0.1)) spots.push(q.clone()); }
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).normalize(); const dark = spots.some((s) => s.dot(q) > 0.935); c.set(dark ? [0.03, 0.025, 0.07] : [1, 1, 1], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })); m.castShadow = true; return m;
}

const plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), smoothMesh = (parts: G[]) => { const m = new THREE.Mesh(mergeGeometries(parts), plastic); m.castShadow = m.receiveShadow = true; return m; };
/** Where the real goalkeeper is. */
export function makeToilet() {
  const g = new THREE.Group(), BLUE = 0x2a5d8f;
  g.add(smoothMesh([soft(at(rbox(1.3, 2.4, 1.3, 0.06), 0, 1.25, 0), BLUE), soft(at(rbox(1.02, 2, 0.06, 0.03), 0, 1.15, -0.65), 0x356fa6), soft(at(rbox(1.42, 0.16, 1.42, 0.06), 0, 2.48, 0), 0xe9f1fa), soft(at(rbox(0.05, 0.2, 0.07, 0.02), 0.38, 1.1, -0.7), 0x39414f), ...[0, 1, 2].map((i) => soft(at(rbox(0.5, 0.04, 0.03, 0.01), 0, 0.45 + i * 0.09, -0.69), 0x1a5a9e))]));
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  paint(() => { x.fillStyle = '#fff6e6'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#e23d3d'; x.fillRect(0, 74, 256, 54); x.font = "italic 800 64px 'Barlow Condensed', sans-serif"; x.textAlign = 'center'; x.fillStyle = '#231d3a'; x.fillText('WC', 128, 60); x.fillStyle = '#fff'; x.font = "italic 800 46px 'Barlow Condensed', sans-serif"; x.fillText(L('ZAJĘTE', 'IN USE'), 128, 116); t.needsUpdate = true; });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: t })); sign.position.set(0, 1.78, -0.69); g.add(sign); return g;
}

/** Fans, coloured one by one: coat in the colour, head and hat their own. */
export function fanGeometry(): G {
  return mergeGeometries([soft(at(new THREE.CapsuleGeometry(0.2, 0.42, 2, 8).scale(1.1, 1, 0.8), 0, 0.42, 0), WHITE), ...[-1, 1].map((s) => soft(at(new THREE.CapsuleGeometry(0.055, 0.34, 1, 5), s * 0.28, 0.82, 0, 0, 0, -s * 0.45), WHITE)),
    soft(at(new THREE.SphereGeometry(0.125, 8, 6), 0, 0.97, 0), 0xb98e72), soft(at(new THREE.SphereGeometry(0.133, 8, 4, 0, 7, 0, 1.5), 0, 0.99, 0.01), 0x3a3230)]);
}
export { softMat };
