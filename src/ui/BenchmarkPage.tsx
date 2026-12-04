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
    <main className="min-h-screen bg-neutral-950 p-8 text-neutral-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Gesture Engine Benchmark</h1>
            <p className="text-xs text-neutral-400">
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
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
            >
              {copied ? "Copied Markdown" : "Copy Markdown"}
            </button>
            <a
              href="#"
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-700"
            >
              Back to App
            </a>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="text-neutral-400">Fixture Accuracy</div>
            <div className="mt-1 font-mono text-2xl text-emerald-300">
              {result.accuracyPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="text-neutral-400">Swipe False Positives</div>
            <div className="mt-1 font-mono text-2xl text-cyan-300">
              {result.swipeFalsePositives}
            </div>
          </div>
          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="text-neutral-400">Engine Time / Frame</div>
            <div className="mt-1 font-mono text-2xl text-neutral-100">
              {result.avgMsPerFrame.toFixed(3)} ms
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900">
          <table className="w-full text-left font-mono text-xs">
            <thead className="bg-neutral-800/60 text-neutral-400">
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
                <tr key={exp} className="border-t border-neutral-800">
                  <td className="p-3 font-semibold text-neutral-200 uppercase">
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
                            ? "font-bold text-emerald-300"
                            : count > 0
                              ? "text-amber-300"
                              : "text-neutral-600"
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
