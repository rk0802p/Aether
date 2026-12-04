# Aether

A browser-based spatial interface: real-time webcam hand tracking controls a 3D product showcase across three interactive rooms. **100% client-side** — video never leaves your device.

## Features

- **On-device hand tracking:** MediaPipe `HandLandmarker` (VIDEO mode, GPU delegate) with self-hosted WASM and model assets (`public/wasm/`, `public/models/`).
- **Zero-allocation hot path:** Preallocated landmark pools, `OneEuroFilter` adaptive smoothing, active-region mapping, and ref/store-driven `useFrame` rendering.
- **Four v1 gestures:**
  - **Point:** Aim 3D cursor, hover highlight, 700 ms dwell-to-select.
  - **Pinch:** Grab and drag on a camera-facing plane; two-hand pinch scales (`0.5x–2.5x`) and rotates.
  - **Fist:** Orbit product with angular velocity inertia.
  - **Open palm swipe:** Switch between **Showroom**, **Materials**, and **Studio** rooms.
- **Full fallback:** Mouse, touch, wheel, and keyboard (`←`/`→`) emit the exact same `InputEvent`s onto `inputBus`.
- **Debug HUD (`D` key):** Live FPS, inference ms, latency ms, threshold sliders, and JSON fixture Record / Save / Replay.

## Commands

```bash
npm install
npm run dev          # Start Vite dev server
npm run typecheck    # TypeScript strict check
npm run lint         # ESLint (strictTypeChecked)
npm run test         # Vitest unit & fixture tests
npm run test:e2e     # Playwright smoke test (fake camera)
npm run build        # Production build
```

## Bundle & Test Metrics

- **Initial JS:** ~80.3 KB gzipped (`Scene` and `@mediapipe/tasks-vision` are lazy-loaded)
- **Unit & fixture tests:** 27 tests passing across 6 test files (`inputBus`, `mouseFallback`, `oneEuro`, `mapping`, `geometry`, `gestures`)
- **Privacy:** All camera frames and landmarks stay in-browser; no backend or telemetry.
