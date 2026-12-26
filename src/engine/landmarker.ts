import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export async function createLandmarker(base: string, delegate: 'GPU' | 'CPU', canvas?: OffscreenCanvas) {
  const files = await FilesetResolver.forVisionTasks(base + 'mediapipe', true);
  // Outside a worker MediaPipe loads this module as a plain script, which cannot work, so hand it over first.
  if (typeof document !== 'undefined') (globalThis as { ModuleFactory?: unknown }).ModuleFactory = (await import(/* @vite-ignore */ files.wasmLoaderPath)).default;
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: base + 'models/pose.task', delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
    ...(canvas ? { canvas } : {}),
  });
}
