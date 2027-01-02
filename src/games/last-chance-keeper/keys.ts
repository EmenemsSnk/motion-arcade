import type { Controls, KeeperSim } from './sim';
import { GOAL } from './sim';

/** Metres a second. Fast enough for a corner after seeing the ball, too slow to wait for it. */
const SPEED = 6.5, HOME = { x: 0, y: 1.1 };

/** At a keyboard arms can only be up or down, so the arrows lead both gloves over the goal instead. Makes the controls a body would have made. */
export class KeyGloves {
  x = HOME.x; y = HOME.y; private vx = 0; private vy = 0;

  step(dt: number, held: ReadonlySet<string>, sim: Pick<KeeperSim, 'phase' | 't'>): Controls {
    const on = (...k: string[]) => +k.some((c) => held.has(c)), live = sim.phase === 'aim' || sim.phase === 'flight' || sim.phase === 'after';
    let ax = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), ay = on('ArrowUp', 'KeyW', 'Space') - on('ArrowDown', 'KeyS');
    if (ax && ay) { ax *= 0.8; ay *= 0.8; }
    const k = 1 - Math.exp(-18 * dt); this.vx += (ax * SPEED - this.vx) * k; this.vy += (ay * SPEED * 0.75 - this.vy) * k;
    this.x = Math.min(GOAL.half, Math.max(-GOAL.half, this.x + this.vx * dt)); this.y = Math.min(GOAL.height, Math.max(0.25, this.y + this.vy * dt));
    // Between the shots back to the middle.
    if (!live || (sim.phase === 'aim' && sim.t < 0.4)) { const h = 1 - Math.exp(-6 * dt); this.x += (HOME.x - this.x) * h; this.y += (HOME.y - this.y) * h; }
    const chest = this.x * 0.25, hand = (d: number) => ({ x: (this.x + d - chest * 0.95) / 1.05, y: (this.y - 1.3) / 0.7 });
    return { handL: hand(-0.24), handR: hand(0.24), chest: { x: chest, y: 0 } };
  }
}
