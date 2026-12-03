import { expect, test } from "vite-plus/test";
import { downloadsLabel, engineLabel, linkHost, starsLabel } from "./template-labels.ts";

test("counts carry their unit, singular for one", () => {
  expect(downloadsLabel(0)).toBe("0 downloads");
  expect(downloadsLabel(1)).toBe("1 download");
  expect(downloadsLabel(12345)).toBe("12,345 downloads");
  expect(starsLabel(1)).toBe("1 star");
  expect(starsLabel(2)).toBe("2 stars");
});

test("engines are shown by their usual names", () => {
  expect(engineLabel("xelatex")).toBe("XeLaTeX");
  expect(engineLabel("pdflatex")).toBe("pdfLaTeX");
});

test("only web links are shown as a source", () => {
  expect(linkHost("https://www.overleaf.com/latex/templates/x/abc")).toBe("overleaf.com");
  expect(linkHost("javascript:alert(1)")).toBeNull();
  expect(linkHost("not a url")).toBeNull();
});
