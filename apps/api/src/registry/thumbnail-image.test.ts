import sharp from "sharp";
import { expect, test, vi } from "vite-plus/test";
import { resizedThumbnail } from "./thumbnail-image.ts";

test("a thumbnail is made smaller once and then served from memory", async () => {
  const page = await sharp({
    create: { width: 794, height: 1123, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const load = vi.fn(async () => page);

  const image = await resizedThumbnail("thumbnails/a/1.0.0.png:1", 480, load);
  expect(await sharp(image).metadata()).toMatchObject({ format: "webp", width: 480 });

  await resizedThumbnail("thumbnails/a/1.0.0.png:1", 480, load);
  expect(load).toHaveBeenCalledTimes(1);
  await resizedThumbnail("thumbnails/a/1.0.1.png:2", 480, load);
  expect(load).toHaveBeenCalledTimes(2);
});
