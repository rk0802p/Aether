import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { analyzeBundleGraph } from "./check-bundle-graph.mjs";

const root = process.cwd();
const checkOnly = process.argv.includes("--check");
const SIZE_TOLERANCE_PCT = 0.03;

function getGzipSizeKb(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  return zlib.gzipSync(buf).length / 1024;
}

function getFileSizeKb(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return fs.statSync(filePath).size / 1024;
}

function countUnitTests(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dirPath)) {
    const full = path.join(dirPath, entry);
    if (fs.statSync(full).isDirectory()) {
      total += countUnitTests(full);
    } else if (entry.endsWith(".test.ts") || entry.endsWith(".test.tsx")) {
      const content = fs.readFileSync(full, "utf-8");
      const matches = content.match(/\b(?:it|test)\s*\(/g);
      total += matches ? matches.length : 0;
    }
  }
  return total;
}

function extractNumber(text, regex) {
  const m = text.match(regex);
  return m ? Number(m[1]) : null;
}

function withinTolerance(actual, documented, tol = SIZE_TOLERANCE_PCT) {
  if (documented === null || !Number.isFinite(documented) || documented === 0) return false;
  return Math.abs(actual - documented) / documented <= tol;
}

const distAssetsDir = path.join(root, "dist/assets");
const assetFiles = fs.existsSync(distAssetsDir) ? fs.readdirSync(distAssetsDir) : [];
const jsFiles = assetFiles.filter((f) => f.endsWith(".js"));
const { totalGzipKb: firstPaintGzipNum, closure } = analyzeBundleGraph();
const firstPaintChunks = Array.from(closure.keys()).join(", ");
const totalJsGzipNum = jsFiles.reduce(
  (sum, f) => sum + (getGzipSizeKb(path.join(distAssetsDir, f)) ?? 0),
  0,
);
const productGlbNum = getFileSizeKb(path.join(root, "public/assets/product.glb")) ?? 0;
const modelTaskNum = getFileSizeKb(path.join(root, "public/models/hand_landmarker.task")) ?? 0;
const unitTestCount = countUnitTests(path.join(root, "tests/unit"));

const metrics = {
  firstPaintGzipKb: firstPaintGzipNum.toFixed(2),
  totalJsGzipKb: totalJsGzipNum.toFixed(2),
  productGlbKb: productGlbNum.toFixed(1),
  modelTaskKb: modelTaskNum.toFixed(1),
  unitTestCount,
};

console.log("[doc-metrics]", JSON.stringify(metrics, null, 2));

const startMarker = "<!-- METRICS:START -->";
const endMarker = "<!-- METRICS:END -->";
const block = [
  startMarker,
  `- **First-paint JS (static closure, gzip):** \`${metrics.firstPaintGzipKb} kB\` (\`${firstPaintChunks}\`; lazy \`Scene\`, \`three\`, \`r3f\`, \`drei\`, \`#bench\`, and \`@mediapipe/tasks-vision\` excluded)`,
  `- **Total JS (all chunks, gzip):** \`${metrics.totalJsGzipKb} kB\``,
  `- **Hero 3D asset (\`public/assets/product.glb\`):** \`${metrics.productGlbKb} kB\` (Draco + WebP compressed GLB)`,
  `- **HandLandmarker model (\`public/models/hand_landmarker.task\`):** \`${metrics.modelTaskKb} kB\``,
  `- **Automated tests:** **${unitTestCount}** Vitest unit/fixture tests + Playwright E2E smoke test`,
  endMarker,
].join("\n");

let staleCount = 0;
for (const rel of ["README.md", "docs/CASE_STUDY.md"]) {
  const docPath = path.join(root, rel);
  if (!fs.existsSync(docPath)) continue;
  const original = fs.readFileSync(docPath, "utf-8");
  if (!original.includes(startMarker) || !original.includes(endMarker)) {
    console.error(`[doc-metrics] Missing markers in ${rel}`);
    staleCount += 1;
    continue;
  }

  if (checkOnly) {
    const sectionMatch = original.match(new RegExp(`${startMarker}([\\s\\S]*?)${endMarker}`));
    const section = sectionMatch ? sectionMatch[1] : "";
    const docTests = extractNumber(section, /\*\*(\d+)\*\*\s+Vitest/);
    if (docTests !== unitTestCount) {
      console.error(`[doc-metrics] ${rel}: test count mismatch (doc=${String(docTests)} actual=${String(unitTestCount)})`);
      staleCount += 1;
    }
    const sizeChecks = [
      ["first-paint JS gzip", firstPaintGzipNum, extractNumber(section, /First-paint JS \(static closure, gzip\):\*\*\s*`([\d.]+)\s*kB`/)],
      ["total JS gzip", totalJsGzipNum, extractNumber(section, /Total JS \(all chunks, gzip\):\*\*\s*`([\d.]+)\s*kB`/)],
      ["product.glb", productGlbNum, extractNumber(section, /product\.glb`?\):\*\*\s*`([\d.]+)\s*kB`/)],
      ["hand_landmarker.task", modelTaskNum, extractNumber(section, /hand_landmarker\.task`?\):\*\*\s*`([\d.]+)\s*kB`/)],
    ];
    for (const [label, actual, docVal] of sizeChecks) {
      if (!withinTolerance(actual, docVal)) {
        console.error(`[doc-metrics] ${rel}: ${label} outside +/-3% tolerance (doc=${String(docVal)} actual=${actual.toFixed(2)})`);
        staleCount += 1;
      }
    }
  } else {
    const updated = original.replace(
      new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`),
      block,
    );
    if (updated !== original) {
      fs.writeFileSync(docPath, updated, "utf-8");
      console.log(`[doc-metrics] Updated ${rel}`);
    }
  }
}

if (staleCount > 0) {
  process.exit(1);
}
