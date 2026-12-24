import type { Vec2 } from '../engine/motion';

const DWELL = 1.1;

/** A raised hand moves the pointer; holding it over a button presses the button. */
export class HandPointer {
  private aim: HTMLElement | null = null;
  private hold = 0;
  private wait = 0;
  constructor(private el: HTMLElement, private ring: SVGElement, private onPick: () => void) {}

  /** Ignore the hand briefly, so one gesture cannot press two screens in a row. */
  rest(seconds: number) { this.wait = seconds; this.set(null); }

  update(cursor: Vec2 | null, dt: number) {
    this.wait = Math.max(0, this.wait - dt);
    const targets = cursor ? [...document.querySelectorAll<HTMLElement>('[data-hand]')].filter((b) => b.offsetParent) : [];
    if (!cursor || !targets.length) { this.el.style.opacity = '0'; this.set(null); return; }
    const x = cursor.x * innerWidth, y = cursor.y * innerHeight;
    this.el.style.opacity = '1';
    this.el.style.transform = `translate(${x}px, ${y}px)`;
    if (this.wait) return;
    // The button already aimed at keeps a wider border, so a shaky hand does not lose it.
    const over = (b: HTMLElement, pad: number) => { const r = b.getBoundingClientRect(); return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad; };
    const hit = this.aim && targets.includes(this.aim) && over(this.aim, 26) ? this.aim : targets.find((b) => over(b, 3)) ?? null;
    if (hit !== this.aim) this.set(hit);
    if (!hit) return;
    this.hold += dt;
    this.ring.style.strokeDasharray = `${Math.min(100, (this.hold / DWELL) * 100)} 100`;
    if (this.hold >= DWELL) { this.rest(0.9); this.onPick(); hit.click(); }
  }

  private set(b: HTMLElement | null) {
    this.aim?.classList.remove('aim'); b?.classList.add('aim');
    this.aim = b; this.hold = 0; this.ring.style.strokeDasharray = '0 100';
  }
}
