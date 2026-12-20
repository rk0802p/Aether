import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = process.cwd();
const checkOnly = process.argv.includes("--check");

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

const distAssetsDir = path.join(root, "dist/assets");
const assetFiles = fs.existsSync(distAssetsDir) ? fs.readdirSync(distAssetsDir) : [];
const jsFiles = assetFiles.filter((f) => f.endsWith(".js"));
const indexJs = jsFiles.find((f) => f.startsWith("index-"));
const entryChunkGzipKb = indexJs ? (getGzipSizeKb(path.join(distAssetsDir, indexJs)) ?? 0).toFixed(2) : "n/a";
const totalJsGzipKb = jsFiles.length > 0
  ? jsFiles
      .reduce((sum, f) => sum + (getGzipSizeKb(path.join(distAssetsDir, f)) ?? 0), 0)
      .toFixed(2)
  : "n/a";
const productGlbKb = (getFileSizeKb(path.join(root, "public/assets/product.glb")) ?? 0).toFixed(1);
const modelTaskKb = (getFileSizeKb(path.join(root, "public/models/hand_landmarker.task")) ?? 0).toFixed(1);
const unitTestCount = countUnitTests(path.join(root, "tests/unit"));

const metrics = {
  entryChunkGzipKb,
  totalJsGzipKb,
  productGlbKb,
  modelTaskKb,
  unitTestCount,
};

console.log("[doc-metrics]", JSON.stringify(metrics, null, 2));

const startMarker = "<!-- METRICS:START -->";
const endMarker = "<!-- METRICS:END -->";
const block = [
  startMarker,
  `- **Entry chunk (gzip):** \`${entryChunkGzipKb} kB\` (lazy \`Scene\`, \`three\`, \`r3f\`, \`drei\`, \`#bench\`, and \`@mediapipe/tasks-vision\` excluded from first-paint \`modulepreload\`)`,
  `- **Total JS (all chunks, gzip):** \`${totalJsGzipKb} kB\``,
  `- **Hero 3D asset (\`public/assets/product.glb\`):** \`${productGlbKb} kB\` (Draco + WebP compressed GLB)`,
  `- **HandLandmarker model (\`public/models/hand_landmarker.task\`):** \`${modelTaskKb} kB\``,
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
  const updated = original.replace(
    new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`),
    block,
  );
  if (updated !== original) {
    if (checkOnly) {
      console.error(`[doc-metrics] Out-of-date metrics in ${rel}. Run: npm run docs:metrics`);
      staleCount += 1;
    } else {
      fs.writeFileSync(docPath, updated, "utf-8");
      console.log(`[doc-metrics] Updated ${rel}`);
    }
  }
}

if (staleCount > 0) {
  process.exit(1);
}
