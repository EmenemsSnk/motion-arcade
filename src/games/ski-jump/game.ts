import { L } from '../../ui/i18n';
import type { Audio } from '../../engine/audio';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import type { Game, Outcome } from '../game';
import { HILLS, Hill } from './hill';
import { JumpEvent, JumpSim, ROUNDS } from './sim';
import { JumpView } from './view';

const judges = () => ['Yeti', L('Babcia Halina', 'Grandma Halina'), L('Owca Dolores', 'Dolores the Sheep')];

const nth = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');

export class SkiJump implements Game {
  readonly id = 'jump';
  sim = new JumpSim(1);
  outcome: Outcome | null = null;
  private view!: JumpView;
  private ticked = false;

  /** Built when first needed: each hill is a lot of snow. */
  private views = new Map<Hill, JumpView>();
  private hill = HILLS.big;

  constructor(private stage: Stage, private audio: Audio, private seed?: number) {}

  /** Chooses the hill for the next contest. */
  pick(id: keyof typeof HILLS) {
    this.hill = HILLS[id];
    let v = this.views.get(this.hill);
    if (!v) this.views.set(this.hill, v = new JumpView(this.stage, this.hill));
    v.eyes = this.eyes; return this.view = v;
  }
  private eyes = false;
  setEyes(on: boolean) { this.eyes = on; this.views.forEach((v) => { v.eyes = on; }); }
  get record() { return { big: 'jump', mammoth: 'fly', giant: 'giant' }[this.hill.shape.id]; }

  get active() { return !this.sim.over; }
  resized() { this.view.resized(); }

  begin() {
    this.sim = new JumpSim(this.seed ?? Math.floor(Math.random() * 1e6), this.hill);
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
    if (sim.phase === 'gate') return ['crouch', L('Przysiądź, żeby ruszyć', 'Crouch to set off'), sim.t > 1];
    if (sim.phase === 'run') return sim.toLip < 0.62 ? ['jump', L('Wybij się!', 'Jump!'), true] : ['crouch', L('Nisko! Czekaj na próg', 'Stay low! Wait for the edge')];
    if (sim.phase !== 'fly') return null;
    if (sim.toGround < 1.15 && sim.t > 1.2) return ['lunge', L('Telemark: wykrok, ręce na boki!', 'Telemark: one foot forward, arms out!'), true];
    if (Math.abs(sim.tilt) > 0.5) return ['flap', L('Machaj rękami!', 'Flap your arms!'), true];
    if (Math.abs(sim.tilt) > 0.22) return ['lean', sim.tilt > 0 ? L('Przechyl się w lewo', 'Lean left') : L('Przechyl się w prawo', 'Lean right')];
    return sim.wide < 0.5 || first ? ['wide', L('Ręce szeroko: leć!', 'Arms wide: fly!')] : null;
  }

  private event(e: JumpEvent) {
    const { sim, audio } = this;
    this.view.handle(e, sim);
    if (e === 'go') { audio.select(); $('#notes').hidden = true; this.ticked = false; }
    else if (e === 'takeoff') {
      audio.jump();
      if (sim.push !== null) pop(sim.push > 0.9 ? L('Idealne wybicie!', 'Perfect take-off!') : sim.push > 0.6 ? L('Dobre wybicie', 'Good take-off') : L('Słabe wybicie', 'Weak take-off'), sim.push > 0.9 ? 'gold' : '');
    } else if (e === 'early') { audio.jump(); pop(L('Za wcześnie!', 'Too early!'), 'bad'); }
    else if (e === 'touchdown') { audio.land(); pop(L('Z powrotem na tor', 'Back on the track'), 'bad'); }
    else if (e === 'flap') audio.throwIt();
    else if (e === 'missed') pop(L('Bez wybicia!', 'You forgot to jump!'), 'bad');
    else if (e === 'gust') { audio.near(); }
    else if (e === 'land') { audio.land(); audio.crowd(Math.min(1, sim.last!.length / sim.hill.k / 1.1)); const k = sim.last!.telemark; pop(k === 1 ? 'Telemark!' : k ? L('Prawie telemark', 'Nearly a telemark') : L('Lądowanie na dwie nogi', 'Two-footed landing'), k === 1 ? 'gold' : ''); big(num(sim.last!.length, 1) + ' m'); }
    else if (e === 'fall') { audio.crash(); pop(L('Gleba!', 'Wipeout!'), 'bad'); big(num(sim.last!.length, 1) + ' m'); }
    else if (e === 'scores') {
      big(''); audio.select();
      const j = sim.last!;
      $('#notes').replaceChildren(...judges().map((n, i) => {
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
      title: place === 1 ? L('Złoto!', 'Gold!') : place <= 3 ? L(`${place}. miejsce, podium!`, `${nth(place)} place, podium!`) : L(`${place}. miejsce`, `${nth(place)} place`),
      text: place === 1 ? L(`Najdłuższy skok: ${num(best, 1)} m. Yeti żąda powtórki.`, `Longest jump: ${num(best, 1)} m. The Yeti demands a recount.`) : place === 6 ? L(`Najdłuższy skok: ${num(best, 1)} m. Wygrała nawet owca.`, `Longest jump: ${num(best, 1)} m. Even the sheep beat you.`) : L(`Najdłuższy skok: ${num(best, 1)} m. Wygrywa ${table[0].name}.`, `Longest jump: ${num(best, 1)} m. The winner: ${table[0].name}.`),
      total: sim.total, ranking: true,
      rows: table.map((r, i) => [`${i + 1}. ${r.name}`, num(r.points), r.you]),
    };
  }

  private hud() {
    const { sim } = this, fly = sim.phase === 'fly';
    text('#jRound', `${L('Skok', 'Jump')} ${Math.min(ROUNDS, sim.round + (sim.phase === 'slide' || sim.phase === 'scores' ? 0 : 1))} ${L('z', 'of')} ${ROUNDS}`);
    text('#jTotal', num(sim.total));
    const landed = sim.phase === 'slide' || sim.phase === 'scores' || sim.over;
    text('#jSpeed', landed ? num(sim.last!.length, 1) : fly ? num(sim.hill.measured(sim.s)) : num(sim.speed * 3.6)); text('#jUnit', landed || fly ? L('metrów', 'metres') : 'km/h');
    $('#balance').style.opacity = fly ? '1' : '0';
    $('#balance i').style.left = `${50 + sim.tilt * 46}%`; $('#balance i').className = Math.abs(sim.tilt) > 0.6 ? 'bad' : '';
    text('#wind', fly && Math.abs(sim.wind) > 0.2 ? (sim.wind > 0 ? L('wiatr →', 'wind →') : L('← wiatr', '← wind')) : '');
    $('#wind').style.visibility = fly ? '' : 'hidden';
  }
}
