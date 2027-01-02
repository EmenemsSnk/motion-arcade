import { idleMotion } from '../src/engine/motion';
import { Stage } from '../src/engine/stage';
import { photosReady } from '../src/engine/nature';
import { ROUTES } from '../src/games/yeti-run/course';
import { Sim } from '../src/games/yeti-run/sim';
import { Shot, YetiView } from '../src/games/yeti-run/view';
import { bot, none } from '../src/games/yeti-run/bot';

const q = new URLSearchParams(location.search), num = (k: string, v: number) => Number(q.get(k) ?? v);
const stage = new Stage(document.querySelector('#c')!, 1);
const v = new YetiView(stage, document.querySelector('#m')!);
const sim = new Sim(num('seed', 7), ROUTES[(q.get('route') ?? 'forest') as keyof typeof ROUTES]), st = { jumps: 0 }, m = idleMotion();
v.reset(sim); v.shot = (q.get('shot') as Shot) ?? 'ride'; v.intro = num('intro', 0);
const real = stage.renderer.render.bind(stage.renderer);
let draw = false;
stage.renderer.render = (...a) => { if (draw) real(...a); };
const until: Record<string, () => boolean> = {
  enter: () => sim.chase?.phase === 'enter' && sim.chase.t > num('at', 1), warn: () => sim.chase?.phase === 'warn' && sim.chase.t > num('at', 0.9) && (!q.has('side') || sim.chase.side === num('side', 0)),
  strike: () => sim.chase?.phase === 'strike' && sim.chase.t > num('at', 0.15) && (!q.has('side') || sim.chase.side === num('side', 0)), stun: () => sim.stunT > 0 && sim.stunT < 0.6, exit: () => sim.chase?.phase === 'exit' && sim.chase.t > num('at', 0.4),
  lob: () => !!sim.lob && sim.lob.t > num('at', 0.9), hitball: () => sim.crashes > 0 && sim.crashT < 0.5,
  fall: () => sim.fallT > 0 && sim.fallT < num('at', 0.9),
  rail: () => !!sim.rail, railnear: () => sim.items.some((o) => o.kind === 'rail' && o.d > sim.d && o.d < sim.d + 13), grab: () => sim.trick?.name === 'grab' && sim.trick.p > 0.4, half: () => sim.trick?.name === 'half' && sim.trick.p > num('p', 0.5),
  trip: () => !!sim.stuck, carve: () => Math.abs(sim.lean) > 0.75 && !sim.air && sim.crashT <= 0, air: () => sim.air && sim.h > 1.2, crash: () => sim.crashT > 0 && sim.crashT < 0.9 * (1 - num('p', 0.35)), trick: () => (sim.trick?.p ?? 0) > 0.35,
  eat: () => sim.yetiEatT > 0 && sim.yetiEatT < 0.8, smash: () => v.smashes > (base ??= v.smashes), close: () => sim.gap < num('gap', 9), over: () => sim.over !== null,
};
const stop = until[q.get('until') ?? ''] ?? (() => true);
let put = false; let kicked: unknown; let base: number | undefined;
let side = 0, out = 0; // how far from the middle the rider gets, and for how many frames near the edge
let extra = num('after', 0); if (q.has('from')) { sim.skipTo(num('from', 600), num('cheese', 0), num('lead', 30)); v.reset(sim); }
for (let i = 0; i < 20000; i++) {
  if (sim.d >= num('d', 0) && stop()) { if (sim.over) v.shot = 'end'; if ((extra -= 1 / 60) < 0) break; }
  const c = q.has('idle') || put ? { ...none, jumps: st.jumps, lean: num('swerve', 0) } : q.has('swerve') && sim.d > num('d', 0) - 5 ? { ...none, lean: num('swerve', -1) } 
    : q.has('half') ? { ...bot(sim, st), turns: sim.d > num('d', 0) + 1 ? 1 : 0, turn: sim.d > num('d', 0) + 1 ? 1 : 0 } : q.has('grab') && sim.air && sim.vh < 8 ? { ...none, crouch: 1, jumps: st.jumps } : bot(sim, st);
  // &kick=0.05 jumps that many seconds before the edge of every kicker.
  const lip = q.has('kick') && sim.items.find((o) => o.kind === 'ramp' && !o.passed && o !== kicked && o.d > sim.d && o.d - sim.d < sim.speed * num('kick', 0.05) + 0.2); if (lip) { kicked = lip; c.jumps = ++st.jumps; }
  if (v.shot === 'ride') sim.step(1 / 60, c);
  if (c.armsUp) m.left = m.right = { upper: { x: 0, y: 1 }, lower: { x: 0, y: 1 } }; else Object.assign(m, { left: idleMotion().left, right: idleMotion().right });
  // &hit=tree|rock|log|arch|sheep puts that thing right in front at d.
  if (q.has('hit') && !put && sim.d >= num('d', 0) - 12) { put = true; sim.vx = 0; sim.air = false; sim.h = 0; const kind = q.get('hit') as 'tree'; sim.items = [{ kind, d: sim.d + 12 - num('hd', 0), x: sim.x + num('hx', 0), h: 0, v: 0, seed: 0.5 }]; (sim as unknown as { from: number }).from = 0; v.reset(sim); }
  sim.events.splice(0).forEach((e) => v.handle(e, sim));
  v.render(sim, m, 1 / 60);
  if (v.shot === 'ride') { const { rider, cam } = v as unknown as { rider: { position: import('three').Vector3 }; cam: import('three').Camera }, x = Math.abs(rider.position.clone().project(cam).x); side = Math.max(side, x); if (x > 0.85) out++; }
}
for (let i = 0; i < 200 && !photosReady(); i++) await new Promise((r) => setTimeout(r, 50)); console.log('photos', photosReady(), performance.now() | 0);
draw = true; v.render(sim, m, 1 / 60); await new Promise(requestAnimationFrame); v.render(sim, m, 1 / 60);
console.log('d', sim.d.toFixed(0), 'gap', sim.gap.toFixed(1), 'tri', stage.renderer.info.render.triangles, 'side', side.toFixed(2), 'edge frames', out, 'calls', stage.renderer.info.render.calls);
document.title = 'ok';
