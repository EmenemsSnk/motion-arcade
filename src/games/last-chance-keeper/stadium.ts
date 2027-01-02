/** The stadium of the galactic final: floating in space, floodlit, sold out. */
import { L, paint } from '../../ui/i18n';
import * as THREE from 'three';
import { mulberry } from '../yeti-run/course';
import { fanGeometry } from './models';
import { GOAL, SPOT, Vec3 } from './sim';

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
const texture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const COLORS = ['#8c2f2b', '#a07c2c', '#2b5f5b', '#43395f', '#a9a79f', '#3f5a42', '#8a4d26', '#2f4976'];

function space() {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), rnd = mulberry(8), g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05061a'); g.addColorStop(0.42, '#1a1246'); g.addColorStop(0.5, '#3a1c66'); g.addColorStop(1, '#0a0820'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 90; i++) { // nebula along a band
    const u = rnd() * W, y = 300 + Math.sin(u / W * Math.PI * 2) * 90 + (rnd() - 0.5) * 170, r = 60 + rnd() * 150, n = x.createRadialGradient(u, y, 0, u, y, r);
    n.addColorStop(0, ['#4a1f8a30', '#1f5fae2a', '#a02f7a24'][i % 3]); n.addColorStop(1, '#0000'); x.fillStyle = n; x.fillRect(u - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${200 + rnd() * 55},${210 + rnd() * 45},255,${0.25 + rnd() * 0.75})`; const s = rnd() < 0.05 ? 3 : rnd() < 0.3 ? 2 : 1.2; x.fillRect(rnd() * W, rnd() * H * 0.62, s, s); }
  x.globalCompositeOperation = 'source-over';
  const planet = (u: number, y: number, r: number, a: string, b: string, ring?: string) => {
    x.save(); x.translate(u, y); x.rotate(-0.35);
    const half = (from: number) => { if (!ring) return; x.strokeStyle = ring; for (const [k, w] of [[1.55, r * 0.16], [1.9, r * 0.1]]) { x.lineWidth = w; x.beginPath(); x.ellipse(0, 0, r * k, r * k * 0.24, 0, from, from + Math.PI); x.stroke(); } };
    half(Math.PI);
    x.save(); x.beginPath(); x.arc(0, 0, r, 0, 7); x.clip(); x.fillStyle = a; x.fillRect(-r, -r, 2 * r, 2 * r);
    for (let i = 0; i < 9; i++) { x.fillStyle = b; x.globalAlpha = 0.25 + rnd() * 0.45; x.fillRect(-r, -r + i * r * 0.23 + rnd() * 6, 2 * r, r * (0.05 + rnd() * 0.12)); }
    x.globalAlpha = 1; const sh = x.createRadialGradient(-r * 0.45, -r * 0.45, r * 0.2, -r * 0.2, -r * 0.2, r * 1.35); sh.addColorStop(0, '#fff3'); sh.addColorStop(0.45, '#0000'); sh.addColorStop(1, '#04031af0'); x.fillStyle = sh; x.fillRect(-r, -r, 2 * r, 2 * r); x.restore();
    half(0); x.restore();
  };
  // Straight ahead (-z) is a quarter from the left edge... of the far side: u = 0.25.
  planet(W * 0.215, 330, 74, '#f2a93b', '#b8541c', '#ffe0a8b0'); planet(W * 0.305, 270, 24, '#7fd6e8', '#2f7fb0'); planet(W * 0.7, 300, 90, '#d85a8a', '#7a2a6a');
  const t = texture(c); t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

function grass() {
  const n = 256, [c, x] = canvas(n, n), rnd = mulberry(3); x.fillStyle = '#e9efe6'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 9000; i++) { const l = 130 + rnd() * 125; x.strokeStyle = `rgba(${l * 0.95},${l},${l * 0.8},.5)`; const a = rnd() * n, b = rnd() * n; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (rnd() - 0.5) * 5, b - 3 - rnd() * 6); x.stroke(); }
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

/** Rows of fans, painted. The front rows are real. */
function crowdTexture() {
  const [c, x] = canvas(2048, 512), rnd = mulberry(21); x.fillStyle = '#12131c'; x.fillRect(0, 0, 2048, 512); x.scale(2, 2);
  for (let r = 0; r < 8; r++) for (let i = 0; i < 52; i++) {
    const u = i * 19.7 + (r % 2) * 9.8 + rnd() * 5, y = 26 + r * 32 + rnd() * 5; if (rnd() < 0.05) continue;
    // Shoulders, head, hair; some with their arms up, a few with a scarf held high. One in ten is from further away.
    const coat = rnd() < 0.3 ? ['#23262e', '#3a3d45', '#55524c'][Math.floor(rnd() * 3)] : COLORS[Math.floor(rnd() * 8)], skin = rnd() < 0.1 ? '#6f9468' : ['#c79a7c', '#b5846a', '#8a5f48', '#d6ab8c'][Math.floor(rnd() * 4)], lit = 0.62 + rnd() * 0.38;
    x.fillStyle = coat; x.beginPath(); x.roundRect(u - 8, y - 2, 16, 26, 6); x.fill();
    if (rnd() < 0.3) { x.lineWidth = 3.6; x.strokeStyle = coat; x.lineCap = 'round'; x.beginPath(); x.moveTo(u - 7, y + 2); x.lineTo(u - 9, y - 14); x.moveTo(u + 7, y + 2); x.lineTo(u + 9, y - 14); x.stroke(); if (rnd() < 0.35) { x.fillStyle = COLORS[Math.floor(rnd() * 8)]; x.fillRect(u - 11, y - 19, 22, 5); } }
    x.fillStyle = skin; x.beginPath(); x.ellipse(u, y - 6, 4.1, 5, 0, 0, 7); x.fill(); x.fillStyle = rnd() < 0.35 ? COLORS[Math.floor(rnd() * 8)] : ['#2a211c', '#4b3829', '#77736d'][Math.floor(rnd() * 3)]; x.beginPath(); x.ellipse(u, y - 8.4, 4.5, 3.6, 0, Math.PI, 0); x.fill();
    x.fillStyle = `rgba(8,9,16,${1 - lit})`; x.fillRect(u - 10, y - 20, 20, 46);
  }
  const t = texture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

function adverts() {
  const [c, x] = canvas(2048, 64), t = texture(c);
  paint(() => { let u = 0; for (const [s, a, b] of [[L('KIEŁBASKI U CIEBIE, RZĄD 7', 'YOUR OWN SAUSAGES, ROW 7'), '#9c2b26', '#f2ece0'], [L('OSCYPEK: YETI POLECA', 'SMOKED CHEESE. YETI APPROVED'), '#c79a2e', '#1d1a24'], [L('BABCIA HALINA: KURS WŁÓCZKI', 'KNIT HAPPENS WITH GRANDMA HALINA'), '#40365f', '#ffffff'], [L('WC PRZY BRAMCE, KLUCZ U SĘDZIEGO', 'TOILET BY THE GOAL. REF HAS THE KEY'), '#2b6d68', '#ffffff']] as const) {
    x.fillStyle = a; x.fillRect(u, 0, 512, 64); x.fillStyle = b; x.font = "italic 800 40px 'Barlow Condensed', sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, u + 256, 35, 480); u += 512;
  } t.needsUpdate = true; });
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

const STRETCH = 26; // radius of the curved stand
export class Stadium extends THREE.Group {
  private fans: THREE.InstancedMesh; private seats: { p: THREE.Vector3; a: number; k: number }[] = [];
  private net: THREE.Mesh; private rest: Float32Array; private hit = { x: 0, y: 0, k: 0 };
  private ads: THREE.Texture; private tiers: THREE.Mesh[] = [];
  /** 0..1, fades by itself. */
  cheer = 0;
  readonly sky = space();

  constructor() {
    super();
    const rnd = mulberry(4);
    // Mown stripes across the pitch.
    const ground = new THREE.PlaneGeometry(90, 66, 1, 22).rotateX(-Math.PI / 2).toNonIndexed(), p = ground.attributes.position, uv = ground.attributes.uv, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const band = Math.floor(i / 6) % 2; col.set(band ? [0.105, 0.27, 0.085] : [0.14, 0.345, 0.11], i * 3); uv.setXY(i, p.getX(i) / 3, p.getZ(i) / 3); }
    ground.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const turf = new THREE.Mesh(ground, new THREE.MeshLambertMaterial({ map: grass(), vertexColors: true })); turf.position.z = -15; turf.receiveShadow = true; this.add(turf);
    const white = new THREE.MeshLambertMaterial({ color: 0xf4f7ff }), line = (w: number, d: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), white); m.position.set(x, 0.012, z); m.receiveShadow = true; this.add(m); };
    line(40, 0.12, 0, 0); line(12, 0.1, 0, -5); line(0.1, 5, -6, -2.5); line(0.1, 5, 6, -2.5); line(26, 0.1, 0, -15); line(0.1, 15, -13, -7.5); line(0.1, 15, 13, -7.5);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20).rotateX(-Math.PI / 2), white); spot.position.set(0, 0.014, SPOT); this.add(spot);
    const arc = new THREE.Mesh(new THREE.RingGeometry(6.9, 7, 40, 1, Math.PI / 2 - 0.94, 1.88).rotateX(-Math.PI / 2), white); arc.position.set(0, 0.012, SPOT + 0.01); this.add(arc);

    // Goal
    const post = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x5c626c }), steelM = new THREE.MeshStandardMaterial({ color: 0xaab1ba, roughness: 0.5 }), bar = (a: THREE.Vector3, b: THREE.Vector3, r = 0.06, m0 = post) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 18), m0); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = true; this.add(m); };
    const w = GOAL.half + 0.06, h = GOAL.height + 0.06, ROOF = 1, DEEP = 1.9, v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    bar(v(-w, 0, 0), v(-w, h, 0)); bar(v(w, 0, 0), v(w, h, 0)); bar(v(-w - 0.06, h, 0), v(w + 0.06, h, 0));
    // The frame behind carries the net: two stanchions, the bar on the ground and the ropes to it.
    for (const s of [-1, 1]) { bar(v(s * w, h, 0), v(s * w, h - 0.04, ROOF), 0.022, steelM); bar(v(s * w, h - 0.04, ROOF), v(s * w, 0.03, DEEP), 0.022, steelM); bar(v(s * w, 0.03, 0), v(s * w, 0.03, DEEP), 0.022, steelM); }
    bar(v(-w, 0.03, DEEP), v(w, 0.03, DEEP), 0.028, steelM); bar(v(-w, h - 0.04, ROOF), v(w, h - 0.04, ROOF), 0.012, steelM);
    // Net: white cord, knotted into a mesh of 12 cm, on cloth that hangs a little between the bars.
    const cord = () => { const n = 128, [c, x] = canvas(n, n); x.clearRect(0, 0, n, n); x.strokeStyle = '#fff'; x.lineWidth = 9; x.strokeRect(0, 0, n, n); x.fillStyle = '#fff'; for (const [a, b] of [[0, 0], [n, 0], [0, n], [n, n]]) { x.beginPath(); x.arc(a, b, 11, 0, 7); x.fill(); } const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    const pos: number[] = [], tx: number[] = [], idx: number[] = [], CELL = 0.12;
    const sheet = (nu: number, nv: number, lu: number, lv: number, f: (u: number, v: number) => THREE.Vector3) => { const at = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv).toArray()); tx.push(i / nu * Math.round(lu / CELL), j / nv * Math.round(lv / CELL)); if (i && j) { const d = at + j * (nu + 1) + i; idx.push(d, d - 1, d - nu - 2, d, d - nu - 2, d - nu - 1); } } };
    const sag = (u: number) => Math.sin(Math.PI * u), rear = (y: number) => lerp(DEEP, ROOF, y), lerp = THREE.MathUtils.lerp, H = h - 0.04;
    sheet(44, 18, 2 * w, 2.6, (a, b) => v(lerp(-w, w, a), b * H, rear(b) + sag(a) * sag(b) * 0.1)); // behind
    sheet(24, 5, 2 * w, ROOF, (a, b) => v(lerp(-w, w, a), lerp(h, H, b) - sag(a) * sag(b) * 0.07, b * ROOF)); // roof
    for (const s of [-1, 1]) sheet(8, 12, 1.5, h, (a, b) => v(s * (w - sag(a) * sag(b) * 0.05), b * lerp(h, H, a), a * rear(b))); // sides
    const net = new THREE.BufferGeometry(); this.rest = new Float32Array(pos); net.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); net.setAttribute('uv', new THREE.Float32BufferAttribute(tx, 2)); net.setIndex(idx); net.computeVertexNormals();
    this.net = new THREE.Mesh(net, new THREE.MeshBasicMaterial({ map: cord(), color: 0xdfe4ea, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.net.frustumCulled = false; this.net.renderOrder = 2; this.add(this.net);

    // Curved stands around the far side: advertising, real fans in front, painted ones above.
    this.ads = adverts();
    const centre = SPOT + 3, A0 = Math.PI * 0.06, A1 = Math.PI * 0.94;
    const band = (r0: number, y0: number, r1: number, y1: number, mat: THREE.Material, repeat = 1) => {
      const N = 40, pos: number[] = [], tx: number[] = [], idx: number[] = [];
      for (let i = 0; i <= N; i++) { const a = A0 + (A1 - A0) * i / N, c = -Math.cos(a), s = -Math.sin(a); pos.push(c * r0 * 1.1, y0, centre + s * r0, c * r1 * 1.1, y1, centre + s * r1); tx.push(i / N * repeat, 0, i / N * repeat, 1); if (i) { const j = i * 2; idx.push(j - 2, j, j - 1, j, j + 1, j - 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tx, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); this.add(m); return m;
    };
    const basic = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...o }), dark = basic({ color: 0x1b1836 });
    this.ads.repeat.set(1, 1); band(STRETCH - 4, 0, STRETCH - 4, 0.95, basic({ map: this.ads }), 3);
    band(STRETCH - 4, 0.6, STRETCH + 1.2, 3, dark);
    const seats = crowdTexture();
    band(STRETCH + 1.2, 3, STRETCH + 1.2, 3.9, basic({ color: 0x24504d }));
    this.tiers.push(band(STRETCH + 1.4, 3.9, STRETCH + 10, 10.5, basic({ map: seats, color: 0xc4c6da }), 7)); band(STRETCH + 10, 10.5, STRETCH + 10, 11.6, basic({ color: 0x7d2a26 }));
    this.tiers.push(band(STRETCH + 10.2, 11.6, STRETCH + 18, 19.5, basic({ map: seats, color: 0x9698b4 }), 9)); band(STRETCH + 18, 19.5, STRETCH + 14, 21.5, basic({ color: 0x2c2852 }));
    // A plain stand behind the goal, for the replays.
    const flat = (w: number, h: number, y: number, z: number, m: THREE.Material, tilt = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(tilt).rotateY(Math.PI), m); p.position.set(0, y, z); this.add(p); };
    const near = seats.clone(); near.repeat.set(5, 1); flat(56, 9, 6, 12, basic({ map: near, color: 0xc4c6da }), -0.5); flat(56, 1, 0.5, 7.5, basic({ map: this.ads })); flat(56, 2, 1.6, 8.6, dark, -0.8);
    const n = 230, c = new THREE.Color(); this.fans = new THREE.InstancedMesh(fanGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), n); this.fans.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      const row = i % 4, a = A0 + 0.06 + (A1 - A0 - 0.12) * ((Math.floor(i / 4) + (row % 2) * 0.5 + rnd() * 0.25) / (n / 4)), r = STRETCH - 3.3 + row * 1.25;
      this.seats.push({ p: v(-Math.cos(a) * r * 1.1, 0.85 + row * 0.58, centre - Math.sin(a) * r), a: Math.atan2(Math.cos(a), Math.sin(a)), k: rnd() * 9 }); this.fans.setColorAt(i, c.set(COLORS[Math.floor(rnd() * 8)]));
    }
    this.add(this.fans);

    // Floodlights
    const [gc, gx] = canvas(64, 64), rg = gx.createRadialGradient(32, 32, 2, 32, 32, 32); rg.addColorStop(0, '#fff'); rg.addColorStop(0.2, '#dfe8ffb0'); rg.addColorStop(1, '#9ab4ff00'); gx.fillStyle = rg; gx.fillRect(0, 0, 64, 64);
    const glow = new THREE.SpriteMaterial({ map: texture(gc), blending: THREE.AdditiveBlending, depthWrite: false }), steel = new THREE.MeshLambertMaterial({ color: 0x4b5170 });
    for (const [x, z] of [[-27, -30], [27, -30], [-11, -47], [11, -47]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 26, 8), steel); mast.position.set(x, 13, z); const head = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 0.5), steel); head.position.set(x, 26.5, z); head.lookAt(0, 8, -6); this.add(mast, head);
      for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(glow); s.scale.setScalar(4.4); s.position.set((i % 3 - 1) * 1.6, Math.floor(i / 3) * 1.1 - 0.55, 0.6); head.add(s); }
    }
  }

  set netOpacity(v: number) { (this.net.material as THREE.MeshBasicMaterial).opacity = v; }

  goal(b: Vec3) { this.hit = { x: b.x, y: b.y, k: 1 }; }

  update(t: number, dt: number, frame: number) {
    this.cheer = Math.max(0, this.cheer - dt * 0.35); this.ads.offset.x = (t * 0.02) % 1;
    if (frame % 2 === 0) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1.15, 1.15, 1.15), p = new THREE.Vector3();
      this.seats.forEach((s, i) => { p.copy(s.p); p.y += Math.abs(Math.sin(t * (2.6 + this.cheer * 6) + s.k)) * (0.07 + this.cheer * 0.6); this.fans.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, s.a), one)); });
      this.fans.instanceMatrix.needsUpdate = true;
    }
    this.tiers.forEach((m, i) => { m.position.y = Math.abs(Math.sin(t * 5 + i)) * this.cheer * 0.25; });
    const h = this.hit;
    if (h.k > 0) {
      h.k = Math.max(0, h.k - dt * 0.9); const a = this.net.geometry.attributes.position as THREE.BufferAttribute, swing = Math.sin(Math.min(1, (1 - h.k) * 5) * Math.PI / 2) * h.k * (0.75 + 0.25 * Math.cos((1 - h.k) * 22));
      for (let i = 0; i < a.count; i++) { const j = i * 3, dx = this.rest[j] - h.x, dy = this.rest[j + 1] - h.y; if (this.rest[j + 2] > 0.85) a.setZ(i, this.rest[j + 2] + Math.exp(-(dx * dx + dy * dy) / 0.5) * swing * 0.8); }
      a.needsUpdate = true;
    }
  }
}
