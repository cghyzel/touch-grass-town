/** Pure image analysis on RGBA pixel arrays (GRS-1 to GRS-5, GRS-8). */
export type Pixels = Uint8ClampedArray | Uint8Array | number[];

export const GREEN_THRESHOLD = 0.35;
export const DUPLICATE_DISTANCE = 5;

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, max === 0 ? 0 : d / max, max];
}

export function isGrassPixel(r: number, g: number, b: number): boolean {
  const [h, s, v] = rgbToHsv(r, g, b);
  return h >= 65 && h <= 170 && s > 0.25 && v >= 0.15 && v <= 0.95;
}

export function greenMask(px: Pixels): Uint8Array {
  const n = Math.floor(px.length / 4);
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    mask[i] = isGrassPixel(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) ? 1 : 0;
  return mask;
}

export function greenRatio(px: Pixels): number {
  const mask = greenMask(px);
  if (mask.length === 0) return 0;
  let n = 0;
  for (const m of mask) n += m;
  return n / mask.length;
}

export function passesColour(ratio: number): boolean {
  return ratio >= GREEN_THRESHOLD;
}

/** Average hash of an 8×8 RGBA image, as 16 hex digits (row-major, MSB first). */
export function aHash(px: Pixels): string {
  const grey: number[] = [];
  for (let i = 0; i < 64; i++)
    grey.push(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
  const mean = grey.reduce((a, b) => a + b, 0) / 64;
  let hex = "";
  for (let byte = 0; byte < 8; byte++) {
    let v = 0;
    for (let bit = 0; bit < 8; bit++) v = (v << 1) | (grey[byte * 8 + bit] > mean ? 1 : 0);
    hex += v.toString(16).padStart(2, "0");
  }
  return hex;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i += 2) {
    let x = parseInt(a.slice(i, i + 2) || "0", 16) ^ parseInt(b.slice(i, i + 2) || "0", 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

export function isDuplicate(hash: string, seen: string[]): boolean {
  return seen.some((h) => hamming(hash, h) <= DUPLICATE_DISTANCE);
}
