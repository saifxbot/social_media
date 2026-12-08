#!/usr/bin/env node
/**
 * Points at the browser harness that runs the real upload modesty pipeline.
 *
 * Why not a pure Node CLI? The production filter uses canvas, MediaRecorder,
 * ONNX Runtime WASM, and MediaPipe — all browser APIs.
 *
 * Usage:
 *   npm run dev
 *   node scripts/test-modesty.mjs [optional/path/hint.jpg]
 *
 * Offline video-only (different stack — OpenCV Python, not the upload path):
 *   bash services/moderation/setup_env.sh
 *   .venv-yolo/bin/python services/moderation/video_modesty_blur.py \
 *     -i in.mp4 -o out.mp4 --conf 0.35
 */

import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const hint = process.argv[2] ? resolve(process.argv[2]) : null;
const url = 'http://localhost:3000/dev/modesty-lab';

console.log(`
Modesty test harness (production client pipeline)

1. Start the app:  npm run dev
2. Sign in as a user with User.adminRole (staff)
3. Open:           ${url}
4. Drop an image or video → Run modesty filter
   - Image BLOCK  → discarded (no download; matches upload reject)
   - Image BLUR   → hijabi faces blurred; Download result
   - Image ALLOW  → original returned
   - Video BLUR   → re-encoded with privacy blur; Download result
   - Video ALLOW  → original returned

Console: MODESTY_DEBUG=1 is set automatically on that page.
`);

if (hint) {
  console.log(`Suggested file to drop: ${hint}`);
  console.log(`(file:// ${pathToFileURL(hint).href})`);
}
