import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export async function createLandmarker(base: string, delegate: 'GPU' | 'CPU', canvas?: OffscreenCanvas) {
  const files = await FilesetResolver.forVisionTasks(base + 'mediapipe', true);
  return PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: base + 'models/pose.task', delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
    ...(canvas ? { canvas } : {}),
  });
}
