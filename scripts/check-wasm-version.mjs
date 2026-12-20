import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const pkg = JSON.parse(
  fs.readFileSync(path.join(root, "node_modules/@mediapipe/tasks-vision/package.json"), "utf-8"),
);
const installedVersion = pkg.version;
const srcWasmDir = path.join(root, "node_modules/@mediapipe/tasks-vision/wasm");
const pubWasmDir = path.join(root, "public/wasm");

const files = fs
  .readdirSync(srcWasmDir)
  .filter((f) => f.endsWith(".js") || f.endsWith(".wasm"));

let mismatches = 0;
for (const file of files) {
  const srcPath = path.join(srcWasmDir, file);
  const pubPath = path.join(pubWasmDir, file);
  if (!fs.existsSync(pubPath)) {
    console.error(`[check-wasm] Missing in public/wasm: ${file}`);
    mismatches += 1;
    continue;
  }
  const srcSize = fs.statSync(srcPath).size;
  const pubSize = fs.statSync(pubPath).size;
  if (srcSize !== pubSize) {
    console.error(
      `[check-wasm] Size mismatch for ${file}: installed(${installedVersion})=${srcSize} vs public=${pubSize}`,
    );
    mismatches += 1;
  }
}

if (mismatches > 0) {
  process.exit(1);
}
console.log(`[check-wasm] OK: public/wasm matches @mediapipe/tasks-vision@${installedVersion} (${files.length} files).`);
