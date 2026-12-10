import { describe, expect, it } from "vitest";
import {
  aHash,
  greenMask,
  greenRatio,
  hamming,
  isDuplicate,
  isGrassPixel,
  passesColour,
  rgbToHsv,
} from "../../src/grass/analyze";
import { parseExifDate, takenTime } from "../../src/grass/exif";
import { submitGrassPhoto } from "../../src/core/grass-rules";
import { startFocus } from "../../src/core/timer";
import { advance } from "../../src/core/tick";
import { MIN, T0, clock, game } from "./helpers";

const GRASS: [number, number, number] = [60, 140, 40];
const GREY: [number, number, number] = [128, 128, 128];

function image(pixels: [number, number, number][]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach(([r, g, b], i) => out.set([r, g, b, 255], i * 4));
  return out;
}
function mix(greenShare: number, total = 100) {
  const n = Math.round(greenShare * total);
  return image(Array.from({ length: total }, (_, i) => (i < n ? GRASS : GREY)));
}
function inBreak() {
  const s = game();
  startFocus(s, T0, clock);
  advance(s, T0 + 25 * MIN, clock);
  return s;
}

describe("Grass check", () => {
  it("GRS-1: converts RGB to HSV", () => {
    expect(rgbToHsv(255, 0, 0)).toEqual([0, 1, 1]);
    expect(rgbToHsv(0, 255, 0)).toEqual([120, 1, 1]);
    expect(rgbToHsv(0, 0, 255)).toEqual([240, 1, 1]);
    const [, s, v] = rgbToHsv(128, 128, 128);
    expect(s).toBe(0);
    expect(v).toBeCloseTo(128 / 255);
  });

  it("GRS-2: recognises a broad range of grass greens", () => {
    expect(isGrassPixel(...GRASS)).toBe(true);
    expect(isGrassPixel(205, 200, 90)).toBe(true); // dry yellow-green, hue 57
    expect(isGrassPixel(0, 120, 115)).toBe(true); // blue-green, hue 178
    expect(isGrassPixel(140, 160, 130)).toBe(true); // pale, shaded lawn, saturation 0.19
    expect(isGrassPixel(20, 30, 18)).toBe(true); // deep shade, value 0.12
    expect(isGrassPixel(...GREY)).toBe(false);
    expect(isGrassPixel(210, 180, 140)).toBe(false); // sand, hue 34
    expect(isGrassPixel(100, 150, 200)).toBe(false); // sky blue, hue 210
    expect(isGrassPixel(5, 20, 5)).toBe(false); // too dark, value 0.08
    expect(isGrassPixel(230, 255, 230)).toBe(false); // washed out, saturation 0.10
  });

  it("GRS-3: passes when at least 10% of pixels are grass-green", () => {
    expect(greenRatio(mix(1))).toBe(1);
    expect(greenRatio(mix(0.05))).toBeCloseTo(0.05);
    expect(passesColour(greenRatio(mix(0.05)))).toBe(false);
    expect(passesColour(greenRatio(mix(0.09)))).toBe(false);
    expect(passesColour(greenRatio(mix(0.1)))).toBe(true);
    expect(passesColour(greenRatio(mix(0.2)))).toBe(true);
  });

  it("GRS-4: computes a 64-bit average hash", () => {
    const px: [number, number, number][] = [];
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) px.push(x < 4 ? [0, 0, 0] : [255, 255, 255]);
    expect(aHash(image(px))).toBe("0f0f0f0f0f0f0f0f");
  });

  it("GRS-5: near-identical photos are rejected as duplicates", () => {
    expect(hamming("ffffffffffffffff", "fffffffffffffffe")).toBe(1);
    expect(hamming("0000000000000000", "00000000000000ff")).toBe(8);
    const seen = ["000000000000001f"];
    expect(isDuplicate("0000000000000000", seen)).toBe(true); // distance 5
    expect(isDuplicate("000000000000003f", ["0000000000000000"])).toBe(false); // distance 6

    const s = inBreak();
    s.grassHashes = Array.from({ length: 50 }, (_, i) => i.toString(16).padStart(16, "f"));
    const r = submitGrassPhoto(
      s,
      { ratio: 1, hash: "0000000000000000", takenAt: T0 + 26 * MIN },
      T0 + 26 * MIN,
    );
    expect(r.ok).toBe(true);
    expect(s.grassHashes).toHaveLength(50);
    expect(s.grassHashes.at(-1)).toBe("0000000000000000");
  });

  it("GRS-6: photos are accepted only when every rule holds", () => {
    const now = T0 + 26 * MIN;
    const good = { ratio: 0.5, hash: "0000000000000000", takenAt: now };

    const idle = game();
    expect(submitGrassPhoto(idle, good, now)).toEqual({ ok: false, reason: "not-break" });

    const s = inBreak();
    expect(submitGrassPhoto(s, { ...good, takenAt: T0 + 25 * MIN - 31_000 }, now)).toEqual({
      ok: false,
      reason: "too-old",
    });
    expect(submitGrassPhoto(s, { ...good, takenAt: T0 + 25 * MIN - 30_000 }, now).ok).toBe(true);

    const t = inBreak();
    expect(submitGrassPhoto(t, { ...good, ratio: 0.05 }, now)).toEqual({
      ok: false,
      reason: "not-green",
    });
    t.grassHashes = ["0000000000000001"];
    expect(submitGrassPhoto(t, good, now)).toEqual({ ok: false, reason: "duplicate" });
    expect(submitGrassPhoto(t, { ...good, hash: "ffffffffffffffff" }, now).ok).toBe(true);
    expect(submitGrassPhoto(t, { ...good, hash: "f0f0f0f0f0f0f0f0" }, now)).toEqual({
      ok: false,
      reason: "already-accepted",
    });
  });

  it("GRS-7: reads the taken time from EXIF, falling back to lastModified", () => {
    const jpeg = buildExifJpeg("2026:12:10 14:30:05");
    const d = parseExifDate(jpeg);
    expect(d?.getTime()).toBe(new Date(2026, 11, 10, 14, 30, 5).getTime());
    expect(parseExifDate(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer)).toBeNull();
    expect(parseExifDate(new Uint8Array([1, 2, 3]).buffer)).toBeNull();
    expect(takenTime(d, 123)).toBe(d!.getTime());
    expect(takenTime(null, 123)).toBe(123);
  });

  it("GRS-8: produces a mask of grass-green pixels for the preview", () => {
    const mask = greenMask(image([GRASS, GREY, GRASS]));
    expect(Array.from(mask)).toEqual([1, 0, 1]);
  });
});

/** Build a minimal JPEG: SOI, APP1 Exif (big-endian TIFF, IFD0 -> ExifIFD -> DateTimeOriginal), EOI. */
function buildExifJpeg(date: string): ArrayBuffer {
  const ascii = [...date].map((c) => c.charCodeAt(0)).concat(0); // 20 bytes
  const tiff: number[] = [];
  const u16 = (v: number) => tiff.push((v >> 8) & 255, v & 255);
  const u32 = (v: number) => tiff.push((v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255);
  // Header
  tiff.push(0x4d, 0x4d);
  u16(42);
  u32(8);
  // IFD0 at 8: one entry (ExifIFD pointer)
  u16(1);
  u16(0x8769);
  u16(4);
  u32(1);
  u32(26); // ExifIFD offset
  u32(0); // next IFD
  // ExifIFD at 26: one entry (DateTimeOriginal)
  u16(1);
  u16(0x9003);
  u16(2);
  u32(ascii.length);
  u32(44); // value offset
  u32(0);
  // value at 44
  tiff.push(...ascii);
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = exif.length + 2;
  const bytes = [0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 255, len & 255, ...exif, 0xff, 0xd9];
  return new Uint8Array(bytes).buffer;
}
