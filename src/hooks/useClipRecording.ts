import { useCallback, useEffect, useRef, useState } from "react";
import {
  createClipLifecycle,
  pickSupportedMimeType,
  startClipRecording,
} from "../recorder/clipRecorder";
import { useUiStore } from "../store/uiStore";

/**
 * Manages 10-second WebM/MP4 canvas+webcam clip recording and blob URL cleanup.
 */
export function useClipRecording(
  stageRef: React.RefObject<HTMLDivElement | null>,
  videoRef: React.RefObject<HTMLVideoElement | null>,
) {
  const [clipRecording, setClipRecording] = useState(false);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [clipLifecycle] = useState(() =>
    createClipLifecycle((url) => {
      URL.revokeObjectURL(url);
    }),
  );
  const clipLifecycleRef = useRef(clipLifecycle);
  const clipSupported = pickSupportedMimeType() !== null;

  useEffect(() => {
    const lifecycle = clipLifecycleRef.current;
    return () => {
      lifecycle.dispose();
    };
  }, []);

  const toggleClip = useCallback(() => {
    const lifecycle = clipLifecycleRef.current;
    if (lifecycle.isRecording()) {
      lifecycle.stop();
      setClipRecording(false);
      return;
    }
    const canvas = stageRef.current?.querySelector("canvas");
    if (!canvas) return;
    setClipUrl(null);
    const started = lifecycle.start((onComplete) =>
      startClipRecording(
        canvas,
        videoRef.current,
        () => useUiStore.getState().currentGesture.toUpperCase(),
        (url) => {
          onComplete(url);
          setClipRecording(false);
          setClipUrl(lifecycle.getUrl());
        },
        () => {
          lifecycle.stop();
          setClipRecording(false);
        },
      ),
    );
    setClipRecording(started);
  }, [stageRef, videoRef]);

  const closeClip = useCallback(() => {
    clipLifecycleRef.current.clearUrl();
    setClipUrl(null);
  }, []);

  return {
    clipSupported,
    clipRecording,
    clipUrl,
    toggleClip,
    closeClip,
  };
}
