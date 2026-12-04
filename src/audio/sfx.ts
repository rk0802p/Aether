export type SfxName =
  | "hover"
  | "select"
  | "grab"
  | "release"
  | "whoosh"
  | "engage"
  | "disengage";

const MIN_INTERVAL_MS: Record<SfxName, number> = {
  hover: 110,
  select: 120,
  grab: 100,
  release: 100,
  whoosh: 300,
  engage: 250,
  disengage: 250,
};

/**
 * Pure per-sound rate limiter so rapid hover events never trigger machine-gun audio.
 */
export function createSfxRateLimiter() {
  const lastPlayed = new Map<SfxName, number>();

  return {
    canPlay(name: SfxName, nowMs: number): boolean {
      const prev = lastPlayed.get(name) ?? -Infinity;
      if (nowMs - prev < MIN_INTERVAL_MS[name]) {
        return false;
      }
      lastPlayed.set(name, nowMs);
      return true;
    },
    reset(): void {
      lastPlayed.clear();
    },
  };
}

let audioCtx: AudioContext | null = null;
const limiter = createSfxRateLimiter();

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || typeof AudioContext === "undefined") {
    return null;
  }
  audioCtx ??= new AudioContext();
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = "sine",
): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 20), now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec);
}

/**
 * Plays a lightweight synthesized WebAudio cue if sound is enabled and within rate limits.
 */
export function playSfx(
  name: SfxName,
  enabled: boolean,
  reducedMotion = false,
): void {
  if (!enabled) return;
  if (reducedMotion && name === "whoosh") return;
  if (!limiter.canPlay(name, performance.now())) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  switch (name) {
    case "hover":
      playTone(ctx, 520, 620, 0.04, 0.03);
      break;
    case "select":
      playTone(ctx, 640, 880, 0.09, 0.07);
      break;
    case "grab":
      playTone(ctx, 180, 120, 0.07, 0.08, "triangle");
      break;
    case "release":
      playTone(ctx, 140, 220, 0.07, 0.06, "triangle");
      break;
    case "whoosh":
      playTone(ctx, 260, 140, 0.22, 0.06, "sine");
      break;
    case "engage":
      playTone(ctx, 440, 660, 0.14, 0.07);
      break;
    case "disengage":
      playTone(ctx, 520, 330, 0.14, 0.06);
      break;
  }
}
