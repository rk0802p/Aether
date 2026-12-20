export type WebGLDetector = (contextId: "webgl2" | "webgl") => unknown;

/**
 * Checks whether the current browser environment can create a WebGL2 or WebGL1 context.
 * Accepts an optional detector function for unit testing.
 */
export function isWebGLAvailable(detector?: WebGLDetector): boolean {
  if (detector) {
    try {
      return detector("webgl2") !== null || detector("webgl") !== null;
    } catch {
      return false;
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
