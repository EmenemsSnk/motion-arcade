/** Textures drawn at start-up, so nothing has to be downloaded. All of them tile. */
import * as THREE from 'three';

function lattice(seed: number, nx: number, ny: number) {
  const v = Float32Array.from({ length: nx * ny }, (_, i) => { const s = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453; return s - Math.floor(s); });
  const e = (t: number) => t * t * (3 - 2 * t);
  /** Smooth noise for x, y in 0..1. */
  return (x: number, y: number) => {
    const a = x * nx, b = y * ny, i = Math.floor(a), j = Math.floor(b), u = e(a - i), w = e(b - j), i0 = i % nx, i1 = (i + 1) % nx, j0 = (j % ny) * nx, j1 = ((j + 1) % ny) * nx;
    return (v[j0 + i0] * (1 - u) + v[j0 + i1] * u) * (1 - w) + (v[j1 + i0] * (1 - u) + v[j1 + i1] * u) * w;
  };
}

/** Slopes in red and green, height in blue. */
function relief(n: number, height: (x: number, y: number) => number, strength: number) {
  const h = new Float32Array(n * n), out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = height(x / n, y / n);
  const at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)], byte = (v: number) => Math.max(0, Math.min(255, v));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    out[i] = byte(128 - (at(x + 1, y) - at(x - 1, y)) * strength * 127); out[i + 1] = byte(128 - (at(x, y + 1) - at(x, y - 1)) * strength * 127);
    out[i + 2] = byte(at(x, y) * 255); out[i + 3] = 255;
  }
  const t = new THREE.DataTexture(out, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  return t;
}

let snowTex: { powder: THREE.Texture; piste: THREE.Texture } | undefined;
/** Loose snow with soft lumps, and a piste cut up by edges, both seen from above. */
export function snowTextures() {
  if (snowTex) return snowTex;
  const [a, b, c, d, e] = [lattice(1, 5, 5), lattice(2, 13, 13), lattice(3, 34, 34), lattice(4, 80, 80), lattice(5, 128, 128)];
  const powder = relief(256, (x, y) => 0.5 * a(x, y) + 0.26 * b(x, y) + 0.1 * Math.max(0, c(x, y) - 0.45) + 0.045 * d(x, y) + 0.02 * e(x, y), 8);
  // Ridden in, not combed: soft hollows, a few old tracks that wander and fade, crumbs thrown out beside them.
  const [dune, soft, rough, crumb] = [lattice(6, 9, 4), lattice(7, 22, 8), lattice(8, 52, 30), lattice(9, 84, 84)];
  const cuts = Array.from({ length: 6 }, (_, i) => ({ x: (i * 0.618 + 0.11) % 1, amp: 0.05 + ((i * 0.37) % 1) * 0.1, ph: i * 2.1, w: 0.019 + (i % 3) * 0.006 }));
  const piste = relief(512, (x, y) => {
    let h = 0.3 + 0.24 * dune(x, y) + 0.15 * soft(x, y) + 0.1 * rough(x, y) + 0.2 * Math.max(0, crumb(x, y) - 0.74) + 0.012 * e(x, y);
    for (const q of cuts) {
      let u = Math.abs(x - q.x - q.amp * Math.sin(y * Math.PI * 2 + q.ph) - 0.03 * Math.sin(y * Math.PI * 4 + q.ph * 3)) % 1; u = Math.min(u, 1 - u) / q.w;
      const k = Math.max(0, Math.sin(y * Math.PI * 2 + q.ph * 1.7) * 0.7 + 0.45);
      if (u < 3) h += k * (u < 1 ? -0.055 * (1 - u * u) ** 2 : 0.014 * Math.sin(((u - 1) / 2) * Math.PI) * (0.4 + crumb(x, y)));
    }
    return h;
  }, 9);
  return snowTex = { powder, piste };
}

let spruce: THREE.Texture | undefined;
/** Branches running from the trunk (top) to the tips (bottom), snow on the ends. The lower left corner is solid, for trunks. */
export function spruceTexture() {
  if (spruce) return spruce;
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = 256, x = c.getContext('2d')!;
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.lineCap = 'round';
  x.fillStyle = '#16301f'; x.fillRect(0, 0, W, H * 0.34);
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 22; i++) {
    const bx = ((i + pass / 3) / 22) * W, len = H * (0.64 + rnd() * 0.32) - pass * 6, sway = (rnd() - 0.5) * 22, load = 0.35 + rnd() * 0.65;
    const spot = (t: number) => [bx + sway * t * t, t * len];
    for (let k = 0; k < 34; k++) { // needles, lighter towards the tips
      const t = 0.1 + (k / 34) * 0.9, [px, py] = spot(t), l = ((1 - t) * 14 + 5) * (0.7 + rnd() * 0.6);
      for (const side of [-1, 1]) {
        const g = 34 + rnd() * 30 + pass * 12 + t * 16;
        x.strokeStyle = `rgb(${g * 0.62},${g * 1.12},${g * 0.66})`; x.lineWidth = 3;
        for (const o of [-W, 0, W]) { x.beginPath(); x.moveTo(px + o, py); x.lineTo(px + o + side * l * 0.8, py + l * (0.9 + rnd() * 0.7)); x.stroke(); }
      }
    }
    if (pass) for (let k = 0; k < 15; k++) { // a pillow of snow along the branch, blue underneath
      const t = 0.3 + (k / 15) * 0.66, [px, py] = spot(t), r = ((1 - t) * 8 + 4.2) * load * (0.75 + rnd() * 0.5);
      if (rnd() < 0.16) continue;
      for (const o of [-W, 0, W]) { x.fillStyle = '#a9bfe2'; x.beginPath(); x.ellipse(px + o, py + r * 0.5, r * 1.12, r, 0, 0, 7); x.fill(); }
      for (const o of [-W, 0, W]) { x.fillStyle = '#fbfcff'; x.beginPath(); x.ellipse(px + o, py, r, r * 0.85, 0, 0, 7); x.fill(); }
    }
  }
  x.fillStyle = '#fff'; x.fillRect(0, H - 14, 14, 14);
  spruce = new THREE.CanvasTexture(c); spruce.colorSpace = THREE.SRGBColorSpace; spruce.wrapS = THREE.RepeatWrapping; spruce.anisotropy = 2;
  return spruce;
}

/** The picture on a snowboard: drawn along the board. */
export function boardTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#0f5f86'); g.addColorStop(0.5, '#7fc6dc'); g.addColorStop(1, '#0f5f86');
  x.fillStyle = g; x.fillRect(0, 0, 512, 112);
  x.fillStyle = '#ffffff'; x.font = "italic 800 104px 'Barlow Condensed', sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('OSCYPEK', 256, 62);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
