import { Level, recordAt } from '../level';
import type { Audio } from '../../engine/audio';
import { Motion, idleMotion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import { L } from '../../ui/i18n';
import type { Game, Outcome } from '../game';
import { bot } from './bot';
import { KICKER_W, RAIL, ROUTES, kickerSize } from './course';
import { Reel, Shape } from './reel';
import { SPLAT, Sim, SimEvent, THROW_COST, Trick } from './sim';
import { Tape, advance } from './tape';
import { CHEER, ENDING, YetiView } from './view';

const INTRO = 4.8;
/** What is said in the last scene, and when. */
const lines = () => L({
  finish: [[0.1, 'META! Uciekłeś!'], [2.6, '„Uff… poddaję się. Wygrywasz.”'], [4.7, '„Chciałem tylko… dać żurawinę do sera.”'], [6.5, '„Smacznego. Należy się.”']],
  caught: [[0.1, ''], [0.8, '„MAM CIĘ!”'], [3.3, '„Tyle biegłem… a sam jeść nie lubię.”'], [5.4, '„Masz, pół dla Ciebie.”'], [7.1, '„Smacznego!”']],
} as const, {
  finish: [[0.1, 'FINISH! You got away!'], [2.6, '“Phew… I give up. You win.”'], [4.7, '“I only wanted… to bring you cranberry jam.”'], [6.5, '“Enjoy. You earned it.”']],
  caught: [[0.1, ''], [0.8, '“GOTCHA!”'], [3.3, '“All that running… and I hate eating alone.”'], [5.4, '“Here, half is yours.”'], [7.1, '“Bon appetit!”']],
} as const);
const trickName = (t: Trick) => L({ flip: 'Salto', spin: 'Obrót 360', half: 'Obrót 180', grab: 'Grab' }, { flip: 'Backflip', spin: '360 spin', half: '180 spin', grab: 'Grab' })[t];

const tricks = (): Prompt[] => [['up', L('Ręce w górę: salto!', 'Arms up: backflip!'), true], ['turn', L('Obróć się: 180!', 'Turn sideways: 180!'), true], ['wide', L('Ręce szeroko: 360!', 'Arms wide: 360!'), true], ['crouch', L('Przysiądź: grab!', 'Crouch: grab!'), true]];

export class YetiRun implements Game {
  readonly id = 'yeti';
  private route = ROUTES.forest;
  level: Level = 'normal';
  get record() { return recordAt(this.route === ROUTES.forest ? 'yeti' : this.route.id, this.free ? 'normal' : this.level); }
  pick(id: keyof typeof ROUTES) { this.route = ROUTES[id]; }
  sim = new Sim(1);
  outcome: Outcome | null = null;
  private view: YetiView;
  private clock = INTRO;
  private count = -1;
  private overT = 0;
  private wasClose = false;
  private step = 0; private smashed = 0;
  set shakes(on: boolean) { this.view.shakes = on; }

  constructor(private stage: Stage, private audio: Audio, private seed?: number) {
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
  skip: 'chase' | 'paw' | 'finale' | null = null; auto = false;
  private botState = { jumps: 0 };

  begin(quick: boolean) {
    const seed = this.seed ?? 1 + Math.floor(Math.random() * 40); // courses the bot is tested on
    this.sim = new Sim(seed, this.route, this.level); this.tape = new Tape(seed, this.route, null, this.level); this.view.panel = false;
    this.view.reset(this.sim); this.view.shot = 'intro';
    this.outcome = null; this.overT = 0; this.wasClose = false; this.count = -1;
    this.clock = quick ? INTRO * 0.5 : 0; this.view.intro = 0;
    this.botState = { jumps: 0 };
    if (this.free) { this.clock = INTRO - 2.25; this.view.shot = 'ride'; } // nobody to run from: just 3, 2, 1
    $('#hud').classList.toggle('free', this.free);
    if (this.skip && !this.free) { // no intro, and only once: playing again is a normal run
      const { chases } = this.route.shape;
      const start = { d: this.skip === 'finale' ? this.route.length - 75 : chases[0].from - 30, cheese: 7, gap: this.skip === 'paw' ? 9 : undefined };
      this.tape = new Tape(seed, this.route, start, this.level); this.sim.skipTo(start.d, start.cheese, start.gap); this.clock = INTRO; this.view.shot = 'ride'; this.skip = null;
    }
    this.hud();
  }

  play(dt: number, real: Motion) {
    const { sim, view, audio } = this, m = this.auto ? { ...real, ...bot(sim, this.botState) } : real;
    if (this.clock < INTRO) { this.intro(dt, m); return; }
    if (!sim.over) this.tape.add(dt, m);
    advance(sim, dt, m);
    sim.events.splice(0).forEach((e) => this.event(e));
    this.hud(); prompt(sim.over ? null : this.attack() ?? this.lesson());
    if (sim.over) {
      view.shot = 'end'; $('#danger').style.opacity = '0';
      const before = this.overT; this.overT += dt;
      for (const [at, line] of this.script) if (before < at && this.overT >= at) { big(line, true); if (line.startsWith(L('„', '“'))) audio.mumble(at > 1); }
      if (this.overT > this.curtain) this.finish();
    }
    view.render(sim, m, dt); this.noise(sim);
  }

  private noise(sim: Sim) {
    const { audio, view } = this;
    if (sim.over) audio.ride(0, 0, 0); else audio.ride(sim.air ? sim.speed * 0.7 : sim.speed, sim.air ? 0 : Math.abs(sim.lean), this.free ? 0 : 1 - Math.min(1, sim.gap / 30));
    if (view.smashes !== this.smashed) { this.smashed = view.smashes; if (!sim.over) audio.smash(Math.max(0.25, 1 - sim.gap / 40), !!sim.route.shape.ice); }
    if (view.steps !== this.step) { this.step = view.steps; if (!sim.over && !this.free && sim.yetiEatT === 0) audio.stomp(Math.max(0, 1 - sim.gap / 22)); }
  }

  private get free() { return !!this.route.shape.free; }
  /** What is said, and when the results come. */
  private get script() { const over = this.sim.over!; return this.sim.route.shape.free ? [[0.1, L('Czysta jazda!', 'What a ride!')]] as const : lines()[over]; }
  private get curtain() { return this.sim.route.shape.free ? CHEER : ENDING[this.sim.over!].end; }

  /** The ride as the player's moves, for the clip. */
  tape = new Tape(1, ROUTES.forest);
  /** Starts making a clip. Call its `frame` instead of `after` until it is done. */
  film(shape: Shape, done: (clip: Blob | null) => void) {
    const over = (clip: Blob | null) => { this.restore(); done(clip); };
    return new Reel(this.stage, this.view, this.audio, this.tape, shape, { sound: (e, sim) => this.sound(e, sim), noise: (sim) => this.noise(sim), label: (e) => this.label(e), line: (_, t) => this.script.filter(([at]) => at <= t).at(-1)?.[1] ?? '' }, over);
  }
  /** Back to the two of them eating. */
  private restore() { const { view, sim } = this; view.reset(sim); view.resize(); view.shot = 'end'; view.handle({ type: sim.over! }, sim); view.panel = true; for (let t = 0; t < ENDING[sim.over!].eat + 1; t += 1 / 30) view.render(sim, this.still0, 1 / 30, false); }
  private still0 = idleMotion();
  /** Test entry: a whole ride by the bot, with one fall, straight to the results. */
  demo(seed = 7) {
    this.sim = new Sim(seed, this.route); this.tape = new Tape(seed, this.route); const st = { jumps: 0 }, { left, right } = idleMotion(), up = { upper: { x: 0.1, y: 1 }, lower: { x: 0, y: 1 } };
    const { sim } = this, clumsy = sim.items.find((o) => o.kind === 'log' && o.d > 850);
    while (!sim.over) {
      const c = bot(sim, st), off = clumsy && sim.d > clumsy.d - 30 && sim.d < clumsy.d + 8, m = { ...c, ...(off ? { jumps: 0, hops: 0 } : {}), left: c.armsUp ? up : left, right: c.armsUp ? up : right };
      this.tape.add(1 / 60, m); advance(sim, 1 / 60, m);
    }
    sim.events.length = 0; this.outcome = null; this.overT = 99; this.restore(); this.finish();
  }

  /** The one move that matters during a blow. */
  private attack(): Prompt {
    const { chase: k, lob: b, x } = this.sim;
    if (b) { const off = x - b.x, to = Math.abs(off) > 0.4 ? off : -b.x; return Math.abs(off) > SPLAT + 0.4 ? null : to > 0 ? ['right', L('Śnieżka! Uciekaj w prawo', 'Snowball! Dodge right'), true] : ['left', L('Śnieżka! Uciekaj w lewo', 'Snowball! Dodge left'), true]; }
    if (!k) return null;
    if (k.phase !== 'warn' && k.phase !== 'strike') return k.phase === 'enter' ? ['lean', L('Yeti! Patrz na jego łapę', 'Yeti! Watch his paw')] : null;
    const now = k.phase === 'strike' || k.time - k.t < 0.75;
    return k.side < 0 ? ['right', L('Uciekaj w prawo!', 'Dodge right!'), now] : k.side > 0 ? ['left', L('Uciekaj w lewo!', 'Dodge left!'), now] : ['crouch', L('Schyl się!', 'Duck!'), now];
  }

  /** Straight to the results. */
  cut() { this.skipEnding(); }
  skipEnding() { if (this.sim.over && !this.outcome) { this.view.endT = Math.max(this.view.endT, ENDING[this.sim.over].eat + 0.5); this.finish(); } }

  still(m: Motion) { if (this.clock < INTRO) this.clock = INTRO; this.view.shot = 'ride'; this.view.render(this.sim, m, 0); }
  after(dt: number, m: Motion) { this.view.render(this.sim, m, dt); }

  private intro(dt: number, m: Motion) {
    const before = this.view.intro;
    this.clock += dt; this.view.intro = this.clock / INTRO;
    if (!this.free && this.view.intro > 0.12 && before <= 0.12) this.audio.roar();
    const left = Math.ceil((INTRO - this.clock) / 0.75);
    if (left > 3) big(this.clock > 0.5 ? L('Kto zjadł mój oscypek?!', 'Who ate my cheese?!') : '', true);
    else if (left !== this.count && left > 0) { this.count = left; big(String(left)); this.audio.tick(); }
    if (this.clock >= INTRO) { big(''); this.audio.tick(true); this.view.shot = 'ride'; }
    this.view.render(this.sim, m, dt);
  }

  private finish() {
    const { sim } = this, won = sim.over === 'finish'; this.view.panel = true; big('');
    if (this.free) { this.outcome ??= { title: L('Czysta jazda!', 'What a ride!'), text: L('Nikt nie gonił, nikt nie złapał. Yeti ogląda z tarasu i zazdrości.', 'Nobody chasing, nobody caught. The Yeti watches from the terrace, jealous.'), total: sim.total, rows: [[L('Triki', 'Tricks'), num(sim.tricks)], [L('Najlepszy skok', 'Best air'), num(sim.bestAir) + L(' pkt', ' pts')], [L('Rury', 'Rails'), num(sim.rails)], [L('Oscypki', 'Cheeses'), num(sim.cheese)]] }; return; }
    this.outcome ??= {
      title: won ? L('Meta, i to z deserem!', 'Finished, with dessert!') : L('Yeti był szybszy', 'The Yeti was faster'),
      text: won ? L(`${num(sim.gap)} m przewagi na mecie. Cała ta pogoń poszła o słoik żurawiny.`, `You won by ${num(sim.gap)} m. All that chasing over a jar of cranberry jam.`) : L(`Do mety zostało ${num(sim.route.length - sim.d)} m. Chciał się tylko podzielić, wystarczyło poczekać.`, `${num(sim.route.length - sim.d)} m short of the finish. He only wanted to share. You could have waited.`),
      total: sim.total,
      rows: [[L('Dystans', 'Distance'), num(sim.d) + ' m'], [L('Oscypki', 'Cheeses'), num(sim.cheese)], [L('Triki', 'Tricks'), num(sim.tricks)], [L('Upadki', 'Falls'), num(sim.crashes + sim.falls)]],
    };
  }

  private event(e: SimEvent) {
    this.view.handle(e, this.sim); this.sound(e, this.sim);
    const l = this.label(e); if (l) pop(l.text, l.cls);
    if (e.type === 'chase') { big(L('Yeti atakuje!', 'Yeti attack!'), true); setTimeout(() => big(''), 1100); }
  }

  /** What to call it, on the screen and in the clip. */
  private label(e: SimEvent): { text: string; cls: string } | null {
    const say = (text: string, cls = '') => ({ text, cls });
    switch (e.type) {
      case 'near': return say(L('O włos! +50', 'Close shave! +50'));
      case 'trick': return say(`${trickName(e.name)} +${e.points}`, 'gold');
      case 'pop': return e.timed > 0.85 ? say(L('Idealne wybicie!', 'Perfect pop!'), 'gold') : e.timed > 0.5 ? say(L('Dobre wybicie', 'Good pop')) : e.timed ? say(e.early ? L('Za wcześnie', 'Too early') : L('Za późno', 'Too late')) : say(L('Bez wybicia: niski lot', 'No jump: low flight'));
      case 'rail': return say(L('Ślizg!', 'Grind!'), 'gold');
      case 'railed': return e.points ? say(L('Rura', 'Rail') + ` +${e.points}`, 'gold') : null;
      case 'throw': return say(L('Smacznego, Yeti!', 'Dinner is served, Yeti!'), 'gold');
      case 'yeti-close': return this.sim.cheese < THROW_COST ? say(L('Yeti tuż za Tobą!', 'Yeti right behind you!'), 'bad') : null;
      case 'chase-end': return e.clean ? say(L('Bez draśnięcia! +200', 'Not a scratch! +200'), 'gold') : null;
      case 'splash': return e.points ? say(L('Pudło!', 'Missed!') + ` +${e.points}`, 'gold') : null;
      case 'dodge': return say(L('Unik!', 'Dodged!') + ` +${e.points}`, 'gold');
      case 'swiped': return say(e.lost ? L(`Aua! Yeti bliżej o ${e.lost} m`, `Ouch! Yeti is ${e.lost} m closer`) : L('Aua!', 'Ouch!'), 'bad');
      case 'fall': return say(L('Poza trasą!', 'Off the map!'), 'bad');
      case 'crash': return say(e.by === 'sheep' ? L('Beee!', 'Baaa!') : e.by === 'crack' ? L('Hop do szczeliny!', 'Down the crevasse!') : e.by === 'rail' ? L('Rura z boku? Auć!', 'Rail from the side? Ouch!') : e.by === 'snowball' ? L('Oberwałeś śnieżką!', 'Snowballed!') : e.by === 'net' ? L('Zaplątany w siatkę!', 'Tangled in the net!') : e.by === 'drift' ? L('Zaspa!', 'Snowdrift!') : L('Bęc!', 'Splat!'), 'bad');
      default: return null;
    }
  }

  private sound(e: SimEvent, sim: Sim) {
    const { audio } = this;
    switch (e.type) {
      case 'cheese': audio.cheese(sim.cheese); break;
      case 'jump': case 'ramp': audio.jump(); break;
      case 'trip': audio.land(); break;
      case 'land': case 'rail': case 'back': audio.land(); break;
      case 'near': case 'railed': audio.near(); break;
      case 'trick': audio.trick(); break;
      case 'throw': audio.throwIt(); break;
      case 'yeti-close': case 'chase': audio.roar(); break;
      case 'chase-end': if (e.clean) audio.trick(); break;
      case 'warn': audio.growl(e.side === 0); break;
      case 'lob': audio.growl(true); break;
      case 'splash': audio.whoosh(); audio.land(); if (e.points) audio.near(); break;
      case 'dodge': audio.whoosh(); audio.near(); break;
      case 'swiped': audio.whoosh(); audio.slap(); break;
      case 'fall': audio.whistle(); break;
      case 'crash': audio.crash(); if (e.by === 'sheep') audio.sheep(); else if (e.by === 'crack') audio.whistle(); break;
      case 'finish': audio.setMusic(false); audio.trick(); break;
      case 'caught': audio.setMusic(false); audio.roar(); break;
    }
  }

  /** Teaches one move at a time along the fixed first stretch of the course. */
  private lesson(): Prompt {
    const { sim } = this, d = sim.d;
    if (sim.crashT > 0 || sim.fallT > 0) return null;
    const ramp = sim.items.find((o) => o.kind === 'ramp' && !o.passed && o.d > d && o.d - d < sim.speed * 0.8 && Math.abs(o.x - sim.x) < KICKER_W * kickerSize(o));
    if (ramp && !sim.air) return ['jump', L('Wybij się na krawędzi', 'Jump at the edge'), (ramp.d - d) / sim.speed < 0.25];
    if (sim.tired > 0.4 && sim.crouch > 0.35 && !sim.chase && !sim.items.some((o) => o.kind === 'arch' && !o.passed && o.d > d && o.d - d < sim.speed * 1.5)) return ['stand', L('Nogi palą! Wstań na chwilę', 'Burning legs! Stand up for a moment')];
    if (!this.free) {
    if (d > 84 && d < 128) return ['turn', L('Podskocz i obróć się bokiem', 'Jump and turn sideways'), d > 96];
    if (d > 12 && d < 84) return ['lean', L('Przechyl się, żeby skręcać', 'Lean to steer')];
    // The camera adds a delay, so "now" comes a little before the best moment.
    if (d > 140 && d < 190) return d > 190 - sim.speed && !sim.air ? ['jump', L('Teraz!', 'Now!'), true] : ['jump', sim.route.shape.ice ? L('Szczelina: podskocz', 'Crevasse ahead: jump') : L('Kłoda: podskocz', 'Log ahead: jump')];
    if (d > 212 && d < 266) return d > 266 - sim.speed * 1.3 ? ['crouch', L('Teraz!', 'Now!'), true] : ['crouch', sim.route.shape.ice ? L('Lodowy most: przysiądź', 'Ice bridge ahead: crouch') : L('Gałąź: przysiądź', 'Branch ahead: crouch')];
    if (d > 285 && d < 335) return ['lean', L('Najedź na skocznię', 'Ride onto the ramp')];
    if (d >= 335 && d < 375 && sim.air) return ['up', L('Ręce w górę: salto!', 'Arms up: backflip!'), true];
    if (d > 372 && d < 425 && sim.cheese >= THROW_COST) return ['one', L('Jedna ręka w górę: rzut serem', 'One arm up: throw some cheese')];
    this.wasClose = sim.gap < 12 || (this.wasClose && sim.gap < 17);
    if (d > 425 && this.wasClose && sim.cheese >= THROW_COST && sim.yetiEatT === 0) return ['one', L('Rzuć mu oscypki!', 'Throw him some cheese!'), true];
    } else if (d < 84) return ['lean', L('Jedź, gdzie chcesz: skocznie i rury', 'Ride where you like: ramps and rails')];
    if (sim.air && sim.h > 1.5 && !sim.trick && sim.vh > 2) return tricks()[Math.floor(d / 60) % 4];
    const rail = sim.items.find((o) => o.kind === 'rail' && o.d > d - RAIL && o.d < d + 34);
    if (rail) return sim.d > rail.d + 1 && !sim.rail ? ['jump', L('Wskocz na rurę. Z boku nie wjedziesz', 'Jump onto the rail. You cannot ride in from the side'), true] : sim.rail ? ['turn', L('Obróć się albo zeskocz', 'Spin, or hop off')] : ['lean', L('Rura! Najedź na nią od przodu', 'A rail! Ride onto it from the front')];
    const drop = sim.route.shape.cliffs.find((c) => d > c.from - 45 && d < c.from + 25);
    if (drop) return ['lean', drop.side < 0 ? L('Przepaść z lewej!', 'Cliff on the left!') : L('Przepaść z prawej!', 'Cliff on the right!'), true];
    return null;
  }

  private hud() {
    const { sim } = this;
    text('#score', num(sim.total)); text('#cheese', String(sim.cheese));
    text('#gap', sim.fallT > 0 ? L('Yeti się śmieje', 'Yeti is laughing') : sim.yetiEatT > 0 ? L('Yeti je', 'Yeti is eating') : `Yeti ${Math.round(sim.gap)} m`); $('#gap').className = sim.gap < 12 ? 'near' : '';
    const k = sim.chase, aim = k && (k.phase === 'warn' || k.phase === 'strike');
    $('#hud').classList.toggle('chase', !!k);
    // In a chase the picture itself is the warning: only the side the blow comes from lights up.
    $('#danger').style.opacity = k || this.free ? '0' : String(Math.max(0, 1 - sim.gap / 14) * 0.75);
    const threat = $('#threat'); threat.dataset.side = aim ? ['left', 'top', 'right'][k.side + 1] : '';
    threat.style.opacity = aim ? String(k.phase === 'strike' ? 1 : 0.35 + 0.65 * (k.t / k.time)) : '0';
    [...$('#ammo').children].forEach((c, i) => c.classList.toggle('on', sim.cheese > i));
    $('#rYou').style.left = `${sim.progress * 92}%`;
  }
}
