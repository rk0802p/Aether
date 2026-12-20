export type ManagedCameraSession = {
  stop: () => void;
};

export type ManagedLandmarker = {
  close: () => void;
};

export type ManagedTrackingLoop = {
  stop: () => void;
};

export type StartCameraResult<TCam extends ManagedCameraSession = ManagedCameraSession> =
  | { ok: true; session: TCam }
  | { ok: false; reason: string; status: "denied" | "unavailable" | "lost" };

export type SessionControllerDeps<
  TCam extends ManagedCameraSession = ManagedCameraSession,
  TLandmarker extends ManagedLandmarker = ManagedLandmarker,
> = {
  startCamera: (onDisconnect: () => void) => Promise<StartCameraResult<TCam>>;
  createLandmarker: () => Promise<TLandmarker>;
  startLoop: (
    landmarker: TLandmarker,
    isCurrent: () => boolean,
  ) => ManagedTrackingLoop;
  onReady: () => void;
  onCameraError: (reason: string, status: "denied" | "unavailable" | "lost") => void;
  onInitError: (error: unknown) => void;
  onStop: (nextStatus: "idle" | "lost") => void;
};

export type TrackingSessionController = {
  start: () => Promise<void>;
  stop: (nextStatus?: "idle" | "lost") => void;
  getActiveCounts: () => { cameras: number; landmarkers: number; loops: number };
};

/**
 * Manages camera, HandLandmarker, and tracking-loop lifecycles with an
 * incrementing session id so rapid start/stop/start calls never leak streams
 * or leave duplicate loops running.
 */
export function createTrackingSessionController<
  TCam extends ManagedCameraSession = ManagedCameraSession,
  TLandmarker extends ManagedLandmarker = ManagedLandmarker,
>(
  deps: SessionControllerDeps<TCam, TLandmarker>,
): TrackingSessionController {
  let sessionId = 0;
  let activeCamera: TCam | null = null;
  let activeLandmarker: TLandmarker | null = null;
  let activeLoop: ManagedTrackingLoop | null = null;

  const stop = (nextStatus: "idle" | "lost" = "idle"): void => {
    sessionId += 1;
    activeLoop?.stop();
    activeLoop = null;
    activeCamera?.stop();
    activeCamera = null;
    activeLandmarker?.close();
    activeLandmarker = null;
    deps.onStop(nextStatus);
  };

  const start = async (): Promise<void> => {
    stop("idle");
    const currentId = sessionId;

    const [camSettled, lmSettled] = await Promise.allSettled([
      deps.startCamera(() => {
        if (sessionId !== currentId) return;
        stop("lost");
      }),
      deps.createLandmarker(),
    ]);

    const camSession =
      camSettled.status === "fulfilled" && camSettled.value.ok
        ? camSettled.value.session
        : null;
    const landmarker =
      lmSettled.status === "fulfilled" ? lmSettled.value : null;

    if (sessionId !== currentId) {
      camSession?.stop();
      landmarker?.close();
      return;
    }

    if (camSettled.status === "rejected" || lmSettled.status === "rejected") {
      camSession?.stop();
      landmarker?.close();
      stop("idle");
      const error: unknown =
        lmSettled.status === "rejected"
          ? lmSettled.reason
          : camSettled.status === "rejected"
            ? camSettled.reason
            : undefined;
      deps.onInitError(error);
      return;
    }

    if (!camSettled.value.ok) {
      landmarker?.close();
      deps.onCameraError(camSettled.value.reason, camSettled.value.status);
      return;
    }

    if (!camSession || !landmarker) {
      camSession?.stop();
      landmarker?.close();
      stop("idle");
      deps.onInitError(new Error("Incomplete tracking session resources"));
      return;
    }

    activeCamera = camSession;
    activeLandmarker = landmarker;
    activeLoop = deps.startLoop(landmarker, () => sessionId === currentId);
    deps.onReady();
  };

  return {
    start,
    stop,
    getActiveCounts: () => ({
      cameras: activeCamera ? 1 : 0,
      landmarkers: activeLandmarker ? 1 : 0,
      loops: activeLoop ? 1 : 0,
    }),
  };
}
