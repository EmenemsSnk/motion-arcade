/** Deterministic layout of the slope. Distances in metres down the run. */

export type Kind = 'tree' | 'rock' | 'sheep' | 'log' | 'arch' | 'ramp' | 'cheese' | 'rail';
export interface Item {
  kind: Kind; d: number; x: number;
  /** Height above the snow (cheese in ramp arcs). */
  h: number;
  /** Sideways speed (sheep). */
  v: number;
  seed: number;
  hit?: boolean; passed?: boolean;
}

export const LENGTH = 1900;
export const HALF_WIDTH = 8.5;
const LANE = 3.2;
/** Length of a slide rail and its height above the snow. */
export const RAIL = 17, RAIL_H = 0.95;

export function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Sideways position of the piste centre. */
export const centre = (d: number) => smooth(30, 200, d) * (13 * Math.sin(d / 95) + 6 * Math.sin(d / 43 + 1));
export const curvature = (d: number) => (centre(d + 4) - 2 * centre(d) + centre(d - 4)) / 16;

/** Stretches where one side of the piste (-1 left, 1 right) drops into the valley. */
export const CLIFFS = [
  { from: 540, to: 650, side: -1 }, { from: 830, to: 930, side: 1 }, { from: 1120, to: 1240, side: -1 }, { from: 1470, to: 1590, side: 1 },
] as const;
/** 0 = forest beside the piste, 1 = nothing but air. */
export const cliff = (d: number, side: number) =>
  CLIFFS.reduce((m, c) => (c.side === Math.sign(side) ? Math.max(m, smooth(c.from, c.from + 14, d) * (1 - smooth(c.to - 14, c.to, d))) : m), 0);

/** Snow height at world (x, d). Banks rise outside the piste. */
export function ground(x: number, d: number): number {
  const side = x - centre(d), off = Math.max(0, Math.abs(side) - HALF_WIDTH - 0.5);
  const c = off > 0 ? cliff(d, side) : 0;
  const bank = off > 0 ? Math.min(9, 0.16 * off ** 1.25) + Math.sin(x * 0.45 + d * 0.21) * Math.min(0.7, off * 0.12) : 0;
  return -0.24 * d + 1.5 * Math.sin(d / 37) + 0.5 * Math.sin(d / 16) + bank * (1 - c) - c * Math.min(48, 2.6 * off ** 1.15);
}

export function buildCourse(seed: number): Item[] {
  const rnd = mulberry(seed);
  const items: Item[] = [];
  const add = (kind: Kind, d: number, x: number, h = 0, v = 0) => items.push({ kind, d, x, h, v, seed: rnd() });
  const lane = (i: number) => (i - 2) * LANE;
  const line = (d: number, from: number, to: number, n = 6) => {
    for (let i = 0; i < n; i++) add('cheese', d + i * 3.4, lane(from) + (lane(to) - lane(from)) * smooth(0, n - 1, i));
  };
  const ramp = (d: number, l: number) => {
    add('ramp', d, lane(l));
    for (let i = 0; i < 6; i++) { const t = (i + 1) / 7; add('cheese', d + 5 + t * 26, lane(l), 0.6 + 12 * t * (1 - t)); }
  };

  // Lesson: one move at a time.
  line(55, 2, 0); line(95, 0, 4, 9);
  add('log', 190, 0); add('arch', 265, 0);
  ramp(335, 2);

  let open = 2;
  let d = 420;
  let last = '';
  while (d < LENGTH - 70) {
    const p = d / LENGTH;
    const gap = 34 - 13 * p;
    const r = rnd();
    let pick = r < 0.42 ? 'trees' : r < 0.55 ? 'log' : r < 0.68 ? 'arch' : r < 0.78 ? 'ramp' : r < 0.9 ? 'rail' : 'sheep';
    // An arch needs firm ground on both sides.
    if ((pick === last && pick !== 'trees') || (pick === 'arch' && Math.max(cliff(d, 1), cliff(d, -1)) > 0)) pick = 'trees';
    last = pick;
    if (pick === 'trees') {
      const next = Math.min(4, Math.max(0, open + (rnd() < 0.5 ? -1 : 1) * (rnd() < 0.3 && d > 900 ? 2 : 1)));
      const blocked = [0, 1, 2, 3, 4].filter((l) => Math.abs(l - next) > (rnd() < 0.5 ? 0 : 1));
      const keep = 2 + Math.round(p * 2);
      while (blocked.length > keep) blocked.splice(Math.floor(rnd() * blocked.length), 1);
      for (const l of blocked) add(rnd() < 0.7 ? 'tree' : 'rock', d + (rnd() - 0.5) * 4, lane(l) + (rnd() - 0.5) * 0.7);
      if (rnd() < 0.6) line(d - 14, open, next, 7);
      open = next; d += gap;
    } else if (pick === 'log') { add('log', d, 0); d += gap + 8; }
    else if (pick === 'arch') { add('arch', d, 0); d += gap + 8; }
    else if (pick === 'rail') {
      open = 1 + Math.floor(rnd() * 3); add('rail', d, lane(open));
      for (let i = 0; i < 4; i++) add('cheese', d + 3 + i * 4, lane(open), RAIL_H);
      d += 58;
    } else if (pick === 'ramp') { open = 1 + Math.floor(rnd() * 3); ramp(d, open); d += 58; }
    else {
      const dir = rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i < 3; i++) add('sheep', d + i * 7, -dir * (6 - i * 2.4), 0, dir * (0.9 + rnd() * 0.7));
      d += gap + 14;
    }
  }
  line(LENGTH - 50, 2, 2, 12);
  return items.sort((a, b) => a.d - b.d);
}
