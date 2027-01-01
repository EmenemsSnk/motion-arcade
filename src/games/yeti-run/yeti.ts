/** The Yeti: a heavy runner with a face that shows what he thinks. */
import * as THREE from 'three';
import { mulberry } from './course';
import { at, ball, cheeseGeometry, pill, rbox, soft, softMat, softMesh } from './models';

type G = THREE.BufferGeometry;
const { lerp, clamp } = THREE.MathUtils;

/** run, and what the upper body does on the spot or while running (`animate(..., true)`). */
export type YetiMode = 'run' | 'roar' | 'eat' | 'stand' | 'laugh' | 'miss' | 'tumble' | 'pant' | 'share' | 'hug' | 'grab' | 'sad';

const FUR = 0xf6f9ff, SHADE = 0xa9bbe2, FACE = 0x6f8fd8, PALE = 0x8fabea, DARK = 0x231d3a;

/** Locks of hair hanging off an ellipsoid: bent, tapering, bluish at the root, cream at the tip. */
function fur(n: number, r: [number, number, number], y: number, len: number, seed: number, skip: (v: THREE.Vector3) => boolean = () => false, wide = 0.15): G[] {
  const rnd = mulberry(seed), list: G[] = [], root = new THREE.Color(SHADE), mid = new THREE.Color(0xe4ecff), tip = new THREE.Color(0xfffaf0), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const h = 1 - (i / (n - 1)) * 1.9, q = Math.sqrt(Math.max(0.02, 1 - h * h)), a = i * 2.39996 + rnd() * 0.5;
    const v = new THREE.Vector3(Math.cos(a) * q, h, Math.sin(a) * q);
    if (skip(v)) continue;
    const l = len * (0.7 + rnd() * 0.65), w = wide * (0.75 + rnd() * 0.4), bend = (rnd() - 0.5) * 0.5, g = new THREE.CylinderGeometry(w * 0.72, 0.004, l, 4, 3, true).toNonIndexed(), p = g.attributes.position;
    g.deleteAttribute('uv');
    const col = new Float32Array(p.count * 3), dim = 0.88 + rnd() * 0.14;
    for (let k = 0; k < p.count; k++) {
      const t = 0.5 - p.getY(k) / l, fat = 1 + Math.sin(Math.min(1, t * 1.7) * Math.PI) * 0.35; // swells a little, then runs out to a point
      p.setXYZ(k, p.getX(k) * fat + bend * l * t * t, -t * l * 0.94 + l * 0.18, p.getZ(k) * fat * 0.62 - t * t * l * 0.16);
      (t < 0.45 ? c.copy(root).lerp(mid, t / 0.45) : c.copy(mid).lerp(tip, (t - 0.45) / 0.55)).multiplyScalar(dim).toArray(col, k * 3);
    }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // Hair that faces outwards first, then hangs.
    const out = Math.atan2(v.x, v.z); g.rotateY(out); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.3, -1.5, (rnd() - 0.5) * 0.3)).normalize()));
    // Shade the coat as one round body, with the locks only hinted at.
    const nn = g.attributes.normal, m = new THREE.Vector3(); for (let k = 0; k < nn.count; k++) { m.fromBufferAttribute(nn, k).multiplyScalar(0.55).addScaledVector(v, 0.8).normalize(); nn.setXYZ(k, m.x, m.y, m.z); }
    g.translate(v.x * r[0] * 0.97, y + v.y * r[1] * 0.97, v.z * r[2] * 0.97); list.push(g);
  }
  return list;
}

/** What the joints do. Angles in radians; arms are [forward, out, elbow]. */
interface Pose { y: number; pitch: number; roll: number; twist: number; head: [number, number, number]; l: number[]; r: number[]; jaw: number; brow: number; lift: number; lid: number; smile: number; cheek: number }

export class Yeti extends THREE.Group {
  /** An arm drawn back (wind 0..1) and swung (hit 0..1). arm: -1 his left, 1 his right, 0 both over the top. */
  blow = { arm: 0, wind: 0, hit: 0 };
  /** How far the head turns to the side, on top of the body. */
  look = 0;
  /** Goes up each time a foot comes down. */
  steps = 0;
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group(); private smile: THREE.Mesh;
  private brows: THREE.Mesh[] = []; private lids: THREE.Mesh[] = []; private pupils: THREE.Mesh[] = []; private cheeks: THREE.Mesh;
  private arms: { up: THREE.Group; low: THREE.Group }[] = [];
  private legs: { up: THREE.Group; low: THREE.Group; foot: THREE.Group }[] = [];
  /** Cranberry sauce instead of the fork. */
  jam = false; private jar: THREE.Mesh;
  private food = new THREE.Mesh(cheeseGeometry(), softMat); private fork: THREE.Mesh;
  private p: Pose | null = null;
  private last = 0; private gait = 0;

  constructor() {
    super();
    const noBib = (v: THREE.Vector3) => v.z < -0.5 && Math.abs(v.x) < 0.56 && v.y > -0.62 && v.y < 0.8;
    this.torso.add(softMesh([
      soft(ball(1, 22).scale(1.02, 1.05, 0.84), 0xe2e9fa), ...fur(300, [1.02, 1.05, 0.84], 0, 0.62, 5, noBib),
      // He came for dinner: a bib.
      ...Array.from({ length: 20 }, (_, i) => { const x = i % 4 - 1.5, y = Math.floor(i / 4), a = 0.52 - y * 0.23; return soft(at(rbox(0.235, 0.235, 0.05, 0.015), x * 0.23, a, -0.86 * Math.sqrt(1 - (a / 1.25) ** 2) - 0.07 + Math.abs(x) * 0.045, -a * 0.75, -x * 0.14), (i + y) % 2 ? 0xffffff : 0xe23d3d); }),
    ]));
    this.torso.position.y = 1.62; this.add(this.torso);

    const noFace = (v: THREE.Vector3) => v.z < -0.28 && v.y > -0.8 && v.y < 0.62;
    this.head.add(softMesh([
      soft(ball(0.68, 20).scale(1, 0.98, 0.92), 0xe2e9fa), ...fur(170, [0.68, 0.67, 0.63], 0, 0.4, 9, noFace, 0.12),
      soft(at(ball(0.56, 22).scale(1.05, 0.98, 0.56), 0, 0.02, -0.36), FACE),
      soft(at(ball(0.3, 16).scale(1.3, 0.72, 0.75), 0, -0.16, -0.56), PALE), soft(at(ball(0.1, 12).scale(1.35, 0.85, 0.85), 0, 0.03, -0.77), 0x344a8c),
      ...[-1, 1].flatMap((s) => [
        soft(at(ball(0.17, 16), s * 0.215, 0.22, -0.56), 0xffffff),
        // Ears under the horns
        soft(at(ball(0.14, 10).scale(0.5, 1, 0.9), s * 0.66, 0.12, -0.08, 0, 0, s * 0.3), FACE),
        soft(at(new THREE.TorusGeometry(0.28, 0.095, 8, 10, 1.5).rotateZ(s > 0 ? -0.2 : 1.84), s * 0.32, 0.52, -0.02), 0xd9a066),
        soft(at(new THREE.ConeGeometry(0.095, 0.26, 8), s * 0.27, 0.825, -0.02, 0, 0, s * 1.3), 0xf6dcb0),
      ]),
    ]));
    for (const s of [-1, 1]) {
      const eye = softMesh([soft(at(ball(0.078, 12), 0, 0, 0), DARK), soft(at(ball(0.026, 8), 0.03, 0.035, -0.065), 0xffffff)]); eye.position.set(s * 0.2, 0.21, -0.69); this.pupils.push(eye);
      const lid = softMesh([soft(new THREE.SphereGeometry(0.184, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x5d7cc4)]); lid.position.set(s * 0.215, 0.22, -0.56); this.lids.push(lid);
      const brow = softMesh([soft(at(rbox(0.36, 0.11, 0.12, 0.05), 0, 0, 0), 0xdbe5fb), ...[-0.12, 0, 0.12].map((x) => soft(at(new THREE.ConeGeometry(0.05, 0.17, 5), x, 0.07, 0, 0, 0, -x * 2), FUR))]); brow.position.set(s * 0.22, 0.43, -0.67); this.brows.push(brow);
      this.head.add(eye, lid, brow);
    }
    this.cheeks = softMesh([-1, 1].map((s) => soft(at(ball(0.15, 12), s * 0.33, -0.15, -0.55), 0x9db6f0))); this.head.add(this.cheeks);
    this.jaw.add(softMesh([
      soft(at(rbox(0.46, 0.2, 0.18, 0.08), 0, -0.1, 0), 0x3b1230), soft(at(ball(0.12, 10).scale(1.3, 0.4, 0.7), 0, -0.14, -0.06), 0xe2607a),
      ...[-0.15, 0.15].map((x) => soft(at(new THREE.ConeGeometry(0.05, 0.13, 7), x, -0.03, -0.085, Math.PI), 0xffffff)),
    ]));
    this.jaw.position.set(0, -0.24, -0.68); this.head.add(this.jaw);
    this.smile = softMesh([soft(new THREE.TorusGeometry(0.16, 0.028, 7, 16, 2.3).rotateZ(Math.PI + 0.42), 0x3b1230), ...[-1, 1].map((s) => soft(at(new THREE.ConeGeometry(0.035, 0.09, 6), s * 0.085, -0.1, -0.02), 0xffffff))]);
    this.smile.position.set(0, -0.12, -0.775); this.head.add(this.smile);
    this.head.position.set(0, 0.98, -0.3); this.torso.add(this.head);

    this.fork = softMesh([soft(at(pill(0.045, 1.25), 0, 0, -0.45, Math.PI / 2), 0xd8dcf0), soft(at(pill(0.045, 0.3), 0, 0, -1.08, 0, 0, Math.PI / 2), 0xd8dcf0), ...[-0.15, 0, 0.15].map((x) => soft(at(pill(0.03, 0.34), x, 0, -1.28, Math.PI / 2), 0xd8dcf0))]);
    for (const s of [-1, 1]) {
      const up = new THREE.Group(), low = new THREE.Group();
      up.add(softMesh([soft(at(pill(0.25, 0.42), 0, -0.32, 0), 0xe2e9fa), ...fur(40, [0.27, 0.46, 0.27], -0.3, 0.36, 20 + s, undefined, 0.11)]));
      low.add(softMesh([
        soft(at(pill(0.2, 0.4), 0, -0.28, 0), 0xe2e9fa), ...fur(34, [0.23, 0.42, 0.23], -0.26, 0.34, 30 + s, undefined, 0.1),
        soft(at(ball(0.27, 14).scale(1.05, 0.95, 0.72), 0, -0.72, 0), FACE), soft(at(ball(0.16, 10).scale(1.1, 1, 0.4), 0, -0.74, -0.17), PALE),
        ...[-0.17, 0, 0.17].flatMap((x) => [soft(at(pill(0.078, 0.16), x, -0.97, -0.04, 0.35), FACE), soft(at(new THREE.ConeGeometry(0.045, 0.16, 7), x, -1.13, -0.13, Math.PI + 0.5), 0xfff3d6)]), soft(at(pill(0.07, 0.12), -s * 0.26, -0.76, -0.06, 0.3, 0, -s * 0.7), FACE),
      ]));
      up.position.set(s * 0.9, 0.5, -0.05); low.position.y = -0.62; up.add(low); this.torso.add(up); this.arms.push({ up, low });
      const leg = new THREE.Group(), shin = new THREE.Group(), foot = new THREE.Group();
      leg.add(softMesh([soft(at(pill(0.3, 0.2), 0, -0.2, 0), 0xe2e9fa), ...fur(34, [0.32, 0.36, 0.33], -0.16, 0.34, 40 + s, undefined, 0.11)]));
      shin.add(softMesh([soft(at(pill(0.22, 0.16), 0, -0.18, 0), 0xe2e9fa), ...fur(24, [0.25, 0.28, 0.25], -0.16, 0.3, 50 + s, undefined, 0.1)]));
      foot.add(softMesh([soft(at(ball(0.3, 14).scale(0.95, 0.42, 1.5), 0, 0, -0.18), FACE), ...[-0.17, 0, 0.17].flatMap((x) => [soft(at(ball(0.11, 9), x, -0.01, -0.58), PALE), soft(at(new THREE.ConeGeometry(0.04, 0.12, 6), x, 0, -0.71, -Math.PI / 2), 0xfff3d6)])]));
      leg.position.set(s * 0.42, 1.02, 0); shin.position.y = -0.44; foot.position.y = -0.46; shin.add(foot); leg.add(shin); this.add(leg); this.legs.push({ up: leg, low: shin, foot });
    }
    this.fork.position.set(0, -0.86, -0.1); this.arms[1].low.add(this.fork);
    this.jar = softMesh([soft(at(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 16), 0, 0, 0), 0xa3122c), soft(at(new THREE.CylinderGeometry(0.215, 0.215, 0.09, 16), 0, 0.22, 0), 0xfff6e6), soft(at(rbox(0.26, 0.17, 0.05, 0.02), 0, -0.01, -0.19), 0xfff6e6), soft(at(ball(0.045, 8), -0.05, 0, -0.22), 0xe23d3d), soft(at(ball(0.045, 8), 0.05, 0.02, -0.22), 0xe23d3d)]);
    this.jar.position.set(-0.04, -0.98, -0.26); this.jar.rotation.x = -1.35; this.jar.visible = false; this.arms[1].low.add(this.jar);
    this.food.scale.setScalar(0.85); this.food.position.set(0, -0.98, -0.18); this.food.visible = false; this.arms[0].low.add(this.food);
  }

  private target(t: number, mode: YetiMode, run: number): Pose {
    const w = this.gait, s = Math.sin(w), b = Math.abs(Math.cos(w)), breath = Math.sin(t * 2.4);
    // Running: arms pump against the legs, the chest rolls over the standing leg.
    const pump = (k: number) => [0.55 + k * s * 0.95, 0.28, 1.25 - k * s * 0.35];
    const p: Pose = { y: run ? 0.1 - b * 0.2 : breath * 0.025, pitch: -0.3 * run, roll: s * 0.1 * run, twist: s * 0.2 * run, head: [0.24 * run, 0, -s * 0.05 * run], l: pump(1), r: pump(-1), jaw: run ? 0.35 + b * 0.3 : 0.15, brow: 0.45, lift: 0, lid: 0.25, smile: 0, cheek: 0 };
    if (!run) { p.l = [0.05, 0.25, 0.25]; p.r = [0.35, 0.25, 0.75]; }
    switch (mode) {
      case 'roar': Object.assign(p, { pitch: p.pitch * 0.3 + 0.12, l: [0.15, 2.25 + breath * 0.1, 0.5], r: [0.15, 2.25 - breath * 0.1, 0.5], jaw: 1.9 + Math.sin(t * 38) * 0.15, brow: 0.7, lid: 0 }); p.head[0] += 0.18; break;
      case 'eat': { const bite = Math.sin(t * 15); Object.assign(p, { l: [0.95 + bite * 0.05, -0.42, 1.55], jaw: 0.35 + Math.max(0, bite) * 0.75, brow: -0.25, lift: 0.05, lid: 0.75, cheek: 0.6 + bite * 0.4 }); p.head = [-0.12 + bite * 0.05, 0.1, bite * 0.05]; if (!run) p.r = [0.5, 0.3, 1]; break; }
      case 'laugh': { const ha = Math.abs(Math.sin(t * 11)); Object.assign(p, { y: p.y + ha * 0.09, pitch: 0.12 + ha * 0.1, l: [0.9, -0.1, 1.6], r: [1.5, 0.35, 0.15], jaw: 1 + ha * 0.7, brow: -0.35, lift: 0.07, lid: 0.95, cheek: 0.7 }); p.head[0] = 0.28 + ha * 0.12; break; }
      case 'miss': { const f = Math.sin(t * 19); Object.assign(p, { pitch: -0.55, roll: f * 0.16, l: [1.2 + f, 1.5, 0.3], r: [1.2 - f, 1.5, 0.3], jaw: 1.3, brow: -0.5, lift: 0.13, lid: 0 }); p.head[0] = 0.5; break; }
      case 'tumble': Object.assign(p, { pitch: -0.3, l: [3, 0.5, 0.1], r: [3, 0.5, 0.1], jaw: 1.6, brow: -0.6, lift: 0.14, lid: 0 }); break;
      case 'pant': { const h = Math.sin(t * 7); Object.assign(p, { y: -0.08, pitch: -0.72 + h * 0.05, l: [0.95, 0.12, 0.15], r: [0.95, 0.12, 0.15], jaw: 1 + h * 0.3, brow: -0.3, lift: 0.04, lid: 0.55, cheek: 0.3 }); p.head[0] = 0.5 + h * 0.06; break; }
      case 'share': Object.assign(p, { pitch: -0.14, l: [1.45 + breath * 0.05, 0.05, 0.12], r: [0.1, 0.25, 0.3], jaw: 0, brow: -0.42, lift: 0.07, lid: 0.3, smile: 1, cheek: 0.45 }); if (this.jam) p.r = [1.1, 0.12, 0.35]; p.head = [0.05, 0, 0.16 + breath * 0.04]; break;
      case 'hug': Object.assign(p, { pitch: -0.18, l: [1.2, -0.38, 0.35], r: [1.2, -0.38, 0.35], jaw: 0, brow: -0.3, lift: 0.06, lid: 1, smile: 1, cheek: 0.7 }); p.head = [-0.12, 0, 0.22 + breath * 0.05]; break;
      case 'grab': Object.assign(p, { pitch: -0.12, l: [1.2, -0.1, 0.55], r: [1.2, -0.1, 0.55], jaw: 1.5 + Math.sin(t * 30) * 0.1, brow: 0.7, lid: 0 }); p.head[0] = 0.15; break;
      case 'sad': Object.assign(p, { y: -0.05, pitch: -0.2, l: [0.1, 0.08, 0.1], r: [0.1, 0.08, 0.1], jaw: 0.1, brow: -0.6, lift: 0.05, lid: 0.45 }); p.head[0] = -0.3; break;
      case 'stand': p.jaw = 0.05; break;
    }
    return p;
  }

  /** @param running keeps the legs going under any other mood. */
  animate(t: number, mode: YetiMode, running = mode === 'run') {
    const dt = clamp(t - this.last, 0, 0.1); this.last = t;
    if (running) this.gait += dt * 10.5;
    this.steps = Math.floor(this.gait / Math.PI + 0.5);
    const run = running ? 1 : 0, to = this.target(t, mode, run), q = this.p ? 1 - Math.exp(-(mode === 'run' ? 16 : 13) * dt) : 1;
    this.p ??= to;
    const p = this.p, mix = (a: number, b: number) => lerp(a, b, q);
    for (const k of ['y', 'pitch', 'roll', 'twist', 'jaw', 'brow', 'lift', 'lid', 'smile', 'cheek'] as const) p[k] = mix(p[k], to[k]);
    for (const k of ['head', 'l', 'r'] as const) p[k] = p[k].map((v, i) => mix(v, to[k][i])) as [number, number, number];

    const { arm, wind, hit } = this.blow, e = Math.sin(Math.min(1, hit) * Math.PI * 0.5), W = Math.min(1, wind * 1.5);
    // The whole trunk winds up with the arm and follows it through.
    const swing = arm * W * (-0.5 + 0.55 * e);
    this.torso.position.y = 1.62 + p.y + (arm ? 0 : W * 0.16 * (1 - 2 * e));
    this.torso.rotation.set(p.pitch + (arm ? 0 : W * (0.28 - 0.75 * e)), p.twist * (1 - W) + swing, p.roll, 'YXZ');
    // Flesh has weight: it flattens as the foot takes it.
    const sq = run * Math.cos(this.gait * 2) * 0.035; this.torso.scale.set(1 + sq, 1 - sq, 1 + sq);
    this.head.rotation.set(p.head[0] - p.pitch * 0.35, clamp(p.head[1] + this.look - this.torso.rotation.y * 0.6, -1.25, 1.25), p.head[2], 'YXZ');
    this.arms.forEach(({ up, low }, i) => {
      const s = i ? 1 : -1, a = i ? p.r : p.l, mine = W > 0 && (!arm || arm === s);
      // Back and out, then across in front of him; or up over the head, then down.
      const b = arm ? [1.45 + 0.1 * e, 1.7 - 1.35 * e, 0.75 - 0.6 * e] : [2.95 - 2 * e, 0.3, 0.75 - 0.6 * e], k = mine ? W : 0;
      up.rotation.set(lerp(a[0], b[0], k), 0, s * lerp(a[1], b[1], k)); low.rotation.x = lerp(a[2], b[2], k);
    });
    this.legs.forEach(({ up, low, foot }, i) => {
      const a = this.gait + i * Math.PI, sw = Math.sin(a), stand = 1 - run;
      const spread = mode === 'pant' || mode === 'laugh' ? 0.14 : 0.03;
      up.rotation.set(run * (sw * 0.95 + 0.3) + stand * 0.06, 0, (i ? 1 : -1) * spread * stand);
      const knee = run * (0.25 + Math.max(0, Math.cos(a + 0.4)) * 1.35) + stand * 0.12; low.rotation.x = -knee; foot.rotation.x = knee - up.rotation.x + run * (0.25 * Math.max(0, sw) - 0.35 * Math.max(0, Math.cos(a)));
    });
    if (mode === 'tumble') this.legs.forEach(({ up }, i) => { up.rotation.x = -0.6 + Math.sin(t * 16 + i * 3) * 0.5; });
    // Face
    this.jaw.scale.set(1, Math.max(0.05, p.jaw), 1); this.jaw.visible = p.jaw > 0.06;
    this.smile.visible = p.smile > 0.4; this.smile.scale.setScalar(Math.max(0.01, p.smile));
    this.cheeks.scale.setScalar(0.72 + p.cheek * 0.34); this.cheeks.position.set(0, -0.02, -0.02 - p.cheek * 0.03);
    const blink = (t * 0.31) % 1 > 0.965 ? 1 : 0;
    this.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * p.brow; b.position.y = 0.43 + p.lift - Math.max(0, p.brow) * 0.07; });
    this.lids.forEach((l) => { l.rotation.x = lerp(0.5, -1.45, Math.max(blink, p.lid)); });
    this.pupils.forEach((e2, i) => { e2.position.x = (i ? 1 : -1) * 0.2 - clamp(this.look, -1, 1) * 0.045; e2.visible = Math.max(blink, p.lid) < 0.93; });
    this.food.visible = mode === 'eat' || mode === 'share'; this.jar.visible = this.jam; this.fork.visible = !this.jam && !['hug', 'grab', 'pant', 'share'].includes(mode);
  }
}
