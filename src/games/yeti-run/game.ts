import type { Audio } from '../../engine/audio';
import type { Motion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import type { Game, Outcome } from '../game';
import { bot } from './bot';
import { RAIL, ROUTES } from './course';
import { Sim, SimEvent, THROW_COST, Trick } from './sim';
import { ENDING, YetiView } from './view';

const INTRO = 4.8;
/** What is said in the last scene, and when. */
const LINES = {
  finish: [[0.1, ''], [0.5, '„Stój! STÓÓÓJ!”'], [3.3, '„Uff… nareszcie…”'], [4.7, '„Oscypek BEZ żurawiny? Tak się nie robi!”'], [6.5, '„Masz. Pół na pół.”']],
  caught: [[0.1, ''], [0.3, '„MAM CIĘ!”'], [2.1, '„Tyle biegłem… a sam jeść nie lubię.”'], [4.4, '„Pół dla Ciebie. Zakładaj śliniak.”'], [6.2, '„Smacznego!”']],
} as const;
const NAMES: Record<Trick, string> = { flip: 'Salto', spin: 'Obrót 360', half: 'Obrót 180', grab: 'Grab' };

const TRICKS: Prompt[] = [['up', 'Ręce w górę: salto!', true], ['turn', 'Obróć się: 180!', true], ['wide', 'Ręce szeroko: 360!', true], ['crouch', 'Przysiądź: grab!', true]];

export class YetiRun implements Game {
  readonly id = 'yeti';
  private route = ROUTES.forest;
  get record() { return this.route === ROUTES.forest ? 'yeti' : 'meadow'; }
  pick(id: keyof typeof ROUTES) { this.route = ROUTES[id]; }
  sim = new Sim(1);
  outcome: Outcome | null = null;
  private view: YetiView;
  private clock = INTRO;
  private count = -1;
  private overT = 0;
  private wasClose = false;
  private step = 0;
  set shakes(on: boolean) { this.view.shakes = on; }

  constructor(stage: Stage, private audio: Audio, private seed?: number) {
    this.view = new YetiView(stage, $('#mirror'));
    this.view.reset(this.sim);
    $('#ammo').append(...Array.from({ length: THROW_COST }, () => document.createElement('i')));
  }

  get active() { return !this.sim.over; }
  resized() { this.view.resize(); }

  /** The hut scene behind the menus. */
  menu(dt: number, m: Motion) {
    if (this.view.shot !== 'menu') { this.sim = new Sim(1); this.view.reset(this.sim); this.view.shot = 'menu'; }
    this.view.render(this.sim, m, dt);
  }

  /** Test entry: starts right before a scene. `auto` lets the bot steer. */
  skip: 'chase' | 'finale' | null = null; auto = false;
  private botState = { jumps: 0 };

  begin(quick: boolean) {
    this.sim = new Sim(this.seed ?? 1 + Math.floor(Math.random() * 40), this.route); // courses the bot is tested on
    this.view.reset(this.sim); this.view.shot = 'intro';
    this.outcome = null; this.overT = 0; this.wasClose = false; this.count = -1;
    this.clock = quick ? INTRO * 0.5 : 0; this.view.intro = 0;
    this.botState = { jumps: 0 };
    if (this.skip) { // no intro, and only once: playing again is a normal run
      const { chases } = this.route.shape;
      this.sim.skipTo(this.skip === 'chase' ? chases[0].from - 30 : this.route.length - 75, 7); this.clock = INTRO; this.view.shot = 'ride'; this.skip = null;
    }
    this.hud();
  }

  play(dt: number, real: Motion) {
    const { sim, view, audio } = this, m = this.auto ? { ...real, ...bot(sim, this.botState) } : real;
    if (this.clock < INTRO) { this.intro(dt, m); return; }
    const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < steps; i++) sim.step(dt / steps, m);
    sim.events.splice(0).forEach((e) => this.event(e));
    this.hud(); prompt(sim.over ? null : this.attack() ?? this.lesson());
    if (sim.over) {
      view.shot = 'end'; $('#danger').style.opacity = '0'; audio.ride(0, 0, 0);
      const before = this.overT; this.overT += dt;
      for (const [at, line] of LINES[sim.over]) if (before < at && this.overT >= at) { big(line, true); if (line) audio.mumble(at > 1); }
      if (this.overT > ENDING[sim.over].end) this.finish();
    } else audio.ride(sim.air ? sim.speed * 0.7 : sim.speed, sim.air ? 0 : Math.abs(sim.lean), 1 - Math.min(1, sim.gap / 30));
    view.render(sim, m, dt);
    if (view.steps !== this.step) { this.step = view.steps; if (!sim.over && sim.yetiEatT === 0) audio.stomp(Math.max(0, 1 - sim.gap / 22)); }
  }

  /** The one move that matters during a blow. */
  private attack(): Prompt {
    const k = this.sim.chase;
    if (!k) return null;
    if (k.phase !== 'warn' && k.phase !== 'strike') return k.phase === 'enter' ? ['lean', 'Yeti! Patrz na jego łapę'] : null;
    const now = k.phase === 'strike' || k.time - k.t < 0.75;
    return k.side < 0 ? ['right', 'Uciekaj w prawo!', now] : k.side > 0 ? ['left', 'Uciekaj w lewo!', now] : ['crouch', 'Schyl się!', now];
  }

  /** Straight to the results. */
  skipEnding() { if (this.sim.over && !this.outcome) { this.view.endT = Math.max(this.view.endT, ENDING[this.sim.over].eat + 0.5); this.finish(); } }

  still(m: Motion) { if (this.clock < INTRO) this.clock = INTRO; this.view.shot = 'ride'; this.view.render(this.sim, m, 0); }
  after(dt: number, m: Motion) { this.view.render(this.sim, m, dt); }

  private intro(dt: number, m: Motion) {
    const before = this.view.intro;
    this.clock += dt; this.view.intro = this.clock / INTRO;
    if (this.view.intro > 0.12 && before <= 0.12) this.audio.roar();
    const left = Math.ceil((INTRO - this.clock) / 0.75);
    if (left > 3) big(this.clock > 0.5 ? 'Kto zjadł mój oscypek?!' : '', true);
    else if (left !== this.count && left > 0) { this.count = left; big(String(left)); this.audio.tick(); }
    if (this.clock >= INTRO) { big(''); this.audio.tick(true); this.view.shot = 'ride'; }
    this.view.render(this.sim, m, dt);
  }

  private finish() {
    const { sim } = this, won = sim.over === 'finish'; this.view.panel = true; big('');
    this.outcome ??= {
      title: won ? 'Meta, i to z deserem!' : 'Yeti był szybszy',
      text: won ? `${num(sim.gap)} m przewagi na mecie. Cała ta pogoń poszła o słoik żurawiny.` : `Do mety zostało ${num(sim.route.length - sim.d)} m. Chciał się tylko podzielić, a Ty masz teraz własny śliniak.`,
      total: sim.total,
      rows: [['Dystans', num(sim.d) + ' m'], ['Oscypki', num(sim.cheese)], ['Triki', num(sim.tricks)], ['Upadki', num(sim.crashes + sim.falls)]],
    };
  }

  private event(e: SimEvent) {
    const { sim, audio } = this;
    this.view.handle(e, sim);
    switch (e.type) {
      case 'cheese': audio.cheese(sim.cheese); break;
      case 'jump': case 'ramp': audio.jump(); break;
      case 'land': audio.land(); break;
      case 'near': audio.near(); pop('O włos! +50'); break;
      case 'trick': audio.trick(); pop(`${NAMES[e.name]} +${e.points}`, 'gold'); break;
      case 'rail': audio.land(); pop('Ślizg!', 'gold'); break;
      case 'railed': audio.near(); if (e.points) pop(`Rura +${e.points}`, 'gold'); break;
      case 'throw': audio.throwIt(); pop('Smacznego, Yeti!', 'gold'); break;
      case 'yeti-close': audio.roar(); if (sim.cheese < THROW_COST) pop('Yeti tuż za Tobą!', 'bad'); break;
      case 'chase': audio.roar(); big('Yeti atakuje!', true); setTimeout(() => big(''), 1100); break;
      case 'chase-end': if (e.clean) { audio.trick(); pop('Bez draśnięcia! +200', 'gold'); } break;
      case 'warn': audio.growl(e.side === 0); break;
      case 'dodge': audio.whoosh(); audio.near(); pop(`Unik! +${e.points}`, 'gold'); break;
      case 'swiped': audio.whoosh(); audio.slap(); pop('Aua! Yeti bliżej', 'bad'); break;
      case 'fall': audio.whistle(); pop('Poza trasą!', 'bad'); break;
      case 'back': audio.land(); break;
      case 'crash': audio.crash(); if (e.by === 'sheep') { audio.sheep(); pop('Beee!', 'bad'); } else pop('Bęc!', 'bad'); break;
      case 'finish': audio.setMusic(false); audio.trick(); break;
      case 'caught': audio.setMusic(false); audio.roar(); break;
    }
  }

  /** Teaches one move at a time along the fixed first stretch of the course. */
  private lesson(): Prompt {
    const { sim } = this, d = sim.d;
    if (sim.crashT > 0 || sim.fallT > 0) return null;
    if (d > 84 && d < 128) return ['turn', 'Podskocz i obróć się bokiem', d > 96];
    if (d > 12 && d < 84) return ['lean', 'Przechyl się, żeby skręcać'];
    // The camera adds a delay, so "now" comes a little before the best moment.
    if (d > 140 && d < 190) return d > 190 - sim.speed && !sim.air ? ['jump', 'Teraz!', true] : ['jump', 'Kłoda: podskocz'];
    if (d > 212 && d < 266) return d > 266 - sim.speed * 1.3 ? ['crouch', 'Teraz!', true] : ['crouch', 'Gałąź: przysiądź'];
    if (d > 285 && d < 335) return ['lean', 'Najedź na skocznię'];
    if (d >= 335 && d < 375 && sim.air) return ['up', 'Ręce w górę: salto!', true];
    if (d > 372 && d < 425 && sim.cheese >= THROW_COST) return ['one', 'Jedna ręka w górę: rzut serem'];
    this.wasClose = sim.gap < 12 || (this.wasClose && sim.gap < 17);
    if (d > 425 && this.wasClose && sim.cheese >= THROW_COST && sim.yetiEatT === 0) return ['one', 'Rzuć mu oscypki!', true];
    if (sim.air && sim.h > 1.5 && !sim.trick && sim.vh > 2) return TRICKS[Math.floor(d / 60) % TRICKS.length];
    const rail = sim.items.find((o) => o.kind === 'rail' && o.d > d - RAIL && o.d < d + 34);
    if (rail) return sim.rail ? ['turn', 'Obróć się albo zeskocz'] : ['lean', 'Rura! Najedź na nią'];
    const drop = sim.route.shape.cliffs.find((c) => d > c.from - 45 && d < c.from + 25);
    if (drop) return ['lean', drop.side < 0 ? 'Przepaść z lewej!' : 'Przepaść z prawej!', true];
    return null;
  }

  private hud() {
    const { sim } = this;
    text('#score', num(sim.total)); text('#cheese', String(sim.cheese));
    text('#gap', sim.fallT > 0 ? 'Yeti się śmieje' : sim.yetiEatT > 0 ? 'Yeti je' : sim.chase ? `Przewaga ${Math.round(sim.chase.lead)} m` : `Yeti ${Math.round(sim.gap)} m`); $('#gap').className = (sim.chase?.lead ?? sim.gap) < 12 ? 'near' : '';
    const k = sim.chase, aim = k && (k.phase === 'warn' || k.phase === 'strike');
    $('#hud').classList.toggle('chase', !!k);
    // In a chase the picture itself is the warning: only the side the blow comes from lights up.
    $('#danger').style.opacity = k ? '0' : String(Math.max(0, 1 - sim.gap / 14) * 0.75);
    const threat = $('#threat'); threat.dataset.side = aim ? ['left', 'top', 'right'][k.side + 1] : '';
    threat.style.opacity = aim ? String(k.phase === 'strike' ? 1 : 0.35 + 0.65 * (k.t / k.time)) : '0';
    [...$('#ammo').children].forEach((c, i) => c.classList.toggle('on', sim.cheese > i));
    $('#rYou').style.left = `${sim.progress * 92}%`;
  }
}
