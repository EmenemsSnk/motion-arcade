import { cpSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';

// MediaPipe's runtime is served from our own origin instead of a CDN.
const from = 'node_modules/@mediapipe/tasks-vision/wasm/';
mkdirSync('public/mediapipe', { recursive: true });
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  cpSync(from + f, 'public/mediapipe/' + f);
}

export default defineConfig({
  assetsInclude: ['**/*.bin'],
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
