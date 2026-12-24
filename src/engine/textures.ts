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
  const powder = relief(256, (x, y) => 0.42 * a(x, y) + 0.26 * b(x, y) + 0.2 * Math.max(0, c(x, y) - 0.45) + 0.1 * d(x, y), 7);
  const [fine, wide, rough, crumb] = [lattice(6, 170, 3), lattice(7, 40, 2), lattice(8, 60, 24), lattice(9, 90, 90)];
  const cuts = Array.from({ length: 8 }, (_, i) => ({ x: (i * 0.618) % 1, amp: 0.02 + ((i * 0.37) % 1) * 0.09, ph: i * 2.1, w: 0.004 + (i % 4) * 0.003, k: 1 }));
  const piste = relief(512, (x, y) => {
    let h = 0.35 + 0.1 * fine(x, y) + 0.13 * wide(x, y) + 0.07 * rough(x, y) + 0.24 * Math.max(0, crumb(x, y) - 0.66) + 0.03 * e(x, y);
    for (const q of cuts) {
      let u = Math.abs(x - q.x - q.amp * Math.sin(y * Math.PI * 2 * q.k + q.ph)) % 1; u = Math.min(u, 1 - u) / q.w;
      if (u < 3) h += (0.45 + 0.55 * wide(y, x)) * (u < 1 ? -0.085 * (1 - u * u) : 0.045 * Math.sin(((u - 1) / 2) * Math.PI) * (0.3 + 1.4 * crumb(x, y)));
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
  x.fillStyle = '#1c3a2e'; x.fillRect(0, 0, W, H * 0.34);
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 26; i++) {
    const bx = ((i + pass / 3) / 26) * W, len = H * (0.62 + rnd() * 0.34) - pass * 6, sway = (rnd() - 0.5) * 18;
    for (let k = 0; k < 30; k++) {
      const t = 0.12 + (k / 30) * 0.88, py = t * len, px = bx + sway * t, l = ((1 - t) * 15 + 5) * (0.6 + rnd() * 0.7);
      for (const side of [-1, 1]) {
        const snow = pass > 0 && t > 0.3 && rnd() < 0.05 + pass * 0.13, g = 40 + rnd() * 44 + pass * 10;
        x.strokeStyle = snow ? `rgb(${228 + rnd() * 27},${236 + rnd() * 19},250)` : `rgb(${g * 0.55},${g * 1.05},${g * 0.78})`; x.lineWidth = snow ? 2 + rnd() * 4 : 3.2;
        for (const o of [-W, 0, W]) { x.beginPath(); x.moveTo(px + o, py); x.lineTo(px + o + side * l * 0.8, py + l * (1 + rnd())); x.stroke(); }
      }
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
