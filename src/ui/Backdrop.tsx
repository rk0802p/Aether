import { useMemo } from "react";
import { useUiStore } from "../store/uiStore";

const ROOM_GRADIENTS = [
  // 01 Showroom — Indigo hour
  "linear-gradient(180deg, #23284F 0%, #403D6E 25%, #826897 50%, #DBA29E 75%, #F4C99E 100%)",
  // 02 Materials — Moon haze
  "linear-gradient(180deg, #3A404E 0%, #A19D98 25%, #E2D8C7 50%, #747883 75%, #232836 100%)",
  // 03 Studio — Cedar smoke (capped at #685B50 so white HUD text stays >= 4.5:1)
  "linear-gradient(180deg, #1E1A17 0%, #3A312A 45%, #685B50 100%)",
] as const;

const GRAIN_SVG_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)' opacity='1'/%3E%3C/svg%3E\")";

/**
 * Full-screen atmospheric sky backdrop for "One Climb, Three Skies".
 * Cross-fades per-room gradients, textures, subtle blurred colour fields, and static film grain,
 * gated by `qualityTier` and `reducedMotionOverride`.
 */
export function Backdrop() {
  const roomIndex = useUiStore((state) => state.roomIndex);
  const qualityTier = useUiStore((state) => state.qualityTier);
  const reducedMotionOverride = useUiStore((state) => state.reducedMotionOverride);

  const reduced = reducedMotionOverride === "on";
  const allowDrift = qualityTier !== "low" && !reduced;
  const transitionDuration = reduced ? "0ms" : "700ms";

  const flowPaths = useMemo(() => {
    const paths: string[] = [];
    for (let i = 0; i < 36; i++) {
      const y = 20 + i * 18;
      paths.push(`M -60 ${String(y)} Q 180 ${String(y - 8)}, 420 ${String(y)} T 900 ${String(y)} T 1380 ${String(y)} T 1860 ${String(y)}`);
    }
    return paths;
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {ROOM_GRADIENTS.map((gradient, idx) => (
        <div
          key={gradient}
          className="absolute inset-0"
          style={{
            background: gradient,
            opacity: roomIndex === idx ? 1 : 0,
            transition: `opacity ${transitionDuration} cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        />
      ))}

      {/* Soft blurred colour fields behind the 3D canvas */}
      {qualityTier !== "low" && (
        <div
          className={`absolute -top-1/4 -left-1/4 h-[70vh] w-[70vw] rounded-full opacity-25 ${
            allowDrift ? "aether-drift" : ""
          }`}
          style={{
            background:
              "radial-gradient(circle, rgba(244,201,158,0.45) 0%, transparent 70%)",
            filter: qualityTier === "high" ? "blur(72px)" : "blur(32px)",
          }}
        />
      )}

      {/* Room 01 Showroom: subtle 11px diagonal hatching masked toward top */}
      <div
        className="absolute inset-0"
        style={{
          opacity: roomIndex === 0 ? 0.06 : 0,
          transition: `opacity ${transitionDuration} cubic-bezier(0.22, 1, 0.36, 1)`,
          backgroundImage:
            "repeating-linear-gradient(-45deg, #F6EFE6 0px, #F6EFE6 1px, transparent 1px, transparent 11px)",
          maskImage: "linear-gradient(180deg, transparent 0%, black 75%)",
          WebkitMaskImage: "linear-gradient(180deg, transparent 0%, black 75%)",
        }}
      />

      {/* Room 03 Studio: low-opacity wavy flow lines */}
      <svg
        className={`absolute inset-0 h-full w-[120%] ${
          allowDrift && roomIndex === 2 ? "aether-flow" : ""
        }`}
        viewBox="0 0 1800 700"
        preserveAspectRatio="none"
        style={{
          opacity: roomIndex === 2 ? 0.1 : 0,
          transition: `opacity ${transitionDuration} cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      >
        {flowPaths.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="#F6EFE6"
            strokeWidth="1"
          />
        ))}
      </svg>

      {/* Static film grain overlay */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: GRAIN_SVG_URI,
          backgroundRepeat: "repeat",
          mixBlendMode: "overlay",
        }}
      />
    </div>
  );
}
