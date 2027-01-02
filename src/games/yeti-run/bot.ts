/** Plays Yeti Run by itself: used by the tests, by dev/view.html and by the ?auto test entries. */
import { KICKER, KICKER_W, RAIL, kickerSize } from './course';
import type { Controls, Sim } from './sim';

export const none: Controls = { lean: 0, crouch: 0, jumps: 0, hops: 0, turn: 0, turns: 0, turnDir: 1, armsUp: false, armsWide: false, oneArmUp: false };

/** Sees 40 m ahead and reacts `lag` seconds late, like a player behind a camera. */
export function bot(s: Sim, state: { jumps: number; armed?: unknown }, opts = { throws: true }): Controls {
  const c = { ...none, jumps: state.jumps };
  let goal = 0;
  const ahead = s.items.filter((o) => !o.passed && o.d > s.d && o.d < s.d + 34);
  const hard = ahead.filter((o) => o.kind === 'tree' || o.kind === 'rock' || o.kind === 'sheep');
  if (s.lob) hard.unshift({ kind: 'rock', d: s.lob.d, x: s.lob.x, h: 0, v: 0, seed: 0 });
  const near = hard.filter((o) => o.d < (hard[0]?.d ?? 0) + 6);
  let best = 1e9;
  for (let x = -10; x <= 10; x += 0.5) {
    const clear = near.reduce((a, o) => Math.min(a, Math.abs(x - (o.x + o.v * (o.d - s.d) / s.speed))), 9);
    const treat = ahead.find((o) => o.kind === 'cheese' || o.kind === 'ramp' || o.kind === 'rail');
    const cost = (clear < 2 ? (2 - clear) * 100 : 0) + Math.abs(x - s.x) + (treat ? Math.abs(x - treat.x) * 0.8 : Math.abs(x) * 0.2);
    if (cost < best) { best = cost; goal = x; }
  }
  // Rails and the walls of kickers are ridden round, not into.
  for (const o of s.items) {
    const half = o.kind === 'rail' ? 1.5 : o.kind === 'ramp' ? KICKER_W * kickerSize(o) + 0.3 : 0, from = o.kind === 'rail' ? o.d + 0.2 : o.d - KICKER * kickerSize(o) * 0.5;
    if (!half || s.rail || s.d > (o.kind === 'rail' ? o.d + RAIL : o.d) || s.d < from - 1 || (o.kind === 'ramp' && Math.abs(s.x - o.x) < half - 0.3)) continue;
    const side = Math.sign(s.x - o.x) || 1; if ((goal - o.x) * side < half) goal = o.x + side * half;
  }
  c.lean = Math.max(-1, Math.min(1, (goal - s.x) * 0.5));
  for (const o of ahead) {
    const eta = (o.d - s.d) / s.speed;
    if ((o.kind === 'log' || o.kind === 'crack') && eta < 0.42 && state.armed !== o) { state.armed = o; c.jumps = ++state.jumps; }
    if (o.kind === 'arch' && eta < 0.5) c.crouch = 1;
  }
  const k = s.chase;
  if (k && (k.phase === 'strike' || (k.phase === 'warn' && k.t > 0.4))) { if (k.side) c.lean = -k.side; else c.crouch = 1; }
  c.armsUp = s.air && s.h > 0.5;
  c.oneArmUp = opts.throws && !s.air && s.cheese >= 5 && s.gap < 25 && !k;
  return c;
}
