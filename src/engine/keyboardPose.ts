import type { Landmark } from './motion';
import type { PoseListener, PoseSource } from './pose';

/** Body controls for the synthetic skeleton, all 0..1 except lean (-1..1). */
export interface Puppet { lean: number; crouch: number; hop: number; up: number; wide: number; one: number; /** 0 = front, 1 = sideways, 2 = back */ turn?: number; /** One foot forward. */ lunge?: number }

/** Builds the landmarks a camera would report, so keyboard and tests use the real motion pipeline. */
export function puppetLandmarks(b: Puppet): Landmark[] {
  const aspect = 4 / 3, s = 0.15;
  const a = b.lean * 0.36, torso = 0.24, yaw = (b.turn ?? 0) * Math.PI / 2, face = Math.cos(yaw), deep = Math.sin(yaw);
  const hip = { x: 0.5 * aspect + b.lean * 0.02, y: 0.62 + b.crouch * 0.13 - b.hop * 0.09 };
  const sh = { x: hip.x + Math.sin(a) * torso, y: hip.y - Math.cos(a) * torso };
  const out: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  const put = (i: number, x: number, y: number) => { out[i] = { x: 1 - x / aspect, y, visibility: 1 }; };
  put(0, sh.x + Math.sin(a) * 0.1, sh.y - 0.1);
  for (const side of [-1, 1]) {
    const o = side < 0 ? 0 : 1;
    const sx = sh.x + side * s / 2 * Math.cos(a) * face, sy = sh.y + side * s / 2 * Math.sin(a) * face;
    const up = Math.max(b.up, side > 0 ? b.one : 0);
    // Hanging arm is 0 rad, sideways is 90°, overhead is 172°.
    const ang = 0.15 + Math.max(b.wide * 1.42, up * 2.85);
    const ex = sx + side * Math.sin(ang) * 0.12, ey = sy + Math.cos(ang) * 0.12;
    put(11 + o, sx, sy); out[11 + o].z = side * deep * 0.15; put(13 + o, ex, ey);
    put(15 + o, ex + side * Math.sin(ang) * 0.12, ey + Math.cos(ang) * 0.12);
    put(23 + o, hip.x + side * 0.05 * face, hip.y);
    put(25 + o, hip.x + side * 0.06, (hip.y + 0.95) / 2); put(27 + o, hip.x + side * 0.06, 0.95 - b.hop * 0.09 + (o ? 0 : 0.08 * (b.lunge ?? 0)));
  }
  return out;
}

/** What keys do to the skeleton, 30 times a second. */
export class KeyBody {
  readonly keys = new Set<string>();
  readonly b: Puppet = { lean: 0, crouch: 0, hop: 0, up: 0, wide: 0, one: 0, turn: 0, lunge: 0 };
  private hopT = 9; private flapT = 0; private stood = false;
  down(code: string, repeat = false) { if (code === 'Space' && !repeat) this.jump(); this.keys.add(code); }
  up(code: string) { this.keys.delete(code); }
  jump() { this.hopT = 0; this.stood = true; }
  step(dt = 1 / 30): Puppet {
    const { b, keys } = this, on = (...k: string[]) => (k.some((c) => keys.has(c)) ? 1 : 0), low = on('ArrowDown', 'KeyS');
    const ease = (k: keyof Puppet, v: number) => { b[k] = (b[k] ?? 0) + (v - (b[k] ?? 0)) * 0.45; };
    ease('lean', on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'));
    // Nobody jumps and squats at once: a jump straightens the body up, until the key for crouching is pressed again.
    if (!low) this.stood = false; if (this.stood) b.crouch *= 0.3; else ease('crouch', low);
    ease('up', on('ArrowUp', 'KeyW'));
    // G flaps, F puts a foot forward.
    this.flapT += dt; ease('wide', on('KeyG') ? 0.65 + 0.5 * Math.sin(this.flapT * 16) : on('KeyE')); ease('lunge', on('KeyF')); ease('one', on('KeyQ')); ease('turn', on('KeyT') * 2 || on('KeyR'));
    this.hopT += dt; b.hop = this.hopT < 0.45 ? Math.sin((this.hopT / 0.45) * Math.PI) : 0;
    return b;
  }
}

export function startKeyboardPose(listener: PoseListener): PoseSource {
  const body = new KeyBody();
  const down = (e: KeyboardEvent) => {
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    body.down(e.code, e.repeat);
  };
  const up = (e: KeyboardEvent) => body.up(e.code);
  addEventListener('keydown', down); addEventListener('keyup', up);
  const dt = 1 / 30;
  const timer = setInterval(() => {
    const b = body.step(dt);
    // N: nobody in frame.
    listener(body.keys.has('KeyN') ? null : puppetLandmarks(b), 4 / 3, performance.now() / 1000);
  }, dt * 1000);
  return {
    backend: 'keyboard',
    stop() { clearInterval(timer); removeEventListener('keydown', down); removeEventListener('keyup', up); },
  };
}
