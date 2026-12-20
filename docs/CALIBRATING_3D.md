# Recording Real Clips & Re-Deriving 3D Pinch Thresholds

Default thresholds (`PINCH_ENTER = 0.22`, `PINCH_EXIT = 0.38`) remain unchanged until real webcam recordings are collected.

## 1. Capture Real Clips
1. Open the app with `/?debug`.
2. Start the camera and press `D` to open the Debug HUD.
3. Observe the live **`Pinch 2D/3D`** readout while holding:
   - Open palm wide
   - Comfortable pinch (thumb + index touching)
   - Pinch rotated sideways / tilted toward the camera
   - Quick pinch-tap (touch & release)
   - Relaxing after pinch (verify no false swipe)
4. Click **Record**, perform the gesture for 3–5 seconds, click **Stop Rec**, then **Save JSON**.
5. Save clips under `tests/fixtures/` (e.g. `real_pinch.json`, `real_point.json`, `real_fist.json`, `real_swipe.json`, `real_false_positives.json`).

## 2. Re-Derive 3D Thresholds
1. Replay each clip through `/#bench` to inspect the confusion matrix and engine ms/frame.
2. Feed the collected open-hand and closed-pinch 3D `worldLandmarks` ratios into `derivePinchCalibration(openRatios, closedRatios)` from `src/calibration/index.ts`.
3. Confirm hysteresis gap (`PINCH_EXIT >= PINCH_ENTER + 0.10`) prevents flicker and false positives across all recorded clips before updating `GESTURE_CONFIG` defaults.
