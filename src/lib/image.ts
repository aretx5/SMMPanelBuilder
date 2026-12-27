// Silent library-image compression: every uploaded raster image is shrunk
// on the server to roughly 50 KB (resize + WebP) before it is stored, so
// panels stay fast. The uploader is never told — same upload, same URL.
// Already-small images, SVG (vector) and animated GIFs are kept untouched,
// and any failure falls back to the original bytes so uploads never break.
export const LIBRARY_IMAGE_TARGET_BYTES = 50 * 1024;

export type CompressedImage = { buffer: Buffer; mime: string };

export async function compressLibraryImage(buffer: Buffer, mime: string): Promise<CompressedImage> {
  const original: CompressedImage = { buffer, mime };
  if (!/^image\/(png|jpeg|webp)$/.test(mime)) return original; // svg/gif/etc: keep
  if (buffer.length <= LIBRARY_IMAGE_TARGET_BYTES) return original; // already small
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(buffer).metadata();
    if (!meta.width || !meta.height) return original;
    // Step quality down first, then dimensions, until under target.
    // 1280px max keeps covers crisp; logos/icons are far smaller anyway.
    let maxDim = Math.min(1280, Math.max(meta.width, meta.height));
    let best: Buffer | null = null;
    for (let round = 0; round < 6; round++) {
      for (const quality of [82, 72, 62, 52, 42]) {
        const out = await sharp(buffer)
          .rotate() // honour EXIF orientation before metadata is dropped
          .resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true })
          .webp({ quality, effort: 4 })
          .toBuffer();
        if (!best || out.length < best.length) best = out;
        if (out.length <= LIBRARY_IMAGE_TARGET_BYTES)
          return out.length < buffer.length ? { buffer: out, mime: "image/webp" } : original;
      }
      if (maxDim <= 320) break;
      maxDim = Math.max(320, Math.floor(maxDim * 0.75));
    }
    // Could not reach the target (very detailed image): keep the smallest
    // result if it still beats the original.
    return best && best.length < buffer.length ? { buffer: best, mime: "image/webp" } : original;
  } catch {
    return original;
  }
}
