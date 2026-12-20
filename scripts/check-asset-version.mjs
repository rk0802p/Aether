import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Mirrors computeAssetVersion() in vite.config.ts — hashes asset file CONTENTS.
 * Verifies the hash is stable across `touch` (mtime change) and sensitive to byte changes.
 */
function hashAssets(root, candidates) {
  const hash = crypto.createHash("sha256");
  for (const rel of candidates) {
    const full = path.resolve(root, rel);
    if (fs.existsSync(full)) {
      hash.update(`${rel}:`);
      hash.update(fs.readFileSync(full));
      hash.update("\0");
    }
  }
  return hash.digest("hex").slice(0, 8);
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-asset-ver-"));
try {
  const rel = "asset.bin";
  const full = path.join(tmpDir, rel);
  fs.writeFileSync(full, Buffer.from([1, 2, 3, 4]));
  const v1 = hashAssets(tmpDir, [rel]);

  const later = new Date(Date.now() + 10_000);
  fs.utimesSync(full, later, later);
  const v2 = hashAssets(tmpDir, [rel]);
  if (v1 !== v2) {
    throw new Error(`Asset version changed across touch: ${v1} !== ${v2}`);
  }

  fs.writeFileSync(full, Buffer.from([1, 2, 3, 5]));
  const v3 = hashAssets(tmpDir, [rel]);
  if (v1 === v3) {
    throw new Error(`Asset version did not change when bytes changed: ${v1}`);
  }

  const realVersion = hashAssets(process.cwd(), [
    "public/assets/product.glb",
    "public/models/hand_landmarker.task",
  ]);
  console.log(`[check-asset-version] OK: content hash stable across touch (current=${realVersion})`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
