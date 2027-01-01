/** Plays the best moments of a taped ride and films them. Runs after the ride, never during it. */
import type { Audio } from '../../engine/audio';
import { idleMotion } from '../../engine/motion';
import type { Stage } from '../../engine/stage';
import { num } from '../../ui/dom';
import { L } from '../../ui/i18n';
import type { Sim, SimEvent } from './sim';
import { Segment, Tape, advance, highlights } from './tape';
import type { YetiView } from './view';

export type Shape = 'wide' | 'tall';
/** What the browser can film in, best for sharing first. Null hides the whole feature. */
export function clipType(): string | null {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  return ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

export interface Hooks {
  sound(e: SimEvent, sim: Sim): void;
  /** Wind, edges and footsteps. */
  noise(sim: Sim): void;
  label(e: SimEvent, sim: Sim): { text: string; cls: string } | null;
  line(over: 'finish' | 'caught', t: number): string;
}

/** Seconds the view runs unseen before a cut, so camera, scarf and Yeti are where they should be. */
const WARM = 1.6;
const INK = '#231d3a', CREAM = '#fff6e6', RED = '#e23d3d', CHEESE = '#ffc93c';
const font = (px: number) => `italic 800 ${Math.round(px)}px 'Barlow Condensed', sans-serif`;

export class Reel {
  /** 0..1 */
  progress = 0;
  private sim: Sim; private cuts: Segment[]; private total: number; private end: number; private score: number;
  private i = 0; private t = 0; private n = 0; private shown = 0; private tail = 0;
  private canvas = document.createElement('canvas'); private x: CanvasRenderingContext2D;
  private rec: MediaRecorder | undefined; private chunks: Blob[] = [];
  private label: { text: string; cls: string; t: number } | null = null;
  private faces: { t: number; img: ImageBitmap }[] = [];
  private state: 'loading' | 'rolling' | 'closing' | 'over' = 'loading';
  private m = idleMotion();
  private untap: () => void = () => {};
  private hidden = () => { if (this.rec?.state === 'recording' && document.hidden) this.rec.pause(); else if (this.rec?.state === 'paused' && !document.hidden) this.rec.resume(); };

  constructor(private stage: Stage, private view: YetiView, private audio: Audio, private tape: Tape, shape: Shape, private hooks: Hooks, private onDone: (clip: Blob | null) => void) {
    const { log, sim, end } = tape.log();
    this.end = end; this.score = sim.total; this.cuts = highlights(log, end, sim.over ?? 'caught', sim.route.shape.free); this.total = this.cuts.reduce((s, c) => s + c.to - c.from, 0);
    this.sim = tape.sim();
    const [a, b] = stage.light ? [960, 540] : [1280, 720];
    [this.canvas.width, this.canvas.height] = shape === 'wide' ? [a, b] : [b, a];
    this.x = this.canvas.getContext('2d', { alpha: false })!;
    stage.film([this.canvas.width, this.canvas.height]);
    view.replay = true; view.reset(this.sim); view.shot = 'ride'; view.resize();
    void this.load();
  }

  private async load() {
    try {
      const wanted = this.tape.faces.filter((f) => this.cuts.some((c) => f.t > c.from - 0.2 && f.t < c.to + 0.2));
      const images = await Promise.all(wanted.map(async (f) => ({ t: f.t, img: await createImageBitmap(f.blob) })));
      await document.fonts.load(font(40), 'ŻÓŁĆ żółć'); await document.fonts.load(font(40), 'Yeti');
      if (this.state === 'over') { images.forEach((f) => f.img.close()); return; }
      this.faces = images;
      const stream = this.canvas.captureStream(30), tap = this.audio.tap(), type = clipType()!;
      if (tap) { tap.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); this.untap = tap.stop; }
      this.rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: this.stage.light ? 4e6 : 6e6, audioBitsPerSecond: 128e3 });
      this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
      this.rec.onerror = () => this.finish(null);
      this.rec.onstop = () => { if (this.state === 'closing') this.finish(new Blob(this.chunks, { type: type.split(';')[0] })); stream.getTracks().forEach((t) => t.stop()); };
      document.addEventListener('visibilitychange', this.hidden);
      this.cue(); this.audio.setMusic(true); this.rec.start(1000); this.state = 'rolling';
    } catch (e) { console.warn('No clip:', e); this.finish(null); }
  }

  /** Moves the ride on to a time on the tape. */
  private roll(to: number, seen: boolean, draw: boolean, loud: boolean) {
    const { sim, view, tape } = this; let dt = 0;
    while (this.t < to - 1e-6) {
      if (!sim.over && this.n < tape.length) { const f = tape.at(this.n++); advance(sim, f.dt, f); Object.assign(this.m, f); dt += f.dt; this.t += f.dt; }
      else { const d = Math.min(1 / 60, to - this.t); dt += d; this.t += d; if (!sim.over) break; }
      for (const e of sim.events.splice(0)) {
        if (!seen) continue;
        view.handle(e, sim);
        if (!loud) continue;
        this.hooks.sound(e, sim); const l = this.hooks.label(e, sim); if (l) this.label = { ...l, t: this.shown };
      }
    }
    if (!seen) return;
    view.shot = sim.over ? 'end' : 'ride'; view.render(sim, this.m, dt, draw);
    if (loud) this.hooks.noise(sim);
  }

  private cue() {
    const c = this.cuts[this.i], start = c.from - WARM;
    this.label = null;
    if (start > this.t) { this.roll(Math.min(start, Math.max(this.t, this.end - WARM)), false, false, false); this.view.cue(); }
    while (this.t < c.from - 1e-3) this.roll(Math.min(c.from, this.t + 1 / 30), true, false, false);
  }

  /** One picture of the clip. */
  frame(dt: number) {
    if (this.state !== 'rolling') return;
    const c = this.cuts[this.i];
    if (this.tail > 0) { this.tail -= dt; if (this.tail <= 0) { this.state = 'closing'; this.audio.setMusic(false); this.audio.ride(0, 0, 0); this.rec!.stop(); } return; }
    dt = Math.min(dt, 0.25); this.shown += dt; this.progress = Math.min(1, this.shown / this.total);
    this.roll(Math.min(c.to, this.t + dt), true, true, true);
    this.compose(c);
    if (this.t < c.to - 1e-3) return;
    if (++this.i < this.cuts.length) { this.rec!.pause(); this.cue(); this.rec!.resume(); } else this.tail = 0.35;
  }

  private compose(c: Segment) {
    const { x, sim } = this, { width: W, height: H } = this.canvas, u = Math.min(W, H) / 100, left = this.total - this.shown;
    x.drawImage(this.stage.renderer.domElement, 0, 0, W, H);
    const say = (t: string, px: number, py: number, size: number, color = '#fff', align: CanvasTextAlign = 'left') => {
      x.font = font(size * u); x.textAlign = align; x.lineJoin = 'round'; x.lineWidth = size * u * 0.16; x.strokeStyle = INK; x.strokeText(t, px, py); x.fillStyle = color; x.fillText(t, px, py);
    };
    const wrap = (t: string, size: number, width: number) => { x.font = font(size * u); const out = ['']; for (const w of t.split(' ')) { const next = (out.at(-1) + ' ' + w).trim(); if (x.measureText(next).width > width && out.at(-1)) out.push(w); else out[out.length - 1] = next; } return out; };
    x.textBaseline = 'alphabetic';
    say('YETI RUN', 4 * u, 10 * u, 8); x.fillStyle = CREAM;
    for (let i = 0; i < 24; i++) { x.fillStyle = (i % 12 + (i > 11 ? 1 : 0)) % 2 ? CREAM : RED; x.fillRect((4.2 + (i % 12) * 1.9) * u, (11.6 + (i > 11 ? 1.5 : 0)) * u, 1.95 * u, 1.55 * u); }
    const card = left < 2.5 && sim.over;
    if (!card) say(num(sim.total), W - 4 * u, 11 * u, 9, CHEESE, 'right');
    // Anyone who sees only the first seconds should know what this is.
    const hook = this.shown < 2.6, tall = H > W;
    if (hook) { const k = Math.min(1, this.shown * 6) * Math.min(1, (2.6 - this.shown) * 5); x.globalAlpha = k; wrap(sim.route.shape.free ? L('Steruję własnym ciałem!', 'My body is the controller!') : L('Uciekam przed Yeti. Steruję własnym ciałem!', 'Running from a Yeti. My body is the controller!'), 7.5, W - 10 * u).forEach((l, i) => say(l, W / 2, (tall ? 30 : 25) * u + i * 8.6 * u, 7.5, '#fff', 'center')); x.globalAlpha = 1; }
    if (this.label && !card) {
      const age = this.shown - this.label.t;
      if (age < 1.2) { x.globalAlpha = Math.min(1, age * 9, (1.2 - age) * 4); say(this.label.text, W / 2, H * (tall ? 0.72 : 0.84) - age * 3 * u, this.label.cls === 'gold' ? 9.5 : 8, this.label.cls === 'bad' ? '#ffb3a8' : this.label.cls ? CHEESE : '#fff', 'center'); x.globalAlpha = 1; }
    }
    if (sim.over) { const t = this.hooks.line(sim.over, this.view.endT); if (t) { const ls = wrap(t, 7, W - 12 * u); ls.forEach((l, i) => say(l, W / 2, H - (6 + (ls.length - 1 - i) * 8) * u - (card ? (tall ? 30 : 23) * u : tall ? 12 * u : 0), 7, '#fff', 'center')); } }
    if (this.faces.length && !sim.over) { // only with consent, see Tape.faces
      let f = this.faces[0]; for (const g of this.faces) if (g.t <= this.t) f = g;
      const h = (tall ? 30 : 27) * u, w = h * f.img.width / f.img.height; x.fillStyle = INK; x.fillRect(W - w - 4.8 * u, H - h - 4.8 * u, w + 1.6 * u, h + 1.6 * u); x.drawImage(f.img, W - w - 4 * u, H - h - 4 * u, w, h);
    }
    if (card) { // name and score
      const k = 1 - (1 - Math.min(1, (2.5 - left) * 3.2)) ** 3, h = 25 * u, y = H - h * k - (tall ? 8 * u : 0) * k, w = Math.min(W - 8 * u, 120 * u), l = (W - w) / 2, q = 2.4 * u;
      x.fillStyle = CREAM; x.fillRect(l, y, w, h - 3 * u);
      for (let i = 0; i * q < w; i++) for (const r of [0, 1]) { x.fillStyle = (i + r) % 2 ? CREAM : RED; x.fillRect(l + i * q, y + r * q * 0.75, Math.min(q, w - i * q), q * 0.75); }
      x.fillStyle = INK; x.font = font(11.5 * u); x.textAlign = 'left'; x.fillText(`${num(this.score)} ${L('pkt', 'pts')}`, l + 4 * u, y + 15.5 * u);
      x.textAlign = 'right'; x.font = font(6.6 * u); x.fillText('Yeti Run', l + w - 4 * u, y + 11.5 * u); x.font = font(4.6 * u); x.fillStyle = '#5b5275'; x.fillText('Motion Arcade', l + w - 4 * u, y + 17 * u);
    }
    const into = this.t - c.from; if (this.i && into < 0.16) { x.globalAlpha = 1 - into / 0.16; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
  }

  /** Gives it up, e.g. because the player wants another go. */
  stop() { if (this.state !== 'over') this.finish(null, true); }

  private finish(clip: Blob | null, silent = false) {
    if (this.state === 'over') return;
    this.state = 'over'; document.removeEventListener('visibilitychange', this.hidden);
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    this.faces.forEach((f) => f.img.close()); this.faces = []; this.untap(); this.audio.setMusic(false); this.audio.ride(0, 0, 0);
    this.view.replay = false; this.stage.film(null); this.chunks = [];
    if (!silent) this.onDone(clip);
  }
}
