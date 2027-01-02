import { L } from '../../ui/i18n';
import type { Audio } from '../../engine/audio';
import { Motion, idleMotion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { $, Prompt, big, num, pop, prompt, text } from '../../ui/dom';
import type { Game, Outcome } from '../game';
import { HILLS, Hill } from './hill';
import { speak } from '../../ui/speaker';
import { JumpEvent, JumpSim, RISE, ROUNDS, RivalJump } from './sim';
import { Level, recordAt } from '../level';
import { LOSS, Moment, Talk } from './talk';
import { JumpView } from './view';

const judges = () => ['Yeti', L('Babcia Halina', 'Grandma Halina'), L('Owca Dolores', 'Dolores the Sheep')];

const nth = (n: number) => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');

export class SkiJump implements Game {
  readonly id = 'jump';
  sim = new JumpSim(1);
  outcome: Outcome | null = null;
  private view!: JumpView;
  private ticked = false;
  /** A rival whose jump is being shown, and which one. */
  private guest: RivalJump | null = null; private who = -1; private after2 = 0; private idle = idleMotion();
  private talk = new Talk(); private talkT = 0; private busy = 0; private wobbled = false; private far = false; private guess = 0; private guessT = 0;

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
  /** Named anew when the contest went from three jumps to two. */
  get record() { return recordAt({ big: 'jump2', mammoth: 'fly2', giant: 'giant2' }[this.hill.shape.id], this.level); }
  level: Level = 'normal';
  /** Whether the others' jumps are shown before the player's. They jump and score either way. */
  rivals = true;

  get active() { return !this.sim.over; }
  resized() { this.view.resized(); }

  /** @param quick another go: whoever has just jumped needs no trial */
  begin(quick = false) {
    this.sim = new JumpSim(this.seed ?? Math.floor(Math.random() * 1e6), this.hill, -1, !quick, this.level);
    this.outcome = null; this.ticked = false; $('#notes').hidden = $('#why').hidden = true; big(''); this.talk = new Talk(this.sim.seed % 2); this.talkT = this.busy = 0; text('#talk', '');
    if (quick) { this.invite(); this.say('hello'); } else { this.guest = null; this.say('trial'); }
    this.hud();
  }

  /** The best of the others goes first: the player sees how it is done, or skips it. */
  private invite() {
    if (!this.rivals) { this.guest = null; this.say('bar'); return; }
    this.who = this.sim.star; const g = this.guest = this.sim.rival(this.who); this.after2 = 0; this.wobbled = this.far = false;
    while (g.phase !== 'run' || g.toLip > 2.4) g.step(1 / 60); g.events.length = 0; // nobody has to watch the whole in-run
  }
  get skippable() { return !!this.guest || (this.sim.phase === 'scores' && this.sim.t > 1 && !this.sim.over); }
  cut() { if (!this.guest) { this.sim.hurry(); return; } this.guest = null; this.ticked = this.wobbled = this.far = false; this.busy = 0; big(''); prompt(null); this.say('bar'); }

  private say(k: Moment, name = '', metres = '') {
    if (this.busy > 0 && !['fall', 'short', 'landGood', 'landOk', 'landShort', 'perfect', 'soar'].includes(k)) return;
    const l = this.talk.say(k, name, metres), e = $('#talk'), b = document.createElement('b'); b.textContent = l.who + ':'; e.replaceChildren(b, l.text);
    this.talkT = 2.4 + l.text.length * 0.03; this.busy = 1.5; if (!this.audio.muted) speak(l.text, l.second, l.urgent);
  }
  private chatter(dt: number, s: JumpSim) {
    this.busy -= dt; if ((this.talkT -= dt) <= 0) $('#talk').textContent = '';
    if (s.phase !== 'fly') return;
    if (!this.wobbled && Math.abs(s.tilt) > 0.55) { this.wobbled = true; this.say('wobble'); }
    if (!this.far && s.hill.measured(s.s) > s.hill.k * 0.86 && s.toGround > 1) { this.far = true; this.say('far'); }
  }
  /** What both the player's and a rival's landing bring: the stand, the board and the microphone. */
  private landed(s: JumpSim) {
    const { audio } = this, j = s.last!, r = j.length / s.hill.k, metres = num(j.length, 1);
    if (j.short) { big(L('Upadek na rozbiegu', 'Fell on the in-run')); audio.crash(); audio.gasp(); this.say('short'); return; }
    big(metres + ' m');
    if (j.fell) { audio.crash(); audio.gasp(); this.say('fall'); } else { audio.land(); audio.crowd(Math.min(1, r / 1.1)); if (r > 0.95) audio.bells(Math.min(1, r - 0.4)); this.say(r > 1.12 ? 'landGood' : r > 0.9 ? 'landOk' : 'landShort', '', metres); }
  }
  /** One frame of somebody else's jump. */
  private watch(dt: number) {
    const g = this.guest!, steps = Math.max(1, Math.ceil(dt * 60 - 0.01)), name = this.sim.rivals[this.who].name;
    for (let i = 0; i < steps; i++) g.step(dt / steps);
    for (const e of g.events.splice(0)) {
      this.view.handle(e, g);
      if (e === 'takeoff') { this.audio.jump(); if (this.talkT < 1) this.say('guest', name); } else if (e === 'soar') this.say('soar'); else if (e === 'land' || e === 'fall') this.landed(g);
    }
    if (g.jumps.length && (this.after2 += dt) > 3.4) { this.cut(); return; }
    this.audio.ride(g.speed || Math.hypot(g.vs, g.vy), g.phase === 'run' ? 0.5 : 0, 0.1); this.chatter(dt, g); prompt(null);
    text('#jRound', `${L('Skacze', 'Now jumping')}: ${name}`); text('#jTotal', num(this.sim.rivals[this.who].points)); text('#jSpeed', g.jumps.length ? num(g.last!.length, 1) : g.phase === 'fly' ? num(g.hill.measured(g.s)) : num(g.speed * 3.6)); text('#jUnit', g.phase === 'run' ? 'km/h' : L('metrów', 'metres'));
    $('#balance').style.opacity = '0'; $('#wind').style.visibility = 'hidden';
    this.view.render(g, this.idle, dt, this.who);
  }

  play(dt: number, m: Motion) {
    if (this.guest) { this.sim.meet(m.jumps); this.watch(dt); return; }
    const { sim, audio } = this, steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < steps; i++) sim.step(dt / steps, m);
    sim.events.splice(0).forEach((e) => this.event(e)); this.talkT = sim.over ? 0 : this.talkT;
    if (this.guest) return; // the next one is already on the bar
    this.chatter(dt, sim); this.hud(dt); prompt(sim.over ? null : this.hint()); const up = $('#updraft'), rising = sim.phase === 'fly' && (sim.updraft > 0 || sim.carried > 0);
    up.hidden = !rising; if (rising) { up.classList.toggle('on', sim.carried > 0); up.style.setProperty('--left', String(sim.carried || sim.updraft / RISE)); }
    if (sim.phase === 'run' && sim.toLip < 0.62 && !this.ticked) { this.ticked = true; audio.tick(true); }
    audio.ride(sim.phase === 'scores' || sim.over ? 0 : sim.speed || Math.hypot(sim.vs, sim.vy), sim.phase === 'run' || sim.phase === 'slide' ? 0.5 : 0, sim.phase === 'run' ? 0.6 : 0.1);
    this.view.render(sim, m, dt);
  }

  still(m: Motion) { if (this.guest) this.view.render(this.guest, this.idle, 0, this.who); else this.view.render(this.sim, m, 0); }
  after(dt: number, m: Motion) { this.view.render(this.sim, m, dt); }

  private hint(): Prompt {
    const { sim } = this, keys = !!document.body.dataset.keys, key = (k: string) => (keys ? ` (${k})` : '');
    const t = sim.trial, step = (n: number, pl: string, en: string) => (t ? `${n}/4 ${L(pl, en)}: ` : '');
    if (sim.phase === 'gate') return ['crouch', step(1, 'Najazd', 'In-run') + L(`Przysiądź, żeby ruszyć${key('strzałka w dół')}`, `Crouch to set off${key('down arrow')}`), sim.t > 1];
    if (sim.phase === 'run') return sim.toLip < 0.62 ? ['jump', step(2, 'Wybicie', 'Take-off') + (t ? L(`teraz!${key('spacja')}`, `now!${key('space')}`) : L(`Wybij się!${key('spacja')}`, `Jump!${key('space')}`)), true] : ['crouch', step(1, 'Najazd', 'In-run') + L('Nisko! Czekaj na próg', 'Stay low! Wait for the edge')];
    if (sim.phase !== 'fly') return null;
    if (sim.toGround < 1.15 && sim.t > 1.2) return ['crouch', step(4, 'Lądowanie', 'Landing') + L(`Ugnij kolana!${key('strzałka w dół')}`, `Bend your knees!${key('down arrow')}`), true];
    if (sim.updraft > 0) return ['up', keys ? L('Łap noszenie! (spacja)', 'Catch the rising air! (space)') : L('Podskocz lub ręce w górę!', 'Jump or arms up!'), true];
    if (Math.abs(sim.tilt) > 0.22) return [sim.tilt > 0 ? 'left' : 'right', step(3, 'Lot', 'Flight') + (sim.tilt > 0 ? L(`Przechyl się w lewo${key('←')}`, `Lean left${key('←')}`) : L(`Przechyl się w prawo${key('→')}`, `Lean right${key('→')}`)), Math.abs(sim.tilt) > 0.5];
    return t ? ['stand', step(3, 'Lot', 'Flight') + L('stój prosto i czekaj', 'stand straight and wait')] : null;
  }

  private event(e: JumpEvent) {
    const { sim, audio } = this;
    this.view.handle(e, sim);
    if (e === 'gate') { $('#notes').hidden = $('#why').hidden = true; big(''); if (sim.trial) { this.busy = 0; this.say('bar'); return; } this.invite(); if (this.guest) this.say('guest', sim.rivals[this.who].name); }
    else if (e === 'go') { audio.select(); $('#notes').hidden = true; this.ticked = false; }
    else if (e === 'takeoff') audio.jump();
    else if (e === 'push') {
      const push = sim.push!; pop(push > 0.9 ? L('Idealne wybicie!', 'Perfect take-off!') : push > 0.6 ? L('Dobre wybicie', 'Good take-off') : L('Słabe wybicie', 'Weak take-off'), push > 0.9 ? 'gold' : ''), this.say(push > 0.85 ? 'perfect' : 'weak');
    } else if (e === 'early') { audio.jump(); pop(L('Za wcześnie!', 'Too early!'), 'bad'); this.say('early'); }
    else if (e === 'flap') audio.throwIt();
    else if (e === 'missed') pop(L('Bez wybicia!', 'You forgot to jump!'), 'bad'), this.say('missed');
    else if (e === 'updraft') audio.beep(880);
    else if (e === 'soar') { audio.whoosh(); audio.trick(); pop(L('Niesie!', 'Lift!') + ` +${Math.max(1, Math.round(sim.gained))} m`, 'gold'); this.say('soar'); }
    else if (e === 'gust') { audio.near(); if (sim.round + sim.airT > 1.2) this.say('gust'); }
    else if (e === 'land') { this.landed(sim); const k = sim.last!.telemark; pop(k === 1 ? 'Telemark!' : k ? L('Prawie telemark', 'Nearly a telemark') : L('Lądowanie na dwie nogi', 'Two-footed landing'), k === 1 ? 'gold' : ''); }
    else if (e === 'fall') { this.landed(sim); pop(L('Gleba!', 'Wipeout!'), 'bad'); }
    else if (e === 'scores') {
      big(''); audio.select();
      const j = sim.last!;
      $('#notes').replaceChildren(...judges().map((n, i) => {
        const c = document.createElement('div'), b = document.createElement('b'); b.textContent = num(j.notes[i], 1); c.append(b, n); return c;
      }));
      $('#notes').hidden = sim.trial;
      this.explain(); this.busy = 0; this.say(sim.retry ? 'retry' : sim.trial ? 'tried' : j.fell ? 'down' : sim.table[0].you ? 'lead' : 'behind');
    } else if (e === 'over') this.finish();
  }

  private finish() {
    const { sim } = this, table = sim.table, place = table.findIndex((r) => r.you) + 1;
    $('#notes').hidden = $('#why').hidden = true; text('#talk', ''); if (place === 1) this.audio.trick();
    const best = Math.max(...sim.jumps.map((j) => j.length));
    this.outcome = {
      title: place === 1 ? L('Złoto!', 'Gold!') : place <= 3 ? L(`${place}. miejsce, podium!`, `${nth(place)} place, podium!`) : L(`${place}. miejsce`, `${nth(place)} place`),
      text: place === 1 ? L(`Najdłuższy skok: ${num(best, 1)} m. Yeti żąda powtórki.`, `Longest jump: ${num(best, 1)} m. The Yeti demands a recount.`) : place === 6 ? L(`Najdłuższy skok: ${num(best, 1)} m. Wygrała nawet owca.`, `Longest jump: ${num(best, 1)} m. Even the sheep beat you.`) : L(`Najdłuższy skok: ${num(best, 1)} m. Wygrywa ${table[0].name}.`, `Longest jump: ${num(best, 1)} m. The winner: ${table[0].name}.`),
      total: sim.total, ranking: true,
      rows: table.map((r, i) => [`${i + 1}. ${r.name}`, num(r.points), r.you]),
    };
  }

  /** Where the metres came from and where they went. */
  private explain() {
    const j = this.sim.last!, p = j.parts, list = document.createElement('dl'), tip = document.createElement('p');
    for (const [name, v] of [[L('Najazd', 'In-run'), p.tuck], [L('Wybicie', 'Take-off'), p.push], [L('Równowaga', 'Balance'), p.balance], [L('Noszenie', 'Rising air'), p.air]] as const) {
      const r = Math.round(v), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = name; b.textContent = `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)} m`; b.className = r < -3 ? 'less' : r > 0 ? 'more' : ''; list.append(a, b);
    }
    tip.textContent = LOSS(j)[0]; const head = document.createElement('p'); head.textContent = this.sim.retry ? L('Skok próbny: spróbuj jeszcze raz', 'Trial jump: try again') : L('Skok próbny: nie liczy się', 'Trial jump: does not count'); head.className = 'head';
    $('#why').replaceChildren(...(this.sim.trial ? [head] : []), ...(j.short ? [] : [list]), tip); $('#why').hidden = false;
  }

  private hud(dt = 0) {
    const { sim } = this, fly = sim.phase === 'fly';
    text('#jRound', sim.trial ? L('Skok próbny', 'Trial jump') : `${L('Skok', 'Jump')} ${Math.min(ROUNDS, sim.round + (sim.phase === 'slide' || sim.phase === 'scores' ? 0 : 1))} ${L('z', 'of')} ${ROUNDS}`);
    text('#jTotal', num(sim.total)); const edge = $('#edge'), near = sim.trial && sim.phase === 'run' && sim.toLip < 2.4; edge.hidden = !near; if (near) edge.style.setProperty('--at', String(1 - sim.toLip / 2.4));
    const landed = sim.phase === 'slide' || sim.phase === 'scores' || sim.over;
    text('#jSpeed', landed ? num(sim.last!.length, 1) : fly ? num(sim.hill.measured(sim.s)) : num(sim.speed * 3.6)); if (fly && (this.guessT -= dt) <= 0) { this.guessT = 0.15; this.guess = Math.round(sim.forecast()); }
    text('#jUnit', fly ? L(`m, zanosi się na ${this.guess}`, `m, heading for ${this.guess}`) : landed ? L('metrów', 'metres') : 'km/h');
    $('#balance').style.opacity = fly ? '1' : '0';
    $('#balance i').style.left = `${50 + sim.tilt * 46}%`; $('#balance i').className = Math.abs(sim.tilt) > 0.6 ? 'bad' : '';
    text('#wind', fly && Math.abs(sim.wind) > 0.2 ? (sim.wind > 0 ? L('wiatr →', 'wind →') : L('← wiatr', '← wind')) : '');
    $('#wind').style.visibility = fly ? '' : 'hidden';
  }
}
