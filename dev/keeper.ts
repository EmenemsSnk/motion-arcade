import { dressed } from '../src/engine/skin';
import { Stage } from '../src/engine/stage';
import { Controls, KeeperSim } from '../src/games/last-chance-keeper/sim';
import { KeeperView } from '../src/games/last-chance-keeper/view';

const q = new URLSearchParams(location.search), num = (k: string, v: number) => Number(q.get(k) ?? v), phase = q.get('phase') ?? 'aim';
const stage = new Stage(document.querySelector('#c')!, 1), view = new KeeperView(stage), sim = new KeeperSim(num('seed', 1), phase !== 'opening');
const real = stage.renderer.render.bind(stage.renderer); let draw = false; stage.renderer.render = (...a) => { if (draw) real(...a); };
sim.rival = num('rival', 0);
for (let i = 0; i < 20000; i++) {
  if (sim.phase === phase && (phase === 'replay' && q.has('m') ? sim.take === num('take', 0) && sim.moment >= num('m', 0) : sim.t >= num('t', 1))) break;
  if (phase === 'replay' && sim.phase === 'after') sim.save ??= 'tips'; // every save gets its replay here
  const s = sim.shot, c: Controls = { handL: { x: -0.5, y: -0.6 }, handR: { x: 0.5, y: -0.6 }, chest: { x: 0, y: 0 } };
  if (s && q.has('x')) s.target = { x: num('x', 2), y: num('y', 0.5) };
  if (s && (sim.phase === 'flight' || sim.phase === 'after') && !q.has('miss')) {
    const k = sim.phase === 'after' ? 1 : Math.min(1, Math.max(0, (sim.progress - 0.55) / 0.3)), chest = s.target.x * 0.5 * k, hand = (d: number) => ({ x: (s.target.x + d - chest * 0.95) / 1.05 * k, y: (s.target.y - 1.3) / 0.7 * k });
    c.chest.x = chest; c.handL = hand(-0.12); c.handR = hand(0.12); if (q.has('one')) { if (s.target.x > 0) c.handL = { x: -0.4, y: -0.3 }; else c.handR = { x: 0.4, y: -0.3 }; }
  }
  sim.step(1 / 60, c); if (phase === 'replay' && (sim.phase as string) === 'after') sim.save = sim.save && (q.has('one') ? 'tips' : 'catch');
  sim.events.splice(0).forEach((e) => view.handle(e, sim)); view.render(sim, 1 / 60);
}
for (let i = 0; i < 300 && !dressed(); i++) await new Promise((r) => setTimeout(r, 50));
draw = true; view.render(sim, 1 / 60); await new Promise(requestAnimationFrame); view.render(sim, 1 / 60);
console.log(sim.phase, sim.t.toFixed(2), sim.save, JSON.stringify(sim.shot?.target)); document.title = 'ok';
