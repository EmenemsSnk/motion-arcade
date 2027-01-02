import { cpSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// MediaPipe's runtime is served from our own origin instead of a CDN.
const from = 'node_modules/@mediapipe/tasks-vision/wasm/';
mkdirSync('public/mediapipe', { recursive: true });
for (const f of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  const to = 'public/mediapipe/' + f;
  if (!existsSync(to) || statSync(to).size !== statSync(from + f).size) cpSync(from + f, to); // two runs side by side must not trip over each other
}

export default defineConfig({
  assetsInclude: ['**/*.bin'],
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { testTimeout: 30_000 }, // bots ride whole courses, and the machine that publishes can be slow
});
