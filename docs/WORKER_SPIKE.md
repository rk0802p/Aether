# Web Worker Inference Spike (C4)

## Decision
**Not merged yet.** A Web Worker migration for `@mediapipe/tasks-vision` `HandLandmarker` should only merge after measuring main-thread frame time, input latency, and FPS on a real webcam/recording before and after.

## Key Constraints Found
1. **Classic vs. Module Worker:** MediaPipe's WASM loader uses `importScripts()` internally when initialized from a worker, which fails in ES module workers (`type: "module"`). A classic worker or Vite worker bundle wrapper is required.
2. **Frame Transfer Cost:** Passing video frames from the main thread to a worker requires `createImageBitmap(video)` (copy/GPU-readback) and transferring the `ImageBitmap` via `postMessage(bitmap, [bitmap])`. On some GPUs this adds latency compared to direct `detectForVideo(video, ts)` on the main thread.
3. **WebGL Context Sharing:** GPU delegate inside a worker relies on `OffscreenCanvas` WebGL support, which varies across browsers and mobile WebViews.
4. **Measurement Needed:** No real-hardware before/after numbers were captured in this environment. Once real clips exist under `tests/fixtures/real/`, benchmark:
   - Main-thread JS frame time (DevTools Performance / Long Tasks)
   - End-to-end input latency (`Lat` in Debug HUD)
   - Tracking FPS & rendered FPS (`FPS` / `rFPS`)
