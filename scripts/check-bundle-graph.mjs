import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const root = process.cwd();
const distDir = path.join(root, "dist");
const distAssetsDir = path.join(distDir, "assets");
const indexHtmlPath = path.join(distDir, "index.html");

const FORBIDDEN_PREFIXES = ["three-", "r3f-", "drei-", "vision_bundle-"];
const BUDGET_KB_GZ = Number(process.env.BUNDLE_BUDGET_KB_GZ ?? 130);

/**
 * Extracts statically imported local JS chunk basenames from a Rollup output chunk.
 * Intentionally excludes dynamic `import("./...")` calls.
 */
function extractStaticImports(code) {
  const deps = new Set();
  // 1. import/export ... from "./chunk.js" (handle minified `import{a}from"./x.js"`)
  const fromRe = /\b(?:import|export)\s*[^"'();]*?\bfrom\s*["']\.\/([^"']+\.js)["']/g;
  let m;
  while ((m = fromRe.exec(code)) !== null) {
    if (m[1]) deps.add(m[1]);
  }
  // 2. Side-effect import "./chunk.js" (not followed by `(`)
  const sideEffectRe = /(?:^|[;\n\r{}])\s*import\s*["']\.\/([^"']+\.js)["']/g;
  while ((m = sideEffectRe.exec(code)) !== null) {
    if (m[1]) deps.add(m[1]);
  }
  return deps;
}

export function analyzeBundleGraph() {
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(`Missing ${indexHtmlPath}. Run npm run build first.`);
  }
  const html = fs.readFileSync(indexHtmlPath, "utf-8");
  const entryMatch = html.match(/<script[^>]+type="module"[^>]+src="\/assets\/([^"]+\.js)"/);
  if (!entryMatch || !entryMatch[1]) {
    throw new Error("Could not find entry module script in dist/index.html");
  }
  const entryChunk = entryMatch[1];

  const closure = new Map(); // filename -> gzip KB
  const edges = new Map(); // filename -> string[]
  const queue = [entryChunk];

  while (queue.length > 0) {
    const file = queue.shift();
    if (!file || closure.has(file)) continue;
    const full = path.join(distAssetsDir, file);
    if (!fs.existsSync(full)) {
      throw new Error(`Referenced chunk not found: ${full}`);
    }
    const buf = fs.readFileSync(full);
    const gzKb = zlib.gzipSync(buf).length / 1024;
    closure.set(file, gzKb);

    const code = buf.toString("utf-8");
    const deps = Array.from(extractStaticImports(code));
    edges.set(file, deps);
    for (const dep of deps) {
      if (!closure.has(dep)) queue.push(dep);
    }
  }

  let totalGzipKb = 0;
  for (const kb of closure.values()) totalGzipKb += kb;

  return { entryChunk, closure, edges, totalGzipKb };
}

// Run as CLI when executed directly
const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const { entryChunk, closure, totalGzipKb } = analyzeBundleGraph();
  console.log(`[bundle-graph] entry: ${entryChunk}`);
  console.log("[bundle-graph] static import closure:");
  const forbiddenHits = [];
  for (const [file, kb] of closure.entries()) {
    console.log(`  - ${file}: ${kb.toFixed(2)} kB gzip`);
    if (FORBIDDEN_PREFIXES.some((p) => file.startsWith(p))) {
      forbiddenHits.push(file);
    }
  }
  console.log(`[bundle-graph] total first-paint JS (static closure, gzip): ${totalGzipKb.toFixed(2)} kB (budget: ${BUDGET_KB_GZ.toFixed(2)} kB)`);

  let failed = false;
  if (forbiddenHits.length > 0) {
    console.error(`[bundle-graph] FAIL: forbidden chunks in static closure: ${forbiddenHits.join(", ")}`);
    failed = true;
  }
  if (totalGzipKb > BUDGET_KB_GZ) {
    console.error(`[bundle-graph] FAIL: closure ${totalGzipKb.toFixed(2)} kB gzip exceeds budget ${BUDGET_KB_GZ.toFixed(2)} kB`);
    failed = true;
  }
  if (failed) process.exit(1);
}
