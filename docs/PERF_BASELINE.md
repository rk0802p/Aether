# Aether Performance Baseline

Measured on the production build (`npm run build && npm run preview -- --host 127.0.0.1 --port 4173`) in headless Chromium (1280×720, software WebGL / SwiftShader).

> Note: Long-task durations in headless Chromium reflect software WebGL rasterization overhead; compare **relative** before/after deltas on the same environment (frames, rFPS, `invalidate()` calls, and long-task totals).

## Bundle Graph (Step 0)

- First-paint JS (static import closure, gzip): **103.59 kB** (budget: `130.00 kB`)
  - `index-DPAeEdGZ.js`: `34.16 kB` gzip
  - `vendor-ZCaAuEF3.js`: `69.43 kB` gzip
- Total JS across all chunks (incl. lazy 3D & MediaPipe): **1590.64 kB raw / 446.99 kB gzip**

## Earlier "Stuck on One Side" Bug Status

Reproduced and fixed earlier in the working tree (uncommitted): the `<div role="region">` stage wrapper in `src/scene/Scene.tsx` was matched by `UI_TARGET_SELECTOR` in `src/input/mouseFallback.ts`, blocking canvas pointer events. Fixed with `data-scene-stage="true"` and `:not([data-scene-stage])`, covered by unit and Playwright regression tests.

## Baseline Scenario Measurements (`?debug`, read-only `window.__aetherPerfDebug`)

| Scenario | Duration | Rendered Frames | rFPS | `invalidate()` Calls | Long Tasks | Total Long-Task Time | Active at End |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| (a) Idle, no camera | 10.02 s | 0 | 0.00 | 0 | 0 | 0 ms | `false` |
| (b) Mouse drag (10 s) | 10.30 s | 161 | 15.63 | 259 | 79 | 6078 ms | `true` |
| (c) Still hand (replay, 3.5 s) | 3.53 s | 50 | 14.15 | 78 | 51 | 4356 ms | `true` |
| (d) Room switch (`ArrowRight`) | 3.05 s | 38 | 12.45 | 61 | 38 | 2943 ms | `true` |
| (d+) Post-room idle (3 s)* | 3.03 s | 54 | 17.82 | 81 | 55 | 3049 ms | `true` |

\* In the baseline run, the 150-frame (4.95 s) still-hand replay was still active during the room switch and post-room check, keeping `handStore.ghostActive === true` and forcing continuous rendering.

## WASM Assets Loaded (Step 4 Preview)

Headless Chromium loaded only:
- `/wasm/vision_wasm_internal.js`
- `/wasm/vision_wasm_internal.wasm`
- `/models/hand_landmarker.task`

It did **not** load `vision_wasm_module_internal.*`. (Firefox / Safari not yet tested in this environment.)
