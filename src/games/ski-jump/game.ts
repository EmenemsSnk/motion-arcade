import type { Audio } from '../../engine/audio';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import type { Game, Outcome } from '../game';
import { measured } from './hill';
import { JumpEvent, JumpSim, ROUNDS } from './sim';
import { JumpView } from './view';

const JUDGES = ['Yeti', 'Babcia Halina', 'Owca Dolores'];

export class SkiJump implements Game {
  readonly id = 'jump';
  sim = new JumpSim(1);
  outcome: Outcome | null = null;
  private view: JumpView;
  private ticked = false;

  constructor(stage: Stage, private audio: Audio, private seed?: number) { this.view = new JumpView(stage); }

  get active() { return !this.sim.over; }
  resized() { this.view.resized(); }

  begin() {
    this.sim = new JumpSim(this.seed ?? Math.floor(Math.random() * 1e6));
    this.outcome = null; this.ticked = false; $('#notes').hidden = true; big('');
    this.hud();
  }

  play(dt: number, m: Motion) {
    const { sim, audio } = this, steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < steps; i++) sim.step(dt / steps, m);
    sim.events.splice(0).forEach((e) => this.event(e));
    this.hud(); prompt(sim.over ? null : this.hint());
    if (sim.phase === 'run' && sim.toLip < 0.62 && !this.ticked) { this.ticked = true; audio.tick(true); }
    audio.ride(sim.phase === 'scores' || sim.over ? 0 : sim.speed || Math.hypot(sim.vs, sim.vy), sim.phase === 'run' || sim.phase === 'slide' ? 0.5 : 0, sim.phase === 'run' ? 0.6 : 0.1);
    this.view.render(sim, m, dt);
  }

  still(m: Motion) { this.view.render(this.sim, m, 0); }
  after(dt: number, m: Motion) { this.view.render(this.sim, m, dt); }

  private hint(): Prompt {
    const { sim } = this, first = sim.round === 0;
    if (sim.phase === 'gate') return ['crouch', 'Przysiądź, żeby ruszyć', sim.t > 1];
    if (sim.phase === 'run') return sim.toLip < 0.62 ? ['jump', 'Wybij się!', true] : ['crouch', 'Nisko! Czekaj na próg'];
    if (sim.phase !== 'fly') return null;
    if (sim.height < 7 && sim.t > 1.1 && sim.vy < 0) return ['crouch', 'Lądowanie: przysiądź!', true];
    if (Math.abs(sim.tilt) > 0.22) return ['lean', sim.tilt > 0 ? 'Przechyl się w lewo' : 'Przechyl się w prawo', Math.abs(sim.tilt) > 0.5];
    return sim.wide < 0.5 || first ? ['wide', 'Ręce szeroko: leć!'] : null;
  }

  private event(e: JumpEvent) {
    const { sim, audio } = this;
    this.view.handle(e, sim);
    if (e === 'go') { audio.select(); $('#notes').hidden = true; this.ticked = false; }
    else if (e === 'takeoff') {
      audio.jump();
      if (sim.push !== null) pop(sim.push > 0.9 ? 'Idealne wybicie!' : sim.push > 0.6 ? 'Dobre wybicie' : 'Słabe wybicie', sim.push > 0.9 ? 'gold' : '');
    } else if (e === 'early') pop('Za wcześnie!', 'bad');
    else if (e === 'missed') pop('Bez wybicia!', 'bad');
    else if (e === 'gust') { audio.near(); }
    else if (e === 'land') { audio.land(); audio.crowd(Math.min(1, sim.last!.length / 125)); pop(sim.last!.telemark ? 'Telemark!' : 'Lądowanie na dwie nogi', sim.last!.telemark ? 'gold' : ''); big(num(sim.last!.length, 1) + ' m'); }
    else if (e === 'fall') { audio.crash(); pop('Gleba!', 'bad'); big(num(sim.last!.length, 1) + ' m'); }
    else if (e === 'scores') {
      big(''); audio.select();
      const j = sim.last!;
      $('#notes').replaceChildren(...JUDGES.map((n, i) => {
        const c = document.createElement('div'), b = document.createElement('b'); b.textContent = num(j.notes[i], 1); c.append(b, n); return c;
      }));
      $('#notes').hidden = false;
    } else if (e === 'over') this.finish();
  }

  private finish() {
    const { sim } = this, table = sim.table, place = table.findIndex((r) => r.you) + 1;
    $('#notes').hidden = true; if (place === 1) this.audio.trick();
    const best = Math.max(...sim.jumps.map((j) => j.length));
    this.outcome = {
      title: place === 1 ? 'Złoto!' : place <= 3 ? `${place}. miejsce, podium!` : `${place}. miejsce`,
      text: place === 1 ? `Najdłuższy skok: ${num(best, 1)} m. Yeti żąda powtórki.` : place === 6 ? `Najdłuższy skok: ${num(best, 1)} m. Wygrała nawet owca.` : `Najdłuższy skok: ${num(best, 1)} m. Wygrywa ${table[0].name}.`,
      total: sim.total, ranking: true,
      rows: table.map((r, i) => [`${i + 1}. ${r.name}`, num(r.points), r.you]),
    };
  }

  private hud() {
    const { sim } = this, fly = sim.phase === 'fly';
    text('#jRound', `Skok ${Math.min(ROUNDS, sim.round + (sim.phase === 'slide' || sim.phase === 'scores' ? 0 : 1))} z ${ROUNDS}`);
    text('#jTotal', num(sim.total));
    const landed = sim.phase === 'slide' || sim.phase === 'scores' || sim.over;
    text('#jSpeed', landed ? num(sim.last!.length, 1) : fly ? num(measured(sim.s)) : num(sim.speed * 3.6)); text('#jUnit', landed || fly ? 'metrów' : 'km/h');
    $('#balance').style.opacity = fly ? '1' : '0';
    $('#balance i').style.left = `${50 + sim.tilt * 46}%`; $('#balance i').className = Math.abs(sim.tilt) > 0.6 ? 'bad' : '';
    text('#wind', fly && Math.abs(sim.wind) > 0.2 ? (sim.wind > 0 ? 'wiatr →' : '← wiatr') : '');
    $('#wind').style.visibility = fly ? '' : 'hidden';
  }
}
