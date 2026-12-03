import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { generateTemplateThumbnailReport } from "./template-preview.ts";

const manifest = {
  name: "paper",
  version: "1.0.0",
  description: "A paper",
  license: "MIT",
  category: "articles",
  main: "main.tex",
  files: ["main.tex", "loadclass.json"],
};
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

function workerResponds(headers: Record<string, string>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(png, { headers: { "content-type": "image/png", ...headers } })),
  );
}

beforeEach(() => {
  vi.stubEnv("TEMPLATE_PREVIEW_WORKER_URL", "http://preview-worker.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("reports the engine that built the preview", async () => {
  workerResponds({ "x-loadclass-engine": "xelatex" });
  const report = await generateTemplateThumbnailReport({
    manifest,
    archiveBuffer: Buffer.from("archive"),
  });
  expect(report.status).toBe("generated");
  expect(report.engine).toBe("xelatex");
  expect(report.thumbnail?.thumbnailKey).toBe("thumbnails/paper/1.0.0.png");
});

test("reports no engine when the preview came from a packaged PDF", async () => {
  workerResponds({});
  const report = await generateTemplateThumbnailReport({
    manifest,
    archiveBuffer: Buffer.from("archive"),
  });
  expect(report.status).toBe("generated");
  expect(report.engine).toBeNull();
});

test("ignores an engine name it does not know", async () => {
  workerResponds({ "x-loadclass-engine": "shipout" });
  const report = await generateTemplateThumbnailReport({
    manifest,
    archiveBuffer: Buffer.from("archive"),
  });
  expect(report.engine).toBeNull();
});

test("reports no engine without a preview worker", async () => {
  vi.stubEnv("TEMPLATE_PREVIEW_WORKER_URL", "");
  const report = await generateTemplateThumbnailReport({
    manifest,
    archiveBuffer: Buffer.from("archive"),
  });
  expect(report.status).toBe("skipped");
  expect(report.engine).toBeNull();
});
