# Aether

A browser-based spatial interface: real-time webcam hand tracking controls a 3D product showcase across three interactive rooms. **100% client-side** — video never leaves your device.

## Architecture

```mermaid
flowchart LR
  Cam["Webcam (640x480@30)"] --> MP["HandLandmarker (GPU)"]
  MP --> Filter["OneEuroFilter + Active Region"]
  Filter --> Engine["Pure Gesture Engine"]
  Mouse["Mouse / Touch / Keys"] --> Bus["Typed InputBus"]
  Engine --> Bus
  Bus --> Scene["R3F 3D Scene (useFrame)"]
  Bus --> UI["React Cold-Path HUD"]
```

## Controls

| Input | Gesture | Mouse / Keyboard Fallback | Action |
|---|---|---|---|
| **Aim / Hover** | Point (index extended) | Move mouse | Aim 3D cursor + highlight |
| **Select** | Point + 700 ms dwell | Left-click / Tap | Pick material or lighting preset |
| **Grab / Move** | Pinch (thumb + index) | Left-drag / Touch-drag | Drag product or light handle (with drag tilt & momentum spin; configurable in Settings) |
| **Scale / Twist** | Two-hand pinch | Mouse wheel | Scale (`0.5x–2.5x`) and rotate |
| **Orbit** | Fist | Right-drag | Orbit product with inertia |
| **Switch Room** | Open-palm swipe | `←` / `→` or header tabs | Dolly between Showroom, Materials, Studio |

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

## Measured Metrics

<!-- METRICS:START -->
- **First-paint JS (static closure, gzip):** `103.70 kB` (`index-BV1fHZOR.js, vendor-ZCaAuEF3.js`; lazy `Scene`, `three`, `r3f`, `drei`, `#bench`, and `@mediapipe/tasks-vision` excluded)
- **Total JS (all chunks, gzip):** `447.67 kB`
- **Hero 3D asset (`public/assets/product.glb`):** `473.8 kB` (Draco + WebP compressed GLB)
- **HandLandmarker model (`public/models/hand_landmarker.task`):** `7635.8 kB`
- **Automated tests:** **122** Vitest unit/fixture tests + Playwright E2E smoke test
<!-- METRICS:END -->
- **Benchmark:** Open `/#bench` for the live fixture confusion matrix, per-gesture precision/recall, false-trigger counts, and engine ms/frame
- **Developer HUD:** Append `?debug` to the URL and press `D` to inspect FPS, rFPS, inference latency, raw vs corrected handedness, segment-labeled v2 recording, and threshold sliders
- **Bundle & asset gates:** Verified in CI via `scripts/check-bundle-graph.mjs`, `scripts/check-asset-version.mjs`, and `npm run check:wasm`

## Privacy & Licenses

- **Privacy:** All camera frames, inference, and 10s clip recordings stay in your browser. Zero uploads, accounts, or telemetry.
- **Code license:** MIT — see [LICENSE](./LICENSE).
- **3D model credit:** Hero product (`MaterialsVariantsShoe`) by Shopify / KhronosGroup `glTF-Sample-Assets`, licensed under **CC-BY 4.0**.
- **Third-party assets:** Documented with sources and licenses in [ASSETS.md](./ASSETS.md).
- **Case study:** See [docs/CASE_STUDY.md](./docs/CASE_STUDY.md).
