import { useCallback, useEffect, useRef, useState } from "react";
import { inputBus } from "../input/inputBus";
import { useUiStore } from "../store/uiStore";

const MAX_CUSTOM_MODEL_BYTES = 50 * 1024 * 1024;

export type CustomModelState = {
  modelInputRef: React.RefObject<HTMLInputElement | null>;
  isDraggingGlb: boolean;
  setIsDraggingGlb: (dragging: boolean) => void;
  toastMessage: string | null;
  loadCustomModelFile: (file: File) => void;
  clearCustomModel: () => void;
};

/**
 * Handles local `.glb` / self-contained `.gltf` validation, size limits,
 * drag-and-drop state, toast errors, and object-URL lifecycle cleanup.
 */
export function useCustomModel(): CustomModelState {
  const modelInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingGlb, setIsDraggingGlb] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const customModelUrl = useUiStore((state) => state.customModelUrl);

  useEffect(() => {
    return () => {
      if (customModelUrl) URL.revokeObjectURL(customModelUrl);
    };
  }, [customModelUrl]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 4500);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toastMessage]);

  const loadCustomModelFile = useCallback((file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".glb") && !lower.endsWith(".gltf")) {
      setToastMessage(
        "Unsupported file type. Please choose a .glb or self-contained .gltf file.",
      );
      return;
    }
    if (file.size > MAX_CUSTOM_MODEL_BYTES) {
      setToastMessage("Model exceeds the 50 MB size limit.");
      return;
    }
    if (lower.endsWith(".gltf")) {
      void file.text().then((raw) => {
        try {
          const parsed = JSON.parse(raw) as {
            buffers?: Array<{ uri?: string }>;
            images?: Array<{ uri?: string }>;
          };
          const hasExternalBuffer = parsed.buffers?.some(
            (b) => typeof b.uri === "string" && !b.uri.startsWith("data:"),
          );
          const hasExternalImage = parsed.images?.some(
            (i) => typeof i.uri === "string" && !i.uri.startsWith("data:"),
          );
          if (hasExternalBuffer || hasExternalImage) {
            setToastMessage(
              "External .gltf resources are not supported. Export as a single .glb file.",
            );
            return;
          }
          const nextUrl = URL.createObjectURL(file);
          useUiStore.getState().setCustomModel(nextUrl, file.name);
          inputBus.emit({ type: "reset-view" });
        } catch {
          setToastMessage("Invalid .gltf JSON file.");
        }
      });
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    useUiStore.getState().setCustomModel(nextUrl, file.name);
    inputBus.emit({ type: "reset-view" });
  }, []);

  const clearCustomModel = useCallback(() => {
    useUiStore.getState().setCustomModel(null, null);
    inputBus.emit({ type: "reset-view" });
  }, []);

  return {
    modelInputRef,
    isDraggingGlb,
    setIsDraggingGlb,
    toastMessage,
    loadCustomModelFile,
    clearCustomModel,
  };
}
