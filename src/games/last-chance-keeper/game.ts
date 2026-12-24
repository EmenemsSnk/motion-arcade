import type { Audio } from '../../engine/audio';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import type { Game, Outcome } from '../game';
import { KeeperEvent, KeeperSim, NEED, RIVALS, SHOTS } from './sim';
import { KeeperView } from './view';

const SAVED = { catch: 'Złapana!', parry: 'Obroniona!', tips: 'Końcami palców!', body: 'Na klatę!' };

export class LastChanceKeeper implements Game {
  readonly id = 'keeper';
  sim = new KeeperSim(1);
  outcome: Outcome | null = null;
  private view: KeeperView;
  private said = -1;

  constructor(stage: Stage, private audio: Audio, private seed?: number) { this.view = new KeeperView(stage); }

  get active() { return this.sim.phase !== 'over'; }
  resized() { this.view.resized(); }

  begin(quick: boolean) {
    this.sim = new KeeperSim(this.seed ?? Math.floor(Math.random() * 1e6), quick);
    this.outcome = null; this.said = -1; big(''); this.hud();
  }

  play(dt: number, m: Motion) {
    const { sim, audio } = this, steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < steps; i++) sim.step(dt / steps, m);
    sim.events.splice(0).forEach((e) => this.event(e));
    if (sim.phase === 'opening' && sim.t < 4.9) { const n = sim.t < 2.4 ? 0 : 1; if (n !== this.said) { this.said = n; big(['Finał galaktyki. Bramkarz utknął w toalecie.', 'Trener: „Ty, od kiełbasek! Na bramkę!”'][n], true); } }
    if (sim.phase === 'over' && sim.t > 2.6 && !this.outcome) this.finish();
    this.hud(); prompt(this.hint());
    audio.ride(0, 0, sim.phase === 'flight' ? 0.7 : sim.phase === 'aim' ? 0.4 : 0.1);
    this.view.render(sim, dt);
  }

  still() { this.view.render(this.sim, 0); }
  after(dt: number) { this.sim.t += dt; this.view.render(this.sim, dt); }

  private hint(): Prompt {
    const { sim } = this, n = sim.results.length;
    if (sim.phase !== 'aim') return null;
    if (sim.who.id === 'halina') return n === 0 ? ['wide', 'Rękawice idą za dłońmi'] : n === 1 ? ['lean', 'Daleko? Rzuć się całym ciałem'] : n === 2 ? ['jump', 'Wysoko? Podskocz'] : null;
    if (sim.who.id === 'robot') return n < 2 ? ['up', 'Światełko zdradza kierunek', sim.lamp] : null;
    if (sim.who.id === 'alien') return n < 2 ? ['wide', 'Pilnuj złotej piłki'] : null;
    return n < 2 ? ['lean', 'Trener kłamie: strzeli w drugą stronę'] : null;
  }

  private event(e: KeeperEvent) {
    const { sim, audio } = this, r = sim.who;
    this.view.handle(e, sim);
    if (e === 'opening') audio.crowd(0.5);
    else if (e === 'intro') { big(`${r.name}: ${r.line}`, true); audio.crowd(0.3); if (r.id === 'robot') [440, 660, 550].forEach((f, i) => audio.beep(f, i * 0.12)); }
    else if (e === 'whistle') { big(''); audio.referee(); }
    else if (e === 'swap') audio.near();
    else if (e === 'kick') audio.kick();
    else if (e === 'save') {
      audio.slap(); audio.crowd(0.9); pop(SAVED[sim.save!], sim.save === 'parry' || sim.save === 'body' ? '' : 'gold');
      if (sim.streak > 2) { pop(`Seria ${sim.streak}!`, 'gold'); audio.trick(); }
    } else if (e === 'goal') { audio.net(); pop(r.id === 'coach' ? 'Gol! Trener liczy pieniądze' : 'Gol!', 'bad'); }
    else if (e === 'replay') { big('Powtórka', true); audio.throwIt(); }
    else if (e === 'won') { audio.trick(); audio.crowd(1); big(`${sim.saved} z ${SHOTS} obronione!`, true); }
    else if (e === 'again') { audio.sheep(); big('Sędzia dostał kiełbaskę: grasz tę rundę jeszcze raz!', true); }
    else if (e === 'lost') { audio.crash(); big('Nawet kiełbaska już nie pomoże…', true); }
    else if (e === 'over') { big(sim.won ? 'Galaktyka uratowana!' : '', true); audio.crowd(sim.won ? 1 : 0.3); if (sim.won) audio.trick(); }
  }

  private finish() {
    const { sim } = this, r = sim.who; big('');
    this.outcome = {
      title: sim.won ? 'Mistrz galaktyki!' : r.id === 'coach' ? 'Trener wygrał zakład' : `${r.name} górą`,
      text: sim.won ? 'Bramkarz wyszedł z toalety i pyta, czy coś go ominęło.' : ['Wnusiu, to był tylko rozgrzewkowy.', 'RX-9 drukuje Ci bilet powrotny do rzędu 7.', 'Kosmita zabiera piłkę. Wszystkie trzy.', 'Stawia wszystkim kiełbaski. Twoje kiełbaski.'][sim.rival],
      total: sim.score,
      rows: [...RIVALS.map((v, i): [string, string] => [v.name, i < sim.tally.length ? `${sim.tally[i]}/${SHOTS}` : '-']), ['Złapane', num(sim.caught)], ['Najlepsza seria', num(sim.bestStreak)]],
    };
  }

  private hud() {
    const { sim } = this, on = sim.phase !== 'opening' && sim.phase !== 'over';
    text('#kScore', num(sim.score)); text('#kRival', `${sim.rival + 1}/${RIVALS.length} ${sim.who.name}`); $('#shots').style.opacity = on ? '1' : '0';
    [...$('#shots').children].forEach((c, i) => { const v = sim.results[i], k = v === undefined ? (i === sim.results.length && on ? 'next' : '') : v ? 'yes' : 'no'; if (c.className !== k) c.className = k; });
    const need = Math.max(0, NEED - sim.saved); text('#kNeed', String(need)); text('#kUnit', need ? 'do obrony' : 'runda Twoja');
  }
}
