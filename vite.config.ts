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
      hash.update(`${rel}:`);
      hash.update(fs.readFileSync(full));
      hash.update("\0");
    }
  }
  return hash.digest("hex").slice(0, 8);
}

const ASSET_VERSION = computeAssetVersion();

function loadGlobalSecurityHeaders(): Record<string, string> {
  const vercelPath = path.resolve(process.cwd(), "vercel.json");
  if (!fs.existsSync(vercelPath)) return {};
  const parsed = JSON.parse(fs.readFileSync(vercelPath, "utf-8")) as {
    headers?: Array<{
      source: string;
      headers: Array<{ key: string; value: string }>;
    }>;
  };
  const globalEntry = parsed.headers?.find((h) => h.source === "/(.*)");
  const out: Record<string, string> = {};
  for (const h of globalEntry?.headers ?? []) {
    out[h.key] = h.value;
  }
  return out;
}

const PREVIEW_HEADERS = loadGlobalSecurityHeaders();

function swVersionPlugin(version: string): Plugin {
  return {
    name: "aether-sw-version",
    closeBundle() {
      const distDir = path.resolve(process.cwd(), "dist");
      const swPath = path.join(distDir, "sw.js");
      if (!fs.existsSync(swPath)) return;

      const precacheUrls = new Set<string>([
        "/",
        "/index.html",
        "/favicon.svg",
        "/manifest.webmanifest",
      ]);
      const indexHtmlPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtmlPath)) {
        const html = fs.readFileSync(indexHtmlPath, "utf-8");
        const attrRe = /(?:src|href)="(\/assets\/[^"]+)"/g;
        let m: RegExpExecArray | null;
        while ((m = attrRe.exec(html)) !== null) {
          if (m[1]) precacheUrls.add(m[1]);
        }
      }

      const precacheList = Array.from(precacheUrls).sort();
      const shellHasher = crypto.createHash("sha256");
      shellHasher.update(precacheList.join("\n"));
      const shellHash = shellHasher.digest("hex").slice(0, 6);
      const cacheVersion = `${version}-${shellHash}`;

      const content = fs.readFileSync(swPath, "utf-8");
      fs.writeFileSync(
        swPath,
        content
          .replaceAll("__AETHER_CACHE_VERSION__", cacheVersion)
          .replaceAll(
            "__AETHER_PRECACHE_URLS__",
            JSON.stringify(precacheList),
          ),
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
  preview: {
    headers: PREVIEW_HEADERS,
  },
  build: {
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("three-") &&
            !dep.includes("r3f-") &&
            !dep.includes("drei-") &&
            !dep.includes("vision_bundle-"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, "/");
          if (
            norm.includes("vite/preload-helper") ||
            norm.includes("vite/modulepreload-polyfill") ||
            norm.includes("node_modules/react/") ||
            norm.includes("node_modules/react-dom/") ||
            norm.includes("node_modules/scheduler/") ||
            norm.includes("node_modules/zustand/") ||
            norm.includes("node_modules/use-sync-external-store/") ||
            norm.includes("node_modules/@babel/runtime/")
          ) {
            return "vendor";
          }
          if (norm.includes("node_modules/three/")) return "three";
          if (norm.includes("node_modules/@react-three/fiber/")) return "r3f";
          if (norm.includes("node_modules/@react-three/drei/")) return "drei";
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: [
        "src/gestures/**/*.ts",
        "src/filters/**/*.ts",
        "src/input/**/*.ts",
        "src/lib/**/*.ts",
        "src/config/**/*.ts",
        "src/scene/cameraMath.ts",
        "src/scene/variants.ts",
        "src/scene/webgl.ts",
        "src/scene/interactableCore.ts",
        "src/scene/productDisposal.ts",
      ],
      thresholds: {
        lines: 75,
        functions: 75,
        branches: 70,
        statements: 75,
      },
    },
  },
});
