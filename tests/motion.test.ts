import { describe, expect, it } from 'vitest';
import { MotionTracker } from '../src/engine/motion';
import { Puppet, puppetLandmarks } from '../src/engine/keyboardPose';

const rest: Puppet = { lean: 0, crouch: 0, hop: 0, up: 0, wide: 0, one: 0 };
function rig() {
  const m = new MotionTracker();
  let t = 0;
  const run = (sec: number, f: (u: number) => Partial<Puppet>, noise = 0.002) => {
    const n = Math.round(sec * 30);
    for (let i = 0; i < n; i++) {
      t += 1 / 30;
      const lm = puppetLandmarks({ ...rest, ...f((i + 1) / n) });
      lm.forEach((p, k) => { p.x += Math.sin(t * 97 + k) * noise; p.y += Math.cos(t * 83 + k) * noise; });
      m.update(lm, 4 / 3, t);
    }
    return m.motion;
  };
  run(3, () => ({}));
  return { m, run };
}

describe('motion', () => {
  it('calibrates when the player stands still', () => expect(rig().m.calibrated).toBe(true));
  it('ignores noise at rest', () => {
    const r = rig().run(5, () => ({}));
    expect(Math.abs(r.lean)).toBeLessThan(0.05);
    expect([r.crouch, r.jumps]).toEqual([0, 0]);
  });
  it('counts a turn sideways once, and a turn to the back once', () => {
    const { m, run } = rig();
    run(0.25, (u) => ({ turn: u })); run(0.4, () => ({ turn: 1 })); expect(m.motion.turns).toBe(1); expect(m.motion.turn).toBeGreaterThan(0.7);
    run(0.25, (u) => ({ turn: 1 - u })); run(0.6, () => ({})); expect(m.motion.turns).toBe(1); expect(m.motion.turn).toBeLessThan(0.3);
    run(0.35, (u) => ({ turn: u * 2 })); run(0.4, () => ({ turn: 2 })); expect(m.motion.turns).toBe(2); expect(m.motion.turn).toBeGreaterThan(1.5);
    run(0.35, (u) => ({ turn: 2 - u * 2 })); run(0.6, () => ({})); expect(m.motion.turns).toBe(2);
    expect(Math.abs(m.motion.lean)).toBeLessThan(0.1);
  });
  it('does not take other moves for a turn', () => {
    const { m, run } = rig();
    run(0.5, (u) => ({ lean: u })); run(0.5, (u) => ({ lean: 1 - 2 * u })); run(0.4, () => ({ crouch: 1 })); run(0.5, () => ({ wide: 1 })); run(0.5, () => ({ up: 1 }));
    expect(m.motion.turns).toBe(0);
  });
  it('leans both ways, mirrored', () => {
    const { run } = rig();
    expect(run(0.4, () => ({ lean: 1 })).lean).toBeGreaterThan(0.7);
    expect(run(0.5, () => ({ lean: -1 })).lean).toBeLessThan(-0.7);
  });
  it('sees a squat, and standing up is not a jump', () => {
    const { run } = rig();
    expect(run(0.6, () => ({ crouch: 1 })).crouch).toBeGreaterThan(0.7);
    const r = run(0.8, (u) => ({ crouch: Math.max(0, 1 - u * 3) }));
    expect(r.crouch).toBe(0); expect(r.jumps).toBe(0);
  });
  it('counts one jump per hop', () => {
    const { run } = rig();
    for (let i = 1; i <= 3; i++) {
      run(0.45, (u) => ({ hop: Math.sin(u * Math.PI) }));
      expect(run(0.6, () => ({})).jumps).toBe(i);
    }
  });
  it('quick squats, a shrug and bouncing on the spot are not jumps', () => {
    const { run } = rig();
    for (let i = 0; i < 4; i++) { run(0.25, (u) => ({ crouch: u })); run(0.25, (u) => ({ crouch: 1 - u })); run(0.3, () => ({})); }
    for (let i = 0; i < 6; i++) run(0.4, (u) => ({ hop: Math.sin(u * Math.PI) * 0.18 }));
    for (let i = 0; i < 4; i++) { run(0.2, (u) => ({ lean: u, up: u })); run(0.2, (u) => ({ lean: 1 - u * 2 })); run(0.2, (u) => ({ lean: u - 1 })); }
    expect(run(0.5, () => ({})).jumps).toBe(0);
  });
  it('separates arm poses', () => {
    const { run } = rig();
    expect(run(0.5, () => ({ up: 1 })).armsUp).toBe(true);
    const w = run(0.5, () => ({ wide: 1 }));
    expect([w.armsUp, w.armsWide]).toEqual([false, true]);
    const o = run(0.5, () => ({ one: 1 }));
    expect([o.armsUp, o.oneArmUp]).toEqual([false, true]);
    expect(o.cursor).not.toBeNull();
    expect(run(0.5, () => ({})).cursor).toBeNull();
  });
  it('counts wing beats, but not raising the arms once', () => {
    const { m, run } = rig();
    run(0.5, (u) => ({ wide: u })); run(1, () => ({ wide: 1 }));
    expect(m.motion.flaps).toBe(0);
    run(2, (u) => ({ wide: 0.65 + 0.5 * Math.cos(u * Math.PI * 8) }));
    expect(m.motion.flaps).toBeGreaterThanOrEqual(3); expect(m.motion.flaps).toBeLessThanOrEqual(5);
  });
  it('sees a foot put forward, not a squat', () => {
    const { m, run } = rig();
    run(0.6, () => ({ crouch: 1 })); expect(m.motion.lunge).toBeLessThan(0.2);
    run(0.5, () => ({ crouch: 0.4, lunge: 1 })); expect(m.motion.lunge).toBeGreaterThan(0.7);
  });
  it('knows where the hands are', () => {
    const { m, run } = rig();
    run(0.6, () => ({ wide: 1 })); expect(m.motion.handR.x).toBeGreaterThan(1.7); expect(m.motion.handL.x).toBeLessThan(-1.7);
    run(0.6, () => ({ up: 1 })); expect(m.motion.handR.y).toBeGreaterThan(1.2);
    run(0.6, () => ({ lean: 1, wide: 1 })); expect(m.motion.handR.x).toBeGreaterThan(2.1); expect(m.motion.chest.x).toBeGreaterThan(0.4);
  });
  it('reports when the player leaves', () => {
    const { m } = rig();
    m.update(null, 1, 100);
    expect(m.motion.present).toBe(false);
  });
});
