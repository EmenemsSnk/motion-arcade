import { createLandmarker } from './landmarker';
import type { PoseLandmarker } from '@mediapipe/tasks-vision';

let lm: PoseLandmarker | undefined;

self.onmessage = async (e: MessageEvent) => {
  const { type } = e.data;
  if (type === 'init') {
    try {
      lm = await createLandmarker(e.data.base, e.data.delegate, new OffscreenCanvas(16, 16));
      postMessage({ type: 'ready' });
    } catch (err) {
      postMessage({ type: 'error', message: String(err) });
    }
  } else if (type === 'frame') {
    const frame: ImageBitmap = e.data.frame;
    try {
      const r = lm!.detectForVideo(frame, e.data.t);
      postMessage({ type: 'pose', landmarks: r.landmarks[0] ?? null, aspect: frame.width / frame.height, t: e.data.t });
    } catch (err) {
      postMessage({ type: 'error', message: String(err) });
    } finally {
      frame.close();
    }
  }
};
