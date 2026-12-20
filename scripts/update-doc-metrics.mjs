import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = process.cwd();

function getGzipSizeKb(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  return (zlib.gzipSync(buf).length / 1024).toFixed(2);
}

function getFileSizeKb(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return (fs.statSync(filePath).size / 1024).toFixed(1);
}

const distAssetsDir = path.join(root, "dist/assets");
const assetFiles = fs.existsSync(distAssetsDir) ? fs.readdirSync(distAssetsDir) : [];
const indexJs = assetFiles.find((f) => f.startsWith("index-") && f.endsWith(".js"));
const initialJsGzipKb = indexJs ? getGzipSizeKb(path.join(distAssetsDir, indexJs)) : "n/a";
const productGlbKb = getFileSizeKb(path.join(root, "public/assets/product.glb")) ?? "n/a";
const modelTaskKb = getFileSizeKb(path.join(root, "public/models/hand_landmarker.task")) ?? "n/a";

const metrics = {
  initialJsGzipKb,
  productGlbKb,
  modelTaskKb,
};

console.log("[doc-metrics]", JSON.stringify(metrics, null, 2));

const readmePath = path.join(root, "README.md");
if (fs.existsSync(readmePath)) {
  const readme = fs.readFileSync(readmePath, "utf-8");
  const startMarker = "<!-- METRICS:START -->";
  const endMarker = "<!-- METRICS:END -->";
  const block = [
    startMarker,
    `- Initial JS bundle (gzip): **${initialJsGzipKb} kB**`,
    `- Hero product (\`product.glb\`): **${productGlbKb} kB**`,
    `- HandLandmarker model (\`hand_landmarker.task\`): **${modelTaskKb} kB**`,
    endMarker,
  ].join("\n");

  if (readme.includes(startMarker) && readme.includes(endMarker)) {
    const updated = readme.replace(
      new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`),
      block,
    );
    fs.writeFileSync(readmePath, updated, "utf-8");
  }
}
