/** Turns raw pose landmarks into game controls. Pure logic: no DOM, no camera. */

export interface Landmark { x: number; y: number; z?: number; visibility?: number }
export interface Vec2 { x: number; y: number }
export interface Arm { upper: Vec2; lower: Vec2 }

export interface Motion {
  /** Someone is in frame right now. */
  present: boolean;
  /** -1 = full lean to the player's left, 1 = right. */
  lean: number;
  /** 0 = standing, 1 = deep squat. */
  crouch: number;
  /** Goes up by one on every detected jump. */
  jumps: number;
  /** Counts every quick push upwards, before the feet even leave the ground. Standing up fast counts too, so use it only where a jump is expected. */
  hops: number;
  /** How far the body is turned from the screen: 0 = facing it, 1 = sideways, 2 = back to it. */
  turn: number;
  /** Goes up by one each time the player swings sideways or further. Coming back does not count. */
  turns: number;
  /** 1 or -1: which way the last turn went. */
  turnDir: number;
  /** Goes up by one on every downstroke of both arms, like a bird. */
  flaps: number;
  /** Arms out like wings: -1 = left hand low, 1 = right hand low. */
  bank: number;
  /** 0..1: one foot well in front of the other. Needs the feet in frame. */
  lunge: number;
  /** Where the hands are, in shoulder widths from where the player's chest was at rest: x right, y up. Includes leaning, stepping and jumping. */
  handL: Vec2;
  handR: Vec2;
  /** The chest in the same units: leaning, stepping aside, squatting, jumping. */
  chest: Vec2;
  armsUp: boolean;
  armsWide: boolean;
  oneArmUp: boolean;
  /** Directions of the player's real arms, x right and y up as in a mirror. */
  left: Arm;
  right: Arm;
  /** Raised hand as a pointer, 0..1 across the screen. */
  cursor: Vec2 | null;
}

export type CalibrationHint =
  | 'nobody' | 'too-close' | 'too-far' | 'headroom' | 'hips' | 'center' | 'hold' | 'done';

const NOSE = 0, SH_L = 11, SH_R = 12, EL_L = 13, EL_R = 14, WR_L = 15, WR_R = 16, HIP_L = 23, HIP_R = 24, KNEE_L = 25, KNEE_R = 26, ANK_L = 27, ANK_R = 28;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Seconds the body is thought ahead, to make up for camera and tracking. */
const LEAD = 0.05;
/** Gravity in shoulder widths per second squared. */
const FALL = 30;

/** One Euro filter: steady when you are still, quick when you move. */
export class OneEuro {
  private x?: number;
  private dx = 0;
  /** @param slope how fast the speed itself is believed: low values make every move start late */
  constructor(private minCutoff = 1.6, private beta = 6, private slope = 1) {}
  /** Speed of the filtered value, per second. */
  get speed() { return this.dx; }
  reset() { this.x = undefined; this.dx = 0; }
  next(v: number, dt: number): number {
    if (this.x === undefined) return (this.x = v);
    const a = (fc: number) => { const r = 2 * Math.PI * fc * dt; return r / (r + 1); };
    this.dx += a(this.slope) * ((v - this.x) / dt - this.dx);
    this.x += a(this.minCutoff + this.beta * Math.abs(this.dx)) * (v - this.x);
    return this.x;
  }
}

const restArm = (side: number): Arm => ({ upper: { x: side * 0.35, y: -0.94 }, lower: { x: side * 0.2, y: -0.98 } });

export const idleMotion = (): Motion => ({
  present: false, lean: 0, crouch: 0, jumps: 0, hops: 0, turn: 0, turns: 0, turnDir: 1, flaps: 0, bank: 0, lunge: 0, handL: { x: -0.8, y: -1.6 }, handR: { x: 0.8, y: -1.6 }, chest: { x: 0, y: 0 }, armsUp: false, armsWide: false, oneArmUp: false,
  left: restArm(-1), right: restArm(1), cursor: null,
});

export class MotionTracker {
  readonly motion: Motion = idleMotion();
  hint: CalibrationHint = 'nobody';
  /** 0..1 while the player holds still. */
  progress = 0;
  calibrated = false;

  private scale = 0.2;
  private base: Vec2 = { x: 0, y: 0 };
  private torsoLean0 = 0;
  /** Shoulder width when facing the screen. */
  private front = 0.15;
  private face = 1; private turnArmed = true;
  private wing = { top: 0, low: 0, up: false, t: -9 };
  private f = Array.from({ length: 4 }, () => new OneEuro(2, 22, 6));
  private lastT = -1;
  private lastY = 0;
  private jumpArmed = true;
  private jumpT = -9;
  private hopArmed = true;
  /** How low the player habitually stands (bent knees), and when they last squatted for real. */
  private stance = 0; private deepT = -9;
  private seenT = -9;
  private waitingSince = -1;
  private cx = new OneEuro(1.1, 2);
  private cy = new OneEuro(1.1, 2);

  recalibrate() {
    this.calibrated = false;
    this.progress = 0;
    this.waitingSince = -1;
    this.f.forEach((f) => f.reset());
    this.lastT = -1;
  }

  /** @param aspect video width / height @param t seconds */
  update(lm: Landmark[] | null, aspect: number, t: number): Motion {
    const m = this.motion;
    const vis = (i: number) => lm?.[i]?.visibility ?? 1;
    if (!lm || lm.length < 25 
      // A player turned sideways hides one shoulder.
      || (this.calibrated ? Math.max(vis(SH_L), vis(SH_R)) : Math.min(vis(SH_L), vis(SH_R))) < 0.5) {
      // Ride out single dropped frames.
      if (t - this.seenT > 0.35) {
        m.present = false; m.lean *= 0.8; m.crouch = 0; m.cursor = null;
        m.armsUp = m.armsWide = m.oneArmUp = false; m.bank = m.lunge = 0;
        this.hint = 'nobody'; this.progress = 0; this.lastT = -1;
      }
      return m;
    }
    if (t <= this.lastT) return m;
    const dt = this.lastT < 0 ? 1 / 30 : clamp(t - this.lastT, 0.008, 0.15);
    this.lastT = t; this.seenT = t; m.present = true;

    // Mirror x, so the player's right is screen right. Units: video heights.
    const p = (i: number): Vec2 => ({ x: (1 - lm[i].x) * aspect, y: lm[i].y });
    const sl = p(SH_L), sr = p(SH_R), nose = p(NOSE);
    const hasHips = vis(HIP_L) > 0.5 && vis(HIP_R) > 0.5;
    const raw = mid(sl, sr);
    const rawHip = hasHips ? mid(p(HIP_L), p(HIP_R)) : raw;
    const sh: Vec2 = { x: this.f[0].next(raw.x, dt), y: this.f[1].next(raw.y, dt) };
    const hip: Vec2 = { x: this.f[2].next(rawHip.x, dt), y: this.f[3].next(rawHip.y, dt) };
    const vy = (this.lastY - sh.y) / dt; // up is positive
    this.lastY = sh.y;

    // Torso tilt, or shoulder-line tilt when only the upper body is visible.
    this.turning(sl, sr, (lm[SH_R].z ?? 0) - (lm[SH_L].z ?? 0), dt);
    const tilt = hasHips && hip.y - sh.y > 0.03
      ? Math.atan2(sh.x - hip.x, hip.y - sh.y)
      : m.turn > 0.4 ? this.torsoLean0 : Math.atan2(sr.y - sl.y, Math.max(0.02, sr.x - sl.x));

    if (!this.calibrated) {
      const width = Math.max(dist(sl, sr), hasHips ? dist(sh, hip) * 0.62 : 0);
      this.calibrate(width, sh, tilt, nose, hasHips, vis(HIP_L) > 0.5 ? p(HIP_L).y : 1, aspect, Math.abs(vy), dt, t);
    }

    const s = this.scale;
    const dx = (sh.x - this.base.x) / s;
    const rise = (this.base.y - sh.y) / s;
    // Where the shoulders will be in a moment. Speeds too small to be a move are left out, so standing still stays still.
    const ahead = (v: number) => clamp(Math.sign(v) * Math.max(0, Math.abs(v) - 0.5) * LEAD, -0.3, 0.3), soonX = ahead(this.f[0].speed / s), soonY = ahead(-this.f[1].speed / s);
    const lean = (((dx + soonX) / 0.75) * 0.45 + ((tilt - this.torsoLean0) / 0.36) * 0.6 + (hasHips ? soonX * 0.7 : 0)) * 1.3;
    const dead = 0.08;
    m.lean = clamp(Math.sign(lean) * Math.max(0, Math.abs(lean) - dead) / (1 - dead), -1, 1);
    m.crouch = clamp((-rise - soonY - 0.22) / 0.5, 0, 1);

    if (this.calibrated) {
      // A jump is a jump as soon as the body has the speed for it: how high will it get if nothing but gravity acts?
      // Standing up from a squat or lifting the arms never has that much. The hips have to come along.
      const v = vy / s, hips = !hasHips || -this.f[3].speed / s > 0.35 * v;
      if (rise < -0.5) { this.deepT = t; this.stance = 0; }
      if (Math.abs(v) < 0.6) this.stance += (clamp(rise, -0.35, 0) - this.stance) * Math.min(1, dt * 2.5);
      const from = t - this.deepT < 1 ? 0 : this.stance, up = rise - from + (v * v) / (2 * FALL);
      if (this.hopArmed && v > 1.1 && hips) { m.hops++; this.hopArmed = false; } else if (v < 0.2) this.hopArmed = true;
      if (this.jumpArmed && v > 1.2 && rise > from - 0.22 && up > (t - this.deepT < 1 ? 0.27 : 0.19) && hips && t - this.jumpT > 0.45) {
        m.jumps++; this.jumpArmed = false; this.jumpT = t;
      } else if (!this.jumpArmed && (rise < 0.1 || t - this.jumpT > 1.2)) this.jumpArmed = true;
      // Follow slow drift (stepping sideways or closer) without eating real moves.
      if (Math.abs(rise) < 0.22) this.base.y += (sh.y - this.base.y) * dt * 0.25;
      if (Math.abs(tilt - this.torsoLean0) < 0.12) this.base.x += (sh.x - this.base.x) * dt * 0.35;
    }

    m.chest.x = dx; m.chest.y = rise;
    this.arms(p, vis, nose, sh, s, dt);
    this.wings(p(WR_L), p(WR_R), vis(WR_L) > 0.4 && vis(WR_R) > 0.4, sh, s, t);
    this.feet(lm, vis, aspect, s, dt);
    return m;
  }

  /** Seen from the front the shoulders are wide apart, from the side they overlap, from the back they swap over. */
  private turning(sl: Vec2, sr: Vec2, depth: number, dt: number) {
    const m = this.motion, wide = dist(sl, sr) * Math.sign(sr.x - sl.x);
    if (!this.calibrated) { this.front += (Math.max(0.03, wide) - this.front) * 0.15; this.face = 1; m.turn = 0; this.turnArmed = true; return; }
    this.face += (clamp(wide / this.front, -1, 1) - this.face) * Math.min(1, dt * 22);
    m.turn = clamp(Math.acos(clamp(this.face, -1, 1)) / (Math.PI / 2), 0, 2);
    if (this.face > 0.8) this.front += (wide - this.front) * dt * 0.2; // stepping closer or further
    if (this.turnArmed && this.face < 0.42) {
      this.turnArmed = false; m.turns++;
      if (Math.abs(depth) > 0.02) m.turnDir = Math.sign(depth);
    } else if (this.face > 0.72) this.turnArmed = true;
  }

  private wings(l: Vec2, r: Vec2, seen: boolean, sh: Vec2, s: number, t: number) {
    const m = this.motion, w = this.wing;
    if (!seen) { m.bank = 0; return; }
    const out = sh.x - l.x > 0.9 * s && r.x - sh.x > 0.9 * s;
    m.bank += ((out ? clamp((r.y - l.y) / (2.2 * s), -1, 1) : 0) - m.bank) * 0.4;
    // Both hands together: up by a good half shoulder width, then down again, quickly.
    const h = (sh.y - (l.y + r.y) / 2) / s;
    if (w.up) {
      if (h > w.top) w.top = h;
      else if (w.top - h > 0.55) { if (w.top - w.low > 0.55 && t - w.t < 0.8) m.flaps++; w.up = false; w.low = h; w.t = t; }
    } else if (h < w.low) { w.low = h; w.t = t; }
    else if (h - w.low > 0.45) { w.up = true; w.top = h; }
  }

  /** A foot put forward comes closer to the camera: lower in the picture and nearer in depth. */
  private feet(lm: Landmark[], vis: (i: number) => number, aspect: number, s: number, dt: number) {
    let v = 0;
    if (vis(ANK_L) > 0.5 && vis(ANK_R) > 0.5) {
      const dy = Math.abs(lm[ANK_L].y - lm[ANK_R].y) / s, dz = (Math.abs((lm[ANK_L].z ?? 0) - (lm[ANK_R].z ?? 0)) * aspect) / s;
      const knee = Math.abs(lm[KNEE_L].y - lm[KNEE_R].y) / s;
      v = clamp((Math.max(dy, knee * 1.2, dz * 0.45) - 0.22) / 0.3, 0, 1);
    }
    this.motion.lunge += (v - this.motion.lunge) * Math.min(1, dt * 14);
  }

  private arms(p: (i: number) => Vec2, vis: (i: number) => number, nose: Vec2, sh: Vec2, s: number, dt: number) {
    const m = this.motion;
    const dir = (a: Vec2, b: Vec2, old: Vec2): Vec2 => {
      const d = dist(a, b) || 1;
      const x = old.x + ((b.x - a.x) / d - old.x) * 0.75, y = old.y + ((a.y - b.y) / d - old.y) * 0.75;
      const n = Math.hypot(x, y) || 1;
      return { x: x / n, y: y / n };
    };
    const wl = p(WR_L), wr = p(WR_R), okL = vis(WR_L) > 0.4, okR = vis(WR_R) > 0.4;
    if (okL) m.left = { upper: dir(p(SH_L), p(EL_L), m.left.upper), lower: dir(p(EL_L), wl, m.left.lower) };
    if (okR) m.right = { upper: dir(p(SH_R), p(EL_R), m.right.upper), lower: dir(p(EL_R), wr, m.right.lower) };
    const track = (h: Vec2, w: Vec2) => { h.x += ((w.x - this.base.x) / s - h.x) * 0.75; h.y += ((this.base.y - w.y) / s - h.y) * 0.75; };
    if (okL) track(m.handL, wl);
    if (okR) track(m.handR, wr);
    const upL = okL && wl.y < nose.y - 0.1 * s, upR = okR && wr.y < nose.y - 0.1 * s;
    m.armsUp = upL && upR;
    m.oneArmUp = upL !== upR;
    m.armsWide = okL && okR && !upL && !upR
      && sh.x - wl.x > 1.05 * s && wr.x - sh.x > 1.05 * s
      && Math.abs(wl.y - sh.y) < 0.75 * s && Math.abs(wr.y - sh.y) < 0.75 * s;

    // Pointer: whichever hand is higher, once it is lifted off the thigh.
    const right = okR && (!okL || wr.y < wl.y);
    const w = right ? wr : wl;
    if ((okL || okR) && w.y < sh.y + 0.95 * s) {
      const x = 0.5 + (w.x - sh.x) / (3 * s);
      const y = (w.y - (nose.y - 0.45 * s)) / (sh.y + 0.75 * s - (nose.y - 0.45 * s));
      m.cursor = { x: clamp(this.cx.next(x, dt), 0, 1), y: clamp(this.cy.next(y, dt), 0, 1) };
    } else { m.cursor = null; this.cx.reset(); this.cy.reset(); }
  }

  private calibrate(width: number, sh: Vec2, tilt: number, nose: Vec2, hips: boolean, hipY: number,
    aspect: number, speed: number, dt: number, t: number) {
    if (this.waitingSince < 0) this.waitingSince = t;
    const patient = t - this.waitingSince < 8; // later we accept upper body only
    if (width > 0.42) this.hint = 'too-close';
    else if (width < 0.06) this.hint = 'too-far';
    else if (nose.y < 0.1) this.hint = 'headroom';
    else if (Math.abs(sh.x / aspect - 0.5) > 0.24) this.hint = 'center';
    else if (patient && (!hips || hipY > 0.97)) this.hint = 'hips';
    else this.hint = 'hold';

    if (this.hint !== 'hold') { this.progress = Math.max(0, this.progress - dt * 1.5); return; }
    if (speed > 0.25 || this.progress === 0) {
      this.progress = Math.max(0.001, this.progress - dt);
      this.scale = width; this.base = { ...sh }; this.torsoLean0 = tilt;
      return;
    }
    const k = 0.12;
    this.scale += (width - this.scale) * k;
    this.base.x += (sh.x - this.base.x) * k;
    this.base.y += (sh.y - this.base.y) * k;
    this.torsoLean0 += (tilt - this.torsoLean0) * k;
    this.progress += dt / 1.6;
    if (this.progress >= 1) { this.progress = 1; this.calibrated = true; this.hint = 'done'; this.jumpT = t; }
  }
}
