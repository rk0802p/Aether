# Real Gesture Clips (Maintainer-Recorded)

This folder is reserved for **anonymized real webcam landmark clips** recorded with the Debug HUD (`?debug` → `D` → **Record** → **Save JSON**).

> Do **not** commit synthetic or fabricated clips here. Only real landmark JSON exported from a webcam session belongs in this directory.

## Recommended Clip Set
1. `point_to_dwell_normal.json` — steady pointing in normal indoor lighting
2. `pinch_tap_and_drag.json` — short pinch-taps mixed with slow pinch-drag
3. `fist_orbit_slow.json` — slow wrist rotation while holding a fist
4. `relax_after_pinch.json` — relaxing from pinch/fist back to open palm (checks accidental swipe false triggers)
5. `angled_pinch_3d.json` — pinch rotated toward/away from the camera (with `worldLandmarks`)
6. `low_light_hand.json` — dimly lit room for robustness checks

## Schema (v2 Recorder Envelope)
```json
{
  "version": 2,
  "metadata": {
    "recordedAt": "2026-12-21T00:00:00.000Z",
    "camera": "Integrated Webcam (640x480)",
    "lighting": "normal",
    "handedness": "Right"
  },
  "frames": [
    { "t": 0, "videoWidth": 640, "videoHeight": 480, "label": "pinch", "hands": [...] }
  ]
}
```
Once real clips are committed here, Phase C2 threshold re-derivation (`PINCH_ENTER`, `PINCH_EXIT`, `EXTENDED_MARGIN`, adaptive OneEuro parameters) can be measured accurately before and after.
