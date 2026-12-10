import { aHash, greenMask, greenRatio } from "./analyze";
import { parseExifDate, takenTime } from "./exif";

export interface CaptureResult {
  ratio: number;
  hash: string;
  takenAt: number;
  /** 64×64 RGBA pixels and their grass mask, for the preview (GRS-8). */
  pixels: Uint8ClampedArray;
  mask: Uint8Array;
  bitmap: ImageBitmap;
}

function sample(bitmap: ImageBitmap, size: number): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  // Centre-crop to a square so the analysis matches the preview.
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  return ctx.getImageData(0, 0, size, size).data;
}

/** Decode a photo and run the grass checks on it (GRS-3, GRS-4, GRS-7). */
export async function analyzePhoto(file: File): Promise<CaptureResult> {
  const [buf, bitmap] = await Promise.all([file.arrayBuffer(), createImageBitmap(file)]);
  const pixels = sample(bitmap, 64);
  return {
    ratio: greenRatio(pixels),
    hash: aHash(sample(bitmap, 8)),
    takenAt: takenTime(parseExifDate(buf), file.lastModified),
    pixels,
    mask: greenMask(pixels),
    bitmap,
  };
}

/** Draw the photo with grass-green pixels highlighted. */
export function drawPreview(canvas: HTMLCanvasElement, r: CaptureResult): void {
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  // Centre-crop the photo.
  const side = Math.min(r.bitmap.width, r.bitmap.height);
  ctx.drawImage(
    r.bitmap,
    (r.bitmap.width - side) / 2,
    (r.bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    w,
    h,
  );
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(0, 0, w, h);
  const cell = w / 64;
  ctx.fillStyle = "rgba(120, 255, 90, 0.55)";
  for (let i = 0; i < r.mask.length; i++) {
    if (r.mask[i])
      ctx.fillRect((i % 64) * cell, Math.floor(i / 64) * (h / 64), cell + 0.5, h / 64 + 0.5);
  }
}
