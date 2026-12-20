import { useMemo, useState } from "react";
import {
  EVAL_LABELS,
  evaluateGestureSuites,
  type EvalSuite,
} from "../gestures/evaluate";
import fistRotateFixture from "../../tests/fixtures/fist_rotate.json";
import pinchNormalFixture from "../../tests/fixtures/pinch_normal.json";
import pointNormalFixture from "../../tests/fixtures/point_normal.json";
import swipeFastFixture from "../../tests/fixtures/swipe_fast.json";

const SUITES: readonly EvalSuite[] = [
  { name: "point_normal", expected: "point", frames: pointNormalFixture as EvalSuite["frames"] },
  { name: "pinch_normal", expected: "pinch", frames: pinchNormalFixture as EvalSuite["frames"] },
  { name: "fist_rotate", expected: "fist", frames: fistRotateFixture as EvalSuite["frames"] },
  { name: "swipe_fast", expected: "open", frames: swipeFastFixture as EvalSuite["frames"] },
];

/**
 * Headless gesture benchmark page rendered at `#bench`.
 */
export function BenchmarkPage() {
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => evaluateGestureSuites(SUITES, "2d"), []);
  const result3d = useMemo(() => evaluateGestureSuites(SUITES, "3d"), []);

  const toMarkdown = (): string => {
    const header = `| Expected \\ Pred | ${EVAL_LABELS.join(" | ")} |\n|---|${EVAL_LABELS.map(() => "---").join("|")}|`;
    const rows = (["point", "pinch", "fist", "open"] as const).map(
      (exp) => `| ${exp} | ${EVAL_LABELS.map((p) => String(result.matrix[exp][p])).join(" | ")} |`,
    );
    const prHeader = `| Gesture | Precision | Recall | TP | FP | FN |\n|---|---|---|---|---|---|`;
    const prRows = (["point", "pinch", "fist", "open"] as const).map((g) => {
      const m = result.perGesture[g];
      return `| ${g} | ${(m.precision * 100).toFixed(1)}% | ${(m.recall * 100).toFixed(1)}% | ${String(m.tp)} | ${String(m.fp)} | ${String(m.fn)} |`;
    });
    return [
      `Accuracy (2D): ${result.accuracyPct.toFixed(1)}% (${String(result.totalFrames)} steady frames)`,
      `Swipe false positives: ${String(result.swipeFalsePositives)}`,
      `Accidental pinch false positives: ${String(result.pinchFalsePositives)}`,
      `3D worldLandmarks available: ${result3d.has3dData ? `yes (${result3d.accuracyPct.toFixed(1)}%)` : "no (synthetic fixtures are 2D-only)"}`,
      `Avg engine time: ${result.avgMsPerFrame.toFixed(3)} ms/frame`,
      "",
      header,
      ...rows,
      "",
      prHeader,
      ...prRows,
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

        <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-4">
            <div className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-paper-dim)] uppercase">
              Accuracy (2D)
            </div>
            <div className="mt-1 font-mono text-2xl text-[var(--color-quality-good)] tabular-nums">
              {result.accuracyPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-4">
            <div className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-paper-dim)] uppercase">
              Swipe False Triggers
            </div>
            <div className="mt-1 font-mono text-2xl text-[var(--color-sky)] tabular-nums">
              {result.swipeFalsePositives}
            </div>
          </div>
          <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-4">
            <div className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-paper-dim)] uppercase">
              Pinch False Triggers
            </div>
            <div className="mt-1 font-mono text-2xl text-[var(--color-sky)] tabular-nums">
              {result.pinchFalsePositives}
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

        <div className="rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)] p-3 font-mono text-[11px] text-[var(--color-paper-dim)]">
          3D world-landmark path:{" "}
          {result3d.has3dData
            ? `${result3d.accuracyPct.toFixed(1)}% accuracy (swipe FP: ${String(result3d.swipeFalsePositives)}, pinch FP: ${String(result3d.pinchFalsePositives)})`
            : "no worldLandmarks present in current fixtures — record real clips with ?debug → D to evaluate 3D accuracy."}
        </div>

        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)]">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead className="border-b border-[var(--color-hairline)] bg-white/5 text-[var(--color-paper-dim)]">
              <tr>
                <th className="p-3">Gesture</th>
                <th className="p-3">Precision</th>
                <th className="p-3">Recall</th>
                <th className="p-3">TP</th>
                <th className="p-3">FP</th>
                <th className="p-3">FN</th>
              </tr>
            </thead>
            <tbody>
              {(["point", "pinch", "fist", "open"] as const).map((g) => {
                const m = result.perGesture[g];
                return (
                  <tr key={g} className="border-t border-[var(--color-hairline)]">
                    <td className="p-3 font-semibold text-[var(--color-paper)] uppercase">
                      {g}
                    </td>
                    <td className="p-3 text-[var(--color-quality-good)]">
                      {(m.precision * 100).toFixed(1)}%
                    </td>
                    <td className="p-3 text-[var(--color-quality-good)]">
                      {(m.recall * 100).toFixed(1)}%
                    </td>
                    <td className="p-3">{m.tp}</td>
                    <td className="p-3">{m.fp}</td>
                    <td className="p-3">{m.fn}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--color-hairline)] bg-[var(--color-glass)]">
          <table className="w-full text-left font-mono text-xs tabular-nums">
            <thead className="border-b border-[var(--color-hairline)] bg-white/5 text-[var(--color-paper-dim)]">
              <tr>
                <th className="p-3">Expected \ Pred</th>
                {EVAL_LABELS.map((l) => (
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
                  {EVAL_LABELS.map((pred) => {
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
