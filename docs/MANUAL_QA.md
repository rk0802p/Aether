# Manual QA Checklist (Real Device / Vercel Preview)

Run these checks on a real webcam + Vercel preview deployment before cutting a release:

- [ ] **Handedness check (`?debug` → `D`):** Raise your real **Right** hand and verify the Debug HUD `Hand raw→corr` readout shows `corrected = Right`, and Settings → Dominant hand selects the expected hand when two hands are in view. Do not flip `mapHandedness()` without real-camera evidence.
- [ ] **Demand-mode animation check:**
  - Leave the app idle for 5 seconds; `rFPS` in the Debug HUD should drop toward `0` and **Quality Tier** must not downgrade.
  - Switch rooms (`←` / `→`), hover/select swatches, drag the Studio light orb, and right-drag/fist-orbit the product; every transition must animate smoothly to rest without stalling mid-ease.
- [ ] **CSP check on Vercel preview:** Open DevTools Console on the preview URL, start the camera, load a custom `.glb`, and record/preview a clip. Confirm **zero** `securitypolicyviolation` or CSP console errors.
- [ ] **Quality recovery on 60 Hz display:** Throttle CPU in DevTools until `Quality Tier` drops from `HIGH` → `MEDIUM`/`LOW`, then remove throttling. Confirm the tier steps back up to `HIGH` on a 60 Hz display.
- [ ] **Clip re-record:** Record a short clip, close/preview it, then immediately start a second recording. Confirm the second recorder keeps running to completion and does not immediately stop.
- [ ] **Custom model load & disposal:**
  - Drop a valid `.glb` (< 50 MB) → renders normalized and resets view.
  - Drop a `.gltf` referencing external `.bin`/images → shows an error toast.
  - Drop a file > 50 MB → rejected with size-limit toast.
  - Click **Reset** → restores `product.glb` cleanly with no WebGL warnings.
- [ ] **Pinch ratio (2D / 3D):** Watch `Pinch 2D/3D` in the Debug HUD during open hand, closed pinch, and angled pinch; see [CALIBRATING_3D.md](./CALIBRATING_3D.md) before changing defaults.
