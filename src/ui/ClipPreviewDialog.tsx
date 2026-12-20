import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "./useFocusTrap";

export type ClipPreviewDialogProps = {
  clipUrl: string;
  onClose: () => void;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ClipPreviewDialog({ clipUrl, onClose }: ClipPreviewDialogProps) {
  const [fileSize, setFileSize] = useState<string>("--");
  const [durationSec, setDurationSec] = useState<string>("--");
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, true);

  useEffect(() => {
    let active = true;
    void fetch(clipUrl)
      .then((res) => res.blob())
      .then((blob) => {
        if (active) setFileSize(formatBytes(blob.size));
      })
      .catch(() => undefined);

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [clipUrl, onClose]);

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--color-ink)]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Recorded clip preview"
    >
      <div className="w-full max-w-md space-y-3.5 rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass-dark)] p-5 shadow-[var(--shadow-panel)] backdrop-blur-[18px]">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-paper-dim)] uppercase">
              On-device capture
            </p>
            <h2 className="text-base font-semibold tracking-tight text-[var(--color-paper)]">
              Clip Preview
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close clip preview"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--color-paper-dim)] transition hover:bg-white/5 hover:text-[var(--color-paper)] focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <video
          src={clipUrl}
          controls
          autoPlay
          loop
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur)) {
              setDurationSec(`${dur.toFixed(1)}s`);
            }
          }}
          className="w-full rounded-xl border border-[var(--color-hairline)] bg-black"
        />

        <div className="flex items-center justify-between font-mono text-[11px] text-[var(--color-paper-dim)] tabular-nums">
          <span>duration {durationSec}</span>
          <span>size {fileSize}</span>
        </div>

        <div className="flex gap-2.5">
          <a
            href={clipUrl}
            download={`aether_clip_${String(Date.now())}.webm`}
            className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[var(--color-accent)] py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Download
          </a>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-xl border border-[var(--color-hairline)] bg-white/5 py-2 text-xs font-medium text-[var(--color-paper)] transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
          >
            Retake
          </button>
        </div>
      </div>
    </div>
  );
}
