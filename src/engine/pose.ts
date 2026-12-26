import type { Landmark } from './motion';

export type PoseListener = (lm: Landmark[] | null, aspect: number, t: number) => void;

export interface PoseSource {
  readonly video?: HTMLVideoElement;
  /** Name of the backend in use, for the debug readout. */
  readonly backend: string;
  /** Milliseconds from the picture to the pose: all of it, and the recognition alone. */
  readonly delay?: number; readonly work?: number;
  stop(): void;
}

type Detector = { name: string; detect(frame: ImageBitmap, t: number): void; close(): void };

const base = () => new URL('./', location.href).href;

/** A fresh worker per attempt: MediaPipe's module loader cannot be initialised twice in one realm. */
function workerDetector(delegate: 'GPU' | 'CPU', onPose: PoseListener, onFail: () => void): Promise<Detector> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' });
    let ready = false;
    const fail = (m: string) => {
      clearTimeout(timer); w.terminate();
      if (ready) onFail(); else reject(new Error(m));
    };
    const timer = setTimeout(() => fail('timeout'), 45000);
    w.onerror = (e) => fail(e.message || 'worker error');
    w.onmessage = ({ data }) => {
      if (data.type === 'ready') {
        ready = true; clearTimeout(timer);
        resolve({
          name: 'worker/' + delegate,
          detect: (frame, t) => w.postMessage({ type: 'frame', frame, t }, [frame]),
          close: () => w.terminate(),
        });
      } else if (data.type === 'pose') onPose(data.landmarks, data.aspect, data.t / 1000);
      else fail(data.message);
    };
    w.postMessage({ type: 'init', base: base(), delegate });
  });
}

async function mainThreadDetector(onPose: PoseListener): Promise<Detector> {
  const { createLandmarker } = await import('./landmarker');
  const lm = await createLandmarker(base(), 'CPU');
  return {
    name: 'main/CPU',
    detect(frame, t) {
      const r = lm.detectForVideo(frame, t);
      onPose(r.landmarks[0] ?? null, frame.width / frame.height, t / 1000);
      frame.close();
    },
    close: () => lm.close(),
  };
}

export async function openCamera(): Promise<HTMLVideoElement> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('no camera API', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, min: 15 } },
  }).catch((e) => {
    if (e?.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ video: true });
    throw e;
  });
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play();
  return video;
}

export async function startCameraPose(video: HTMLVideoElement, listener: PoseListener): Promise<PoseSource> {
  let busy = false, stopped = false, det: Detector | undefined;
  let delay = 0, work = 0, taken = 0;
  const onPose: PoseListener = (l, a, t) => {
    const now = performance.now(); busy = false;
    work += (now - t * 1000 - work) * 0.1; delay += (now - taken - delay) * 0.1;
    listener(l, a, t);
    void look(); // the next picture may be waiting already: do not lose time until the next frame is drawn
  };

  const connect = async (from = 0) => {
    const attempts = [
      () => workerDetector('GPU', onPose, () => { det = undefined; void connect(1); }),
      () => workerDetector('CPU', onPose, () => { det = undefined; void connect(2); }),
      () => mainThreadDetector(onPose),
    ].slice(from);
    let last: unknown;
    for (const a of attempts) {
      try { det = await a(); busy = false; return; } catch (e) { last = e; console.warn('Pose backend failed, trying next:', e); }
    }
    throw last;
  };
  await connect();

  // Some cameras ignore the 30 fps wish; tracking faster than that only slows the picture down.
  let lastTime = -1, lastRun = 0, shot = 0;
  // When the picture was really taken, where the browser tells.
  const stamp = (_: number, d: VideoFrameCallbackMetadata) => { shot = d.captureTime ?? 0; if (!stopped) video.requestVideoFrameCallback(stamp); };
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(stamp);
  const loop = () => { if (!stopped) { requestAnimationFrame(loop); void look(); } };
  const look = async () => {
    if (stopped || busy || !det || video.readyState < 2 || video.currentTime === lastTime || performance.now() - lastRun < 24) return;
    lastRun = performance.now();
    lastTime = video.currentTime;
    busy = true;
    const t = performance.now(); taken = shot > t - 400 && shot < t ? shot : t;
    try {
      const w = 320, h = Math.round((w * video.videoHeight) / video.videoWidth);
      const frame = await createImageBitmap(video, { resizeWidth: w, resizeHeight: h })
        .catch(() => createImageBitmap(video));
      if (det) det.detect(frame, t); else { frame.close(); busy = false; }
    } catch { busy = false; }
  };
  loop();

  return {
    video,
    get backend() { return det?.name ?? 'connecting'; },
    get delay() { return delay; }, get work() { return work; },
    stop() {
      stopped = true; det?.close();
      (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    },
  };
}
