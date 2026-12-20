import type { Handedness } from "./types";

/**
 * MediaPipe HandLandmarker assumes mirrored (selfie) input when predicting
 * handedness. When raw camera video frames are fed un-mirrored (mirrored only
 * via CSS on the preview element), Left and Right labels are inverted.
 */
export function mapHandedness(
  label: Handedness,
  inputIsMirrored: boolean,
): Handedness {
  if (inputIsMirrored) return label;
  return label === "Left" ? "Right" : "Left";
}
