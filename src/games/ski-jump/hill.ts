/** Shape of the ski jump. s = metres forward from the lip (negative on the in-run), heights relative to the lip. */
export const GATE = -92, END = 330, K = 110, WIDTH = 11;

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const deg = Math.PI / 180;

/** Downhill angle of the in-run and of the landing hill. */
const runAngle = (s: number) => (11 + 25 * smooth(-7, -38, s)) * deg;
const hillAngle = (s: number) => (9 + 26 * smooth(0, 42, s) - 35 * smooth(104, 168, s)) * deg;

const STEP = 0.5;
const runY: number[] = [0], hillY: number[] = [-3], arc: number[] = [0];
for (let i = 1; i * STEP <= -GATE + 40; i++) runY.push(runY[i - 1] + Math.tan(runAngle(-i * STEP)) * STEP);
for (let i = 1; i * STEP <= END + 60; i++) {
  const a = hillAngle(i * STEP);
  hillY.push(hillY[i - 1] - Math.tan(a) * STEP); arc.push(arc[i - 1] + STEP / Math.cos(a));
}
const read = (t: number[], v: number) => { const i = Math.min(t.length - 2, Math.max(0, Math.floor(v / STEP))), f = v / STEP - i; return t[i] + (t[i + 1] - t[i]) * f; };

/** The track up to the lip. */
export const track = (s: number) => read(runY, Math.max(0, -s));
/** The snow under a jumper. */
export const landing = (s: number) => read(hillY, Math.max(0, s));
export const surface = (s: number) => (s <= 0 ? track(s) : landing(s));
export const angleAt = (s: number) => (s <= 0 ? runAngle(s) : hillAngle(s));
/** Jump length as judges measure it: along the snow. */
export const measured = (s: number) => read(arc, Math.max(0, s));
/** The other way round, for painting distance lines. */
export const atLength = (m: number) => { let i = 0; while (i < arc.length - 1 && arc[i] < m) i++; return i * STEP; };

/** Snow height anywhere. Beside the in-run the hillside lies lower, so the track stands on stilts. */
export function terrain(x: number, s: number): number {
  const side = Math.abs(x), off = Math.max(0, side - WIDTH - 1);
  const flat = smooth(150, 200, s);
  const bank = Math.min(16, 0.2 * off ** 1.2) * (1 - 0.55 * flat) + Math.sin(x * 0.4 + s * 0.17) * Math.min(0.8, off * 0.1);
  return (s > 0 ? landing(s) : -2.6 + -s * 0.42 - Math.min(5, -s * 0.12)) + bank;
}
