/** Minimal EXIF reader: finds DateTimeOriginal (0x9003) or DateTime (0x0132) in a JPEG (GRS-7). */
export function parseExifDate(buf: ArrayBuffer): Date | null {
  try {
    const v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off + 4 <= v.byteLength) {
      const marker = v.getUint16(off);
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda || marker === 0xffd9) return null;
      const len = v.getUint16(off + 2);
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return readTiff(v, off + 10);
      off += 2 + len;
    }
  } catch {
    return null;
  }
  return null;
}

function readTiff(v: DataView, base: number): Date | null {
  const little = v.getUint16(base) === 0x4949;
  const u16 = (o: number) => v.getUint16(base + o, little);
  const u32 = (o: number) => v.getUint32(base + o, little);
  const readIfd = (ifd: number): Map<number, number> => {
    const tags = new Map<number, number>();
    const count = u16(ifd);
    for (let i = 0; i < count; i++) {
      const e = ifd + 2 + i * 12;
      tags.set(u16(e), u32(e + 8));
    }
    return tags;
  };
  const ascii = (o: number) => {
    let str = "";
    for (let i = 0; i < 19; i++) str += String.fromCharCode(v.getUint8(base + o + i));
    return str;
  };
  const ifd0 = readIfd(u32(4));
  const exifPtr = ifd0.get(0x8769);
  const original = exifPtr !== undefined ? readIfd(exifPtr).get(0x9003) : undefined;
  const at = original ?? ifd0.get(0x0132);
  return at === undefined ? null : parseDateString(ascii(at));
}

function parseDateString(str: string): Date | null {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(str);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  return new Date(y, mo - 1, d, h, mi, s);
}

export function takenTime(exifDate: Date | null, lastModified: number): number {
  return exifDate ? exifDate.getTime() : lastModified;
}
