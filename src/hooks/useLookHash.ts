import { useEffect, useRef, useState } from "react";
import { formatLookHash, parseLookHash } from "../lib/shareLook";
import { useUiStore } from "../store/uiStore";

/**
 * Syncs the `#bench` route and shareable `#room=&mat=&light=` look hash
 * with `useUiStore`.
 */
export function useLookHash(): { isBenchRoute: boolean } {
  const [isBenchRoute, setIsBenchRoute] = useState(
    () => window.location.hash === "#bench",
  );
  const hydratedRef = useRef(false);
  const skipNextWriteRef = useRef(false);
  const roomIndex = useUiStore((state) => state.roomIndex);
  const materialIndex = useUiStore((state) => state.materialIndex);
  const lightingIndex = useUiStore((state) => state.lightingIndex);

  useEffect(() => {
    const applyHash = (): void => {
      if (window.location.hash === "#bench") {
        setIsBenchRoute(true);
        return;
      }
      setIsBenchRoute(false);
      const parsed = parseLookHash(window.location.hash);
      const ui = useUiStore.getState();
      if (
        parsed.roomIndex !== undefined ||
        parsed.materialIndex !== undefined ||
        parsed.lightingIndex !== undefined
      ) {
        skipNextWriteRef.current = true;
      }
      if (parsed.roomIndex !== undefined) ui.setRoomIndex(parsed.roomIndex);
      if (parsed.materialIndex !== undefined) ui.setMaterialIndex(parsed.materialIndex);
      if (parsed.lightingIndex !== undefined) ui.setLightingIndex(parsed.lightingIndex);
    };
    applyHash();
    hydratedRef.current = true;
    window.addEventListener("hashchange", applyHash);
    return () => {
      window.removeEventListener("hashchange", applyHash);
    };
  }, []);

  useEffect(() => {
    if (isBenchRoute || !hydratedRef.current) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    const nextHash = formatLookHash(roomIndex, materialIndex, lightingIndex);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, [isBenchRoute, roomIndex, materialIndex, lightingIndex]);

  return { isBenchRoute };
}
