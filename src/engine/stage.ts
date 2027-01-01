import * as THREE from 'three';
import { Glow } from './post';

/** The one canvas all games draw on, with its automatic quality control. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  /** Phones: fewer pixels from the start, because tracking needs the graphics chip too. */
  readonly light = matchMedia('(pointer: coarse)').matches;
  w = 1; h = 1;
  ratio: number;
  shadows = true;
  /** Glow and colour grading: never on phones, and the first thing to go when a computer struggles. */
  effects: boolean;
  private glow?: Glow;
  onResize: (() => void)[] = [];
  private slowT = 0; private slowN = 0; private slowest = 0; private futile = 0;

  constructor(canvas: HTMLCanvasElement, private fixed?: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.autoClear = false;
    this.ratio = fixed ?? Math.min(devicePixelRatio, this.light ? 1.25 : 2);
    this.effects = !this.light && this.renderer.capabilities.maxSamples >= 4 && !!this.renderer.extensions.get('EXT_color_buffer_float');
    this.resize();
  }

  /** Draws the scene over the whole picture, with effects where the device can afford them. */
  draw(scene: THREE.Scene, cam: THREE.Camera) {
    const r = this.renderer; r.setViewport(0, 0, this.w, this.h); r.clear();
    if (this.effects) (this.glow ??= new Glow(r)).render(scene, cam); else r.render(scene, cam);
  }

  private filming: [number, number] | null = null;
  /** Draws in the size of a clip instead of the screen; the page shows the middle of it. Null goes back to the screen. */
  film(size: [number, number] | null) { this.filming = size; this.renderer.domElement.style.objectFit = size ? 'cover' : ''; this.resize(); }

  resize() {
    [this.w, this.h] = this.filming ?? [innerWidth, innerHeight];
    this.renderer.setPixelRatio(this.filming ? 1 : this.ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.onResize.forEach((f) => f());
  }

  /** Gives up effects, then sharpness, then shadows, for a steady frame rate. Call with real frame times.
   * @param work ms the tracking takes: it shares the graphics chip, and late reactions are worse than a softer picture. */
  adapt(dt: number, work = 0) {
    if (this.fixed || this.filming || dt > 0.25) return;
    this.slowT += dt;
    if (++this.slowN < 40) return;
    const avg = this.slowT / this.slowN;
    this.slowT = this.slowN = 0;
    const late = work > 50 ? work / 1000 : 0, cost = avg + late;
    if ((avg < 0.021 && !late) || this.futile > 1) return;
    // Low-power mode caps the frame rate: then cheaper pictures would gain nothing.
    this.futile = this.slowest && cost > this.slowest * 0.93 ? this.futile + 1 : 0; this.slowest = cost;
    if (this.effects) { this.effects = false; this.futile = 0; }
    else if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); this.resize(); }
    else if (this.shadows) { this.shadows = this.renderer.shadowMap.enabled = false; }
    else if (this.ratio > 0.7) { this.ratio = 0.7; this.resize(); }
  }
  get quality() { return `${this.ratio.toFixed(2)}x${this.effects ? '+' : ''}${this.shadows ? '' : ' -'}`; }
}
