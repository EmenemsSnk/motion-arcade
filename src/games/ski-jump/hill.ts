const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const deg = Math.PI / 180, STEP = 0.5;
const read = (t: number[], v: number) => { const i = Math.min(t.length - 2, Math.max(0, Math.floor(v / STEP))), f = v / STEP - i; return t[i] + (t[i + 1] - t[i]) * f; };

interface Shape {
  id: 'big' | 'mammoth' | 'giant';
  /** Start of the in-run and end of the out-run, metres from the lip. */
  gate: number; end: number;
  k: number; width: number;
  /** Drop right behind the lip, where the slope is steepest, and where it flattens out. */
  table: number; knoll: number; steep: number; out: [number, number];
  /** Points at K and per metre. */
  base: number; meter: number;
  /** Bigger hills have more up-draught. */
  lift: number;
  /** How much of the lift a tilted jumper loses, and the speed upwards one gust of rising air gives. */
  tip: number; soar: number;
  /** Speed upwards that is missing after a take-off without any push. */
  slack: number;
  /** Boards along the landing hill. */
  marks: number[]; step: number;
  light: 'day' | 'night' | 'dusk';
}

/** Shape of a ski jump. s = metres forward from the lip (negative on the in-run), heights relative to the lip. */
export class Hill {
  readonly gate; readonly end; readonly k; readonly width;
  private runY: number[] = [0]; private hillY: number[]; private arc: number[] = [0];

  constructor(readonly shape: Shape) {
    this.gate = shape.gate; this.end = shape.end; this.k = shape.k; this.width = shape.width;
    this.hillY = [-shape.table];
    for (let i = 1; i * STEP <= -this.gate + 40; i++) this.runY.push(this.runY[i - 1] + Math.tan(this.runAngle(-i * STEP)) * STEP);
    for (let i = 1; i * STEP <= this.end + 60; i++) {
      const a = this.hillAngle(i * STEP);
      this.hillY.push(this.hillY[i - 1] - Math.tan(a) * STEP); this.arc.push(this.arc[i - 1] + STEP / Math.cos(a));
    }
  }
  /** Downhill angle of the in-run and of the landing hill. */
  private runAngle(s: number) { return (11 + 25 * smooth(-7, -38, s)) * deg; }
  private hillAngle(s: number) { const { knoll, steep, out } = this.shape; return (9 + (steep - 9) * smooth(0, knoll, s) - steep * smooth(out[0], out[1], s)) * deg; }

  /** The track up to the lip. */
  track(s: number) { return read(this.runY, Math.max(0, -s)); }
  /** The snow under a jumper. */
  landing(s: number) { return read(this.hillY, Math.max(0, s)); }
  surface(s: number) { return s <= 0 ? this.track(s) : this.landing(s); }
  angleAt(s: number) { return s <= 0 ? this.runAngle(s) : this.hillAngle(s); }
  /** Jump length as judges measure it: along the snow. */
  measured(s: number) { return read(this.arc, Math.max(0, s)); }
  /** The other way round, for painting distance lines. */
  atLength(m: number) { let i = 0; while (i < this.arc.length - 1 && this.arc[i] < m) i++; return i * STEP; }

  /** Snow height anywhere. Beside the in-run the hillside lies lower, so the track stands on stilts. */
  terrain(x: number, s: number): number {
    const side = Math.abs(x), off = Math.max(0, side - this.width - 1), o = this.shape.out[0];
    const flat = smooth(o + 46, o + 96, s);
    const bank = Math.min(16, 0.2 * off ** 1.2) * (1 - 0.55 * flat) + Math.sin(x * 0.4 + s * 0.17) * Math.min(0.8, off * 0.1);
    return (s > 0 ? this.landing(Math.min(s, this.end + 50)) : 0.4 - this.shape.table + -s * 0.42 - Math.min(5, -s * 0.12)) + bank + this.country(side, x, s);
  }
  /** Beyond the hill: shoulders of the mountain, a wide valley, and ranges that close it. */
  private country(side: number, x: number, s: number) {
    const o = this.shape.out[1], wave = (a: number, b: number) => Math.sin(x / a + 1.3 * Math.sin(s / b)) * Math.cos(s / a * 0.8 + 0.7), lump = 0.5 + 0.3 * wave(97, 61) + 0.2 * wave(41, 37);
    const valley = smooth(o - 120, o + 130, s), ridge = smooth(70, 420, side) * (1 - valley) * 46 * lump, walls = smooth(330, 1050, side) * valley * 150 * lump, close = smooth(this.end + 420, this.end + 1250, s) * 130 * (0.55 + lump * 0.9);
    return ridge + Math.max(walls, close) + smooth(60, 200, side) * valley * 5 * (lump - 0.4);
  }
}

export const HILLS = {
  big: new Hill({ id: 'big', gate: -92, end: 330, k: 110, width: 11, table: 3, knoll: 42, steep: 35, out: [104, 168], base: 60, meter: 1.2, lift: 1, tip: 0.45, soar: 1.9, slack: 0, marks: [60, 80, 100, 110, 120, 140], step: 10, light: 'night' }),
  mammoth: new Hill({ id: 'mammoth', gate: -128, end: 520, k: 200, width: 14, table: 4.4, knoll: 60, steep: 34, out: [205, 300], base: 120, meter: 0.6, lift: 1.07, tip: 0.3, soar: 1.6, slack: 1.2, marks: [100, 140, 180, 200, 220, 240], step: 20, light: 'day' }),
  giant: new Hill({ id: 'giant', gate: -240, end: 1000, k: 400, width: 18, table: 20, knoll: 50, steep: 31, out: [560, 760], base: 120, meter: 0.3, lift: 0.955, tip: 0.2, soar: 1.6, slack: 4, marks: [200, 300, 350, 400, 450, 500, 550], step: 50, light: 'dusk' }),
};
