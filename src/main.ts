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
import { Stage } from './engine/stage';
import type { Game } from './games/game';
import { LastChanceKeeper } from './games/last-chance-keeper/game';
import { SkiJump } from './games/ski-jump/game';
import { YetiRun } from './games/yeti-run/game';
import { Reel, Shape, clipType } from './games/yeti-run/reel';
import { $, big, num, prompt, store, text } from './ui/dom';
import { howToJump } from './ui/howto';
import { L, preferred, repaint, setLang } from './ui/i18n';
import { hush } from './ui/speaker';
import { LEVELS, type Level, recordAt } from './games/level';
import { HandPointer } from './ui/hand';
import { Preview } from './ui/preview';

type State = 'howto' | 'title' | 'loading' | 'calibrate' | 'menu' | 'settings' | 'routes' | 'hills' | 'play' | 'pause' | 'resume' | 'result' | 'clip' | 'consent';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || undefined;
setLang(preferred(params.get('lang') ?? store.get('lang'), navigator.languages ?? [navigator.language]));

// iOS cannot give WebGL to a page in Lockdown Mode, and old machines may have it off.
let stage: Stage;
try { stage = new Stage($<HTMLCanvasElement>('#stage'), Number(params.get('q')) || undefined); } catch (e) {
  $('#start').hidden = $('#keys').hidden = true;
  showError(L('Ta przeglądarka nie potrafi wyświetlić grafiki 3D (WebGL). Spróbuj w innej albo włącz akcelerację sprzętową.', 'This browser cannot show 3D graphics (WebGL). Try another one, or turn on hardware acceleration.'));
  throw e;
}
const audio = new Audio();
const tracker = new MotionTracker();
const preview = new Preview($<HTMLCanvasElement>('#cam'));
const hand = new HandPointer($('#hand'), $<SVGElement>('#ring'), () => audio.select());

/** ?test=chase (snowballs)|paw|finale starts right before that scene once the player is calibrated. &auto needs no player at all: a bot rides. &route=meadow picks the easy route. */
const test = params.get('test'), auto = params.has('auto');

let state: State = 'title';
const yeti = new YetiRun(stage, audio, seed);
let jump: SkiJump | undefined; // built on first use, so the start stays quick
let keeper: LastChanceKeeper | undefined;
let game: Game = yeti;
stage.onResize.push(() => game.resized());
let source: PoseSource | undefined;
let landmarks: Landmark[] | null = null, aspect = 4 / 3, poses = 0;
let clock = 0;        // seconds in the current state
let lost = 0;         // seconds without the player
let absent = false;   // the pause was caused by leaving the frame
let jumpsSkipped = 0, jumpsGiven = 0;
let count = -1;

function go(next: State) {
  state = next; clock = 0; lost = 0; count = -1;
  document.body.dataset.state = next; document.body.dataset.game = game.id; if (next !== 'play') document.body.classList.remove('skips');
  if (next === 'pause' || next === 'menu') hush();
  big(''); hand.rest(0.8);
  (document.activeElement as HTMLElement | null)?.blur();
  audio.setMusic(next === 'play');
  if (next !== 'play') { audio.ride(0, 0, 0); prompt(null); $('#danger').style.opacity = '0'; }
  else { jumpsSkipped = tracker.motion.jumps - jumpsGiven; game.resized(); }
  if (next !== 'play') $('#threat').style.opacity = '0';
}

// --- Camera -----------------------------------------------------------------

function onPose(l: Landmark[] | null, a: number, t: number) { landmarks = l; aspect = a; poses++; tracker.update(l, a, t); }

function showError(m: string) { const e = $('#error'); e.textContent = m; e.hidden = !m; }

function cameraError(e: unknown): string {
  const n = (e as Error)?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return L('Brak zgody na kamerę. Zezwól na nią w ustawieniach strony (ikona obok adresu) i spróbuj ponownie.', 'The camera is not allowed. Allow it in the site settings (the icon next to the address) and try again.');
  if (n === 'NotFoundError') return L('Nie widzę żadnej kamery. Podłącz ją i spróbuj ponownie.', 'I cannot find a camera. Plug one in and try again.');
  if (n === 'NotReadableError' || n === 'AbortError') return L('Kamera jest zajęta przez inną aplikację. Zamknij ją i spróbuj ponownie.', 'Another app is using the camera. Close it and try again.');
  if (n === 'NotSupportedError') return L('Ta przeglądarka nie daje dostępu do kamery. Otwórz grę w Safari lub Chrome.', 'This browser gives no access to the camera. Open the game in Safari or Chrome.');
  return L('Nie udało się uruchomić rozpoznawania ruchu. Odśwież stronę i spróbuj ponownie.', 'Motion tracking would not start. Reload the page and try again.');
}

async function startCamera() {
  audio.unlock(); showError(''); text('#loading', L('Zgódź się na użycie kamery.', 'Please allow the camera.')); go('loading');
  let video: HTMLVideoElement | undefined;
  try {
    video = await openCamera();
    camera = video;
    text('#loading', L('Ładuję rozpoznawanie ruchu. Za pierwszym razem trwa to chwilę.', 'Loading motion tracking. The first time takes a moment.'));
    source = await startCameraPose(video, onPose);
    video.srcObject instanceof MediaStream && video.srcObject.getTracks().forEach((t) => t.addEventListener('ended', () => {
      source?.stop(); source = undefined; camera = undefined; go('title'); showError(L('Kamera się rozłączyła. Podłącz ją i zacznij od nowa.', 'The camera got disconnected. Plug it in and start again.'));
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

const hints = (): Record<CalibrationHint, string> => L({
  nobody: 'Stań przed kamerą',
  'too-close': 'Za blisko. Zrób krok w tył',
  'too-far': 'Za daleko. Podejdź bliżej',
  headroom: 'Ucięło Ci głowę. Cofnij się lub odchyl ekran',
  hips: 'Cofnij się, żeby było widać biodra',
  center: 'Stań na środku',
  hold: 'Świetnie. Stój prosto i nie ruszaj się',
  done: 'Gotowe!',
}, {
  nobody: 'Stand in front of the camera',
  'too-close': 'Too close. Take a step back',
  'too-far': 'Too far. Come closer',
  headroom: 'Your head is cut off. Step back or tilt the screen',
  hips: 'Step back until your hips are in the picture',
  center: 'Move to the middle',
  hold: 'Great. Stand straight and hold still',
  done: 'Done!',
});

// --- Game flow ----------------------------------------------------------------

function start(g: Game, quick: boolean) { dropClips(); game = g; jumpsGiven = 0; yeti.level = level; if (jump) { jump.level = level; jump.rivals = rivals; } if (keeper) keeper.level = level; game.begin(quick); go('play'); }

let tested = false;
function startTest() {
  if (tested) { go('menu'); return; }
  tested = true; document.body.classList.toggle('nocam', auto || test === 'clip');
  if (test === 'clip') { yeti.demo(seed); go('play'); results(); return; } yeti.auto = auto; yeti.skip = test === 'finale' || test === 'paw' ? test : 'chase';
  const route = params.get('route'); yeti.pick(route === 'meadow' || route === 'park' || route === 'glacier' ? route : 'forest'); start(yeti, true);
}

function pause(gone: boolean) {
  absent = gone; go('pause');
  text('#pauseTitle', gone ? L('Gdzie jesteś?', 'Where did you go?') : L('Pauza', 'Paused'));
  text('#pauseText', gone ? L('Wróć przed kamerę, a gramy dalej.', 'Step back in front of the camera and we go on.') : ({ yeti: L('Yeti też łapie oddech.', 'The Yeti is catching his breath too.'), jump: L('Sędziowie ostrzą ołówki.', 'The judges are sharpening their pencils.'), keeper: L('Sędzia je kiełbasę.', 'The referee is having a sausage.') })[game.id as 'yeti' | 'jump' | 'keeper']);
  text('#resume', game.id === 'yeti' ? L('Jedź dalej', 'Ride on') : L('Gramy dalej', 'Play on')); $('#backBar').hidden = !gone; $('#resume').hidden = gone;
}

const best = (id: string) => Number(store.get(id + '.best')) || 0;
function showBest() {
  const row = (at: string, name: string, pl: string, en: string, id = recordAt(name, level)) => text(at, best(id) ? `${L('Rekord', 'Best')}: ${num(best(id))}` : L(pl, en));
  row('#bestYeti', 'yeti', 'Szybko, przepaście i owce', 'Fast, with cliffs and sheep');
  row('#bestMeadow', 'meadow', 'Łatwa: wolniej i luźniej', 'Easy: slower, with more room');
  row('#bestGlacier', 'glacier', 'Szczeliny, jaskinie i zorza', 'Crevasses, caves and northern lights');
  row('#bestPark', 'park', 'Bez Yeti: wielkie skocznie, rury, triki', 'No Yeti: huge kickers, rails, tricks', 'park');
  row('#bestJump', 'jump2', 'Punkt K 110 m, nocą', 'K-point 110 m, at night');
  row('#bestKeeper', 'keeper', 'Finał galaktyki, Ty na bramce', 'The galactic final, you in goal');
  row('#bestGiant', 'giant2', 'Loty na 500 m, o zachodzie', '500 m flights at sunset');
  row('#bestFly', 'fly2', 'Loty na ponad 200 m', 'Flights beyond 200 m');
}

function results() {
  const o = game.outcome!, id = game.record ?? game.id, before = best(id);
  if (o.total > before) store.set(id + '.best', String(o.total));
  text('#verdict', o.title); text('#verdictText', o.text); text('#total', num(o.total));
  $('#record').hidden = !(o.total > before && before > 0);
  $('#stats').className = o.ranking ? 'ranking' : '';
  $('#stats').replaceChildren(...o.rows.flatMap(([k, v, you]) => {
    const a = document.createElement('dt'), b = document.createElement('dd');
    a.textContent = k; b.textContent = v; if (you) a.className = b.className = 'you'; return [a, b];
  }));
  showBest(); go('result'); hand.rest(1.6);
  if (game === yeti) { if (test === 'clip') makeClip(upright()); else offerClip(); }
}

// --- The clip: made after the ride from its tape, kept only in this tab -----------

const clips = new Map<Shape, { file: File; url: string }>();
let reel: Reel | null = null, showing: Shape = 'wide';
/** The player agreed to be seen in the corner. Asked anew on every visit. */
let face = false, faceClock = 0;
const faceCanvas = document.createElement('canvas');

function dropClips() {
  reel?.stop(); reel = null; clips.forEach((c) => URL.revokeObjectURL(c.url)); clips.clear();
  const v = $<HTMLVideoElement>('#clip'); v.pause(); v.removeAttribute('src'); v.load(); yeti.tape.faces = []; $('#clipBox').hidden = true;
}

const upright = (): Shape => (innerWidth < innerHeight ? 'tall' : 'wide');
/** Nothing is filmed until the player asks for it. */
function offerClip() {
  if (!clipType()) return;
  $('#clipBox').hidden = $('#makeClip').hidden = false; $('#watch').hidden = $('#clipNote').hidden = $('#clipBox .bar').hidden = true;
}
function makeClip(shape: Shape) {
  if (!clipType() || reel) return;
  $('#makeClip').hidden = true; $('#clipNote').hidden = false;
  showing = shape; $('#clipBox').hidden = false; $('#watch').hidden = true; $('#clipBox .bar').hidden = false; clipHelp('');
  text('#clipNote', L('Składam klip z najlepszych momentów…', 'Cutting a clip of the best bits…'));
  reel = yeti.film(shape, (clip) => {
    reel = null; $('#clipBox .bar').hidden = true;
    if (!clip || !clip.size) { text('#clipNote', L('Klip się nie udał. Yeti zasłonił obiektyw.', 'No clip this time. The Yeti stood in front of the lens.')); showClip(); return; }
    const end = clip.type.includes('mp4') ? 'mp4' : 'webm', file = new File([clip], `yeti-run-${yeti.sim.total}-${shape}.${end}`, { type: clip.type });
    clips.set(shape, { file, url: URL.createObjectURL(file) }); $('#watch').hidden = false; text('#clipNote', L('Klip gotowy. Jest tylko na tym urządzeniu.', 'Your clip is ready. It is on this device only.')); showClip();
  });
  showClip();
}

const clipHelp = (t: string) => { text('#clipHelp', t); $('#clipHelp').hidden = !t; };
function showClip() {
  const c = clips.get(showing), v = $<HTMLVideoElement>('#clip'), other = showing === 'wide' ? 'tall' : 'wide';
  $('#clipMaking').hidden = !reel; v.hidden = !c; for (const b of ['#clipSave', '#clipShape', '#clipDrop']) $<HTMLButtonElement>(b).disabled = !c && !(b === '#clipShape' && clips.size);
  $('#clipShare').hidden = !c || !navigator.canShare?.({ files: [c.file] });
  text('#clipShape', other === 'tall' ? L('Wersja pionowa', 'Upright version') : L('Wersja pozioma', 'Wide version'));
  if (!c) { v.pause(); return; }
  if (v.src !== c.url) v.src = c.url;
  // Picked with a raised hand there was no tap, and some browsers then allow no sound.
  if (state === 'clip') v.play().catch(() => { v.muted = true; return v.play(); }).catch(() => {});
}
async function shareClip() {
  const c = clips.get(showing); if (!c) return;
  try { await navigator.share({ files: [c.file], title: 'Yeti Run' }); clipHelp(''); }
  catch (e) { if ((e as Error).name !== 'AbortError') clipHelp(L('Dotknij przycisku palcem: przeglądarka nie pozwala udostępniać samą dłonią.', 'Tap the button with a finger: browsers do not allow sharing by a wave of the hand.')); }
}
function saveClip() { const c = clips.get(showing); if (!c) return; const a = document.createElement('a'); a.href = c.url; a.download = c.file.name; a.click(); }

/** Small pictures of the player for the corner of the clip: only with consent and only while riding. */
function keepFace(dt: number) {
  if (!face || !camera || game !== yeti || !yeti.active || camera.readyState < 2) return;
  if ((faceClock += dt) < 1 / 12) return;
  faceClock = 0; const h = 144, w = Math.round(h * camera.videoWidth / camera.videoHeight), tape = yeti.tape, t = tape.time;
  if (faceCanvas.width !== w) { faceCanvas.width = w; faceCanvas.height = h; }
  const x = faceCanvas.getContext('2d')!; x.setTransform(-1, 0, 0, 1, w, 0); x.drawImage(camera, 0, 0, w, h);
  faceCanvas.toBlob((blob) => { if (blob && face) tape.faces.push({ t, blob }); }, 'image/jpeg', 0.72);
}
const showFace = () => { $('#face').hidden = !camera || !clipType(); text('#face', face ? L('Ja w klipie: tak', 'Me in the clip: yes') : L('Ja w klipie: nie', 'Me in the clip: no')); };

function countdown(left: number) {
  const n = Math.ceil(left);
  if (n === count) return;
  count = n;
  if (n > 0 && n <= 3) { big(String(n)); audio.tick(); }
}

/** The states in which the 3D picture is on show. */
const drawn: State[] = ['routes', 'play', 'pause', 'resume', 'result', 'clip'];

// --- Main loop ------------------------------------------------------------------

let last = performance.now(), fps = 60, poseRate = 0, poseClock = 0, previewClock = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = Math.max(0, now - last) / 1000; last = now; // the first frame may be stamped earlier than the page got going
  const dt = Math.min(real, 0.1), m = auto ? { ...tracker.motion, present: true } : tracker.motion;
  clock += dt;

  // Leaving the frame while the ride is on.
  lost = m.present ? 0 : lost + dt;
  if ((state === 'play' && game.active || state === 'resume') && lost > 0.4) pause(true);

  switch (state) {
    case 'calibrate':
      text('#hint', hints()[tracker.hint]); $('#holdBar').style.width = `${tracker.progress * 100}%`;
      if (!tracker.calibrated) clock = 0; else if (clock > 0.7) { audio.select(); if (test) startTest(); else go('menu'); }
      break;
    case 'play':
      jumpsGiven = m.jumps - jumpsSkipped;
      game.play(dt, { ...m, jumps: jumpsGiven }); keepFace(dt);
      document.body.classList.toggle('skips', !!game.skippable);
      if (!game.active) document.body.dataset.state = 'end';
      if (game.outcome) results();
      break;
    case 'result': case 'clip':
      if (reel) { reel.frame(real); const p = `${(reel?.progress ?? 1) * 100}%`; $('#clipBar').style.width = $('#clipBar2').style.width = p; } else game.after(dt, m);
      break;
    case 'pause':
      game.still(m);
      if (absent) {
        // The player may come back to another spot, so measure them again.
        if (!m.present) { tracker.recalibrate(); $('#back').style.width = '0'; }
        else {
          text('#pauseText', tracker.calibrated ? L('Jesteś!', 'There you are!') : hints()[tracker.hint]);
          $('#back').style.width = `${tracker.progress * 100}%`;
          if (tracker.calibrated) go('resume');
        }
      }
      break;
    case 'howto': if (howFrom === 'pause') game.still(m); break;
    case 'resume':
      game.still(m); countdown((2.4 - clock) / 0.8);
      if (clock >= 2.4) { audio.tick(true); go('play'); }
      break;
  }

  // The other screens before a game show pictures of all three, so nothing is drawn behind them.
  if (state === 'routes') yeti.menu(dt, m);
  if (drawn.includes(state)) stage.adapt(real, source?.work);
  hand.update(m.cursor, dt);
  previewClock += dt;
  if (previewClock > 1 / 30 && state !== 'title') { previewClock = 0; preview.draw(camera, landmarks, aspect, state === 'calibrate'); }

  fps += (1 / Math.max(real, 0.001) - fps) * 0.05;
  poseClock += real;
  if (poseClock > 1) { poseRate = poses / poseClock; poses = 0; poseClock = 0; }
  if (debug) {
    text('#debug', [`${L('obraz', 'picture')} ${fps.toFixed(0)} ${L('kl/s', 'fps')}, ${stage.quality}`, `${L('ruch', 'motion')} ${poseRate.toFixed(0)}/s, ${source?.backend ?? '-'}, ${L('opóźnienie', 'delay')} ${(source?.delay ?? 0).toFixed(0)} ms (${L('rozpoznanie', 'tracking')} ${(source?.work ?? 0).toFixed(0)})`,
      `${L('przechył', 'lean')} ${m.lean.toFixed(2)}  ${L('przysiad', 'crouch')} ${m.crouch.toFixed(2)}`, `${L('skoki', 'jumps')} ${m.jumps}  ${L('machnięcia', 'flaps')} ${m.flaps}  ${L('wykrok', 'lunge')} ${m.lunge.toFixed(1)}  ${L('ręce', 'arms')} ${m.armsUp ? L('góra', 'up') : m.armsWide ? L('boki', 'wide') : m.oneArmUp ? L('jedna', 'one') : '-'}`,
      `${L('stan', 'state')} ${game.id} ${state}`].join('\n'));
  }
}
const debug = params.has('debug');
$('#debug').hidden = !debug;

// --- Buttons ----------------------------------------------------------------------

const on = (s: string, f: () => void) => document.querySelectorAll(s).forEach((b) => b.addEventListener('click', f));
on('#start', () => { if (test === 'clip') { audio.unlock(); startTest(); } else void startCamera(); });
on('#keys', () => {
  audio.unlock(); source = startKeyboardPose(onPose);
  keys = true; document.body.dataset.keys = '1'; speak(); ready();
});
on('#toRoutes', () => go('routes'));
on('#toSettings', () => { showFace(); go('settings'); });
on('#face', () => { if (face) { face = false; showFace(); } else go('consent'); });
on('#faceYes', () => { face = true; showFace(); go('settings'); });
on('#faceNo', () => { face = false; showFace(); go('settings'); });
on('#makeClip', () => makeClip(upright()));
on('#watch', () => { go('clip'); showClip(); });
on('#clipSave', saveClip);
on('#clipShare', () => void shareClip());
on('#clipShape', () => { const other: Shape = showing === 'wide' ? 'tall' : 'wide'; if (clips.has(other)) { showing = other; showClip(); } else makeClip(other); });
on('#clipDrop', () => { dropClips(); go('result'); });
on('#clipBack', () => { $<HTMLVideoElement>('#clip').pause(); go('result'); });
on('#play', () => { yeti.pick('forest'); start(yeti, false); });
on('#playMeadow', () => { yeti.pick('meadow'); start(yeti, false); });
on('#playGlacier', () => { yeti.pick('glacier'); start(yeti, false); });
on('#playPark', () => { yeti.pick('park'); start(yeti, false); });
on('#playKeeper', () => { keeper ??= new LastChanceKeeper(stage, audio, seed); start(keeper, false); });
on('#toHills', () => go('hills'));
/** The instructions come by themselves before the first jump ever; afterwards they wait under a button, also in a pause. */
let wanted: 'big' | 'mammoth' | 'giant' | null = null, howFrom: State = 'hills';
function showHow(from: State) { howFrom = from; document.body.classList.toggle('paused', from === 'pause'); howToJump($('#steps'), keys); $('#howGo').hidden = !wanted; go('howto'); }
on('#toHow', () => { wanted = null; showHow('hills'); });
on('#howPause', () => { wanted = null; showHow('pause'); });
on('#howGo', () => { if (wanted) startJump(wanted); });
on('#howBack', () => { if (howFrom === 'pause') pause(false); else go('hills'); });
function startJump(hill: 'big' | 'mammoth' | 'giant') {
  if (!store.get('howto')) { store.set('howto', '1'); wanted = hill; showHow('hills'); return; }
  jump ??= new SkiJump(stage, audio, seed); jump.setEyes(eyes); jump.pick(hill); start(jump, false);
}
on('#playJump', () => startJump('big'));
on('#playFly', () => startJump('mammoth'));
on('#playGiant', () => startJump('giant'));
let eyes = store.get('eyes') === '1';
let level: Level = LEVELS.find((l) => l === store.get('level')) ?? 'normal', rivals = store.get('rivals') !== '0';
function showLevel() {
  const name = { easy: L('łatwy', 'easy'), normal: L('normalny', 'normal'), hard: L('trudny', 'hard') }[level];
  document.querySelectorAll('.level').forEach((b) => { b.textContent = `${L('Poziom', 'Level')}: ${name}`; });
  text('#levelText', { easy: L('Yeti wolniejszy, słabszy wiatr i rywale, wolniejsze strzały.', 'A slower Yeti, less wind, weaker rivals, slower shots.'), normal: L('Tak, jak gra została pomyślana.', 'The way the games were meant.'), hard: L('Yeti szybszy, mocny wiatr, lepsi rywale, ostrzejsze strzały.', 'A faster Yeti, strong wind, better rivals, harder shots.') }[level]);
  text('#rivals', rivals ? L('Skoki rywali: pokazuj', 'Rivals’ jumps: show') : L('Skoki rywali: nie pokazuj', 'Rivals’ jumps: hide')); showBest();
}
on('.level', () => { level = LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]; store.set('level', level); showLevel(); });
on('#rivals', () => { rivals = !rivals; store.set('rivals', rivals ? '1' : '0'); showLevel(); });
const showEyes = () => text('#eyes', eyes ? L('Widok w skokach: oczami skoczka', 'Ski jumping view: jumper’s eyes') : L('Widok w skokach: zza pleców', 'Ski jumping view: from behind'));
on('#eyes', () => { eyes = !eyes; store.set('eyes', eyes ? '1' : '0'); showEyes(); });
on('#again', () => start(game, true));
on('#recal', ready);
on('#skip', () => game.cut?.());
on('#pause', () => pause(false));
on('#resume', () => go('resume'));
on('.menu', () => { dropClips(); game = yeti; go('menu'); });
on('.sound', () => { setSound(audio.muted); });
function setSound(yes: boolean) {
  audio.setMuted(!yes); if (!yes) hush(); store.set('sound', yes ? '1' : '0');
  document.querySelectorAll('.sound').forEach((b) => { b.textContent = yes ? L('Dźwięk: tak', 'Sound: on') : L('Dźwięk: nie', 'Sound: off'); });
}
on('.shakes', () => { setShakes(!shakes); });
let shakes = true;
function setShakes(yes: boolean) {
  shakes = yeti.shakes = yes; store.set('shakes', yes ? '1' : '0');
  document.querySelectorAll('.shakes').forEach((b) => { b.textContent = yes ? L('Wstrząsy: tak', 'Shake: on') : L('Wstrząsy: nie', 'Shake: off'); });
}

/** Everything whose text depends on more than the language. */
let keys = false;
function speak() {
  document.title = 'Motion Arcade'; document.querySelector('meta[name=description]')!.setAttribute('content', L('Gry 3D w przeglądarce, którymi sterujesz ciałem przez kamerę.', '3D browser games you play with your body, through the camera.'));
  document.querySelectorAll('.lang').forEach((b) => { b.textContent = L('English', 'Polski'); b.setAttribute('lang', L('en', 'pl')); });
  setSound(store.get('sound') !== '0'); setShakes(store.get('shakes') ? store.get('shakes') === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches);
  showLevel(); showEyes(); showFace();
  if (keys) text('#menuHelp', L('Strzałki: przechył, przysiad, ręce w górę. Spacja: skok. E: ręce na boki, Q: jedna ręka, R i T: obrót. P: pauza, Enter: pomiń. Na bramce strzałki prowadzą rękawice.', 'Arrows: lean, crouch, arms up. Space: jump. E: arms wide, Q: one arm, R and T: turn. P: pause, Enter: skip. In goal the arrows lead the gloves.'));
  if (test === 'clip' && !auto) { text('#start', L('Pokaż gotowy klip', 'Show the finished clip')); $('#keys').hidden = true; } // one tap, because without it browsers give no sound
}
on('.lang', () => { const next = L('en', 'pl') as 'pl' | 'en'; store.set('lang', next); setLang(next); speak(); showError(''); });
speak();
// The signs on the slope were painted before the font had arrived.
document.fonts.load("italic 800 40px 'Barlow Condensed'", 'METAŻÓŁĆ').then(repaint, () => {});

addEventListener('keydown', (e) => {
  if (document.body.dataset.state === 'end' && (e.code === 'Enter' || e.code === 'Escape')) { game.cut?.(); return; }
  if (state === 'play' && game.skippable && e.code === 'Enter') { game.cut!(); return; }
  if (e.code !== 'KeyP' && e.code !== 'Escape' || e.repeat) return;
  if (state === 'play' && game.active) pause(false); else if (state === 'pause' && !absent) go('resume');
});
addEventListener('resize', () => stage.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if ((state === 'play' && game.active) || state === 'resume') pause(false); }
  else if (source) void keepAwake();
});
if (test && auto) startTest();
if (debug) Object.assign(window, { arcade: { get sim() { return (game as YetiRun).sim; }, stage, tracker, get state() { return state; }, get backend() { return source?.backend; }, onPose } });
requestAnimationFrame(frame);
