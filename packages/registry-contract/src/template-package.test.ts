import { expect, test } from "vite-plus/test";
import { validateTemplateManifest } from "./template-package.ts";

const manifest = {
  name: "journal-template",
  version: "1.0.0",
  description: "For Taylor &amp;amp; Francis journals, the world&#39;s oldest.",
  license: "CC-BY-4.0",
  category: "articles",
  main: "./main.tex",
  files: ["main.tex", "loadclass.json"],
};

test("published metadata is stored as plain text", () => {
  const parsed = validateTemplateManifest({
    ...manifest,
    title: "Astronomy &amp; Computing",
    publisher: "Taylor &amp; Francis",
  });
  expect(parsed.title).toBe("Astronomy & Computing");
  expect(parsed.publisher).toBe("Taylor & Francis");
  expect(parsed.description).toBe("For Taylor & Francis journals, the world's oldest.");
  expect(parsed.main).toBe("main.tex");
});

test("optional metadata stays absent", () => {
  const parsed = validateTemplateManifest(manifest);
  expect("title" in parsed).toBe(false);
  expect("publisher" in parsed).toBe(false);
});
