import { idleMotion } from '../src/engine/motion';
import { photosReady } from '../src/engine/nature';
import { dressed } from '../src/engine/skin';
import { Stage } from '../src/engine/stage';
import { HILLS } from '../src/games/ski-jump/hill';
import { JumpSim } from '../src/games/ski-jump/sim';
import { JumpView } from '../src/games/ski-jump/view';

const q = new URLSearchParams(location.search), num = (k: string, v: number) => Number(q.get(k) ?? v);
const stage = new Stage(document.querySelector('#c')!, 1), hill = HILLS[(q.get('hill') ?? 'big') as keyof typeof HILLS], view = new JumpView(stage, hill), who = num('who', -1), m = idleMotion();
const contest = new JumpSim(num('seed', 3), hill), sim = who < 0 ? contest : contest.rival(who); view.eyes = q.has('eyes');
const real = stage.renderer.render.bind(stage.renderer); let draw = false; stage.renderer.render = (...a) => { if (draw) real(...a); };
const c = { lean: 0, crouch: 0, jumps: 0, armsWide: false, flaps: 0, bank: 0, lunge: 0 };
for (let i = 0; i < 9000; i++) {
  if (sim.phase === (q.get('phase') ?? 'gate') && sim.t >= num('t', 1.5) && (!q.has('lip') || sim.toLip < num('lip', 1))) break;
  c.crouch = (sim.phase === 'gate' && (sim.t > 1.5 || q.get('phase') !== 'gate')) || (sim.phase === 'run' && !c.jumps) || (sim.phase === 'fly' && sim.toGround < 0.4) ? 1 : 0;
  if (sim.phase === 'run' && sim.toLip < num('push', 0.05)) c.jumps = 1; // &push=1.2: far too early
  c.lean = sim.phase === 'fly' ? (q.has('fall') ? (sim.airT > 1 ? 1 : 0) : Math.max(-1, Math.min(1, -sim.tilt * 2))) : 0; m.lean = c.lean; m.crouch = c.crouch;
  if (who < 0) sim.step(1 / 60, c); else (sim as unknown as { step(dt: number): void }).step(1 / 60);
  sim.events.splice(0).forEach((e) => view.handle(e, sim)); view.render(sim, m, 1 / 60, who);
}
for (let i = 0; i < 300 && !(photosReady() && dressed()); i++) await new Promise((r) => setTimeout(r, 50));
draw = true; view.render(sim, m, 1 / 60, who); await new Promise(requestAnimationFrame); view.render(sim, m, 1 / 60, who);
console.log(sim.phase, sim.t.toFixed(2), 's', sim.s.toFixed(0), 'v', sim.speed.toFixed(0), 'calls', stage.renderer.info.render.calls, 'tri', stage.renderer.info.render.triangles);
document.title = 'ok';
