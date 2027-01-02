import { L, paint } from '../../ui/i18n';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HIP, NECK, Name, cast, headOf } from '../cast';
import { BODY, restPose } from '../yeti-run/body';
import { at, rbox, soft, softMat, softMesh } from '../yeti-run/models';
import type { Who } from './sim';

type G = THREE.BufferGeometry;
type V = THREE.Vector3;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DOWN = v(0, -1, 0), { clamp, lerp } = THREE.MathUtils;
const WHITE = 0xffffff;

/** Two bones between two points, with the joint pushed out towards `bend`. Bones never stretch: what is out of reach stays out of reach. Returns where the end got to. */
class Limb {
  readonly a = new THREE.Group(); readonly b = new THREE.Group();
  /** Direction of the lower bone. */
  readonly along = v(0, -1, 0);
  private rest: V; private turn: THREE.Quaternion;
  /** `open`: how far from hanging the limb is held in the rest pose. */
  constructor(parent: THREE.Object3D, private l1: number, private l2: number, open: number) { parent.add(this.a, this.b); this.rest = v(Math.sin(open), -Math.cos(open)); this.turn = new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), open); }
  set(top: V, want: V, bend: V, body: THREE.Quaternion) {
    const { l1, l2 } = this, line = want.clone().sub(top), long = line.length() || 0.01, far = Math.min(long, l1 + l2 - 0.005); line.divideScalar(long);
    const end = top.clone().addScaledVector(line, far);
    const p = clamp((l1 * l1 - l2 * l2 + far * far) / (2 * far), -l1, l1), out = Math.sqrt(Math.max(0, l1 * l1 - p * p));
    const joint = top.clone().addScaledVector(line, p).addScaledVector(bend.clone().addScaledVector(line, -bend.dot(line)).normalize(), out);
    // Each bone turns the short way from where it rests on the bone before it, so the cloth is never wrung.
    const from = (q: THREE.Quaternion, rest: V, d: V) => q.clone().multiply(new THREE.Quaternion().setFromUnitVectors(rest, d.normalize().applyQuaternion(q.clone().invert())));
    this.a.position.copy(top); this.a.quaternion.copy(from(body, this.rest, joint.clone().sub(top)).multiply(this.turn));
    this.b.position.copy(joint); this.b.quaternion.copy(from(this.a.quaternion, DOWN, end.clone().sub(joint)));
    this.along.copy(end).sub(joint).normalize(); return end;
  }
}

/** The rest pose all of them share (blender/rider.py). */
const RIG = { hip: HIP, hipX: BODY.leg[0], shoulder: BODY.shoulder, neck: NECK, bones: [BODY.elbow, BODY.wrist, BODY.thigh, 0.37] } as const;
interface Look { from: Name; scale: number; /** What bends with the body. */ clothes: string[]; /** Made of stiff pieces, one on each bone. */ stiff?: boolean; /** Goalkeeper's gloves are made with the fingers up. */ gloves?: boolean; /** Hangs from the left hand, always upright. */ bag?: string }
/** What a body is doing. Everything in the character's own space, facing -z. */
export interface Pose { /** Sideways shift of the hips. */ side?: number; /** Turn of the feet with the body. */ roll?: number; lift: number; tilt: number; pitch: number; twist: number; hands: [V, V]; feet: [V, V]; look: number; nod: number }

/** Any character with two arms and two legs. */
export class Person extends THREE.Group {
  readonly torso = new THREE.Group(); readonly head = new THREE.Group(); private pelvis = new THREE.Group();
  readonly hands: THREE.Group[] = []; private feet: THREE.Group[] = []; private arms: Limb[] = []; private legs: Limb[] = []; private bag?: THREE.Mesh;
  readonly look: typeof RIG & Look;
  constructor(own: Look) {
    super(); const look = this.look = { ...RIG, ...own }, w = cast(own.from), hang = (name: string, on: THREE.Object3D, s = 1, y = 0) => { const m = w.piece(name); m.scale.x = s; m.position.y = y; on.add(m); };
    this.head.add(headOf(own.from)); this.head.position.y = look.neck; this.torso.add(this.head); this.add(this.torso, this.pelvis);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, h = new THREE.Group(), f = new THREE.Group(), [a, b, c, d] = look.bones;
      hang(look.gloves ? 'glove' : 'hand', h, s); hang('shoe', f, s, -0.08); this.hands.push(h); this.feet.push(f); this.add(h, f);
      const arm = new Limb(this, a, b, own.stiff ? 0 : s * BODY.open), leg = new Limb(this, c, d, own.stiff ? 0 : s * BODY.spread); this.arms.push(arm); this.legs.push(leg);
      if (own.stiff) { hang('arm', arm.a, s); hang('fore', arm.b, s); hang('thigh', leg.a, s); hang('shin', leg.b, s); }
    }
    if (own.stiff) { hang('torso', this.torso); hang('pelvis', this.pelvis); }
    const [al, ar] = this.arms, [ll, lr] = this.legs, joints = [this.torso, al.a, al.b, ar.a, ar.b, this.pelvis, ll.a, ll.b, lr.a, lr.b], rest = restPose();
    for (const k of own.clothes) this.add(w.cloth(k, joints, rest));
    if (own.bag) this.add(this.bag = w.piece(own.bag));
    this.scale.setScalar(look.scale); this.set(standing(this));
  }
  set(p: Pose) {
    const { look } = this;
    this.torso.position.set(p.side ?? 0, look.hip + p.lift, 0); this.torso.rotation.set(p.pitch, p.twist, p.tilt, 'YXZ'); this.head.rotation.set(p.nod, p.look, 0, 'YXZ');
    this.pelvis.position.copy(this.torso.position); this.pelvis.rotation.set(p.pitch * 0.35, p.twist * 0.3, p.tilt, 'YXZ');
    this.torso.updateMatrix(); this.pelvis.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, arm = this.arms[i], leg = this.legs[i], h = this.hands[i], f = this.feet[i];
      h.position.copy(arm.set(v(s * look.shoulder[0], look.shoulder[1]).applyMatrix4(this.torso.matrix), p.hands[i], v(s * 0.7, -0.6, 0.5), this.torso.quaternion));
      f.position.copy(leg.set(v(s * look.hipX, BODY.leg[1]).applyMatrix4(this.pelvis.matrix), p.feet[i], v(s * 0.15, 0, -1), this.pelvis.quaternion));
      // A foot off the ground follows the shin.
      const up = clamp((f.position.y - 0.1) / 0.2, 0, 1); f.rotation.set(Math.atan2(-leg.along.z, Math.max(0.2, -leg.along.y)) * up * 0.8, 0, p.roll ?? 0, 'ZXY');
      if (look.gloves) { h.rotation.set(0, 0, Math.atan2(-arm.along.x, arm.along.y)); h.position.addScaledVector(arm.along, 0.1); } else h.quaternion.copy(arm.b.quaternion);
      if (this.bag && !i) this.bag.position.copy(h.position).addScaledVector(arm.along, 0.075);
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

/** A pair for the player's own hands: larger than life, the back towards the player. */
export const makeGlove = (s: number) => { const g = new THREE.Group(), m = cast('keeper').piece('glove'); m.scale.x = s; g.add(m); return g; };
/** You: sold sausages in row 7 a minute ago. */
export const makeKeeper = () => new Person({ from: 'keeper', scale: 1, clothes: ['shirt', 'jeans', 'apron'], gloves: true });

export class Rival extends Person {
  /** The robot's lamps: three across, two up. Each with its glow. */
  lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
}
const ROBOT = 1.75;
export function makeRival(who: Who): Rival {
  if (who === 'halina') return new Rival({ from: who, scale: 1.5, clothes: ['coat', 'skirt', 'legs'], bag: 'bag' });
  if (who === 'alien') return new Rival({ from: who, scale: 1.45, clothes: ['suit', 'gear', 'lamp'] });
  if (who === 'robot') {
    const r = new Rival({ from: who, scale: ROBOT, clothes: [], stiff: true });
    // Seen by the player the rows and columns are those of the goal: the robot faces them, so its x is mirrored.
    for (let row = 0; row < 2; row++) for (let col = -1; col <= 1; col++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.046, 20).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0x2a3140 })); m.position.set(-col * 0.1, 0.32 + row * 0.112, -0.147); r.lamps.push(m); r.torso.add(m); }
    return r;
  }
  const r = new Rival({ from: 'coach', scale: 1.5, clothes: ['jacket', 'pants', 'whistle'] });
  // The betting slip
  const slip = new THREE.Group(); slip.add(softMesh([soft(rbox(0.005, 0.2, 0.12, 0.002), 0xe9e6de), ...[0, 1, 2].map((i) => soft(at(rbox(0.007, 0.014, 0.085, 0.002), 0, 0.055 - i * 0.035, 0), i > 1 ? 0x9c2b26 : 0x23262c))])); slip.position.set(0.035, -0.13, -0.05); slip.rotation.set(0.5, 1.1, 0); r.hands[0].add(slip);
  return r;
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
