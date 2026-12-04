import { useMemo, useState } from "react";
import { createGestureEngine } from "../gestures";
import type { GestureLabel } from "../store/handStore";
import type { HandFrame } from "../tracking/types";
import fistRotateFixture from "../../tests/fixtures/fist_rotate.json";
import pinchNormalFixture from "../../tests/fixtures/pinch_normal.json";
import pointNormalFixture from "../../tests/fixtures/point_normal.json";
import swipeFastFixture from "../../tests/fixtures/swipe_fast.json";

type RawFixtureFrame = {
  t: number;
  videoWidth: number;
  videoHeight: number;
  hands: Array<{ handedness: "Left" | "Right"; landmarks: number[][] }>;
};

type FixtureSuite = {
  name: string;
  expected: GestureLabel;
  frames: RawFixtureFrame[];
};

const SUITES: readonly FixtureSuite[] = [
  { name: "point_normal", expected: "point", frames: pointNormalFixture as RawFixtureFrame[] },
  { name: "pinch_normal", expected: "pinch", frames: pinchNormalFixture as RawFixtureFrame[] },
  { name: "fist_rotate", expected: "fist", frames: fistRotateFixture as RawFixtureFrame[] },
  { name: "swipe_fast", expected: "open", frames: swipeFastFixture as RawFixtureFrame[] },
];

const LABELS: readonly GestureLabel[] = ["point", "pinch", "fist", "open", "none"];

type BenchResult = {
  matrix: Record<GestureLabel, Record<GestureLabel, number>>;
  swipeFalsePositives: number;
  avgMsPerFrame: number;
  totalFrames: number;
  accuracyPct: number;
};

function runBenchmark(): BenchResult {
  const matrix = {} as Record<GestureLabel, Record<GestureLabel, number>>;
  for (const exp of LABELS) {
    matrix[exp] = { point: 0, pinch: 0, fist: 0, open: 0, none: 0 };
  }

  let totalFrames = 0;
  let correctFrames = 0;
  let swipeFalsePositives = 0;
  let totalEngineMs = 0;

  for (const suite of SUITES) {
    const engine = createGestureEngine();
    for (let i = 0; i < suite.frames.length; i++) {
      const raw = suite.frames[i];
      if (!raw) continue;
      const frame: HandFrame = {
        timestampMs: raw.t,
        inferenceMs: 0,
        videoWidth: raw.videoWidth,
        videoHeight: raw.videoHeight,
        hands: raw.hands.map((h) => ({
          handedness: h.handedness,
          landmarks: h.landmarks.map(([x = 0, y = 0, z = 0]) => ({ x, y, z })),
        })),
      };

      const t0 = performance.now();
      const state = engine.processFrame(frame, (e) => {
        if (e.type === "room-change" && suite.expected !== "open") {
          swipeFalsePositives += 1;
        }
      });
      totalEngineMs += performance.now() - t0;

      // Skip the initial MIN_FRAMES_ENTER warmup (first 2 frames)
      if (i >= 2) {
        totalFrames += 1;
        matrix[suite.expected][state.primaryGesture] += 1;
        if (state.primaryGesture === suite.expected) {
          correctFrames += 1;
        }
      }
    }
  }

  return {
    matrix,
    swipeFalsePositives,
    avgMsPerFrame: totalFrames > 0 ? totalEngineMs / totalFrames : 0,
    totalFrames,
    accuracyPct: totalFrames > 0 ? (correctFrames / totalFrames) * 100 : 0,
  };
}

/**
 * Headless gesture benchmark page rendered at `#bench`.
 */
export function BenchmarkPage() {
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => runBenchmark(), []);

  const toMarkdown = (): string => {
    const header = `| Expected \\ Pred | ${LABELS.join(" | ")} |\n|---|${LABELS.map(() => "---").join("|")}|`;
    const rows = (["point", "pinch", "fist", "open"] as const).map(
      (exp) => `| ${exp} | ${LABELS.map((p) => String(result.matrix[exp][p])).join(" | ")} |`,
    );
    return [
      `Accuracy: ${result.accuracyPct.toFixed(1)}% (${String(result.totalFrames)} steady frames)`,
      `Swipe false positives: ${String(result.swipeFalsePositives)}`,
      `Avg engine time: ${result.avgMsPerFrame.toFixed(3)} ms/frame`,
      "",
      header,
      ...rows,
    ].join("\n");
  };

  return (
    <main className="min-h-screen bg-[var(--color-ink)] p-6 text-[var(--color-paper)] md:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-paper-dim)] uppercase">
              Offline Fixture Suite
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--color-paper)]">
              Gesture Engine Benchmark
            </h1>
            <p className="font-mono text-xs text-[var(--color-paper-dim)]">
              Headless replay of {SUITES.length} recorded fixtures ({result.totalFrames} post-warmup frames)
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(toMarkdown());
                setCopied(true);
              }}
              className="min-h-[44px] rounded-xl bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
            >
              {copied ? "Copied Markdown" : "Copy Markdown"}
            </button>
            <a
              href="#"
              className="flex min-h-[44px] items-center rounded-xl border border-[var(--color-hairline)] bg-[var(--color-glass)] px-3.5 py-2 text-xs font-medium text-[var(--color-paper)] transition hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:outline-none"
            >
              Back to App
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-4">
            <div className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-paper-dim)] uppercase">
              Fixture Accuracy
            </div>
            <div className="mt-1 font-mono text-2xl text-[var(--color-quality-good)] tabular-nums">
              {result.accuracyPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-4">
            <div className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-paper-dim)] uppercase">
              Swipe False Positives
            </div>
            <div className="mt-1 font-mono text-2xl text-[var(--color-sky)] tabular-nums">
              {result.swipeFalsePositives}
            </div>
          </div>
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-4">
            <div className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-paper-dim)] uppercase">
              Engine Time / Frame
            </div>
            <div className="mt-1 font-mono text-2xl text-[var(--color-paper)] tabular-nums">
              {result.avgMsPerFrame.toFixed(3)} ms
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)]">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead className="border-b border-[var(--color-hairline)] bg-white/5 text-[var(--color-paper-dim)]">
              <tr>
                <th className="p-3">Expected \ Pred</th>
                {LABELS.map((l) => (
                  <th key={l} className="p-3 uppercase">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(["point", "pinch", "fist", "open"] as const).map((exp) => (
                <tr key={exp} className="border-t border-[var(--color-hairline)]">
                  <td className="p-3 font-semibold text-[var(--color-paper)] uppercase">
                    {exp}
                  </td>
                  {LABELS.map((pred) => {
                    const count = result.matrix[exp][pred];
                    const isDiag = exp === pred && count > 0;
                    return (
                      <td
                        key={pred}
                        className={`p-3 ${
                          isDiag
                            ? "font-bold text-[var(--color-quality-good)]"
                            : count > 0
                              ? "text-[var(--color-accent)]"
                              : "text-[var(--color-paper-dim)]/40"
                        }`}
                      >
                        {count}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
