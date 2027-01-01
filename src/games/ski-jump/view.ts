/** Draws the ski jump. Reads the simulation, never changes it. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { mulberry } from '../yeti-run/course';
import { Snowfall, Spray } from '../yeti-run/fx';
import { Jumper, makeHut, makeSheep, softMat, treeGeometry, treeGeometryFar, treeMat } from '../yeti-run/models';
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

/** Everything that never moves: hill, track, forest, stands. */
function scenery(hill: Hill) {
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

  // In-run: an icy deck with rails, standing on trusses.
  const deck: THREE.BufferGeometry[] = [], rails: THREE.BufferGeometry[] = [], legs: THREE.BufferGeometry[] = [], ice: THREE.BufferGeometry[] = [];
  const beam = (list: THREE.BufferGeometry[], w: number, h: number, a: THREE.Vector3, b: THREE.Vector3) => {
    const d = b.clone().sub(a), q = new THREE.BoxGeometry(w, h, d.length() + 0.05).toNonIndexed(); q.deleteAttribute('uv');
    q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())); q.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); list.push(q);
  };
  const TOP = GATE - 8, P = (x: number, s: number, h: number) => new THREE.Vector3(x, track(s) + h, -s);
  for (let s = TOP; s < 0; s += 4) {
    const e = Math.min(0, s + 4);
    beam(deck, 3.6, 0.35, P(0, s, -0.24), P(0, e, -0.24));
    for (const x of [-1, 1]) { beam(rails, 0.16, 0.16, P(x * 1.75, s, 0.75), P(x * 1.75, e, 0.75)); beam(ice, 0.2, 0.05, P(x * 0.17, s, -0.045), P(x * 0.17, e, -0.045)); beam(rails, 0.1, 0.1, P(x * 1.75, s, -0.1), P(x * 1.75, s + 0.01, 0.75)); }
    if ((s - TOP) % 12 === 0) for (const x of [-1.6, 1.6]) {
      const base = at(x * 1.7, s, -1);
      beam(legs, 0.3, 0.3, base, P(x, s, -0.4)); beam(legs, 0.16, 0.16, base, P(-x, s, -0.4));
    }
  }
  beam(rails, 3.9, 0.3, P(0, -0.35, -0.2), P(0, 0, -0.2));
  for (const [l, m] of [[deck, mat(0xf1eaff)], [rails, mat(0xe23d3d)], [legs, mat(0x6b4430)], [ice, mat(0x8fb7ee)]] as const) {
    const o = new THREE.Mesh(mergeGeometries(l), m); o.castShadow = o.receiveShadow = true; g.add(o);
  }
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
  const trees = [treeGeometry(), treeGeometryFar()], bark = treeMat();
  spots.forEach((l, key) => { const i = key % 2, t = new THREE.InstancedMesh(trees[i], bark, l.length), e = new THREE.Vector3(), c = new THREE.Color(); l.forEach((m, j) => { t.setMatrixAt(j, m); t.setColorAt(j, c.setScalar(night ? clamp(1.25 - Math.abs(e.setFromMatrixPosition(m).x) / 34, 0.1, 0.9) : 1)); }); t.castShadow = !i; g.add(t); });
  // The far end closes with trees too
  const wall = new THREE.InstancedMesh(treeGeometryFar(), treeMat(), 46);
  for (let i = 0; i < 46; i++) wall.setMatrixAt(i, new THREE.Matrix4().makeScale(1.8, 2.2 + rnd(), 1.8).setPosition(at(-68 + i * 3, END - 8 - rnd() * 22, -0.3))), wall.setColorAt(i, new THREE.Color().setScalar(night ? 0.22 : 1));
  g.add(wall);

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
  private man = new Jumper(true);
  private yeti = new Yeti();
  private sheep = makeSheep();
  private lamps; private sun;
  private snow = new Snowfall();
  private spray = new Spray();
  private crowd: THREE.InstancedMesh;
  private fans: { p: THREE.Vector3; k: number }[] = [];
  private flags: THREE.Mesh[] = [];
  private t = 0; private cheer = 0; private shake = 0;
  private tuck = 0; private fly = 0; private fall = 0; private beat = 0;
  private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private phase = ''; private phaseT = 0; private snap = true;

  constructor(private stage: Stage, private hill: Hill) {
    const WIDTH = hill.width, OUT = hill.shape.out[0], weather = { day: DAY, night: NIGHT, dusk: DUSK }[hill.shape.light], at = (x: number, s: number) => new THREE.Vector3(x, hill.terrain(x, s), -s);
    this.lamps = lights(weather, 26); this.sun = this.lamps.sun;
    const s = this.scene; s.background = backdrop(stage.renderer, weather); s.fog = new THREE.Fog(weather.fog, 90, { night: 460, day: 620, dusk: 1100 }[hill.shape.light]);
    s.add(scenery(hill), this.man, this.yeti, this.sheep, this.snow.points, this.spray.points, this.lamps.fill, this.sun, this.sun.target);
    // The crowd: hats, scarves and coats, bouncing when it goes well.
    const body = new THREE.CapsuleGeometry(0.34, 0.75, 3, 8), head = new THREE.SphereGeometry(0.27, 8, 6), hat = new THREE.ConeGeometry(0.29, 0.42, 8);
    const paint = (g: THREE.BufferGeometry, col: number, y: number) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); n.translate(0, y, 0); const k = new THREE.Color(col), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); return n; };
    const rnd = mulberry(9), N = this.stage.light ? 130 : 220, colours = [0xff5a36, 0xffc93c, 0x18c2b2, 0x8a5bd0, 0xe23d3d, 0xfff1d6, 0x4f7fe0].map((v) => new THREE.Color(v));
    this.crowd = new THREE.InstancedMesh(mergeGeometries([paint(body, 0xffffff, 0.7), paint(head, 0xf0c5a4, 1.5), paint(hat, 0xffffff, 1.83),
      ...[-1, 1].map((k) => paint(new THREE.CapsuleGeometry(0.1, 0.62, 2, 6).rotateZ(-k * 0.5).translate(k * 0.48, 0, 0), 0xe8e0f0, 1.45))]), softMat, N);
    for (let i = 0; i < N; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(rnd() * 5);
      this.fans.push({ p: at(side * (WIDTH + 4 + row * 1.7), OUT + 34 + rnd() * 105), k: rnd() * 6 }); this.crowd.setColorAt(i, colours[i % colours.length]);
    }
    this.crowd.frustumCulled = false; s.add(this.crowd);
    const pole = mat(0x6b4430);
    for (let i = 0; i < 10; i++) for (const side of [-1, 1]) {
      const p = at(side * (WIDTH + 2.4), OUT + 30 + i * 12), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4, 5), pole); stick.position.copy(p).y += 2; s.add(stick);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1).translate(0.85, 0, 0), new THREE.MeshStandardMaterial({ color: [0xe23d3d, 0xfff6e6, 0xffc93c, 0x18c2b2][i % 4], side: THREE.DoubleSide })); f.position.copy(p).y += 3.5; s.add(f); this.flags.push(f);
    }
    this.yeti.scale.setScalar(1.15); this.yeti.position.copy(at(-WIDTH - 2.6, OUT + 14)); this.yeti.rotation.y = -2.2;
    this.sheep.position.copy(at(-WIDTH - 5.4, OUT + 17)); this.sheep.rotation.y = 0.6;
    this.resized();
  }

  resized() { this.cam.aspect = this.stage.w / this.stage.h; }

  handle(e: JumpEvent, sim: JumpSim) {
    const p = this.man.position;
    if (e === 'land' || e === 'fall') {
      this.spray.emit(p, new THREE.Vector3(0, 3, -sim.speed * 0.5), e === 'fall' ? 6 : 3.5, e === 'fall' ? 140 : 70);
      this.shake = e === 'fall' ? 0.8 : 0.3; this.cheer = e === 'fall' ? 0 : clamp((sim.last!.length / this.hill.k - 0.64) / 0.4, 0.2, 1);
    } else if (e === 'flap') this.beat = 1;
    else if (e === 'touchdown') { this.spray.emit(p, new THREE.Vector3(0, 1.5, -sim.speed * 0.4), 2.5, 40); this.shake = 0.35; }
    else if (e === 'takeoff') this.spray.emit(p, new THREE.Vector3(0, 1.5, -sim.speed * 0.4), 2, 26);
  }

  render(sim: JumpSim, m: Motion, dt: number) {
    this.t += dt;
    if (sim.phase !== this.phase) { if (sim.phase === 'gate') this.snap = true; this.phase = sim.phase; this.phaseT = 0; }
    this.phaseT += dt;
    const air = sim.phase === 'fly', down = sim.last && (sim.phase === 'slide' || sim.phase === 'scores') ? sim.last : null;
    this.tuck = damp(this.tuck, sim.phase === 'gate' ? Math.max(0.12, m.crouch) : sim.phase === 'run' ? Math.max(0.25, m.crouch) : 0, 10, dt);
    this.fly = damp(this.fly, air && sim.telemark < 0.5 ? 1 : 0, 6, dt);
    this.fall = down?.fell ? Math.min(1, this.fall + dt * 0.9) : 0;
    const man = this.man; man.position.set(0, sim.y, -sim.s);
    man.rotation.x = air ? damp(man.rotation.x, clamp(Math.atan2(sim.vy, sim.vs) * 0.75, -0.6, 0.1), 5, dt) : -this.hill.angleAt(sim.s);
    if (sim.hop > 0) man.rotation.x += 0.14;
    man.jump(this.tuck, this.fly, sim.telemark, sim.tilt + (air ? m.lean * 0.22 : 0), m.left, m.right, this.t);
    if (this.fall > 0) { // tumbles, then sits up
      man.spin.rotation.x = -Math.PI * 4 * smoothstep(this.fall, 0, 0.9); man.spin.rotation.z = 0;
    }
    if (down && dt && sim.speed > 5 && !down.fell) this.spray.emit(new THREE.Vector3(0, sim.y + 0.05, -sim.s + 1), new THREE.Vector3(0, 1.6, -sim.speed * 0.4), 1.6, 3);

    this.cheer = damp(this.cheer, 0, 0.35, dt);
    const mt = new THREE.Matrix4();
    this.fans.forEach((f, i) => { const hop = Math.abs(Math.sin(this.t * (3 + this.cheer * 6) + f.k)) * (0.06 + this.cheer * 0.75); this.crowd.setMatrixAt(i, mt.makeTranslation(f.p.x, f.p.y + hop, f.p.z)); });
    this.crowd.instanceMatrix.needsUpdate = true;
    this.flags.forEach((f, i) => { f.rotation.y = Math.sin(this.t * 3 + i) * 0.35 + (sim.wind > 0 ? 0 : Math.PI); });
    this.yeti.animate(this.t, this.cheer > 0.25 ? 'roar' : down?.fell ? 'eat' : 'stand');
    this.sheep.position.y = this.hill.terrain(this.sheep.position.x, this.hill.shape.out[0] + 17) + Math.abs(Math.sin(this.t * 7)) * this.cheer * 0.8;

    // Flapping shows on the body too.
    this.beat = damp(this.beat, 0, 7, dt); man.position.y += Math.sin(this.beat * Math.PI) * 0.12;
    this.camera(sim, dt);
    this.snow.update(this.cam.position, this.t); this.spray.update(dt);
    this.sun.target.position.copy(man.position); this.sun.position.copy(man.position).add(this.lamps.offset); this.sun.castShadow = this.stage.shadows;
    const r = this.stage.renderer;
    r.shadowMap.needsUpdate = this.stage.shadows; r.setViewport(0, 0, this.stage.w, this.stage.h); r.clear(); r.render(this.scene, this.cam);
  }

  /** Always with the jumper: behind the back, or through the goggles. */
  private camera(sim: JumpSim, dt: number) {
    const { hill, man } = this, tall = clamp(1.25 - this.cam.aspect, 0, 0.75) / 0.75, p = man.position, pos = new THREE.Vector3(), look = new THREE.Vector3();
    const eyes = this.eyes && !(this.fall > 0) && !(sim.phase === 'gate' && this.phaseT < 1.1) && sim.phase !== 'scores' && !sim.over;
    let fov = 55 + tall * 14, ease = 1 - Math.exp(-9 * dt), roll = 0;
    const steep = Math.tan(hill.angleAt(sim.s)), calm = sim.phase === 'slide' || sim.phase === 'scores' || sim.over;
    man.show(!eyes);
    if (eyes) {
      man.updateMatrixWorld(); man.eye(pos);
      // The eyes stay on the hill: down the track, then where the flight is heading, then the out-run.
      const down = sim.phase === 'fly' ? clamp(-sim.vy / Math.max(1, sim.vs) * 0.8, 0.12, 0.62) : steep * 0.9 + (sim.phase === 'slide' ? 0 : 0.1);
      look.set(pos.x, pos.y - down * 10, pos.z - 10); fov = 72 + tall * 12; ease = 1; roll = sim.phase === 'fly' ? sim.tilt * 0.5 : 0;
      if (this.wasEyes) look.lerp(this.look.clone().sub(this.pos).add(pos), Math.exp(-7 * dt));
    } else if (sim.phase === 'gate') {
      const k = smoothstep(this.phaseT, 0, 1.4), back = 4.2 + tall * 1.4; // from the view over the hill down to the jumper's back
      pos.set(lerp(7, 0.8, k), hill.track(sim.s - back) + lerp(4, 1.9 + tall * 0.5, k), p.z + back); look.set(0, p.y - 4.2, p.z - 9);
    } else if (sim.phase === 'run') {
      const back = 4.6 + tall * 1.6;
      pos.set(0.5, hill.track(sim.s - back) + 2 + tall * 0.6, p.z + back); look.set(0, hill.surface(Math.min(0, sim.s + 10)) + 0.6, p.z - 10); fov += sim.speed * 0.35; ease = 1 - Math.exp(-18 * dt);
    } else {
      // In the air and down to the last metre of the out-run. High enough to see past the jumper.
      const k = calm ? 1 : smoothstep(this.phaseT, 0, 1.1), back = lerp(5, calm ? 5.4 : 6, k) + tall * 2;
      pos.set(0.7, p.y + lerp(3, calm ? 2.2 : 2.9, k), p.z + back); look.set(0, p.y - (calm ? steep * 7 - 0.5 : lerp(0.8, 3.2, k)), p.z - 8);
      if (sim.s - back > 1) pos.y = Math.max(pos.y, hill.terrain(pos.x, -pos.z) + 1.9);
      if (!calm) fov += 9;
      ease = 1 - Math.exp(-(calm ? 10 : 16) * dt); roll = calm ? 0 : sim.tilt * 0.12;
      if (sim.phase === 'scores' || sim.over) look.y -= tall * 1.2;
    }
    if (this.snap || eyes !== this.wasEyes) { ease = 1; this.snap = false; }
    this.wasEyes = eyes;
    this.pos.lerp(pos, ease); this.look.lerp(look, ease);
    this.shake = damp(this.shake, 0, 5, dt);
    this.cam.position.copy(this.pos); this.cam.position.y += Math.sin(this.t * 60) * this.shake * (eyes ? 0.12 : 0.3);
    this.cam.up.set(roll, 1, 0); this.cam.lookAt(this.look);
    this.cam.fov = damp(this.cam.fov, fov, 6, dt || 1); this.cam.updateProjectionMatrix();
  }
  private wasEyes = false;
}
