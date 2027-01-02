/** A ride remembered as the player's moves. Played back through the same rules it gives the same ride, so nothing has to be filmed while the player is riding. */
import type { Motion } from '../../engine/motion';
import type { ROUTES } from './course';
import { Controls, Sim, SimEvent } from './sim';
import type { Level } from '../level';

const FIELDS = 19, CAPACITY = 60 * 240;
const num = (b: boolean) => (b ? 1 : 0);

/** Moves the rules on by one picture, the same way in play and in playback. */
export function advance(sim: Sim, dt: number, c: Controls) {
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) sim.step(dt / steps, c);
}

export class Tape {
  private data = new Float64Array(FIELDS * 60 * 30);
  length = 0;
  /** Seconds of riding so far. */
  time = 0;
  /** Pictures of the player, only if they agreed to be in the clip. */
  faces: { t: number; blob: Blob }[] = [];
  constructor(readonly seed: number, readonly route: typeof ROUTES.forest, readonly start: { d: number; cheese: number; gap?: number } | null = null, readonly level: Level = 'normal') {}

  add(dt: number, m: Controls & Pick<Motion, 'left' | 'right'>) {
    if (this.length >= CAPACITY) return;
    if ((this.length + 1) * FIELDS > this.data.length) { const more = new Float64Array(this.data.length * 2); more.set(this.data); this.data = more; }
    const { left: l, right: r } = m;
    this.data.set([dt, m.lean, m.crouch, m.jumps, m.hops, m.turn, m.turns, m.turnDir, num(m.armsUp), num(m.armsWide), num(m.oneArmUp), l.upper.x, l.upper.y, l.lower.x, l.lower.y, r.upper.x, r.upper.y, r.lower.x, r.lower.y], this.length++ * FIELDS);
    this.time += dt;
  }
  at(i: number) {
    const d = this.data, o = i * FIELDS, v = (k: number) => d[o + k];
    return {
      dt: v(0), lean: v(1), crouch: v(2), jumps: v(3), hops: v(4), turn: v(5), turns: v(6), turnDir: v(7), armsUp: v(8) > 0, armsWide: v(9) > 0, oneArmUp: v(10) > 0,
      left: { upper: { x: v(11), y: v(12) }, lower: { x: v(13), y: v(14) } }, right: { upper: { x: v(15), y: v(16) }, lower: { x: v(17), y: v(18) } },
    };
  }
  sim() { const s = new Sim(this.seed, this.route, this.level); if (this.start) s.skipTo(this.start.d, this.start.cheese, this.start.gap); return s; }

  /** Everything that happened, with the time it happened at. */
  log() {
    const sim = this.sim(), log: Logged[] = []; let t = 0;
    for (let i = 0; i < this.length && !sim.over; i++) { const f = this.at(i); advance(sim, f.dt, f); t += f.dt; for (const e of sim.events.splice(0)) log.push({ t, e }); }
    return { log, sim, end: t };
  }
}

export interface Logged { t: number; e: SimEvent }
export type Kind = 'chase' | 'trick' | 'fall' | 'finale' | 'ride';
/** Seconds on the tape. Times after the end of the ride belong to the last scene. */
export interface Segment { from: number; to: number; kind: Kind }

export const SHORTEST = 10, LONGEST = 20;
const length = (l: Segment[]) => l.reduce((s, k) => s + k.to - k.from, 0);

/** The best moments in the order they happened: the chase, the best trick, a fall and the last scene. 10 to 20 seconds. */
export function highlights(log: Logged[], end: number, over: 'finish' | 'caught', free = false): Segment[] {
  const list: Segment[] = [];
  /** Adds a stretch unless it runs into one that is already in. */
  const add = (kind: Kind, from: number, to: number) => {
    from = Math.max(0, from); to = Math.min(to, end);
    if (to - from < 1 || list.some((s) => from < s.to + 0.3 && to > s.from - 0.3)) return false;
    list.push({ kind, from, to }); return true;
  };
  // The last scene is always the same length, so it comes first. The pause in the middle is cut out.
  const finale: Segment[] = free ? [{ kind: 'finale', from: end + 0.3, to: end + 3.1 }] : over === 'finish' ? [{ kind: 'finale', from: end + 0.5, to: end + 3.1 }, { kind: 'finale', from: end + 4.5, to: end + 7.4 }] : [{ kind: 'finale', from: Math.max(0, end - 0.5), to: end + 3.6 }, { kind: 'finale', from: end + 5.3, to: end + 7.9 }];
  if (over === 'caught') end = Math.max(0, end - 1);

  const chases = log.flatMap(({ t, e }, i) => {
    if (e.type !== 'chase') return [];
    const rest = log.slice(i + 1), stop = rest.findIndex((l) => l.e.type === 'chase-end'), inside = stop < 0 ? rest : rest.slice(0, stop);
    const blows = inside.filter((l) => l.e.type === 'dodge' || l.e.type === 'swiped'), dodged = blows.filter((l) => l.e.type === 'dodge').length;
    return [{ from: t - 0.2, to: (blows[0]?.t ?? t + 2) + 0.8, score: dodged ? 1 : 0 }];
  }).concat(log.flatMap(({ t, e }, i) => { // snowballs are a chase too, from further off
    if (e.type !== 'lob') return [];
    const down = log.slice(i + 1).find((l) => l.e.type === 'splash' || l.e.type === 'crash'), hit = down?.e.type === 'crash';
    return [{ from: t - 0.5, to: (down?.t ?? t + 1.4) + (hit ? 1.5 : 0.9), score: hit ? 0.5 : 0 }];
  })).sort((a, b) => b.score - a.score || a.from - b.from);
  // The chase should open the clip: it says at once what the game is. So the rest comes from after it if it can.
  if (chases[0]) add('chase', chases[0].from, chases[0].to);
  const later = (t: number) => (t > (chases[0]?.to ?? 0) ? 0 : 1);

  // The sheep is the funniest.
  const order = ['sheep', 'snowball', 'crack', 'rock', 'tree', 'drift', 'net', 'rail', 'log', 'arch'];
  const falls = log.flatMap(({ t, e }) => (e.type === 'crash' ? [{ t, rank: order.indexOf(e.by) }] : e.type === 'fall' ? [{ t, rank: 1.5 }] : [])).sort((a, b) => later(a.t) - later(b.t) || a.rank - b.rank);
  for (const f of falls) if (add('fall', f.t - 0.9, f.t + 1.4)) break;

  const tricks = log.flatMap(({ t, e }) => (e.type === 'trick' ? [{ t, points: e.points }] : [])).sort((a, b) => later(a.t) - later(b.t) || b.points - a.points);
  for (const k of tricks) if (add('trick', k.t - 1.5, k.t + 1)) break;

  // A quiet ride still makes a clip.
  const room = () => LONGEST - 1 - length(list) - length(finale);
  const more: [Kind, number, number][] = [...chases.slice(1).map((c): [Kind, number, number] => ['chase', c.from, c.to]), ...tricks.slice(1, 4).map((k): [Kind, number, number] => ['trick', k.t - 1.5, k.t + 1]),
    ...log.filter((l) => l.e.type === 'railed' || l.e.type === 'throw' || l.e.type === 'near').map((l): [Kind, number, number] => ['ride', l.t - 1.2, l.t + 1]), ['ride', end - 4, end - 0.5], ['ride', 2, 5.5]];
  more.sort((a, b) => later(a[1]) - later(b[1]));
  for (const [kind, a, b] of more) { if (length(list) + length(finale) >= 13) break; if (b - a <= room()) add(kind, a, b); }
  while (length(list) + length(finale) < SHORTEST && end > 1) { // a very short ride: show more of what there is
    const free = list.filter((s) => s.from > 0.4).sort((a, b) => a.from - b.from)[0];
    if (!free) { if (!add('ride', 0, Math.min(end, 4))) break; continue; }
    const before = Math.max(0, ...list.filter((s) => s.to <= free.from).map((s) => s.to)), from = Math.max(before, free.from - (SHORTEST - length(list) - length(finale)));
    if (free.from - from < 0.05) break;
    free.from = from;
  }
  return [...list.sort((a, b) => a.from - b.from), ...finale];
}
