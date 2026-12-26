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
function reaction(fps: number, move: (t: number) => Partial<Puppet>, done: (m: MotionTracker, s: Sim) => boolean) {
  let sum = 0; const N = 6;
  for (let k = 0; k < N; k++) {
    const m = new MotionTracker(), s = new Sim(3); s.items = []; let cam = 0, t = -4 + (k / N) / fps, hit = 9;
    for (let i = 0; i < 60 * 6; i++) {
      const now = -4 + i / 60;
      while (t <= now) { const lm = puppetLandmarks({ ...rest, ...move(t) }); lm.forEach((p, j) => { p.x += Math.sin(cam * 7.1 + j) * 0.0015; p.y += Math.cos(cam * 5.3 + j) * 0.0015; }); m.update(lm, 4 / 3, t + 10); t += 1 / fps; cam++; }
      if (now > -1.2) s.step(1 / 60, m.motion);
      if (now > -0.6 && done(m, s)) { hit = now; break; }
    }
    sum += hit;
  }
  return sum / N;
}
const lean = (t: number) => ({ lean: smooth(t / 0.3) });

describe('reaction time, without the camera itself', () => {
  for (const fps of [30, 15]) it(`${fps} pictures a second`, () => {
    const r = {
      jump: reaction(fps, (t) => ({ hop: hop(t) / 0.6 }), (_, s) => s.air),
      half: reaction(fps, lean, (m) => m.motion.lean > 0.5),
      moved: reaction(fps, lean, (_, s) => s.x > 0.6),
      duck: reaction(fps, (t) => ({ crouch: smooth(t / 0.3) }), (m) => m.motion.crouch > 0.3),
    };
    // A small real hop, a lean and a squat that take 0.3 s. Before the rework: 108, 208, 333 and 203 ms at 30.
    const late = fps === 30 ? 0 : 0.035;
    expect(r.jump).toBeLessThan(0.045 + late); expect(r.half).toBeLessThan(0.14 + late); expect(r.moved).toBeLessThan(0.225 + late); expect(r.duck).toBeLessThan(0.145 + late);
    console.log(fps, Object.entries(r).map(([k, v]) => `${k} ${(v * 1000).toFixed(0)} ms`).join(', '));
  });
});
