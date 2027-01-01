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

export class Spray {
  readonly points = points(420, 0.2, 0.95);
  private v = new Float32Array(420 * 3);
  private life = new Float32Array(420);
  private next = 0;
  emit(p: THREE.Vector3, vel: THREE.Vector3, spread: number, n: number) {
    const a = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const r = () => (Math.random() - 0.5) * 2 * spread;
    for (let k = 0; k < n; k++) {
      const i = this.next = (this.next + 1) % this.life.length;
      a.setXYZ(i, p.x + r() * 0.06, p.y + 0.05, p.z + r() * 0.12);
      this.v.set([vel.x + r(), vel.y + Math.abs(r()) * 0.8, vel.z + r()], i * 3);
      this.life[i] = 0.45 + Math.random() * 0.5;
    }
  }
  update(dt: number) {
    const a = this.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue;
      if ((this.life[i] -= dt) <= 0) { a.setXYZ(i, 0, -1e5, 0); continue; }
      const j = i * 3;
      this.v[j + 1] -= 9 * dt;
      a.setXYZ(i, a.getX(i) + this.v[j] * dt, a.getY(i) + this.v[j + 1] * dt, a.getZ(i) + this.v[j + 2] * dt);
    }
    a.needsUpdate = true;
  }
}

/** The shadow of a huge paw on the snow: where the blow will land. */
export function pawShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.filter = 'blur(2px)';
  const dot = (a: number, b: number, w: number, h: number, r = 0) => { x.beginPath(); x.ellipse(a, b, w, h, r, 0, 7); x.fill(); };
  dot(64, 82, 34, 28); dot(24, 52, 11, 16, -0.5); dot(50, 36, 12, 18, -0.12); dot(78, 36, 12, 18, 0.12); dot(104, 52, 11, 16, 0.5);
  for (const [a, b, r] of [[17, 29, -0.5], [47, 11, -0.1], [81, 11, 0.1], [111, 29, 0.5]]) dot(a, b, 3.5, 9, r); // claws
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), color: 0x2a1746, transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  }));
  m.renderOrder = 2; m.visible = false; m.frustumCulled = false;
  return m;
}

const TRACK = 260;
export class Track {
  readonly mesh: THREE.Mesh;
  private pts: { l: THREE.Vector3; r: THREE.Vector3 }[] = [];
  private last = -1e9;
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRACK * 6), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 1; i < TRACK; i++) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      color: 0x8fabd4, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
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
