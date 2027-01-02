import { Level, recordAt } from '../level';
import { L } from '../../ui/i18n';
import type { Audio } from '../../engine/audio';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import type { Game, Outcome } from '../game';
import { KeeperEvent, KeeperSim, NEED, RIVALS, SHOTS } from './sim';
import { KeyGloves } from './keys';
import { KeeperView } from './view';

const saved = () => L({ catch: 'Złapana!', parry: 'Obroniona!', tips: 'Końcami palców!', body: 'Na klatę!' }, { catch: 'Caught it!', parry: 'Saved!', tips: 'Fingertips!', body: 'Took it on the chest!' });

export class LastChanceKeeper implements Game {
  readonly id = 'keeper';
  level: Level = 'normal';
  get record() { return recordAt('keeper', this.level); }
  sim = new KeeperSim(1);
  outcome: Outcome | null = null;
  private view: KeeperView;
  private said = -1;
  private gloves = new KeyGloves(); private held = new Set<string>();

  constructor(stage: Stage, private audio: Audio, private seed?: number) {
    this.view = new KeeperView(stage);
    addEventListener('keydown', (e) => this.held.add(e.code)); addEventListener('keyup', (e) => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear());
  }

  get active() { return this.sim.phase !== 'over'; }
  resized() { this.view.resized(); }

  begin(quick: boolean) {
    this.sim = new KeeperSim(this.seed ?? Math.floor(Math.random() * 1e6), quick, this.level);
    this.outcome = null; this.said = -1; big(''); this.hud();
  }

  play(dt: number, m: Motion) {
    const { sim, audio } = this, steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < steps; i++) sim.step(dt / steps, this.keys ? this.gloves.step(dt / steps, this.held, sim) : m);
    sim.events.splice(0).forEach((e) => this.event(e));
    if (sim.phase === 'opening' && sim.t < 4.9) { const n = sim.t < 2.4 ? 0 : 1; if (n !== this.said) { this.said = n; big([L('Finał galaktyki. Bramkarz utknął w toalecie.', 'The galactic final. The goalkeeper is stuck in the toilet.'), L('Trener: „Ty, od kiełbasek! Na bramkę!”', 'Coach: “You, the sausage guy! In goal!”')][n], true); } }
    if (sim.phase === 'over' && sim.t > 2.6 && !this.outcome) this.finish();
    this.hud(); prompt(this.hint());
    audio.ride(0, 0, sim.phase === 'flight' ? 0.7 : sim.phase === 'aim' ? 0.4 : 0.1);
    this.view.render(sim, dt);
  }

  private get keys() { return !!document.body.dataset.keys; }
  /** The opening and the slow motion can be skipped. */
  get skippable() { return (this.sim.phase === 'opening' && this.sim.t > 0.5) || this.sim.phase === 'replay'; }
  cut() { if (this.skippable) { big(''); this.sim.skip(); } }

  still() { this.view.render(this.sim, 0); }
  after(dt: number) { this.sim.t += dt; this.view.render(this.sim, dt); }

  private hint(): Prompt {
    const { sim } = this, n = sim.results.length;
    if (sim.phase !== 'aim') return null;
    if (this.keys && sim.rival === 0) return n < 3 ? ['wide', L('Strzałki prowadzą rękawice do piłki', 'The arrows lead the gloves to the ball')] : null;
    if (sim.who.id === 'halina') return n === 0 ? ['wide', L('Rękawice idą za dłońmi', 'The gloves follow your hands')] : n === 1 ? ['lean', L('Daleko? Rzuć się całym ciałem', 'Out of reach? Throw your whole body')] : n === 2 ? ['jump', L('Wysoko? Podskocz', 'Too high? Jump')] : null;
    if (sim.who.id === 'robot') return n < 2 ? ['up', L('Światełko zdradza kierunek', 'The light gives away the side'), sim.lamp] : null;
    if (sim.who.id === 'alien') return n < 2 ? ['wide', L('Pilnuj złotej piłki', 'Keep your eyes on the gold ball')] : null;
    return n < 2 ? ['lean', L('Trener kłamie: strzeli w drugą stronę', 'The coach is lying: it goes the other way')] : null;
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
      audio.slap(); audio.crowd(0.9); pop(saved()[sim.save!], sim.save === 'parry' || sim.save === 'body' ? '' : 'gold');
      if (sim.streak > 2) { pop(L(`Seria ${sim.streak}!`, `${sim.streak} in a row!`), 'gold'); audio.trick(); }
    } else if (e === 'goal') { audio.net(); pop(r.id === 'coach' ? L('Gol! Trener liczy pieniądze', 'Goal! The coach counts his money') : L('Gol!', 'Goal!'), 'bad'); }
    else if (e === 'replay') { big(L('Powtórka', 'Replay'), true); audio.throwIt(); }
    else if (e === 'won') { audio.trick(); audio.crowd(1); big(L(`${sim.saved} z ${SHOTS} obronione!`, `${sim.saved} out of ${SHOTS} saved!`), true); }
    else if (e === 'again') { audio.sheep(); big(L('Sędzia dostał kiełbaskę: grasz tę rundę jeszcze raz!', 'The referee accepts a sausage: you play this round again!'), true); }
    else if (e === 'lost') { audio.crash(); big(L('Nawet kiełbaska już nie pomoże…', 'Not even a sausage can fix this…'), true); }
    else if (e === 'over') { big(sim.won ? L('Galaktyka uratowana!', 'Galaxy saved!') : '', true); audio.crowd(sim.won ? 1 : 0.3); if (sim.won) audio.trick(); }
  }

  private finish() {
    const { sim } = this, r = sim.who; big('');
    this.outcome = {
      title: sim.won ? L('Mistrz galaktyki!', 'Champion of the galaxy!') : r.id === 'coach' ? L('Trener wygrał zakład', 'The coach won his bet') : L(`${r.name} górą`, `${r.name} wins`),
      text: sim.won ? L('Bramkarz wyszedł z toalety i pyta, czy coś go ominęło.', 'The goalkeeper is out of the toilet and wants to know if he missed anything.') : L(['Wnusiu, to był tylko rozgrzewkowy.', 'RX-9 drukuje Ci bilet powrotny do rzędu 7.', 'Kosmita zabiera piłkę. Wszystkie trzy.', 'Stawia wszystkim kiełbaski. Twoje kiełbaski.'], ['Oh sweetie, that was just the warm-up.', 'RX-9 is printing your ticket back to row 7.', 'The alien is taking the ball home. All three of it.', 'Sausages for everyone, his treat. Your sausages.'])[sim.rival],
      total: sim.score,
      rows: [...RIVALS.map((v, i): [string, string] => [v.name, i < sim.tally.length ? `${sim.tally[i]}/${SHOTS}` : '-']), [L('Złapane', 'Caught'), num(sim.caught)], [L('Najlepsza seria', 'Best streak'), num(sim.bestStreak)]],
    };
  }

  private hud() {
    const { sim } = this, on = sim.phase !== 'opening' && sim.phase !== 'over';
    text('#kScore', num(sim.score)); text('#kRival', `${sim.rival + 1}/${RIVALS.length} ${sim.who.name}`); $('#shots').style.opacity = on ? '1' : '0';
    [...$('#shots').children].forEach((c, i) => { const v = sim.results[i], k = v === undefined ? (i === sim.results.length && on ? 'next' : '') : v ? 'yes' : 'no'; if (c.className !== k) c.className = k; });
    const need = Math.max(0, NEED - sim.saved); text('#kNeed', String(need)); text('#kUnit', need ? L('do obrony', 'to save') : L('runda Twoja', 'round won'));
  }
}
