import { describe, expect, it } from 'vitest';
import { MotionTracker } from '../src/engine/motion';
import { Puppet, puppetLandmarks } from '../src/engine/keyboardPose';
import { Sim } from '../src/games/yeti-run/sim';

const rest: Puppet = { lean: 0, crouch: 0, hop: 0, up: 0, wide: 0, one: 0 };
const smooth = (u: number) => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t); };

/** Height of the body in shoulder widths for a small real hop: dip, push off, flight. Feet leave the ground at t = 0. */
export function hop(t: number, v = 5) {
  const g = 30, dip = 0.4, push = (2 * dip) / v;
  if (t < -push) return -dip * smooth((t + push + 0.25) / 0.25);
  if (t < 0) return -dip + (v * (t + push) ** 2) / (2 * push);
  return Math.max(0, v * t - (g * t * t) / 2);
}

/** Plays a move through tracker and game at a camera rate. Returns seconds from the move to the reaction, the average over camera phases. */
function reaction(fps: number, move: (t: number) => Partial<Puppet>, done: (m: MotionTracker, s: Sim) => boolean, log = false) {
  let sum = 0; const N = 6;
  for (let k = 0; k < N; k++) {
    const m = new MotionTracker(), s = new Sim(3); s.items = [{ kind: 'log', d: 1e9, x: 0, h: 0, v: 0, seed: 0 }]; let cam = 0, t = -4 + (k / N) / fps, hit = 9;
    for (let i = 0; i < 60 * 6; i++) {
      const now = -4 + i / 60;
      while (t <= now) { const lm = puppetLandmarks({ ...rest, ...move(t) }); lm.forEach((p, j) => { p.x += Math.sin(cam * 7.1 + j) * 0.0015; p.y += Math.cos(cam * 5.3 + j) * 0.0015; }); m.update(lm, 4 / 3, t + 10); t += 1 / fps; cam++; }
      if (now > -1.2) { s.items[0].d = log ? s.d + 9 : 1e9; s.items[0].passed = false; }
      if (now > -1.2) s.step(1 / 60, m.motion);
      if (now > -0.6 && done(m, s)) { hit = now; break; }
    }
    sum += hit;
  }
  return sum / N;
}
const air = (_: MotionTracker, s: Sim) => s.air;
const lean = (t: number) => ({ lean: smooth(t / 0.3) });

describe('reaction time, without the camera itself', () => {
  for (const fps of [30, 15]) it(`${fps} pictures a second`, () => {
    const r = {
      jump: reaction(fps, (t) => ({ hop: hop(t) / 0.6 }), air),
      small: reaction(fps, (t) => ({ hop: hop(t, 3.7) / 0.6 }), air),
      bent: reaction(fps, (t) => ({ hop: (hop(t) - 0.3 * smooth((t + 3) / 0.4)) / 0.6 }), air),
      log: reaction(fps, (t) => ({ hop: hop(t) / 0.6 }), air, true),
      smallLog: reaction(fps, (t) => ({ hop: hop(t, 3.7) / 0.6 }), air, true),
      half: reaction(fps, lean, (m) => m.motion.lean > 0.5),
      moved: reaction(fps, lean, (_, s) => s.x > 0.6),
      duck: reaction(fps, (t) => ({ crouch: smooth(t / 0.3) }), (m) => m.motion.crouch > 0.3),
    };
    // A hop of 16 cm, one of 9 cm, one from bent knees, both again with a log ahead; a lean and a squat that take 0.3 s.
    // The 9 cm hop used to be missed altogether.
    expect(r.small).toBeLessThan(0.07); expect(r.bent).toBeLessThan(0.06); expect(r.log).toBeLessThan(0); expect(r.smallLog).toBeLessThan(0);
    const late = fps === 30 ? 0 : 0.035;
    expect(r.jump).toBeLessThan(0.045 + late); expect(r.half).toBeLessThan(0.14 + late); expect(r.moved).toBeLessThan(0.225 + late); expect(r.duck).toBeLessThan(0.145 + late);
    console.log(fps, Object.entries(r).map(([k, v]) => `${k} ${(v * 1000).toFixed(0)} ms`).join(', '));
  });
});
