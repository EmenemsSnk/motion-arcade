/** Draws the ski jump. Reads the simulation, never changes it. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { mulberry } from '../yeti-run/course';
import { Snowfall, Spray } from '../yeti-run/fx';
import { plant } from '../../engine/nature';
import { COSTUMES, Jumper } from './jumper';
import { makeHut, makeSheep, softMat } from '../yeti-run/models';
import { Yeti } from '../yeti-run/yeti';
import { DAY, DUSK, NIGHT, groundNormals, backdrop, lights, snowMaterial } from '../../engine/outdoors';
import type { Hill } from './hill';
import type { JumpEvent, JumpSim } from './sim';

const { lerp, clamp, smoothstep, damp } = THREE.MathUtils;
const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });

function board(text: string, bg: string, w = 256, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = '#fff6e6'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `italic 800 ${h * 0.8}px 'Barlow Condensed', sans-serif`; x.fillText(text, w / 2, h * 0.54);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: t });
}

/** Many copies of one model in as few draw calls as it has parts. */
function spread(model: THREE.Object3D, list: THREE.Matrix4[]) {
  const g = new THREE.Group(), m = new THREE.Matrix4(); model.updateMatrixWorld(true);
  model.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const t = new THREE.InstancedMesh(o.geometry, o.material, list.length); list.forEach((l, i) => t.setMatrixAt(i, m.multiplyMatrices(l, o.matrixWorld))); t.computeBoundingSphere(); g.add(t); });
  return g;
}

/** Everything that never moves: hill, track, forest, valley, stands. */
function scenery(hill: Hill, light: boolean) {
  const { gate: GATE, end: END, k: K, width: WIDTH } = hill, { out: [OUT], marks, step } = hill.shape, night = hill.shape.light === 'night', BIG = K > 300 ? 2 : K > 150 ? 1.5 : 1;
  const track = (s: number) => hill.track(s), landing = (s: number) => hill.landing(s), terrain = (x: number, s: number) => hill.terrain(x, s);
  const at = (x: number, s: number, h = 0) => new THREE.Vector3(x, terrain(x, s) + h, -s);
  const g = new THREE.Group();
  const cols = [0, 2, 4, 6, 8, 10, WIDTH + 1, 14, 17, 21, 27, 35, 48, 66, 90], xs = [...cols.slice(1).reverse().map((v) => -v), ...cols];
  const snowM = snowMaterial(WIDTH, night ? WIDTH + 6 : 0);
  const S0 = GATE - 40, ROW = 3, PARTS = Math.round((END - S0) / 115);
  for (let part = 0; part < PARTS; part++) { // in pieces, so the unseen ones are skipped
    const len = (END - S0) / PARTS, rows = Math.ceil(len / ROW) + 1, n = xs.length;
    const pos: number[] = [], col: number[] = [], side: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
      const s = S0 + part * len + Math.min(len, r * ROW), x = xs[k], p = at(x, s), inside = Math.abs(x) <= WIDTH;
      pos.push(p.x, p.y, p.z); side.push(s > 0 ? x : 99);
      c.set(0xffffff).multiplyScalar(inside ? 1 : 0.97 + 0.03 * Math.sin(s * 0.7 + k * 1.1)); col.push(c.r, c.g, c.b);
      if (r && k) { const a = (r - 1) * n + k - 1, b = a + 1, e = a + n, f = e + 1; if ((r + k) & 1) idx.push(a, b, f, a, f, e); else idx.push(a, b, e, b, f, e); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); geo.setIndex(idx); groundNormals(geo, (x, z) => terrain(x, -z));
    const m = new THREE.Mesh(geo, snowM); m.receiveShadow = true; g.add(m);
  }

  // The country around: the mountain's shoulders, the valley and the ranges behind it, in big pieces.
  {
    const xs2 = [84, 110, 140, 180, 230, 300, 390, 500, 640, 820, 1050, 1350], X = [...xs2.slice().reverse().map((v) => -v), -42, 0, 42, ...xs2], S: number[] = [], pos: number[] = [], col: number[] = [], side: number[] = [], idx: number[] = [], n = X.length, c = new THREE.Color(), rough = mulberry(77);
    for (let s = S0 - 500; s < END + 1500; s += s > S0 - 60 && s < END + 120 ? 15 : 45) S.push(s);
    S.forEach((s, r) => X.forEach((x, k) => {
      const edge = Math.abs(x) < 85 && s > S0 && s < END ? 2.5 : 0; pos.push(x, terrain(x, s) - edge, -s); side.push(99); c.setScalar(0.9 + 0.08 * rough()); col.push(c.r, c.g, c.b);
      if (!r || !k) return; const hole = Math.abs(x) < 85 && Math.abs(X[k - 1]) < 85 && S[r - 1] >= S0 && s <= END; if (hole) return;
      const a = (r - 1) * n + k - 1, b = a + 1, e = a + n, f = e + 1; if ((r + k) & 1) idx.push(a, b, f, a, f, e); else idx.push(a, b, e, b, f, e);
    }));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); geo.setIndex(idx); geo.computeVertexNormals();
    const land = new THREE.Mesh(geo, snowM); g.add(land);
  }

  // In-run: an icy deck with rails, standing on trusses.
  const deck: THREE.BufferGeometry[] = [], rails: THREE.BufferGeometry[] = [], sides: THREE.BufferGeometry[] = [], legs: THREE.BufferGeometry[] = [], ice: THREE.BufferGeometry[] = [];
  const beam = (list: THREE.BufferGeometry[], w: number, h: number, a: THREE.Vector3, b: THREE.Vector3) => {
    const d = b.clone().sub(a), q = new THREE.BoxGeometry(w, h, d.length() + 0.05).toNonIndexed(); q.deleteAttribute('uv');
    q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())); q.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); list.push(q);
  };
  const TOP = GATE - 8, P = (x: number, s: number, h: number) => new THREE.Vector3(x, track(s) + h, -s);
  for (let s = TOP; s < 0; s += 4) {
    const e = Math.min(0, s + 4);
    beam(deck, 3.6, 0.35, P(0, s, -0.24), P(0, e, -0.24));
    for (const x of [-1, 1]) { beam(rails, 0.1, 0.1, P(x * 1.75, s, 0.75), P(x * 1.75, e, 0.75)); beam(sides, 0.06, 0.42, P(x * 1.72, s, 0.12), P(x * 1.72, e, 0.12)); beam(ice, 0.2, 0.05, P(x * 0.17, s, -0.045), P(x * 0.17, e, -0.045)); beam(rails, 0.1, 0.1, P(x * 1.75, s, -0.1), P(x * 1.75, s + 0.01, 0.75)); }
    if ((s - TOP) % 12 === 0) for (const x of [-1.6, 1.6]) {
      const base = at(x * 1.7, s, -1);
      beam(legs, 0.3, 0.3, base, P(x, s, -0.4)); beam(legs, 0.16, 0.16, base, P(-x, s, -0.4));
    }
  }
  beam(rails, 3.9, 0.3, P(0, -0.35, -0.2), P(0, 0, -0.2));
  for (const [l, m] of [[sides, mat(0x2f5f8f)], [deck, mat(0xdde5ee)], [rails, mat(0x9c2a26)], [legs, mat(0x59473a)], [ice, mat(0xa3bdd6)]] as const) {
    const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = true; g.add(o);
  }
  // The bar to sit on, its posts, and the lamp that turns green.
  { const bar = [] as THREE.BufferGeometry[], h = track(GATE) + 0.34, z = -GATE + 0.3; beam(bar, 0.16, 0.1, new THREE.Vector3(-1.78, h, z), new THREE.Vector3(1.78, h, z));
    for (const x of [-1.78, 1.78]) beam(bar, 0.12, 0.12, new THREE.Vector3(x, track(GATE) - 0.3, z), new THREE.Vector3(x, h + 0.55, z));
    const o = new THREE.Mesh(mergeGeometries(bar), mat(0xb9952c)); o.castShadow = true; g.add(o); }
  // Start hut on top
  const top = new THREE.Group(), box = (w: number, h: number, d: number, c: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); m.castShadow = true; top.add(m); };
  box(5, 0.4, 7, 0x6b4430, 0, -0.45, 3.2); box(4.6, 3, 3.6, 0x8a5636, 0, 1.2, 5); box(5.4, 0.35, 4.6, 0xf3ecff, 0, 2.9, 5);
  top.position.copy(P(0, TOP, 0)); g.add(top);
  // Tower under the start
  const foot = terrain(0, TOP - 5), high = track(TOP) - foot; box(4, high + 3, 4, 0x5d5876, 0, -high / 2 - 1.6, 5);

  // Distance lines and their boards
  const line = (m: number, color: number, w: number) => {
    const s = hill.atLength(m), q = new THREE.PlaneGeometry(WIDTH * 2, w); q.rotateX(-Math.PI / 2 - hill.angleAt(s));
    const o = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    o.position.set(0, landing(s) + 0.07, -s); g.add(o);
  };
  for (let m = marks[0]; m <= marks[marks.length - 1]; m += step) if (m !== K) line(m, 0x7f9bea, 0.35 * BIG);
  line(K, 0xe23d3d, 0.7 * BIG);
  for (const m of marks) for (const x of [-1, 1]) {
    const s = hill.atLength(m), b = new THREE.Mesh(new THREE.BoxGeometry(2.6 * BIG, 1.3 * BIG, 0.12), board(String(m), m === K ? '#e23d3d' : '#231d3a'));
    b.position.copy(at(x * (WIDTH + 0.3 + 1.3 * BIG), s, 1.05 * BIG)); b.rotation.y = -x * 0.35; g.add(b);
  }

  // Forest
  const rnd = mulberry(31), AREA = 100, spots = new Map<number, THREE.Matrix4[]>(); // by area and detail, so the ones out of sight cost nothing
  for (let i = 0; i < Math.min(900, (END - S0) * 1.12); i++) {
    const s = S0 + rnd() * (END - S0 - 6), x = (rnd() < 0.5 ? -1 : 1) * (WIDTH + 8 + rnd() ** 1.4 * 66), k = 0.9 + rnd() * 1.1;
    if (s > OUT + 26 && s < OUT + 158 && Math.abs(x) < 40) continue;
    const key = Math.floor((s - S0) / AREA) * 2 + (Math.abs(x) < WIDTH + 17 && i % 3 ? 0 : 1); if (!spots.has(key)) spots.set(key, []);
    spots.get(key)!.push(new THREE.Matrix4().compose(at(x, s, -0.3), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3(k, k * 1.15, k)));
  }
  spots.forEach((l, key) => { const e = new THREE.Vector3(), t = plant(l.map((m) => ({ m, color: new THREE.Color().setScalar(night ? clamp(1.25 - Math.abs(e.setFromMatrixPosition(m).x) / 34, 0.1, 0.9) : 1) }))); t.castShadow = key % 2 === 0; g.add(t); });
  // Woods in patches all over the country, thinner with distance.
  const far: { m: THREE.Matrix4; color: THREE.Color }[] = [], ground = (s: number) => hill.shape.out[1] + 30 - s, N = light ? 1100 : 2800;
  for (let i = 0; i < N * 6 && far.length < N; i++) {
    const s = S0 - 120 + rnd() * (END - S0 + 820), x = (rnd() * 2 - 1) * (90 + 620 * rnd()), side = Math.abs(x), flat = ground(s) < 0;
    if (s < END - 4 && s > S0 && side < 82) continue; if (flat && side < 46 && s < END + 30) continue;
    if (Math.sin(x / 47 + 2 * Math.sin(s / 83)) + Math.cos(s / 61 - x / 90) < (flat ? 0.35 : -0.5)) continue; // clearings
    const k = 1 + rnd() * 1.1; far.push({ m: new THREE.Matrix4().makeScale(k, k * 1.15, k).setPosition(at(x, s, -0.6)), color: new THREE.Color().setScalar(night ? 0.13 : 0.92 + 0.1 * rnd()) });
  }
  for (let i = 0; i < far.length; i += 700) g.add(plant(far.slice(i, i + 700)));

  // A village in the valley: cottages along two lanes, and a church.
  const homes: THREE.Matrix4[] = [], Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), FLOOR = hill.shape.out[1];
  for (let i = 0; i < 46; i++) { const lane = i % 2 ? 1 : -1, j = i >> 1, s = FLOOR + 20 + j * 21 + rnd() * 8, x = lane * (58 + 42 * (rnd() < 0.5 ? 0 : 1) + rnd() * 16 + j * 1.5) * (j > 12 ? 0.45 : 1); homes.push(new THREE.Matrix4().compose(at(x, s, -0.4), Q.setFromAxisAngle(UP, Math.PI + lane * 0.7 + rnd() * 0.8), new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + rnd() * 0.4))); }
  g.add(spread(makeHut(), homes));
  const nave: THREE.BufferGeometry[] = [], roofs: THREE.BufferGeometry[] = [], put = (l: THREE.BufferGeometry[], q: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => l.push(q.rotateY(ry).translate(x, y, z).toNonIndexed());
  put(nave, new THREE.BoxGeometry(9, 9, 20), 0, 4, 0); put(nave, new THREE.BoxGeometry(6, 21, 6), 0, 10, 12); put(roofs, new THREE.CylinderGeometry(0.1, 7.4, 7, 4, 1), 0, 12, 0, Math.PI / 4); put(roofs, new THREE.ConeGeometry(4.9, 14, 4), 0, 27.5, 12, Math.PI / 4);
  const church = new THREE.Group(); church.add(new THREE.Mesh(mergeGeometries(nave), mat(0xd9d2c4)), new THREE.Mesh(mergeGeometries(roofs), mat(0x6e4a3d))); church.position.copy(at(-74, END + 130, 0)); church.rotation.y = 0.5; g.add(church);

  if (night) {
  // Floodlights: masts with a glow, brightest thing in the picture
  const masts: THREE.BufferGeometry[] = [], heads: THREE.Vector3[] = [];
  for (let s = -84; s < END - 40; s += 46) for (const x of [-1, 1]) {
    const foot = at(x * (s < 0 ? 9 : WIDTH + 7.5), s, -0.5), h = Math.max(foot.y, s < 0 ? track(s) : -1e9) + 13, top = new THREE.Vector3(foot.x, h, foot.z);
    beam(masts, 0.28, 0.28, foot, top); beam(masts, 1.9, 0.75, top.clone().add(new THREE.Vector3(0, 0, -0.1)), top.clone().add(new THREE.Vector3(0, 0, 0.1))); heads.push(top.setX(top.x - x * 0.2));
  }
  g.add(new THREE.Mesh(mergeGeometries(masts), mat(0x3d4656)));
  const c = document.createElement('canvas'); c.width = c.height = 64; const x2 = c.getContext('2d')!, gr = x2.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.14, '#eef4ff'); gr.addColorStop(0.3, '#a9c4ff55'); gr.addColorStop(1, '#a9c4ff00'); x2.fillStyle = gr; x2.fillRect(0, 0, 64, 64);
  const glow = new THREE.Points(new THREE.BufferGeometry().setFromPoints(heads), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.frustumCulled = false; g.add(glow);
  }

  // Judges' tower: a hut on stilts beside the knoll
  const jury = makeHut(); jury.scale.setScalar(0.62); jury.position.copy(at(WIDTH + 14, OUT - 12, 1.5)); jury.rotation.y = Math.PI / 2 - 0.2; g.add(jury);
  return g;
}

export class JumpView {
  /** Through the jumper's eyes instead of over the shoulder. */
  eyes = false;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(55, 1, 0.1, 1600);
  private man = new Jumper();
  private yeti = new Yeti();
  private sheep = makeSheep();
  private lamps; private sun;
  private snow = new Snowfall();
  private spray = new Spray(420, 90);
  private crowd: THREE.InstancedMesh;
  private fans: { p: THREE.Vector3; k: number }[] = [];
  private flags: THREE.Mesh[] = [];
  private t = 0; private cheer = 0; private shake = 0;
  private tuck = 0; private fly = 0; private beat = 0;
  private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private phase = ''; private phaseT = 0; private snap = true;

  /** The others, made when their turn comes. */
  private others = new Map<number, Jumper>();
  private loose: { m: THREE.Mesh; v: THREE.Vector3; w: number }[] = [];
  private arms!: THREE.InstancedMesh; private horror = 0; private fallT = 0; private sit = 1; private shown = -1;
  private lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
  private sign = document.createElement('canvas'); private signMap = new THREE.CanvasTexture(this.sign); private signed = '';
  private front; private me = this.man;

  constructor(private stage: Stage, private hill: Hill) {
    const WIDTH = hill.width, OUT = hill.shape.out[0], weather = { day: DAY, night: NIGHT, dusk: DUSK }[hill.shape.light], at = (x: number, s: number) => new THREE.Vector3(x, hill.terrain(x, s), -s);
    for (const c of COSTUMES) c.head(); // asks for everybody's files now
    this.lamps = lights(weather, 26); this.sun = this.lamps.sun;
    const s = this.scene; s.background = backdrop(stage.renderer, weather); s.fog = new THREE.Fog(weather.fog, 120, { night: 900, day: 1300, dusk: 1500 }[hill.shape.light]); this.front = this.lamps.front; this.front.intensity = hill.shape.light === 'night' ? 0.5 : 0.8;
    s.add(scenery(hill, stage.light), this.man, this.yeti, this.sheep, this.snow.points, this.spray.points, this.spray.mist, this.lamps.fill, this.front, this.front.target, this.sun, this.sun.target);
    // The crowd: hats, scarves and coats, bouncing when it goes well.
    const body = new THREE.CapsuleGeometry(0.34, 0.75, 3, 8), head = new THREE.SphereGeometry(0.27, 8, 6), hat = mergeGeometries([new THREE.SphereGeometry(0.295, 9, 5, 0, 7, 0, 1.45), new THREE.SphereGeometry(0.09, 6, 5).translate(0, 0.31, 0)]);
    const paint = (g: THREE.BufferGeometry, col: number, y: number) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); n.translate(0, y, 0); const k = new THREE.Color(col), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); return n; };
    const rnd = mulberry(9), N = this.stage.light ? 170 : 420, colours = [0x8e3a24, 0x9c7a2c, 0x2b6660, 0x4d3a66, 0x8c2a2a, 0xb9b2a2, 0x2f4c80, 0x2b2f36, 0x4a5340].map((v) => new THREE.Color(v));
    this.crowd = new THREE.InstancedMesh(mergeGeometries([paint(body, 0xffffff, 0.7), paint(head, 0xf0c5a4, 1.5), paint(hat, 0xffffff, 1.56)]), softMat, N);
    // Arms hang from the shoulder, so they can be thrown up or clapped to the head.
    this.arms = new THREE.InstancedMesh(mergeGeometries([paint(new THREE.CapsuleGeometry(0.095, 0.5, 2, 6), 0xffffff, -0.3), paint(new THREE.SphereGeometry(0.1, 6, 5), 0x2a2c30, -0.62)]), softMat, N * 2); this.arms.frustumCulled = false; s.add(this.arms);
    for (let i = 0; i < N; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(rnd() * 6);
      this.fans.push({ p: at(side * (WIDTH + 4 + row * 1.7), OUT + 34 + rnd() * 105), k: rnd() * 6 }); const col = colours[Math.floor(rnd() * colours.length)]; this.crowd.setColorAt(i, col); this.arms.setColorAt(i * 2, col); this.arms.setColorAt(i * 2 + 1, col);
    }
    this.crowd.frustumCulled = false; s.add(this.crowd);
    const pole = mat(0x6b4430);
    for (let i = 0; i < 10; i++) for (const side of [-1, 1]) {
      const p = at(side * (WIDTH + 2.4), OUT + 30 + i * 12), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4, 5), pole); stick.position.copy(p).y += 2; s.add(stick);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1).translate(0.85, 0, 0), new THREE.MeshStandardMaterial({ color: [0xa8322c, 0xe6e2d8, 0xb98d2a, 0x2c6f68][i % 4], side: THREE.DoubleSide })); f.position.copy(p).y += 3.5; s.add(f); this.flags.push(f);
    }
    this.yeti.scale.setScalar(1.15); this.yeti.position.copy(at(-WIDTH - 2.6, OUT + 14)); this.yeti.rotation.y = -2.2;
    this.sheep.position.copy(at(-WIDTH - 5.4, OUT + 17)); this.sheep.rotation.y = 0.6;
    this.lamp.position.set(-1.78, hill.track(hill.gate) + 1, -hill.gate + 0.3); s.add(this.lamp);
    // The board by the out-run that shows the last result.
    this.sign.width = 512; this.sign.height = 256; this.signMap.colorSpace = THREE.SRGBColorSpace;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(13, 6.6, 0.4), mat(0x1b1e24)), face = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 6.1), new THREE.MeshBasicMaterial({ map: this.signMap, fog: false })), tv = new THREE.Group(); face.position.z = 0.22;
    tv.add(frame, face); for (const x of [-4, 4]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), mat(0x1b1e24)); l.position.set(x, -6, -0.1); tv.add(l); }
    tv.position.copy(at(WIDTH + 13, OUT + 128)).y += 8.5; tv.rotation.y = -0.45; s.add(tv); this.write('110', '');
    this.resized();
  }
  private write(a: string, b: string) {
    const key = a + b; if (key === this.signed) return; this.signed = key;
    const x = this.sign.getContext('2d')!; x.fillStyle = '#0b0e14'; x.fillRect(0, 0, 512, 256); x.textAlign = 'center'; x.fillStyle = '#ffc257';
    x.font = "italic 800 150px 'Barlow Condensed', sans-serif"; x.fillText(a, 256, 150, 490); x.fillStyle = '#e9edf2'; x.font = "700 62px 'Barlow Condensed', sans-serif"; x.fillText(b, 256, 224, 490); this.signMap.needsUpdate = true;
  }

  resized() { this.cam.aspect = this.stage.w / this.stage.h; }

  /** Who is on the hill: -1 the player, else one of the rivals. */
  private cast(who: number) {
    if (who === this.shown && this.man.parent) return;
    this.shown = who; this.scene.remove(this.man);
    if (who >= 0 && !this.others.has(who)) { const j = new Jumper(COSTUMES[who]); if (who === 0) j.scale.setScalar(1.18); this.others.set(who, j); }
    this.man = who < 0 ? this.me : this.others.get(who)!; this.scene.add(this.man); this.phase = ''; this.snap = true; this.rest();
  }
  private rest() { this.fallT = 0; this.sit = 1; this.tuck = this.fly = 0; this.man.shod = true; this.man.show(true); this.loose.forEach((l) => this.scene.remove(l.m)); this.loose = []; }

  handle(e: JumpEvent, sim: JumpSim) {
    const p = this.man.position;
    if (e === 'land' || e === 'fall') {
      const fell = e === 'fall', good = clamp((sim.last!.length / this.hill.k - 0.64) / 0.4, 0.2, 1);
      this.spray.emit(p, new THREE.Vector3(0, 3, -sim.speed * 0.5), fell ? 6 : 3.5, fell ? 140 : 70); this.spray.cloud(p, sim.speed * 0.5, fell ? 1 : 0.5);
      this.shake = fell ? 0.8 : 0.3; this.cheer = fell ? 0 : good; this.horror = fell ? 1 : 0;
      this.write(sim.last!.short ? '–' : sim.last!.length.toLocaleString('pl', { minimumFractionDigits: 1 }) + ' m', '');
      if (fell) { // the bindings let go
        this.man.shod = false; this.man.updateMatrixWorld(true);
        this.loose = this.man.spare().map((m, i) => { const s = i ? 1 : -1; m.castShadow = true; m.position.set(p.x + s * 0.4, p.y + 0.4, p.z); m.rotation.set(0, s * 0.3, 0); this.scene.add(m); return { m, v: new THREE.Vector3(s * (2 + Math.random() * 2.5), 4 + Math.random() * 3, -sim.speed * (0.75 + Math.random() * 0.25)), w: s * (4 + Math.random() * 5) }; });
      }
    } else if (e === 'scores') this.write(sim.last!.short ? '–' : sim.last!.length.toLocaleString('pl', { minimumFractionDigits: 1 }) + ' m', `${sim.last!.points} p.`);
    else if (e === 'flap' || e === 'soar') this.beat = 1;
    else if (e === 'takeoff') this.spray.emit(p, new THREE.Vector3(0, 1.5, -sim.speed * 0.4), 2, 26);
  }

  /** @param who whose jump it is: -1 the player's, else the number of a rival, shown as on television. */
  render(sim: JumpSim, m: Motion, dt: number, who = -1) {
    this.t += dt; this.cast(who);
    if (sim.phase !== this.phase) { if (sim.phase === 'gate') { this.snap = true; this.rest(); } this.phase = sim.phase; this.phaseT = 0; }
    this.phaseT += dt;
    const { hill, man } = this, air = sim.phase === 'fly', down = sim.last && (sim.phase === 'slide' || sim.phase === 'scores') ? sim.last : null, slope = hill.angleAt(sim.s);
    this.tuck = damp(this.tuck, sim.phase === 'gate' ? 0.1 + sim.crouch * 0.2 : sim.phase === 'run' && sim.push === null ? Math.max(0.25, sim.crouch) : 0, sim.push === null ? 7 : 16, dt);
    this.sit = damp(this.sit, sim.phase === 'gate' ? 1 : 0, 6, dt);
    this.fly = damp(this.fly, air && sim.telemark < 0.3 ? 1 : 0, air ? 5 : 9, dt);
    this.fallT = down?.fell ? this.fallT + dt : 0;
    man.position.set(0, sim.y, -sim.s);
    // On the snow square to the slope; in the air the nose stays a little above the way down.
    man.rotation.x = air ? damp(man.rotation.x, clamp(Math.atan2(sim.vy, sim.vs) * 0.4, -0.24, 0.06), 4, dt) : damp(man.rotation.x, -slope, down ? 14 : 60, dt);
    if (sim.hop > 0) man.rotation.x = -slope + 0.14;
    if (this.fallT > 0) man.tumble(this.fallT, smoothstep(this.fallT, 3.9, 4.6), this.t);
    else man.jump({ tuck: this.tuck, fly: this.fly, telemark: sim.telemark, tilt: sim.tilt + (air ? m.lean * 0.15 : 0), sit: this.sit, slope }, m.left, m.right, this.t);
    if (down && dt && sim.speed > 5) { this.spray.emit(new THREE.Vector3(0, sim.y + 0.05, -sim.s + 1), new THREE.Vector3(0, 1.6, -sim.speed * 0.4), down.fell ? 3 : 1.6, down.fell ? 7 : 3); if (down.fell) this.spray.puff(man.position, new THREE.Vector3(0, 1, -sim.speed * 0.6), 1, 1, 1.1); }
    // Rising air shows as snow streaming up past the skis.
    if (sim.updraft > 0 && dt) for (let i = 0; i < 4; i++) this.spray.emit(new THREE.Vector3((Math.random() - 0.5) * 5, sim.y - 1.6, -sim.s - 1 + (Math.random() - 0.5) * 4), new THREE.Vector3(0, sim.vy + 9, -sim.vs), 0.7, 2);
    for (const l of this.loose) {
      const q = l.m.position, floor = hill.surface(-q.z) + (Math.abs(q.x) > hill.width ? hill.terrain(q.x, -q.z) - hill.surface(-q.z) : 0) + 0.02; l.v.y -= 9.8 * dt; q.addScaledVector(l.v, dt);
      if (q.y < floor) { q.y = floor; l.v.y = Math.abs(l.v.y) * 0.25; l.v.multiplyScalar(Math.exp(-1.1 * dt)); l.w *= Math.exp(-3 * dt); l.m.rotation.x = damp(l.m.rotation.x, -hill.angleAt(-q.z), 9, dt); } else l.m.rotation.x += l.w * dt;
      l.m.rotation.y += l.w * 0.4 * dt;
    }
    (this.lamp.material as THREE.MeshBasicMaterial).color.set(sim.phase === 'gate' && this.phaseT < 0.8 ? 0xff3b2f : 0x35e06a);

    this.cheer = damp(this.cheer, 0, 0.3, dt); this.horror = damp(this.horror, 0, 0.22, dt);
    if (sim.s > hill.shape.out[0] - 260 || this.snap) this.people(air && sim.s > hill.k * 0.7);
    this.flags.forEach((f, i) => { f.rotation.y = Math.sin(this.t * 3 + i) * 0.35 + (sim.wind > 0 ? 0 : Math.PI); });
    this.yeti.visible = who !== 0; this.sheep.visible = who !== 4; // not in two places at once
    this.yeti.animate(this.t, this.cheer > 0.25 ? 'roar' : down?.fell ? 'eat' : 'stand');
    this.sheep.position.y = hill.terrain(this.sheep.position.x, hill.shape.out[0] + 17) + Math.abs(Math.sin(this.t * 7)) * this.cheer * 0.8;

    // Flapping shows on the body too.
    this.beat = damp(this.beat, 0, 7, dt); man.position.y += Math.sin(this.beat * Math.PI) * 0.12;
    if (who < 0) this.camera(sim, dt); else this.television(sim, dt);
    this.snow.update(this.cam.position, this.t); this.spray.update(dt);
    this.sun.target.position.copy(man.position); this.sun.position.copy(man.position).add(this.lamps.offset); this.sun.castShadow = this.stage.shadows;
    this.front.target.position.copy(man.position); this.front.position.copy(man.position).add(new THREE.Vector3(6, 9, 20));
    this.stage.renderer.shadowMap.needsUpdate = this.stage.shadows; this.stage.draw(this.scene, this.cam);
  }

  /** Joy: hopping with arms in the air. Horror: nobody moves, hands on heads. In between they lean forward and wait. */
  private people(tense: boolean) {
    const mt = new THREE.Matrix4(), arm = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), { cheer, horror, t } = this;
    this.fans.forEach((f, i) => {
      const keen = clamp(cheer * 1.5 - (i % 7) * 0.08, 0, 1), shock = clamp(horror * 1.6 - (i % 5) * 0.12, 0, 1), y = f.p.y + Math.abs(Math.sin(t * (3 + cheer * 6) + f.k)) * (0.04 + cheer * 0.6) * (1 - shock) - shock * 0.12;
      this.crowd.setMatrixAt(i, mt.makeTranslation(f.p.x, y, f.p.z));
      for (const s of [-1, 1]) {
        const swing = Math.sin(t * 9 + f.k * 3) * 0.3 * keen, up = Math.max(keen * 2.7, shock * 2.5, tense && i % 3 === 0 ? 1.2 : 0);
        // Out to the side and up; to the head the hands come back in.
        q.setFromEuler(e.set(tense && !keen && !shock ? -0.6 : 0, 0, s * (0.16 + up + swing * s) + s * shock * 0.55)); at.set(f.p.x + s * 0.36, y + 1.16, f.p.z);
        this.arms.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), arm.compose(at, q, one));
      }
    });
    this.crowd.instanceMatrix.needsUpdate = this.arms.instanceMatrix.needsUpdate = true;
  }

  /** Somebody else's jump: beside the table, along in the air, and waiting at the bottom. */
  private television(sim: JumpSim, dt: number) {
    const tall = clamp(1.25 - this.cam.aspect, 0, 0.75) / 0.75, p = this.man.position, pos = new THREE.Vector3(), look = new THREE.Vector3(p.x, p.y + 0.8, p.z); let fov = 40 + tall * 16, ease = 1 - Math.exp(-6 * dt);
    if (sim.phase === 'gate' || sim.phase === 'run' || (sim.phase === 'fly' && this.phaseT < 0.55)) { pos.set(7.5, 1.9, -9); fov = clamp(26 + 220 / Math.max(6, pos.distanceTo(p)), 26, 62) + tall * 8; ease = 1; if (sim.phase !== 'fly') this.look.copy(look); look.copy(p).y += 0.8; }
    else if (sim.phase === 'fly') { const k = smoothstep(this.phaseT, 0.55, 2.5); pos.set(lerp(6.5, 5.2, k) + tall * 2, p.y + lerp(1, 2.3, k), p.z + lerp(1.5, 4.8, k)); look.z -= 2.5 * k; look.y -= 1.1 * k; fov = 55 + tall * 14; ease = this.phaseT < 0.58 ? 1 : 1 - Math.exp(-12 * dt); }
    else this.reverse(sim, pos, look);
    this.wasEyes = false; this.man.show(true); this.aim(pos, look, this.snap ? 1 : ease, this.snap ? 1 : 1 - Math.exp(-14 * dt), fov, 0, dt); this.snap = false;
  }
  /** From below, looking back up the hill at whoever has landed. */
  private reverse(sim: JumpSim, pos: THREE.Vector3, look: THREE.Vector3) {
    const p = this.man.position, back = 5.6 + clamp(sim.speed * 0.16, 0, 5), ground = this.hill.surface(sim.s + back);
    pos.set(2.7, Math.max(ground + 1.5, p.y + 0.6), p.z - back); look.set(0, p.y + (this.fallT > 0 ? 0.35 : 0.95), p.z);
  }
  private aim(pos: THREE.Vector3, look: THREE.Vector3, a: number, b: number, fov: number, roll: number, dt: number, shake = 0.3) {
    // The camera travels with the jumper; only its place beside them eases.
    if (a < 1) { const moved = this.man.position.clone().sub(this.was); if (moved.length() < 30) { this.pos.add(moved); this.look.add(moved); } } this.was.copy(this.man.position);
    this.pos.lerp(pos, a); this.look.lerp(look, b); this.shake = damp(this.shake, 0, 5, dt);
    this.cam.position.copy(this.pos); this.cam.position.y += Math.sin(this.t * 60) * this.shake * shake;
    this.cam.up.set(roll, 1, 0); this.cam.lookAt(this.look); this.cam.fov = a === 1 ? fov : damp(this.cam.fov, fov, 6, dt || 1); this.cam.updateProjectionMatrix();
  }

  /** Always with the jumper: behind the back, or through the goggles. */
  private camera(sim: JumpSim, dt: number) {
    const { hill, man } = this, tall = clamp(1.25 - this.cam.aspect, 0, 0.75) / 0.75, p = man.position, pos = new THREE.Vector3(), look = new THREE.Vector3();
    const eyes = this.eyes && !(this.fallT > 0) && !(sim.phase === 'gate' && this.phaseT < 1.1) && sim.phase !== 'scores' && !sim.over;
    let fov = 55 + tall * 14, ease = 1 - Math.exp(-9 * dt), roll = 0; const cut = (sim.phase === 'scores' || sim.over); // the picture of the winner, or of the damage
    if (cut) { man.show(true); this.reverse(sim, pos, look); const fresh = !this.cutting; this.cutting = true; this.wasEyes = false; this.aim(pos, look, fresh ? 1 : ease, fresh ? 1 : ease, 46 + tall * 16, 0, dt); return; }
    this.cutting = false;
    const steep = Math.tan(hill.angleAt(sim.s)), calm = sim.phase === 'slide';
    man.show(!eyes);
    if (eyes) {
      man.updateMatrixWorld(); man.eye(pos);
      // The eyes stay on the hill: down the track, then where the flight is heading, then the out-run.
      const down = sim.phase === 'fly' ? clamp(-sim.vy / Math.max(1, sim.vs) * 0.8, 0.12, 0.62) : steep * 0.9 + (sim.phase === 'slide' ? 0 : 0.1);
      look.set(pos.x, pos.y - down * 10, pos.z - 10); fov = 72 + tall * 12; ease = 1; roll = sim.phase === 'fly' ? sim.tilt * 0.5 : 0;
      if (this.wasEyes) look.lerp(this.look.clone().sub(this.pos).add(pos), Math.exp(-7 * dt));
    } else if (sim.phase === 'gate') {
      const k = smoothstep(this.phaseT, 0, 1.4), back = 4.2 + tall * 1.4; // from the view over the hill down to the jumper's back
      pos.set(lerp(7, 0, k), hill.track(sim.s - back) + lerp(4, 1.9 + tall * 0.5, k), p.z + back); look.set(0, p.y - 4.2, p.z - 9);
    } else if (sim.phase === 'run') {
      const back = 4.6 + tall * 1.6;
      pos.set(0, hill.track(sim.s - back) + 2 + tall * 0.6, p.z + back); look.set(0, hill.surface(Math.min(0, sim.s + 10)) + 0.6, p.z - 10); fov += sim.speed * 0.35; ease = 1 - Math.exp(-18 * dt);
    } else {
      // In the air and down to the last metre of the out-run. High enough to see past the jumper.
      const k = calm ? 1 : smoothstep(this.phaseT, 0, 1.1), back = lerp(5, calm ? 5.4 : 6, k) + tall * 2;
      pos.set(0, p.y + lerp(3, calm ? 2.2 : 2.9, k), p.z + back); look.set(0, p.y - (calm ? steep * 7 - 0.5 : lerp(0.8, 3.2, k)), p.z - 8);
      if (sim.s - back > 1) pos.y = Math.max(pos.y, hill.terrain(pos.x, -pos.z) + 1.9);
      if (sim.s - back < 1) pos.y = Math.max(pos.y, hill.surface(Math.min(0, sim.s - back)) + 2.4); // somebody lying on the in-run
      if (!calm) fov += 9;
      ease = 1 - Math.exp(-(calm ? 10 : 16) * dt); roll = calm ? 0 : sim.tilt * 0.12;
    }
    if (this.snap || eyes !== this.wasEyes) { ease = 1; this.snap = false; }
    this.wasEyes = eyes;
    this.aim(pos, look, ease, ease, fov, roll, dt, eyes ? 0.12 : 0.3);
  }
  private wasEyes = false; private cutting = false; private was = new THREE.Vector3();
}
