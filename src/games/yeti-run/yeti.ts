/** The Yeti: a heavy runner with a face that shows what he thinks. */
import * as THREE from 'three';
import { mulberry } from './course';
import { at, ball, cheeseGeometry, pill, rbox, soft, softMat, softMesh } from './models';
import file from '../../assets/yeti/yeti.bin?url';
import color from '../../assets/yeti/yeti-color.webp';
import normal from '../../assets/yeti/yeti-normal.webp';
import orm from '../../assets/yeti/yeti-orm.webp';
import fur from '../../assets/yeti/yeti-fur.webp';
import { Wardrobe, stir } from '../../engine/skin';

const { lerp, clamp } = THREE.MathUtils;

/** run, and what the upper body does on the spot or while running (`animate(..., true)`). */
export type YetiMode = 'run' | 'roar' | 'eat' | 'stand' | 'laugh' | 'miss' | 'tumble' | 'pant' | 'share' | 'hug' | 'grab' | 'sad';

/** Where the tips of the hair are left behind when he moves. There is only ever one Yeti in a picture. */
const hairs = { uSway: { value: new THREE.Vector3() }, uTime: { value: 0 } };
let skin: Wardrobe | undefined, coat: THREE.Material | undefined, gaze: THREE.Material | undefined;
/** Hair: locks on a clear ground, root at the top (blender/yeti.py draws them and sets them into the skin). */
const furMat = () => {
  if (coat) return coat;
  const locks = new THREE.TextureLoader().load(fur); locks.colorSpace = THREE.SRGBColorSpace; locks.anisotropy = 4;
  return coat = stir(Object.assign(new THREE.MeshStandardMaterial({ map: locks, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85 }), {
  onBeforeCompile: (sh: THREE.WebGLProgramParametersWithUniforms) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 px = fwidth(vMapUv) * vec2(1024., 512.); diffuseColor.a *= 1. + .35 * max(0., log2(max(px.x, px.y))); }')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') // one round coat, whichever way a tuft is turned
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          // The tips glow with the sun behind them.
          vec3 toCam = normalize(vViewPosition), toSun = directionalLights[0].direction; float edge = 1. - clamp(dot(normal, toCam), 0., 1.);
          outgoingLight += directionalLights[0].color * diffuseColor.rgb * pow(edge, 2.5) * max(-dot(toSun, toCam), 0.) * .5;
        #endif
        #include <opaque_fragment>`);
  },
}), 'fur', hairs, 'float tip = (1. - uv.y) * (1. - uv.y); transformed += tip * (uSway + .018 * sin(vec3(1.3, 1.9, 1.6) * uTime + position.yzx * vec3(5., 7., 6.)));');
};
/** An eye with an amber iris, looking along -z. */
function eyeball() {
  if (!gaze) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!, rnd = mulberry(4), cx = 128, cy = 128;
    x.fillStyle = '#c9b795'; x.fillRect(0, 0, 512, 256); x.lineWidth = 1;
    for (let i = 0; i < 60; i++) { const a = rnd() * 7, r = 42 + rnd() * 20; x.strokeStyle = `rgba(150,60,40,${0.1 + rnd() * 0.25})`; x.beginPath(); x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.lineTo(cx + Math.cos(a + 0.2) * r * 2, cy + Math.sin(a + 0.2) * r * 2); x.stroke(); }
    const g = x.createRadialGradient(cx, cy, 12, cx, cy, 42); g.addColorStop(0, '#c98a2c'); g.addColorStop(0.7, '#8f5a18'); g.addColorStop(0.93, '#2c1a0c'); g.addColorStop(1, 'rgba(60,40,24,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 42, 0, 7); x.fill();
    for (let i = 0; i < 90; i++) { const a = i * 0.0698, r = 18 + rnd() * 18; x.strokeStyle = `rgba(${rnd() > 0.5 ? '240,190,90' : '70,38,10'},.35)`; x.beginPath(); x.moveTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); }
    x.fillStyle = '#080605'; x.beginPath(); x.arc(cx, cy, 17, 0, 7); x.fill();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; gaze = new THREE.MeshStandardMaterial({ map, roughness: 0.12 });
  }
  return new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 18).rotateY(Math.PI), gaze);
}

// The rest pose of blender/yeti.py.
const CHEST = 1.62, SHOULDER = [0.86, 0.5], UPPER = 0.66, OPEN = 0.62, HIP = [0.4, 1.02], THIGH = 0.44, SHIN = 0.46, NECK = [1, -0.34], JAW = [-0.16, -0.08], BROW = [0.16, 0.19, -0.34], LIP = [0.2, -0.23, -0.36], EYE = [0.148, 0.085, -0.292];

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
  private jaw = new THREE.Group(); private lips: THREE.Group[] = [];
  private brows: THREE.Group[] = []; private lids: THREE.Mesh[] = []; private eyes: THREE.Mesh[] = [];
  private arms: { up: THREE.Group; low: THREE.Group }[] = [];
  private legs: { up: THREE.Group; low: THREE.Group; foot: THREE.Group }[] = [];
  /** Cranberry sauce instead of the fork. */
  jam = false; private jar: THREE.Mesh;
  private food = new THREE.Mesh(cheeseGeometry(), softMat); private fork: THREE.Mesh;
  private bib = new THREE.Group(); private was = new THREE.Vector3(); private drag = new THREE.Vector3(); private dragV = new THREE.Vector3();
  private p: Pose | null = null;
  private last = 0; private gait = 0;

  constructor() {
    super();
    const w = skin ??= new Wardrobe(file, color, normal, orm, 1.5), hang = (name: string, on: THREE.Object3D, y: number, z = 0) => { const m = w.piece(name); m.position.set(0, -y, -z); on.add(m); };
    const joint = (on: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); on.add(g); return g; };
    this.torso.position.y = CHEST; this.add(this.torso); this.head.position.set(0, NECK[0], NECK[1]); this.torso.add(this.head); this.jaw.position.set(0, JAW[0], JAW[1]); this.head.add(this.jaw);
    this.bib.position.set(0, 0.56, -0.72); this.torso.add(this.bib); hang('bib', this.bib, CHEST + 0.56, -0.72); hang('head', this.head, CHEST + NECK[0], NECK[1]); hang('jaw', this.jaw, CHEST + NECK[0] + JAW[0], NECK[1] + JAW[1]);
    for (const s of [-1, 1]) {
      const up = joint(this.torso, s * SHOULDER[0], SHOULDER[1], -0.05), low = joint(up, 0, -UPPER); up.rotation.z = s * OPEN; this.arms.push({ up, low });
      const leg = joint(this, s * HIP[0], HIP[1]), shin = joint(leg, 0, -THIGH); this.legs.push({ up: leg, low: shin, foot: joint(shin, 0, -SHIN) });
      this.brows.push(joint(this.head, s * BROW[0], BROW[1], BROW[2])); this.lips.push(joint(this.head, s * LIP[0], LIP[1], LIP[2]));
      const eye = eyeball(); eye.position.set(s * EYE[0], EYE[1], EYE[2]); this.eyes.push(eye);
      const lid = softMesh([soft(new THREE.SphereGeometry(0.0745, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), 0x4f4643)]); lid.position.copy(eye.position); this.lids.push(lid); this.head.add(eye, lid);
    }
    const [al, ar] = this.arms, [ll, lr] = this.legs, joints = [this.torso, al.up, al.low, ar.up, ar.low, ll.up, ll.low, ll.foot, lr.up, lr.low, lr.foot, this.head, this.jaw, ...this.brows, ...this.lips];
    this.updateMatrixWorld(true); const rest = joints.map((j) => j.matrixWorld.clone()); this.add(w.cloth('body', joints, rest), w.cloth('fur', joints, rest, furMat()));

    this.fork = softMesh([soft(at(pill(0.045, 1.25), 0, 0, -0.45, Math.PI / 2), 0x8b8f94), soft(at(pill(0.045, 0.3), 0, 0, -1.08, 0, 0, Math.PI / 2), 0x8b8f94), ...[-0.15, 0, 0.15].map((x) => soft(at(pill(0.03, 0.34), x, 0, -1.28, Math.PI / 2), 0x8b8f94))]);
    this.fork.position.set(-0.02, -1.03, -0.1); this.arms[1].low.add(this.fork);
    this.jar = softMesh([soft(at(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 16), 0, 0, 0), 0xa3122c), soft(at(new THREE.CylinderGeometry(0.215, 0.215, 0.09, 16), 0, 0.22, 0), 0xfff6e6), soft(at(rbox(0.26, 0.17, 0.05, 0.02), 0, -0.01, -0.19), 0xfff6e6), soft(at(ball(0.045, 8), -0.05, 0, -0.22), 0xe23d3d), soft(at(ball(0.045, 8), 0.05, 0.02, -0.22), 0xe23d3d)]);
    this.jar.position.set(-0.04, -1.1, -0.26); this.jar.rotation.x = -1.35; this.jar.visible = false; this.arms[1].low.add(this.jar);
    this.food.scale.setScalar(0.85); this.food.position.set(0.02, -1.04, -0.2); this.food.visible = false; this.arms[0].low.add(this.food);
  }

  private target(t: number, mode: YetiMode, run: number): Pose {
    const w = this.gait, s = Math.sin(w), b = Math.abs(Math.cos(w)), breath = Math.sin(t * 2.4);
    // Running: arms pump against the legs, the chest rolls over the standing leg.
    const pump = (k: number) => [0.55 + k * s * 0.95, 0.28, 1.25 - k * s * 0.35];
    const p: Pose = { y: run ? 0.1 - b * 0.2 : breath * 0.025, pitch: -0.3 * run, roll: s * 0.1 * run, twist: s * 0.2 * run, head: [0.24 * run, 0, -s * 0.05 * run], l: pump(1), r: pump(-1), jaw: run ? 0.35 + b * 0.3 : 0.15, brow: 0.45, lift: 0, lid: 0.25, smile: 0, cheek: 0 };
    if (!run) { p.l = [0.05, 0.25, 0.25]; p.r = [0.35, 0.25, 0.75]; }
    switch (mode) {
      case 'roar': Object.assign(p, { pitch: p.pitch * 0.3 + 0.12, l: [0.15, 2.25 + breath * 0.1, 0.5], r: [0.15, 2.25 - breath * 0.1, 0.5], jaw: 1.9 + Math.sin(t * 38) * 0.15, brow: 0.7, lid: 0 }); p.head[0] += 0.18; break;
      case 'eat': { const bite = Math.sin(t * 15); Object.assign(p, { l: [0.68 + bite * 0.05, -0.74, 1.66], jaw: 0.35 + Math.max(0, bite) * 0.75, brow: -0.25, lift: 0.05, lid: 0.75, cheek: 0.6 + bite * 0.4 }); p.head = [-0.12 + bite * 0.05, 0.1, bite * 0.05]; if (!run) p.r = [0.5, 0.3, 1]; break; }
      case 'laugh': { const ha = Math.abs(Math.sin(t * 11)); Object.assign(p, { y: p.y + ha * 0.09, pitch: 0.12 + ha * 0.1, l: [0.9, -0.1, 1.6], r: [1.5, 0.35, 0.15], jaw: 1 + ha * 0.7, brow: -0.35, lift: 0.07, lid: 0.95, cheek: 0.7 }); p.head[0] = 0.28 + ha * 0.12; break; }
      case 'miss': { const f = Math.sin(t * 19); Object.assign(p, { pitch: -0.55, roll: f * 0.16, l: [1.2 + f, 1.5, 0.3], r: [1.2 - f, 1.5, 0.3], jaw: 1.3, brow: -0.5, lift: 0.13, lid: 0 }); p.head[0] = 0.5; break; }
      case 'tumble': Object.assign(p, { pitch: -0.3, l: [3, 0.5, 0.1], r: [3, 0.5, 0.1], jaw: 1.6, brow: -0.6, lift: 0.14, lid: 0 }); break;
      case 'pant': { const h = Math.sin(t * 7); Object.assign(p, { y: -0.08, pitch: -0.72 + h * 0.05, l: [0.95, 0.12, 0.15], r: [0.95, 0.12, 0.15], jaw: 1 + h * 0.3, brow: -0.3, lift: 0.04, lid: 0.55, cheek: 0.3 }); p.head[0] = 0.5 + h * 0.06; break; }
      case 'share': Object.assign(p, { pitch: -0.14, l: [1.45 + breath * 0.05, 0.05, 0.12], r: [0.1, 0.25, 0.3], jaw: 0, brow: -0.42, lift: 0.07, lid: 0.3, smile: 1, cheek: 0.45 }); if (this.jam) p.r = [1.1, 0.12, 0.35]; p.head = [0.05, 0, 0.16 + breath * 0.04]; break;
      case 'hug': Object.assign(p, { pitch: -0.18, l: [1.2, -0.38, 0.35], r: [1.2, -0.38, 0.35], jaw: 0, brow: -0.3, lift: 0.06, lid: 1, smile: 1, cheek: 0.7 }); p.head = [-0.12, 0, 0.22 + breath * 0.05]; break;
      case 'grab': Object.assign(p, { pitch: -0.12, l: [1.2, -0.1, 0.55], r: [1.2, -0.1, 0.55], jaw: 1.5 + Math.sin(t * 30) * 0.1, brow: 0.7, lid: 0 }); p.head[0] = 0.15; break;
      case 'sad': Object.assign(p, { y: -0.05, pitch: -0.2, l: [0.1, 0.08, 0.1], r: [0.1, 0.08, 0.1], jaw: 0.1, brow: -0.6, lift: 0.05, lid: 0.45, smile: -0.9 }); p.head[0] = -0.3; break;
      case 'stand': p.jaw = 0.05; break;
    }
    return p;
  }

  /** Hair and napkin: heavy, late, and a little springy. */
  private loose(t: number, dt: number, run: number) {
    const at = new THREE.Vector3(this.torso.rotation.y * 0.5 + this.torso.rotation.z * 0.5, this.torso.position.y, -this.torso.rotation.x * 0.6);
    if (dt > 0 && this.was.y) {
      const pull = at.clone().sub(this.was).divideScalar(dt).clampScalar(-3, 3).multiplyScalar(-0.045); pull.z += run * 0.07;
      for (let n = Math.ceil(dt / 0.02), h = dt / n; n--;) { this.dragV.addScaledVector(pull.clone().sub(this.drag), 160 * h).multiplyScalar(Math.exp(-11 * h)); this.drag.addScaledVector(this.dragV, h); }
      this.drag.clampLength(0, 0.2);
    }
    this.was.copy(at); hairs.uSway.value.copy(this.drag); hairs.uTime.value = t;
    // The napkin hangs straight down when he leans forward, and flaps.
    this.bib.rotation.set(clamp(-this.torso.rotation.x * 0.55 + this.drag.y * 2.2 + run * Math.sin(t * 13) * 0.04, 0, 0.9), 0, clamp(this.drag.x * 1.5 - this.torso.rotation.z * 0.5, -0.3, 0.3));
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
    this.torso.position.y = CHEST + p.y + (arm ? 0 : W * 0.16 * (1 - 2 * e));
    this.torso.rotation.set(p.pitch + (arm ? 0 : W * (0.28 - 0.75 * e)), p.twist * (1 - W) + swing, p.roll, 'YXZ');
    // Flesh has weight: it flattens as the foot takes it.
    const sq = run * Math.cos(this.gait * 2) * 0.035, air = (0.5 + 0.5 * Math.sin(t * (run ? 7 : 2.4))) * 0.018; this.torso.scale.set(1 + sq + air * 0.6, 1 - sq, 1 + sq + air);
    this.head.rotation.set(p.head[0] - p.pitch * 0.35, clamp(p.head[1] + this.look - this.torso.rotation.y * 0.6, -1.25, 1.25), p.head[2], 'YXZ');
    this.arms.forEach(({ up, low }, i) => {
      const s = i ? 1 : -1, a = i ? p.r : p.l, mine = W > 0 && (!arm || arm === s);
      // Back and out, then across in front of him; or up over the head, then down.
      const b = arm ? [1.45 + 0.1 * e, 1.7 - 1.35 * e, 0.75 - 0.6 * e] : [2.95 - 2 * e, 0.3, 0.75 - 0.6 * e], k = mine ? W : 0;
      up.rotation.set(lerp(a[0], b[0], k), 0, s * lerp(a[1], b[1], k)); low.rotation.x = lerp(a[2], b[2], k);
    });
    this.loose(t, dt, run);
    this.legs.forEach(({ up, low, foot }, i) => {
      const a = this.gait + i * Math.PI, sw = Math.sin(a), stand = 1 - run;
      const spread = mode === 'pant' || mode === 'laugh' ? 0.14 : 0.03;
      up.rotation.set(run * (sw * 0.95 + 0.3) + stand * 0.06, 0, (i ? 1 : -1) * spread * stand);
      const knee = run * (0.25 + Math.max(0, Math.cos(a + 0.4)) * 1.35) + stand * 0.12; low.rotation.x = -knee; foot.rotation.x = knee - up.rotation.x + run * (0.25 * Math.max(0, sw) - 0.35 * Math.max(0, Math.cos(a)));
    });
    if (mode === 'tumble') this.legs.forEach(({ up }, i) => { up.rotation.x = -0.6 + Math.sin(t * 16 + i * 3) * 0.5; });
    // Face
    this.jaw.rotation.x = -0.34 * p.jaw;
    this.lips.forEach((l, i) => { const k = p.smile + p.cheek * 0.5, s = i ? 1 : -1; l.position.set(s * (LIP[0] + 0.025 * k), LIP[1] + 0.05 * k, LIP[2] + 0.03 * k); });
    // Eyes never rest: they jump to something, hold, and jump again.
    const beat = Math.floor(t * 1.4), dart = (k: number) => Math.sin(beat * 12.9898 + k * 78.2) * (Math.sin(beat * 4.1) > 0 ? 1 : 0.15);
    const blink = (t * 0.31) % 1 > 0.965 ? 1 : 0;
    this.brows.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (p.brow * 0.5 + Math.sin(t * 1.3 + i) * 0.03); b.position.y = BROW[1] + p.lift * 0.5 - Math.max(0, p.brow) * 0.03; });
    this.lids.forEach((l) => { l.rotation.x = lerp(0.5, -1.45, Math.max(blink, p.lid)); });
    this.eyes.forEach((e2) => { e2.rotation.set(dart(1.7) * 0.1, clamp(this.look, -1, 1) * 0.4 + dart(0) * 0.22, 0); });
    this.food.visible = mode === 'eat' || mode === 'share'; this.jar.visible = this.jam; this.fork.visible = !this.jam && !['hug', 'grab', 'pant', 'share'].includes(mode);
  }
}
