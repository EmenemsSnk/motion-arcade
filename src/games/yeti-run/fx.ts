/** Snow in the air, snow thrown up by the board, and the track it leaves. */
import * as THREE from 'three';

function flake() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d')!, g = x.createRadialGradient(16, 16, 2, 16, 16, 15);
  g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#fffd'); g.addColorStop(1, '#fff0');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
const points = (n: number, size: number, opacity: number) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-1e5), 3).setUsage(THREE.DynamicDrawUsage));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: flake(), size, opacity, transparent: true, depthWrite: false, color: 0xffffff }));
  p.frustumCulled = false;
  return p;
};
const mod = (v: number, m: number) => ((v % m) + m) % m;

/** A box of flakes that wraps around the camera, so it never runs out. */
export class Snowfall {
  readonly points = points(520, 0.11, 0.85);
  private seed = Float32Array.from({ length: 520 * 3 }, () => Math.random());
  update(cam: THREE.Vector3, t: number) {
    const a = this.points.geometry.attributes.position as THREE.BufferAttribute, W = 34, H = 18;
    for (let i = 0; i < a.count; i++) {
      const [u, v, w] = [this.seed[i * 3], this.seed[i * 3 + 1], this.seed[i * 3 + 2]];
      a.setXYZ(i,
        cam.x - W / 2 + mod(u * W + Math.sin(t + u * 30) * 0.7 + t * 0.8 - cam.x, W),
        cam.y - H / 2 + mod(v * H - t * (1.3 + u) - cam.y, H),
        cam.z - W + mod(w * W - cam.z, W));
    }
    a.needsUpdate = true;
  }
}

/** Lets every point have its own size and strength. */
function varied(p: THREE.Points, soft: boolean) {
  const n = p.geometry.attributes.position.count;
  p.geometry.setAttribute('look', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
  p.material = Object.assign(p.material as THREE.PointsMaterial, { customProgramCacheKey: () => `spray ${soft}` }); // or both kinds would share one program
  (p.material as THREE.PointsMaterial).onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 look; varying float vLook;').replace('gl_PointSize = size;', 'gl_PointSize = size * look.x; vLook = look.y;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>\ngl_PointSize = min(gl_PointSize, ${soft ? '260.' : '40.'});`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLook;').replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.a *= vLook;${soft ? ' diffuseColor.rgb *= mix(vec3(.42, .56, .86), vec3(1.05, 1., .94), smoothstep(.85, .25, gl_PointCoord.y));' : ''}`);
  };
  return p;
}
function smoke() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  for (let i = 0; i < 26; i++) { // lumpy, so a few of them look like many
    const a = i * 2.4, r = Math.sqrt(i / 26) * 17, s = 15 - r * 0.35, px = 32 + Math.cos(a) * r, py = 32 + Math.sin(a) * r, g = x.createRadialGradient(px, py, 0, px, py, s);
    g.addColorStop(0, '#ffffff4c'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

/** Thrown snow: grains that fly and fall, and mist that swells, hangs and fades. */
export class Spray {
  readonly points: THREE.Points; readonly mist: THREE.Points;
  private v: Float32Array; private life: Float32Array; private next = 0;
  private mv: Float32Array; private ml: Float32Array; private ms: Float32Array; private mnext = 0;
  constructor(grains = 420, mist = 1) {
    this.points = varied(points(grains, 0.23, 0.95), false); this.mist = varied(points(mist, 1, 0.66), true);
    const m = this.mist.material as THREE.PointsMaterial; m.map = smoke(); m.needsUpdate = true; this.mist.renderOrder = 3;
    this.v = new Float32Array(grains * 3); this.life = new Float32Array(grains); this.mv = new Float32Array(mist * 3); this.ml = new Float32Array(mist); this.ms = new Float32Array(mist);
  }
  emit(p: THREE.Vector3, vel: THREE.Vector3, spread: number, n: number) {
    const a = this.points.geometry.attributes.position as THREE.BufferAttribute, look = this.points.geometry.attributes.look as THREE.BufferAttribute;
    const r = () => (Math.random() - 0.5) * 2 * spread;
    for (let k = 0; k < n; k++) {
      const i = this.next = (this.next + 1) % this.life.length;
      a.setXYZ(i, p.x + r() * 0.06, p.y + 0.05, p.z + r() * 0.12);
      this.v.set([vel.x + r(), vel.y + Math.abs(r()) * 0.8, vel.z + r()], i * 3);
      this.life[i] = 0.45 + Math.random() * 0.5; look.setX(i, 0.35 + Math.random() ** 2 * 1.1);
    }
  }
  /** Fine snow that hangs in the air. */
  puff(p: THREE.Vector3, vel: THREE.Vector3, spread: number, n: number, size: number) {
    const a = this.mist.geometry.attributes.position as THREE.BufferAttribute, r = () => (Math.random() - 0.5) * 2 * spread;
    for (let k = 0; k < n; k++) {
      const i = this.mnext = (this.mnext + 1) % this.ml.length;
      a.setXYZ(i, p.x + r() * 0.3, p.y + 0.15 + Math.random() * 0.2, p.z + r() * 0.5); this.mv.set([vel.x + r(), vel.y + r() * 0.4, vel.z + r()], i * 3);
      this.ml[i] = 1; this.ms[i] = size * (0.7 + Math.random() * 0.6);
    }
  }
  /** A landing: a ring of snow rolling outwards. */
  cloud(p: THREE.Vector3, speed: number, k: number) {
    const v = new THREE.Vector3(), n = Math.round(10 + 16 * k);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; v.set(Math.cos(a) * (2 + 3.5 * k), 0.8 + k, Math.sin(a) * (1.5 + 2 * k) - speed); this.puff(p, v, 0.6, 1, 0.7 + k * 0.7); }
  }
  /** Thins the mist out at once, so that it does not drift over someone who has stopped. */
  settle() { for (let i = 0; i < this.ml.length; i++) this.ml[i] = Math.min(this.ml[i], 0.22); for (let i = 0; i < this.mv.length; i++) this.mv[i] *= 0.2; }
  update(dt: number) {
    const a = this.points.geometry.attributes.position as THREE.BufferAttribute, look = this.points.geometry.attributes.look as THREE.BufferAttribute;
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue;
      if ((this.life[i] -= dt) <= 0) { a.setXYZ(i, 0, -1e5, 0); continue; }
      const j = i * 3;
      this.v[j + 1] -= 9 * dt; look.setY(i, Math.min(1, this.life[i] * 4));
      a.setXYZ(i, a.getX(i) + this.v[j] * dt, a.getY(i) + this.v[j + 1] * dt, a.getZ(i) + this.v[j + 2] * dt);
    }
    a.needsUpdate = look.needsUpdate = true;
    const b = this.mist.geometry.attributes.position as THREE.BufferAttribute, l = this.mist.geometry.attributes.look as THREE.BufferAttribute, drag = Math.exp(-2.6 * dt);
    for (let i = 0; i < this.ml.length; i++) {
      if (this.ml[i] <= 0) continue;
      const j = i * 3, t = this.ml[i] -= dt / 1.15;
      if (t <= 0) { b.setXYZ(i, 0, -1e5, 0); l.setXY(i, 0, 0); continue; }
      for (let q = 0; q < 3; q++) this.mv[j + q] *= drag;
      b.setXYZ(i, b.getX(i) + this.mv[j] * dt, b.getY(i) + (this.mv[j + 1] - 0.25) * dt, b.getZ(i) + this.mv[j + 2] * dt);
      l.setXY(i, this.ms[i] * (1 + 1.9 * (1 - t)), Math.min(1, (1 - t) * 9) * t * Math.sqrt(t));
    }
    b.needsUpdate = l.needsUpdate = true;
  }
}

/** Splinters of wood, lumps of ice and stone: they fly, spin, bounce and sink into the snow. */
export class Debris {
  private static readonly N = 90; private next = 0;
  readonly wood; readonly ice;
  private bits = Array.from({ length: Debris.N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), e: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3(), floor: 0, life: 0, ice: false }));
  constructor(wood: THREE.Material, ice: THREE.Material) {
    const stick = new THREE.CylinderGeometry(0.13, 0.17, 1, 7), lump = new THREE.IcosahedronGeometry(0.34, 0);
    this.wood = new THREE.InstancedMesh(stick, wood, Debris.N); this.ice = new THREE.InstancedMesh(lump, ice, Debris.N);
    for (const m of [this.wood, this.ice]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; }
  }
  /** @param push where it is all thrown */
  burst(at: THREE.Vector3, push: THREE.Vector3, n: number, kind: 'wood' | 'ice' | 'stone', high = 3) {
    const r = (k: number) => (Math.random() - 0.5) * 2 * k;
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.next++ % Debris.N], k = kind === 'wood' ? 1 : 0.6 + Math.random() * 1.5;
      b.p.copy(at).add(new THREE.Vector3(r(0.5), Math.random() * high, r(0.4))); b.v.copy(push).add(new THREE.Vector3(r(5), 2 + Math.random() * 6, r(4))); b.e.set(r(3), r(3), r(3)); b.w.set(r(11), r(6), r(11));
      b.s.set(k, kind === 'wood' ? 0.5 + Math.random() * 1.7 : k * (0.6 + Math.random() * 0.6), k); b.floor = at.y; b.life = 2.2 + Math.random(); b.ice = kind !== 'wood';
    }
  }
  clear() { for (const b of this.bits) b.life = 0; this.wood.count = this.ice.count = 0; }
  /** @param fall metres the ground drops per metre downhill */
  update(dt: number, fall: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(); let w = 0, c = 0;
    for (const b of this.bits) {
      if (b.life <= 0) continue;
      b.life -= dt; b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt); b.floor += fall * b.v.z * dt;
      if (b.p.y < b.floor + 0.1 && b.v.y < 0) { b.p.y = b.floor + 0.1; b.v.y *= -0.32; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.5); }
      b.e.x += b.w.x * dt; b.e.y += b.w.y * dt; b.e.z += b.w.z * dt;
      m.compose(b.p, q.setFromEuler(b.e), s.copy(b.s).multiplyScalar(Math.min(1, Math.max(0, b.life) * 2.5)));
      if (b.ice) this.ice.setMatrixAt(c++, m); else this.wood.setMatrixAt(w++, m);
    }
    this.wood.count = w; this.ice.count = c; this.wood.instanceMatrix.needsUpdate = this.ice.instanceMatrix.needsUpdate = true;
  }
}

/** Streaks at the edges of the picture, only when the ride is really fast. */
export class Streaks {
  readonly lines: THREE.LineSegments;
  private static readonly N = 46; private seed = Float32Array.from({ length: Streaks.N * 3 }, () => Math.random()); private k = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), col = new Float32Array(Streaks.N * 8).fill(1);
    for (let i = 0; i < Streaks.N; i++) col[i * 8 + 3] = 0; // the far end fades out
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Streaks.N * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false })); this.lines.frustumCulled = false; this.lines.visible = false;
  }
  update(cam: THREE.PerspectiveCamera, speed: number, t: number) {
    this.k += (THREE.MathUtils.smoothstep(speed, 19.5, 24) - this.k) * 0.08;
    this.lines.visible = this.k > 0.02; if (!this.lines.visible) return;
    (this.lines.material as THREE.LineBasicMaterial).opacity = this.k * 0.42;
    const a = this.lines.geometry.attributes.position as THREE.BufferAttribute, p = new THREE.Vector3(), wide = Math.min(1, cam.aspect);
    for (let i = 0; i < Streaks.N; i++) {
      const [u, v, w] = [this.seed[i * 3], this.seed[i * 3 + 1], this.seed[i * 3 + 2]], ang = u * Math.PI * 2, r = 2.6 + v * 2.4, z = -22 + mod(w * 22 + t * (34 + v * 14), 22), len = 1.2 + this.k * 2.4;
      for (const e of [0, 1]) { p.set(Math.cos(ang) * r * (0.5 + 0.9 * wide), Math.sin(ang) * r * 0.8 + 0.4, z - (1 - e) * len).applyMatrix4(cam.matrixWorld); a.setXYZ(i * 2 + e, p.x, p.y, p.z); }
    }
    a.needsUpdate = true;
  }
}

/** A long scarf: a chain of points dragged through still air, so it hangs when the rider stands and streams out behind at speed. */
export class Scarf {
  readonly mesh: THREE.Mesh;
  private p: THREE.Vector3[] = []; private v: THREE.Vector3[] = [];
  private static readonly N = 10; private static readonly SEG = 0.145;
  constructor() {
    const N = Scarf.N, g = new THREE.BufferGeometry(), idx: number[] = [], col = new Float32Array(N * 6), c = new THREE.Color();
    for (let i = 0; i < N; i++) { c.set(i > N - 3 ? 0xfff6e6 : i % 2 ? 0xffc93c : 0xf2a51d); for (const k of [0, 3]) c.toArray(col, i * 6 + k); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /** Hangs still again, after a jump in place. */
  clear() { this.p = []; }
  update(neck: THREE.Vector3, ground: number, t: number, dt: number) {
    const { N, SEG } = Scarf;
    if (!this.p.length || this.p[0].distanceToSquared(neck) > 25) { this.p = Array.from({ length: N }, (_, i) => neck.clone().add(new THREE.Vector3(0, -i * SEG * 0.4, i * SEG))); this.v = this.p.map(() => new THREE.Vector3()); }
    const from = this.p[0].clone(), steps = Math.min(6, Math.ceil(dt / 0.012)), h = dt / Math.max(1, steps), d = new THREE.Vector3(), old = new THREE.Vector3();
    const fast = dt > 0 ? Math.min(1, from.distanceTo(neck) / dt / 22) : 0;
    for (let n = 1; n <= steps; n++) {
      this.p[0].lerpVectors(from, neck, n / steps);
      for (let i = 1; i < N; i++) {
        const p = this.p[i], v = this.v[i], k = i / N; old.copy(p);
        v.multiplyScalar(Math.exp(-3.5 * h)); v.y -= 7 * h;
        // It flutters harder the faster the ride and the further from the knot.
        const f = fast * k * 190 * h; v.x += Math.sin(t * 17 - i * 0.95) * f; v.y += (Math.cos(t * 13 - i * 0.8) * 0.8 + 0.35) * f;
        p.addScaledVector(v, h);
        d.copy(p).sub(this.p[i - 1]); p.copy(this.p[i - 1]).addScaledVector(d.normalize(), SEG);
        p.y = Math.max(p.y, ground + 0.05);
        v.copy(p).sub(old).divideScalar(h).clampLength(0, 45);
      }
    }
    const a = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) { const p = this.p[i], w = 0.085 + (i / N) * 0.03, tw = Math.sin(t * 9 - i * 0.6) * 0.6 * fast; a.setXYZ(i * 2, p.x - w * Math.cos(tw), p.y - w * Math.sin(tw), p.z); a.setXYZ(i * 2 + 1, p.x + w * Math.cos(tw), p.y + w * Math.sin(tw), p.z); }
    a.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

/** A soft spot on the snow under somebody in the air. */
export function underShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#fffc'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x1d3a78, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -30, polygonOffsetUnits: -60 }));
  m.renderOrder = 3; m.visible = false; m.frustumCulled = false; return m;
}

/** The shadow of a huge paw on the snow: where the blow will land. */
export function pawShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.filter = 'blur(2px)';
  const dot = (a: number, b: number, w: number, h: number, r = 0) => { x.beginPath(); x.ellipse(a, b, w, h, r, 0, 7); x.fill(); };
  dot(64, 82, 34, 28); dot(24, 52, 11, 16, -0.5); dot(50, 36, 12, 18, -0.12); dot(78, 36, 12, 18, 0.12); dot(104, 52, 11, 16, 0.5);
  for (const [a, b, r] of [[17, 29, -0.5], [47, 11, -0.1], [81, 11, 0.1], [111, 29, 0.5]]) dot(a, b, 3.5, 9, r); // claws
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), color: 0x3d1786, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -30, polygonOffsetUnits: -60,
  }));
  m.renderOrder = 4; m.visible = false; m.frustumCulled = false;
  return m;
}

/** Where a snowball is going to land: a dark round shadow in a ring. */
export function ballMark() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 4, 64, 64, 44);
  g.addColorStop(0, '#fff'); g.addColorStop(0.7, '#ffffffc0'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#fff'; x.lineWidth = 11; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), color: 0xa3101f, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -30, polygonOffsetUnits: -60,
  }));
  m.renderOrder = 4; m.visible = false; m.frustumCulled = false; return m;
}

/** The safety net of a real piste: orange mesh that lets the slope show through. One picture is NET_TILE metres wide and as high as the net. */
export const NET_TILE = 1.5;
let netM: THREE.MeshStandardMaterial | undefined;
export function netMaterial() {
  if (netM) return netM;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; x.strokeStyle = '#fff'; x.lineWidth = 5;
  for (let i = -8; i <= 16; i++) { const a = i * 32; x.beginPath(); x.moveTo(a, 0); x.lineTo(a + 256, 256); x.moveTo(a + 256, 0); x.lineTo(a, 256); x.stroke(); }
  x.lineWidth = 16; x.beginPath(); x.moveTo(0, 4); x.lineTo(256, 4); x.moveTo(0, 252); x.lineTo(256, 252); x.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return netM = new THREE.MeshStandardMaterial({ map: t, color: 0xe2571c, emissive: 0x3a1204, roughness: 0.9, transparent: true, side: THREE.DoubleSide, depthWrite: false });
}

/** Across the track: thrown-up edge, steep wall in the shade, pressed floor, sunny wall, edge. Alpha says how much of the snow it covers. */
function groove() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 1; const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 128, 0);
  for (const [at, color] of [[0, '#ffffff00'], [0.08, '#ffffffcc'], [0.17, '#ffffffff'], [0.22, '#5f84c4f0'], [0.33, '#7d9dd2e0'], [0.45, '#aac2e8b8'], [0.64, '#b4caecb0'], [0.76, '#e9f1ffd8'], [0.83, '#ffffffff'], [0.92, '#ffffffb0'], [1, '#ffffff00']] as const) g.addColorStop(at, color);
  x.fillStyle = g; x.fillRect(0, 0, 128, 1); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TRACK = 260;
export class Track {
  readonly mesh: THREE.Mesh;
  private pts: { l: THREE.Vector3; r: THREE.Vector3 }[] = [];
  private last = -1e9;
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = [], uv = new Float32Array(TRACK * 4), up = new Float32Array(TRACK * 6);
    for (let i = 0; i < TRACK; i++) { uv[i * 4 + 2] = 1; up[i * 6 + 1] = up[i * 6 + 4] = 1; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRACK * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    for (let i = 1; i < TRACK; i++) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    // Lit like the snow around it, so it goes dark in the shade too.
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: groove(), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.receiveShadow = true;
  }
  clear() { this.pts = []; this.last = -1e9; this.write(); }
  /** `at` gives a point on the snow for a sideways offset. Width 0 breaks the track, e.g. in the air. */
  add(d: number, width: number, at: (dx: number) => THREE.Vector3) {
    if (d - this.last < 0.45) return;
    this.last = d;
    this.pts.push({ l: at(-width / 2), r: at(width / 2) });
    if (this.pts.length > TRACK) this.pts.shift();
    this.write();
  }
  private write() {
    const a = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    this.pts.forEach((p, i) => { a.setXYZ(i * 2, p.l.x, p.l.y, p.l.z); a.setXYZ(i * 2 + 1, p.r.x, p.r.y, p.r.z); });
    a.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, Math.max(0, this.pts.length - 1) * 6);
  }
}
