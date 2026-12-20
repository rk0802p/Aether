declare module "node:crypto" {
  export function createHash(algorithm: string): {
    update(data: string | Uint8Array): void;
    digest(encoding: "hex"): string;
  };
}

declare module "node:fs" {
  export function existsSync(p: string): boolean;
  export function statSync(p: string): { size: number; mtimeMs: number };
  export function readFileSync(p: string, encoding: "utf-8"): string;
  export function writeFileSync(p: string, data: string, encoding: "utf-8"): void;
}

declare module "node:path" {
  export function resolve(...paths: string[]): string;
}

declare const process: {
  cwd(): string;
};
