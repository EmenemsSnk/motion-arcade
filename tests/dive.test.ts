import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { diving, guarding, makeKeeper } from '../src/games/last-chance-keeper/models';
import { GOAL, KeeperSim } from '../src/games/last-chance-keeper/sim';

describe('the save in slow motion', () => {
  const p = makeKeeper(), { bones, shoulder } = p.look, arm = bones[0] + bones[1] + 0.11;
  const spots = [-2.8, -2, -1.4, -0.7, -0.2, 0.4, 1, 1.7, 2.6].flatMap((x) => [0.35, 1, 1.6, 2.2].map((y) => ({ x, y })));
  const shoulderAt = (i: number) => { p.torso.updateMatrix(); return new THREE.Vector3((i ? 1 : -1) * shoulder[0], shoulder[1], 0).applyMatrix4(p.torso.matrix); };

  it('arms keep their length and the gloves still get to the ball', () => {
    for (const b of spots) for (const one of [0, Math.sign(b.x)]) for (let m = -0.85; m < 1; m += 0.05) {
      p.set(diving(p, b, m, one));
      for (const i of [0, 1]) expect(p.hands[i].position.distanceTo(shoulderAt(i))).toBeLessThan(arm);
      if (Math.abs(m) < 0.01) { const gap = Math.min(...p.hands.map((h) => Math.hypot(h.position.x - b.x, h.position.y - b.y))); expect(gap, `${b.x} ${b.y} ${one}`).toBeLessThan(0.34); }
    }
  });
  it('wide balls are dived for, lying in the air, and the keeper lands inside the picture', () => {
    for (const b of spots.filter((s) => Math.abs(s.x) > 1.5)) {
      p.set(diving(p, b, 0, 0)); expect(Math.abs(p.torso.rotation.z)).toBeGreaterThan(0.7); expect(Math.sign(-p.torso.rotation.z)).toBe(Math.sign(b.x));
      p.set(diving(p, b, 0.9, 0)); expect(p.torso.position.y).toBeLessThan(0.3); expect(p.torso.position.y).toBeGreaterThan(0.12); expect(Math.abs(p.torso.position.x)).toBeLessThan(GOAL.half);
    }
  });
  it('nothing jumps from one frame to the next', () => {
    for (const b of spots) for (const one of [0, Math.sign(b.x)]) { let last = diving(p, b, -0.85, one); for (let m = -0.85; m < 1; m += 1 / 150) { const q = diving(p, b, m, one); for (const k of ['hands', 'feet'] as const) for (const i of [0, 1]) expect(q[k][i].distanceTo(last[k][i]), `${k}${i} ${b.x} ${b.y} ${one} m=${m.toFixed(3)}`).toBeLessThan(0.16); last = q; } }
  });
  it('in play the body follows the gloves without a jump and keeps within reach of them', () => {
    for (const y of [0.3, 0.9, 1.5, 2.2]) { let last = guarding(p, { x: -3.2, y }, { x: -2.9, y }, -0.3);
      for (let x = -3; x <= 3; x += 0.02) { const q = guarding(p, { x: x - 0.15, y }, { x: x + 0.15, y }, -0.3); p.set(q); for (const i of [0, 1]) { expect(q.feet[i].distanceTo(last.feet[i]), `foot ${x.toFixed(2)} ${y}`).toBeLessThan(0.16); expect(p.hands[i].position.distanceTo(q.hands[i]), `hand ${x.toFixed(2)} ${y}`).toBeLessThan(0.45); } last = q; } }
  });
  it('the replay shows the save twice, each time through the touch, and then the match goes on', () => {
    const s = new KeeperSim(1, true), c = { handL: { x: 0, y: 0 }, handR: { x: 0, y: 0 }, chest: { x: 0, y: 0 } }, seen = [0, 0]; let t = 0;
    for (let i = 0; i < 6000 && (s.phase as string) !== 'flight'; i++) s.step(1 / 60, c);
    s.save = 'tips'; while ((s.phase as string) === 'flight') s.step(1 / 60, c);
    s.save = 'tips'; while (s.phase === 'after') s.step(1 / 60, c);
    expect(s.phase).toBe('replay'); while (s.phase === 'replay') { const a = s.moment, k = s.take; s.step(1 / 60, c); if (s.take === k && a < 0 && s.moment >= 0) seen[k]++; t += 1 / 60; }
    expect(seen).toEqual([1, 1]); expect(t).toBeLessThan(6.5);
  });
});
