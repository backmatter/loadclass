import sharp from "sharp";

/** Widths a thumbnail can be asked for; a fixed list keeps the cache small. */
export const THUMBNAIL_WIDTHS = ["480"] as const;

const MAX_CACHED_IMAGES = 3000;
// About 15 KB each. Least recently used first.
const cache = new Map<string, Buffer>();

/** A smaller WebP of a page preview, for lists. `cacheKey` changes with the image. */
export async function resizedThumbnail(
  cacheKey: string,
  width: number,
  load: () => Promise<Buffer>,
): Promise<Buffer> {
  const key = `${width}:${cacheKey}`;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

  const image = await sharp(await load())
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  cache.set(key, image);
  if (cache.size > MAX_CACHED_IMAGES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return image;
}
