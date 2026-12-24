import type { Landmark } from '../engine/motion';

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]];

/** The player as the camera sees them, mirrored, with the detected skeleton on top. */
export class Preview {
  private x: CanvasRenderingContext2D;
  constructor(private c: HTMLCanvasElement) { this.x = c.getContext('2d')!; }

  draw(video: HTMLVideoElement | undefined, lm: Landmark[] | null, aspect: number, guide: boolean) {
    const h = guide ? 540 : 200, w = Math.round(h * (video?.videoWidth ? video.videoWidth / video.videoHeight : aspect));
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    const x = this.x;
    x.save(); x.scale(-1, 1); x.translate(-w, 0);
    if (video && video.readyState > 1) x.drawImage(video, 0, 0, w, h);
    else { x.fillStyle = '#3a3160'; x.fillRect(0, 0, w, h); }
    if (lm) {
      const ok = (i: number) => (lm[i]?.visibility ?? 1) > 0.5;
      x.strokeStyle = x.fillStyle = '#18c2b2'; x.lineWidth = h * 0.018; x.lineCap = 'round';
      x.beginPath();
      for (const [a, b] of BONES) if (ok(a) && ok(b)) { x.moveTo(lm[a].x * w, lm[a].y * h); x.lineTo(lm[b].x * w, lm[b].y * h); }
      x.stroke();
      if (ok(0)) { x.beginPath(); x.arc(lm[0].x * w, lm[0].y * h, h * 0.03, 0, 7); x.fill(); }
    }
    if (guide) { // where the shoulders should be: the same limits calibration uses
      const l = w * 0.26, r = w * 0.74, t = h * 0.08, b = h * 0.97, k = h * 0.09;
      x.strokeStyle = '#fff6e6'; x.lineWidth = 5; x.beginPath();
      for (const [px, py, sx, sy] of [[l, t, 1, 1], [r, t, -1, 1], [l, b, 1, -1], [r, b, -1, -1]]) { x.moveTo(px + sx * k, py); x.lineTo(px, py); x.lineTo(px, py + sy * k); }
      x.stroke();
    }
    x.restore();
  }
}
