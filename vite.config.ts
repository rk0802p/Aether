import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function computeAssetVersion(): string {
  const hash = crypto.createHash("sha256");
  const candidates = [
    "public/assets/product.glb",
    "public/models/hand_landmarker.task",
  ];
  for (const rel of candidates) {
    const full = path.resolve(process.cwd(), rel);
    if (fs.existsSync(full)) {
      const stat = fs.statSync(full);
      hash.update(`${rel}:${String(stat.size)}:${String(stat.mtimeMs)}`);
    }
  }
  return hash.digest("hex").slice(0, 8);
}

const ASSET_VERSION = computeAssetVersion();

function swVersionPlugin(version: string): Plugin {
  return {
    name: "aether-sw-version",
    closeBundle() {
      const swPath = path.resolve(process.cwd(), "dist/sw.js");
      if (!fs.existsSync(swPath)) return;
      const content = fs.readFileSync(swPath, "utf-8");
      fs.writeFileSync(
        swPath,
        content.replaceAll("__AETHER_CACHE_VERSION__", version),
        "utf-8",
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), swVersionPlugin(ASSET_VERSION)],
  define: {
    __ASSET_VERSION__: JSON.stringify(ASSET_VERSION),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "three";
          if (id.includes("node_modules/@react-three/fiber/")) return "r3f";
          if (id.includes("node_modules/@react-three/drei/")) return "drei";
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
});
