/** Everybody who jumps: one suit in different colours, each with a head of their own. */
import * as THREE from 'three';
import { cast, headOf, tinted } from '../cast';
import type { Arm } from '../../engine/motion';
import { Rider } from '../yeti-run/models';
import { yetiHead } from '../yeti-run/yeti';

export interface Costume { suit: number; bib: number; ski: number; head: () => THREE.Object3D }
const YOU: Costume = { suit: 0x2456a6, bib: 0xb5382c, ski: 0xc9a227, head: () => headOf('jumper') };
const sized = (o: THREE.Object3D, k: number, y = 0) => { const g = new THREE.Group(); g.add(o); g.scale.setScalar(k); g.position.y = y; return g; };
/** The others in the contest, in the order of RIVALS: the Yeti, Robot RX-9, Grandma Halina, the alien, Dolores the Sheep. */
export const COSTUMES: Costume[] = [
  { suit: 0x6a727b, bib: 0x9c2b26, ski: 0x7d2a22, head: () => sized(yetiHead(), 0.46, 0.1) },
  { suit: 0x8a929b, bib: 0xb8741a, ski: 0x3d8a84, head: () => sized(headOf('robot'), 1.1) },
  { suit: 0x6d2f55, bib: 0x6d7f5b, ski: 0x6d3f86, head: () => headOf('halina') },
  { suit: 0x3b4a5e, bib: 0xa8b04a, ski: 0x56a06a, head: () => headOf('alien') },
  { suit: 0xc8c0ae, bib: 0x35639a, ski: 0xa64d6a, head: () => sized(headOf('dolores'), 1.12) },
];

const suits = new Map<Costume, THREE.Material>();
const suitOf = (c: Costume) => { let m = suits.get(c); if (!m) suits.set(c, m = tinted(cast('jumper'), c.suit, c.bib)); return m; };

/** Ski jumper's body positions. */
export class Jumper extends Rider {
  constructor(c: Costume = YOU) { super({ from: cast('jumper'), suit: suitOf(c), head: c.head, ski: c.ski }); }
  /** Where the eyes are in the world. */
  eye(out: THREE.Vector3) { return this.head.localToWorld(out.set(0, 0.17, -0.13)); }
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
