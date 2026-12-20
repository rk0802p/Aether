import { describe, expect, it } from "vitest";
import { formatLookHash, parseLookHash } from "../../src/lib/shareLook";

describe("shareLook URL hash helpers", () => {
  it("formats and parses room, material, and lighting round-trip", () => {
    const hash = formatLookHash(1, 2, 2);
    expect(hash).toBe("#room=2&mat=cobalt&light=neon");
    expect(parseLookHash(hash)).toEqual({
      roomIndex: 1,
      materialIndex: 2,
      lightingIndex: 2,
    });
  });

  it("ignores #bench, empty hashes, and out-of-range values", () => {
    expect(parseLookHash("")).toEqual({});
    expect(parseLookHash("#bench")).toEqual({});
    expect(parseLookHash("#room=99&mat=unknown&light=nope")).toEqual({});
  });

  it("round-trips optional variant and camera pose while staying backward compatible", () => {
    const hash = formatLookHash(1, 0, 1, {
      variant: "midnight",
      cameraPose: [8, 0.5, 5.2],
    });
    expect(hash).toBe("#room=2&mat=original&light=sunset&variant=midnight&cam=8.00,0.50,5.20");
    expect(parseLookHash(hash)).toEqual({
      roomIndex: 1,
      materialIndex: 0,
      lightingIndex: 1,
      variant: "midnight",
      cameraPose: [8, 0.5, 5.2],
    });
    // Legacy hash without variant/cam still parses cleanly
    expect(parseLookHash("#room=3&mat=cobalt&light=studio")).toEqual({
      roomIndex: 2,
      materialIndex: 2,
      lightingIndex: 0,
    });
  });
});
