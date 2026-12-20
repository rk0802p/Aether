# Case Study: Aether — Hand-Tracked Spatial Interface

## 1. The Problem
Browser-based hand-tracking demos often feel jittery, laggy, and prone to false triggers: raw landmark coordinates shake at rest, single-threshold pinches flicker, and rotating a hand accidentally fires a swipe.

## 2. Architecture: Hot Path vs Cold Path
Aether splits per-frame work from React UI state:
- **Hot path (30–60 Hz):** `requestVideoFrameCallback` → MediaPipe `HandLandmarker` → `OneEuroFilter` → pure `createGestureEngine()` → `inputBus` → mutable `handStore` → `useFrame` (R3F) + `HandOverlay` canvas. Zero React `setState` calls and zero per-frame allocations.
- **Cold path (discrete events):** Room transitions, gesture label changes, tracking status, calibration, and adaptive quality tiers update Zustand (`useUiStore`).

## 3. Making It Feel Physical
- **One Euro Filter:** Adaptive low-pass filtering smooths stationary jitter while raising cutoff frequency during fast motion.
- **Hysteresis & Min-Frames:** Every gesture uses separate enter/exit thresholds (`PINCH_ENTER = 0.22`, `PINCH_EXIT = 0.38`) and consecutive frame persistence (`MIN_FRAMES_ENTER = 3`, `MIN_FRAMES_EXIT = 2`).
- **Active Region Mapping:** Remapping the central 70% of the camera frame to 100% of screen NDC eliminates "gorilla arm" reach.
- **Feel Layer:** Smoothstep aim assist, velocity-clamped visual lookahead (`30 ms`), synthesized WebAudio cues, and 2-second windowed adaptive DPR/environment scaling.

## 4. Reliability & Calibration
- **2 Hz Luma/Contrast Scorer:** Samples a `32×24` offscreen canvas to warn about dark or washed-out lighting only after 2s of poor quality.
- **Personal Calibration:** Median + MAD derivation adapts `PINCH_ENTER` and `PINCH_EXIT` per user in `localStorage`.
- **Engage Clutch:** Disengaged by default until a still open palm is held for 800 ms; auto-disengages after 4s idle or on tab hide.

## 5. Measured Numbers
<!-- METRICS:START -->
- **First-paint JS (static closure, gzip):** `103.16 kB` (`index-Cm45OQit.js, vendor-C9wNY-22.js`; lazy `Scene`, `three`, `r3f`, `drei`, `#bench`, and `@mediapipe/tasks-vision` excluded)
- **Total JS (all chunks, gzip):** `442.37 kB`
- **Hero 3D asset (`public/assets/product.glb`):** `473.8 kB` (Draco + WebP compressed GLB)
- **HandLandmarker model (`public/models/hand_landmarker.task`):** `7635.8 kB`
- **Automated tests:** **109** Vitest unit/fixture tests + Playwright E2E smoke test
<!-- METRICS:END -->
- **Lighthouse (manual baseline, not yet CI-gated):** Re-run Lighthouse CI after installing `@lhci/cli` to track landing scores on every PR.
- **Fixture benchmark:** View live confusion matrix, per-gesture precision/recall, false-trigger counts, and engine ms/frame at `#bench`

## 6. Design System: One Climb, Three Skies
- **Three Atmospheric Rooms:** Room 01 (*Showroom*) uses an indigo hour gradient with faint diagonal hatching; Room 02 (*Materials*) shifts to moon haze with film grain and a live PBR material telemetry card (`MaterialReadout`); Room 03 (*Studio*) moves to cedar smoke with slow flow lines and a `requestAnimationFrame`-driven light-orb coordinate readout (`LightReadout`).
- **Self-Hosted Typography:** Variable `Bricolage Grotesque` for display/UI, `JetBrains Mono` (`tabular-nums`) for telemetry and hex readouts, and `Silkscreen` for 10 px uppercase gesture badges — all bundled via Fontsource with zero external font requests.
- **Instrument Framing & Accessibility:** A `1 px` hairline inset frame with corner telemetry, glass surfaces (`backdrop-blur: 18px` gated down by `qualityTier`), `44 px` minimum touch targets, accessible `role="switch"` controls, focus-trapped drawers, and full `prefers-reduced-motion` / `reducedMotionOverride` support.

## 7. Next Steps & Open Measurements
- Benchmark `HandLandmarker` inside a classic Web Worker on real hardware before deciding whether to merge (see [WORKER_SPIKE.md](./WORKER_SPIKE.md)).
- Evaluate the opt-in push-palm-forward detector (`depthPushEnabled`, default `false`) on real open-palm clips before exposing a UI toggle.
