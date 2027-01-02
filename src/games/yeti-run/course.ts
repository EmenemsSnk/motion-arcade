/** Deterministic layout of the slope. Distances in metres down the run. */

export type Kind = 'tree' | 'rock' | 'sheep' | 'log' | 'arch' | 'ramp' | 'cheese' | 'rail' | 'crack';
export interface Item {
  kind: Kind; d: number; x: number;
  /** Height above the snow (cheese in ramp arcs). */
  h: number;
  /** Sideways speed (sheep), or how much bigger than usual (ramp, 0 = usual). */
  v: number;
  seed: number;
  hit?: boolean; passed?: boolean;
}

export const HALF_WIDTH = 11;
const LANE = 4.1;
/** Length of a slide rail and its height above the snow. */
export const RAIL = 17, RAIL_H = 0.95;
/** How far a crevasse gapes. */
export const CRACK = 2.4;
/** Kickers come in sizes: length, height and half the width grow together. */
export const KICKER = 5, KICKER_W = 1.9, kickerSize = (o: { v: number }) => 1 + o.v * 0.7;
/** Height of a kicker's surface s metres before its lip, for one k times the usual size. */
export const kicker = (s: number, k = 1) => { const q = KICKER - s / k; return q <= 0 || q > KICKER ? 0 : (q < 3 ? (q / 3) * 0.55 : 0.55 + ((q - 3) / 2) * 0.8) * k; };
/** Speed upwards off a kicker. How well the jump was timed (0 = no jump, 1 = at the edge) makes it more than twice as high. */
export const kick = (v: number, free: boolean, timed = 1) => (9.6 + (free ? 1.6 : 0) + v * 3.2) * (0.84 + 0.4 * timed);

export function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Nets stand along the piste, this far from its middle. */
export const NET = HALF_WIDTH + 2.4;
/** Is there a net on that side? Not over a drop, not in a cave and not by the huts. */
export const netted = (r: Route, d: number, side: number) => d > 10 && d < r.length - 8 && [-5, 0, 5].every((a) => r.cliff(d + a, side) < 0.02) && !r.shape.caves?.some((c) => d > c.from - 7 && d < c.to + 7);

interface Cliff { from: number; to: number; side: -1 | 1 }
/** A stretch without obstacles where the Yeti catches up and lashes out. */
interface ChaseZone { from: number; to: number; attacks: number }
interface Shape {
  id: 'forest' | 'meadow' | 'park' | 'glacier'; length: number;
  /** Metres down per metre along, and how wide the bends swing. */
  pitch: number; bend: number;
  /** Stretches where one side of the piste (-1 left, 1 right) drops into the valley. */
  cliffs: Cliff[];
  /** Where the chase scenes are, and seconds from the first sign of an attack to the attack. At least 1: the camera is late. */
  chases: ChaseZone[]; warn: number;
  /** Metres a blow of the paw costs. */
  swipe: number;
  /** Seconds between two snowballs on open snow. */
  rest: number;
  /** Speed at the top and what is added by the bottom, how much faster the Yeti is, his distance at the start. */
  speed: number; gain: number; yeti: number; gap: number;
  /** Seconds a jump or a duck may come after the obstacle: the camera is late. */
  mercy: number;
  /** Metres between obstacles at the top, and how much closer they get. */
  space: number; tighten: number;
  /** No Yeti and nothing to hit: kickers, rails and tricks. */
  free?: boolean;
  /** Chances of each obstacle, adding up to 1. */
  mix: [pick: string, chance: number][];
  /** What it looks like: a snowy forest, or ice and the northern lights. */
  ice?: boolean;
  /** Stretches under the ice. */
  caves?: { from: number; to: number }[];
  /** Trees beside the piste per 40 m. */
  trees: number;
}

/** One way down: its shape and how hard it is. */
export class Route {
  readonly id; readonly length;
  constructor(readonly shape: Shape) { this.id = shape.id; this.length = shape.length; }
  /** Sideways position of the piste centre. */
  centre(d: number) { return this.shape.bend * smooth(30, 200, d) * (13 * Math.sin(d / 95) + 6 * Math.sin(d / 43 + 1)); }
  curvature(d: number) { return (this.centre(d + 4) - 2 * this.centre(d) + this.centre(d - 4)) / 16; }
  /** 0 = forest beside the piste, 1 = nothing but air. */
  cliff(d: number, side: number) {
    return this.shape.cliffs.reduce((m, c) => (c.side === Math.sign(side) ? Math.max(m, smooth(c.from, c.from + 14, d) * (1 - smooth(c.to - 14, c.to, d))) : m), 0);
  }
  /** Metres from d to the next place where one side drops away. */
  cliffIn(d: number) { return this.shape.cliffs.reduce((m, c) => (c.to > d ? Math.min(m, Math.max(0, c.from - d)) : m), 1e9); }
  /** Snow height at world (x, d). Banks rise outside the piste. */
  ground(x: number, d: number): number {
    const side = x - this.centre(d), off = Math.max(0, Math.abs(side) - HALF_WIDTH - 0.5);
    const c = off > 0 ? this.cliff(d, side) : 0;
    const bank = off > 0 ? Math.min(9, 0.16 * off ** 1.25) + Math.sin(x * 0.45 + d * 0.21) * Math.min(0.7, off * 0.12) : 0;
    return -this.shape.pitch * d + 1.5 * Math.sin(d / 37) + 0.5 * Math.sin(d / 16) + bank * (1 - c) - c * Math.min(48, 2.6 * off ** 1.15);
  }
}

export const ROUTES = {
  forest: new Route({
    id: 'forest', length: 1900, pitch: 0.24, bend: 1, speed: 18.5, gain: 3.5, yeti: 0.9, gap: 30, mercy: 0.2, space: 32, tighten: 14, trees: 52,
    cliffs: [{ from: 540, to: 650, side: -1 }, { from: 830, to: 930, side: 1 }, { from: 1120, to: 1240, side: -1 }, { from: 1470, to: 1590, side: 1 }],
    chases: [{ from: 664, to: 818, attacks: 2 }, { from: 1252, to: 1410, attacks: 2 }, { from: 1604, to: 1780, attacks: 3 }], warn: 1.25, swipe: 4, rest: 11,
    mix: [['trees', 0.42], ['log', 0.13], ['arch', 0.13], ['ramp', 0.1], ['rail', 0.12], ['sheep', 0.1]],
  }),
  /** The nursery slope: slower, open, no cliffs, no sheep, one thing at a time. */
  meadow: new Route({
    id: 'meadow', length: 1300, pitch: 0.18, bend: 0.6, speed: 14.5, gain: 1.5, yeti: 0.4, gap: 36, mercy: 0.3, space: 50, tighten: 6, trees: 20,
    cliffs: [], chases: [{ from: 480, to: 612, attacks: 2 }, { from: 780, to: 912, attacks: 2 }, { from: 1080, to: 1215, attacks: 2 }], warn: 1.75, swipe: 2, rest: 20,
    mix: [['trees', 0.34], ['log', 0.2], ['arch', 0.14], ['ramp', 0.18], ['rail', 0.14]],
  }),
  /** Up on the glacier after sunset: ice towers, crevasses, caves and bigger kickers. */
  glacier: new Route({
    id: 'glacier', ice: true, length: 2050, pitch: 0.25, bend: 1.15, speed: 18.5, gain: 4, yeti: 0.9, gap: 30, mercy: 0.2, space: 34, tighten: 13, trees: 15,
    cliffs: [{ from: 610, to: 715, side: 1 }, { from: 1356, to: 1446, side: -1 }, { from: 1690, to: 1800, side: 1 }], caves: [{ from: 452, to: 592 }, { from: 1010, to: 1180 }],
    chases: [{ from: 740, to: 894, attacks: 2 }, { from: 1196, to: 1346, attacks: 2 }, { from: 1510, to: 1676, attacks: 3 }], warn: 1.25, swipe: 4, rest: 11,
    mix: [['trees', 0.42], ['crack', 0.2], ['arch', 0.12], ['ramp', 0.16], ['rail', 0.1]],
  }),
  /** Free ride: a snow park. */
  park: new Route({
    id: 'park', free: true, length: 2000, pitch: 0.21, bend: 1.25, speed: 16.5, gain: 2, yeti: 0, gap: 99, mercy: 0.3, space: 0, tighten: 0, trees: 34,
    cliffs: [], chases: [], warn: 9, swipe: 0, rest: 99, mix: [],
  }),
};

export function buildCourse(seed: number, route = ROUTES.forest): Item[] {
  const { length: LENGTH, shape } = route, easy = route.id === 'meadow';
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

  const bigRamp = (d: number, l: number) => {
    const size = 0.6, up = kick(size, false, 0), v = shape.speed + 2; add('ramp', d, lane(l), 0, size);
    for (let i = 0; i < 8; i++) { const t = ((i + 1) / 9) * (up / 6.5); add('cheese', d + t * v, lane(l), Math.max(0, up * t - 6.5 * t * t - 0.3)); }
  };

  if (shape.free) {
    // Always a choice: a kicker on one side, a rail on the other, now and then a big one in the middle or two kickers in a row.
    /** A kicker and cheese along a fair flight. Returns how far the best jump carries. */
    const arc = (d: number, l: number, size = 0) => {
      const up = kick(size, true, 0.5), time = up / 6.5, v = shape.speed + (shape.gain * d) / LENGTH; add('ramp', d, lane(l), 0, size);
      for (let i = 0, n = 7 + Math.round(size * 4); i < n; i++) { const t = ((i + 1) / (n + 1)) * time; add('cheese', d + t * v, lane(l), Math.max(0, up * t - 6.5 * t * t - 0.3)); }
      return (kick(size, true) / 6.5) * v;
    };
    const slide = (d: number, l: number) => { add('rail', d, lane(l)); for (let i = 0; i < 4; i++) add('cheese', d + 3 + i * 4, lane(l), RAIL_H); };
    line(30, 2, 1, 6);
    for (let d = 90, n = 0; d < LENGTH - 130; n++) {
      const left = rnd() < 0.5 ? 1 : 3, kind = n % 6;
      if (kind === 0) { arc(d, left); slide(d + 6, 4 - left); d += 74; }
      else if (kind === 1) { slide(d, 2); slide(d + 34, left); d += 88; }
      else if (kind === 2) d += arc(d, 2, 0.7) + 34;
      else if (kind === 4) { const far = arc(d, left, 0.7); slide(d + 10, 4 - left); d += far + 36; }
      else if (kind === 5) d += arc(d, 2, 1.5) + 40; // the monster
      else { arc(d, left); arc(d + 62, 4 - left); d += 124; }
      line(d - 22, 2, Math.floor(rnd() * 5), 5);
    }
    line(LENGTH - 50, 2, 2, 12);
    return items.sort((a, b) => a.d - b.d);
  }

  // Lesson: one move at a time.
  line(55, 2, 0); line(95, 0, 4, 9);
  add(shape.ice ? 'crack' : 'log', 190, 0); add('arch', 265, 0);
  ramp(335, 2);

  let open = 2;
  let d = 420;
  let last = '';
  const zones = [...shape.chases];
  while (d < LENGTH - 70) {
    // Nothing but cheese where the Yeti attacks: dodging him must never mean hitting something else.
    if (zones[0] && d > zones[0].from - 24) {
      const z = zones.shift()!;
      line(z.from + 6, open, 2, 8); line(z.to - 34, 2, 2, 5);
      d = z.to + 12; open = 2; last = ''; continue;
    }
    const p = d / LENGTH;
    const gap = shape.space - shape.tighten * p;
    const r = rnd();
    let pick = 'trees', sum = 0;
    for (const [k, chance] of shape.mix) if (r < (sum += chance)) { pick = k; break; }
    // These take up a long stretch and must not reach into a chase.
    if (['ramp', 'rail', 'sheep'].includes(pick) && zones[0] && d + (pick !== 'ramp' ? 62 : shape.ice ? 90 : 72) > zones[0].from) pick = 'trees';
    // No room to fly under the ice.
    if (pick === 'ramp' && shape.caves?.some((c) => d > c.from - 74 && d < c.to)) pick = 'rail';
    // An arch needs firm ground on both sides.
    if ((pick === last && pick !== 'trees') || (pick === 'arch' && Math.max(route.cliff(d, 1), route.cliff(d, -1)) > 0)) pick = 'trees';
    last = pick;
    if (pick === 'trees') {
      const next = Math.min(4, Math.max(0, open + (rnd() < 0.5 ? -1 : 1) * (rnd() < 0.3 && d > 900 ? 2 : 1)));
      const blocked = [0, 1, 2, 3, 4].filter((l) => Math.abs(l - next) > (rnd() < 0.5 ? 0 : 1));
      const keep = easy ? 1 + Math.round(p) : 2 + Math.round(p * 2);
      while (blocked.length > keep) blocked.splice(Math.floor(rnd() * blocked.length), 1);
      for (const l of blocked) add(rnd() < 0.7 ? 'tree' : 'rock', d + (rnd() - 0.5) * 4, lane(l) + (rnd() - 0.5) * 0.7);
      if (rnd() < 0.6) line(d - 14, open, next, 7);
      open = next; d += gap;
    } else if (pick === 'log' || pick === 'crack') { add(pick, d, 0); d += gap + 8; }
    else if (pick === 'arch') { add('arch', d, 0); d += gap + 8; }
    else if (pick === 'rail') {
      open = 1 + Math.floor(rnd() * 3); add('rail', d, lane(open));
      for (let i = 0; i < 4; i++) add('cheese', d + 3 + i * 4, lane(open), RAIL_H);
      d += 58;
    } else if (pick === 'ramp') { open = 1 + Math.floor(rnd() * 3); if (shape.ice) { bigRamp(d, open); d += 86; } else { ramp(d, open); d += 68; } }
    else {
      const dir = rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i < 3; i++) add('sheep', d + i * 7, -dir * (6 - i * 2.4), 0, dir * (0.9 + rnd() * 0.7));
      d += gap + 14;
    }
  }
  line(LENGTH - 50, 2, 2, 12);
  return items.sort((a, b) => a.d - b.d);
}
