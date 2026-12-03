import { expect, test } from "vite-plus/test";
import { plainTextTemplatePatch, plainTextVersionPatch } from "./template-metadata-repair.ts";

test("only the columns that hold entities are patched", () => {
  expect(
    plainTextTemplatePatch({
      title: "Elsevier Astronomy &amp; Computing journal template",
      description: "LaTeX template for the journal Astronomy and Computing.",
      publisher: null,
    }),
  ).toEqual({ title: "Elsevier Astronomy & Computing journal template" });

  expect(
    plainTextTemplatePatch({
      title: "Template for GJIRAS",
      description: "One of the world&amp;#39;s leading journals",
      publisher: "Taylor &amp; Francis",
    }),
  ).toEqual({
    description: "One of the world's leading journals",
    publisher: "Taylor & Francis",
  });
});

test("clean rows are left alone, so running the backfill twice changes nothing", () => {
  expect(
    plainTextTemplatePatch({ title: "R&D report", description: "Plain text", publisher: "ACM" }),
  ).toBeNull();
  expect(
    plainTextVersionPatch({ description: "Plain", manifest: { title: "Plain", files: [] } }),
  ).toBeNull();
  expect(plainTextVersionPatch({ description: null, manifest: null })).toBeNull();
});

test("a version keeps its manifest apart from the decoded text fields", () => {
  const manifest = {
    name: "tf-interact",
    title: "Taylor &amp; Francis template",
    description: "For Taylor &amp;amp;amp; Francis journals",
    files: ["main.tex"],
  };
  expect(
    plainTextVersionPatch({ description: "For Taylor &amp;amp;amp; Francis journals", manifest }),
  ).toEqual({
    description: "For Taylor & Francis journals",
    manifest: {
      name: "tf-interact",
      title: "Taylor & Francis template",
      description: "For Taylor & Francis journals",
      files: ["main.tex"],
    },
  });
  expect(manifest.title).toBe("Taylor &amp; Francis template");
});
