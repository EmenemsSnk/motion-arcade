import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-ext-500.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-ext-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow-condensed/latin-ext-800-italic.css';
import './style.css';
import { Audio } from './engine/audio';
import { startKeyboardPose } from './engine/keyboardPose';
import { CalibrationHint, Landmark, MotionTracker } from './engine/motion';
import { PoseSource, openCamera, startCameraPose } from './engine/pose';
import { LENGTH } from './games/yeti-run/course';
import { Sim, SimEvent, THROW_COST } from './games/yeti-run/sim';
import { YetiView } from './games/yeti-run/view';
import { Figure, figure } from './ui/figures';
import { HandPointer } from './ui/hand';
import { Preview } from './ui/preview';

type State = 'title' | 'loading' | 'calibrate' | 'menu' | 'intro' | 'ride' | 'pause' | 'resume' | 'result';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const text = (s: string, v: string) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
const num = (n: number) => Math.round(n).toLocaleString('pl-PL');
const params = new URLSearchParams(location.search);
const store = {
  get: (k: string) => { try { return localStorage.getItem('motion-arcade.' + k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem('motion-arcade.' + k, v); } catch { /* private mode */ } },
};

// iOS cannot give WebGL to a page in Lockdown Mode, and old machines may have it off.
let view: YetiView;
try { view = new YetiView($<HTMLCanvasElement>('#stage'), $('#mirror'), Number(params.get('q')) || undefined); } catch (e) {
  $('#start').hidden = $('#keys').hidden = true;
  showError('Ta przeglądarka nie potrafi wyświetlić grafiki 3D (WebGL). Spróbuj w innej albo włącz akcelerację sprzętową.');
  throw e;
}
const audio = new Audio();
const tracker = new MotionTracker();
const preview = new Preview($<HTMLCanvasElement>('#cam'));
const hand = new HandPointer($('#hand'), $<SVGElement>('#ring'), () => audio.select());

let state: State = 'title';
let sim = new Sim(1);
let source: PoseSource | undefined;
let landmarks: Landmark[] | null = null, aspect = 4 / 3, poses = 0;
let clock = 0;        // seconds in the current state
let lost = 0;         // seconds without the player
let absent = false;   // the pause was caused by leaving the frame
let jumpsSkipped = 0, jumpsGiven = 0;
let count = -1;
view.reset(sim);

function go(next: State) {
  state = next; clock = 0; lost = 0; count = -1;
  document.body.dataset.state = next;
  text('#big', ''); $('#big').className = '';
  hand.rest(0.8);
  (document.activeElement as HTMLElement | null)?.blur();
  view.shot = next === 'intro' ? 'intro' : next === 'result' ? 'end' : next === 'ride' || next === 'resume' || next === 'pause' ? 'ride' : 'menu';
  audio.setMusic(next === 'ride');
  if (next !== 'ride') { audio.ride(0, 0, 0); prompt(null); $('#danger').style.opacity = '0'; }
  if (next === 'ride') { jumpsSkipped = tracker.motion.jumps - jumpsGiven; view.resize(); }
}

// --- Camera -----------------------------------------------------------------

function onPose(l: Landmark[] | null, a: number, t: number) { landmarks = l; aspect = a; poses++; tracker.update(l, a, t); }

function showError(m: string) { const e = $('#error'); e.textContent = m; e.hidden = !m; }

function cameraError(e: unknown): string {
  const n = (e as Error)?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Brak zgody na kamerę. Zezwól na nią w ustawieniach strony (ikona obok adresu) i spróbuj ponownie.';
  if (n === 'NotFoundError') return 'Nie widzę żadnej kamery. Podłącz ją i spróbuj ponownie.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'Kamera jest zajęta przez inną aplikację. Zamknij ją i spróbuj ponownie.';
  if (n === 'NotSupportedError') return 'Ta przeglądarka nie daje dostępu do kamery. Otwórz grę w Safari lub Chrome.';
  return 'Nie udało się uruchomić rozpoznawania ruchu. Odśwież stronę i spróbuj ponownie.';
}

async function startCamera() {
  audio.unlock(); showError(''); text('#loading', 'Zgódź się na użycie kamery.'); go('loading');
  let video: HTMLVideoElement | undefined;
  try {
    video = await openCamera();
    camera = video;
    text('#loading', 'Ładuję rozpoznawanie ruchu. Za pierwszym razem trwa to chwilę.');
    source = await startCameraPose(video, onPose);
    video.srcObject instanceof MediaStream && video.srcObject.getTracks().forEach((t) => t.addEventListener('ended', () => {
      source?.stop(); source = undefined; camera = undefined; go('title'); showError('Kamera się rozłączyła. Podłącz ją i zacznij od nowa.');
    }));
    ready();
  } catch (e) {
    console.error(e);
    (video?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    camera = undefined; go('title'); showError(cameraError(e));
  }
}
let camera: HTMLVideoElement | undefined;

function ready() { tracker.recalibrate(); keepAwake(); go('calibrate'); }

// The player stands two metres away and never touches the screen, so it would switch off.
async function keepAwake() { try { await navigator.wakeLock?.request('screen'); } catch { /* battery saver */ } }

const HINTS: Record<CalibrationHint, string> = {
  nobody: 'Stań przed kamerą',
  'too-close': 'Za blisko. Zrób krok w tył',
  'too-far': 'Za daleko. Podejdź bliżej',
  headroom: 'Ucięło Ci głowę. Cofnij się lub odchyl ekran',
  hips: 'Cofnij się, żeby było widać biodra',
  center: 'Stań na środku',
  hold: 'Świetnie. Stój prosto i nie ruszaj się',
  done: 'Gotowe!',
};

// --- Game flow ----------------------------------------------------------------

function newRun(quick: boolean) {
  sim = new Sim(Number(params.get('seed')) || 1 + Math.floor(Math.random() * 40)); // seeds the bot is tested on
  view.reset(sim); jumpsGiven = 0; lastClose = false;
  go('intro'); if (quick) clock = INTRO * 0.5;
}
const INTRO = 4.8;

function pause(gone: boolean) {
  absent = gone; go('pause');
  text('#pauseTitle', gone ? 'Gdzie jesteś?' : 'Pauza');
  text('#pauseText', gone ? 'Wróć przed kamerę, a pojedziemy dalej. Yeti poczeka.' : 'Yeti też łapie oddech.');
  $('#backBar').hidden = !gone; $('#resume').hidden = gone;
}

function finish() {
  const won = sim.over === 'finish', best = Number(store.get('yeti.best')) || 0, total = sim.total;
  if (total > best) store.set('yeti.best', String(total));
  text('#verdict', won ? 'Udało się uciec!' : 'Yeti był szybszy');
  text('#verdictText', won ? `Na mecie ${num(sim.gap)} m przewagi. Yeti składa reklamację w schronisku.` : `Zostało ${num(LENGTH - sim.d)} m do mety. Oscypek przepadł, ale śliniak robi wrażenie.`);
  text('#total', num(total));
  $('#record').hidden = !(total > best && best > 0);
  const rows: [string, number][] = [['Dystans', sim.d], ['Oscypki', sim.cheese], ['Triki', sim.tricks], ['Upadki', sim.crashes]];
  $('#stats').replaceChildren(...rows.flatMap(([k, v]) => {
    const a = document.createElement('dt'), b = document.createElement('dd');
    a.textContent = k; b.textContent = k === 'Dystans' ? num(v) + ' m' : num(v); return [a, b];
  }));
  showBest(); go('result'); hand.rest(1.6);
}
function showBest() { const b = Number(store.get('yeti.best')) || 0; text('#best', b ? `Trasa: Las. Rekord: ${num(b)}` : 'Trasa: Las'); }
showBest();

function pop(t: string, cls = '') {
  const s = document.createElement('span'); s.textContent = t; s.className = cls;
  const box = $('#pops'); box.append(s); s.style.top = `${(box.children.length - 1) * 2.4}em`;
  s.addEventListener('animationend', () => s.remove());
}

const NAMES = { flip: 'Salto', spin: 'Obrót' };
function onEvent(e: SimEvent) {
  view.handle(e, sim);
  switch (e.type) {
    case 'cheese': audio.cheese(sim.cheese); break;
    case 'jump': audio.jump(); break;
    case 'ramp': audio.jump(); break;
    case 'land': audio.land(); break;
    case 'near': audio.near(); pop('O włos! +50'); break;
    case 'trick': audio.trick(); pop(`${NAMES[e.name]} +${e.points}`, 'gold'); break;
    case 'throw': audio.throwIt(); pop('Smacznego, Yeti!', 'gold'); break;
    case 'yeti-close': audio.roar(); if (sim.cheese < THROW_COST) pop('Yeti tuż za Tobą!', 'bad'); break;
    case 'crash': audio.crash(); if (e.by === 'sheep') { audio.sheep(); pop('Beee!', 'bad'); } else pop('Bęc!', 'bad'); break;
    case 'finish': audio.trick(); setTimeout(finish, 1700); break;
    case 'caught': audio.roar(); setTimeout(finish, 2300); break;
  }
}

let shown = '';
function prompt(p: [Figure, string, boolean?] | null) {
  const key = p ? p.join() : '';
  if (key === shown) return;
  shown = key;
  const e = $('#prompt');
  if (!p) { e.className = ''; return; }
  e.innerHTML = figure(p[0]); e.append(p[1]); e.className = p[2] ? 'on now' : 'on';
}

let lastClose = false;
/** Teaches one move at a time along the fixed first stretch of the course. */
function lesson(): [Figure, string, boolean?] | null {
  const d = sim.d;
  if (sim.crashT > 0) return null;
  if (d > 12 && d < 125) return ['lean', 'Przechyl się, żeby skręcać'];
  // The camera adds a delay, so "now" comes a little before the best moment.
  if (d > 140 && d < 190) return d > 171 && !sim.air ? ['jump', 'Teraz!', true] : ['jump', 'Kłoda: podskocz'];
  if (d > 212 && d < 266) return d > 240 ? ['crouch', 'Teraz!', true] : ['crouch', 'Gałąź: przysiądź'];
  if (d > 285 && d < 335) return ['lean', 'Najedź na skocznię'];
  if (d >= 335 && d < 375 && sim.air) return ['up', 'Ręce w górę: salto!', true];
  if (d > 372 && d < 425 && sim.cheese >= THROW_COST) return ['one', 'Jedna ręka w górę: rzut serem'];
  lastClose = sim.gap < 12 || (lastClose && sim.gap < 17);
  if (d > 425 && lastClose && sim.cheese >= THROW_COST && sim.yetiEatT === 0) return ['one', 'Rzuć mu oscypki!', true];
  return null;
}

function hud() {
  text('#score', num(sim.total)); text('#cheese', String(sim.cheese));
  const near = sim.gap < 12;
  text('#gap', sim.yetiEatT > 0 ? 'Yeti je' : `Yeti ${Math.round(sim.gap)} m`); $('#gap').className = near ? 'near' : '';
  $('#danger').style.opacity = String(Math.max(0, 1 - sim.gap / 14) * 0.75);
  [...$('#ammo').children].forEach((c, i) => c.classList.toggle('on', sim.cheese > i));
  $('#rYou').style.left = `${sim.progress * 92}%`;
}
$('#ammo').append(...Array.from({ length: THROW_COST }, () => document.createElement('i')));

function countdown(left: number) {
  const n = Math.ceil(left);
  if (n === count) return;
  count = n;
  if (n > 0 && n <= 3) { text('#big', String(n)); $('#big').className = ''; audio.tick(); }
}

// --- Main loop ------------------------------------------------------------------

let last = performance.now(), fps = 60, poseRate = 0, poseClock = 0, previewClock = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000; last = now;
  const dt = Math.min(real, 0.1), m = tracker.motion;
  clock += dt;
  let sceneDt = dt;

  // Leaving the frame while the ride is on.
  lost = m.present ? 0 : lost + dt;
  if ((state === 'ride' && !sim.over || state === 'intro' || state === 'resume') && lost > 0.4) pause(true);

  switch (state) {
    case 'calibrate':
      text('#hint', HINTS[tracker.hint]); $('#holdBar').style.width = `${tracker.progress * 100}%`;
      if (!tracker.calibrated) clock = 0; else if (clock > 0.7) { audio.select(); go('menu'); }
      break;
    case 'intro': {
      const before = view.intro; view.intro = clock / INTRO;
      if (view.intro > 0.12 && before <= 0.12) audio.roar();
      const left = (INTRO - clock) / 0.75;
      if (left > 3) { text('#big', clock > 0.5 ? 'Kto zjadł mój oscypek?!' : ''); $('#big').className = 'say'; } else countdown(left);
      if (clock >= INTRO) { audio.tick(true); go('ride'); }
      break;
    }
    case 'ride': {
      jumpsGiven = m.jumps - jumpsSkipped;
      const controls = { ...m, jumps: jumpsGiven }, steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
      for (let i = 0; i < steps; i++) sim.step(dt / steps, controls);
      sim.events.splice(0).forEach(onEvent);
      hud(); prompt(sim.over ? null : lesson());
      if (sim.over) { view.shot = 'end'; audio.ride(0, 0, 0); audio.setMusic(false); $('#danger').style.opacity = '0'; document.body.dataset.state = 'end'; } else audio.ride(sim.air ? sim.speed * 0.7 : sim.speed, sim.air ? 0 : Math.abs(sim.lean), 1 - Math.min(1, sim.gap / 30));
      break;
    }
    case 'pause':
      sceneDt = 0;
      if (absent) {
        // The player may come back to another spot, so measure them again.
        if (!m.present) { tracker.recalibrate(); $('#back').style.width = '0'; }
        else {
          text('#pauseText', tracker.calibrated ? 'Jesteś!' : HINTS[tracker.hint]);
          $('#back').style.width = `${tracker.progress * 100}%`;
          if (tracker.calibrated) go('resume');
        }
      }
      break;
    case 'resume':
      sceneDt = 0; countdown((2.4 - clock) / 0.8);
      if (clock >= 2.4) { audio.tick(true); go(resumeTo); }
      break;
  }

  view.render(sim, m, sceneDt);
  if (state !== 'loading') view.adapt(real);
  hand.update(m.cursor, dt);
  previewClock += dt;
  if (previewClock > 1 / 30 && state !== 'title') { previewClock = 0; preview.draw(camera, landmarks, aspect, state === 'calibrate'); }

  fps += (1 / Math.max(real, 0.001) - fps) * 0.05;
  poseClock += real;
  if (poseClock > 1) { poseRate = poses / poseClock; poses = 0; poseClock = 0; }
  if (debug) {
    text('#debug', [`obraz ${fps.toFixed(0)} kl/s, ${view.quality}`, `ruch ${poseRate.toFixed(0)}/s, ${source?.backend ?? '-'}`,
      `przechył ${m.lean.toFixed(2)}  przysiad ${m.crouch.toFixed(2)}`, `skoki ${m.jumps}  ręce ${m.armsUp ? 'góra' : m.armsWide ? 'boki' : m.oneArmUp ? 'jedna' : '-'}`,
      `d ${sim.d.toFixed(0)}  stan ${state}`].join('\n'));
  }
}
const resumeTo: State = 'ride';
const debug = params.has('debug');
$('#debug').hidden = !debug;

// --- Buttons ----------------------------------------------------------------------

const on = (s: string, f: () => void) => document.querySelectorAll(s).forEach((b) => b.addEventListener('click', f));
on('#start', () => void startCamera());
on('#keys', () => {
  audio.unlock(); source = startKeyboardPose(onPose);
  text('#menuHelp', 'Test: strzałki to przechył, przysiad i ręce w górę, spacja skok, E ręce na boki, Q jedna ręka, N wyjście z kadru, P pauza.');
  ready();
});
on('#play', () => newRun(false));
on('#again', () => newRun(true));
on('#recal', ready);
on('#pause', () => pause(false));
on('#resume', () => go('resume'));
on('.menu', () => { sim = new Sim(1); view.reset(sim); go('menu'); });
on('.sound', () => { setSound(audio.muted); });
function setSound(yes: boolean) {
  audio.setMuted(!yes); store.set('sound', yes ? '1' : '0');
  document.querySelectorAll('.sound').forEach((b) => { b.textContent = `Dźwięk: ${yes ? 'tak' : 'nie'}`; });
}
setSound(store.get('sound') !== '0');

addEventListener('keydown', (e) => {
  if (e.code !== 'KeyP' && e.code !== 'Escape' || e.repeat) return;
  if (state === 'ride' && !sim.over) pause(false); else if (state === 'pause' && !absent) go('resume');
});
addEventListener('resize', () => view.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if ((state === 'ride' && !sim.over) || state === 'resume') pause(false); }
  else if (source) void keepAwake();
});
if (debug) Object.assign(window, { arcade: { get sim() { return sim; }, tracker, get state() { return state; }, get backend() { return source?.backend; }, onPose } });
requestAnimationFrame(frame);
