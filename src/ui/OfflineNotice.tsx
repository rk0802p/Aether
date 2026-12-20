import { useEffect, useState } from "react";

type SwMessage = {
  type?: string;
  url?: string;
};

/**
 * Displays a compact status banner when the browser goes offline or when
 * the service worker reports that the hand-tracking model/WASM aren't cached.
 */
export function OfflineNotice() {
  const [missingAsset, setMissingAsset] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOnline = (): void => {
      setIsOffline(false);
      setMissingAsset(null);
    };
    const onOffline = (): void => {
      setIsOffline(true);
    };
    const onSwMessage = (event: MessageEvent<SwMessage | undefined>): void => {
      if (event.data?.type === "AETHER_OFFLINE_ASSET_MISSING") {
        setMissingAsset(event.data.url ?? "tracking assets");
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
    };
  }, []);

  if (!isOffline && !missingAsset) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-amber-300/35 bg-[#0B0D18]/90 px-4 py-1.5 font-mono text-[11px] text-amber-100 backdrop-blur-md"
    >
      {missingAsset
        ? "Offline: hand-tracking model/WASM are not cached yet. Reconnect once to enable camera tracking."
        : "Offline mode — cached shell active."}
    </div>
  );
}
