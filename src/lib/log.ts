const isDev = import.meta.env.DEV;

/**
 * Development-only logger. No-ops in production builds so committed code
 * never emits console output in production.
 */
export const log = {
  info(message: string, ...args: unknown[]): void {
    if (isDev) {
      console.info(`[aether] ${message}`, ...args);
    }
  },
  warn(message: string, ...args: unknown[]): void {
    if (isDev) {
      console.warn(`[aether] ${message}`, ...args);
    }
  },
  error(message: string, ...args: unknown[]): void {
    if (isDev) {
      console.error(`[aether] ${message}`, ...args);
    }
  },
};
