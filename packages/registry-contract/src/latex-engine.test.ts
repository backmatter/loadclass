import { expect, test } from "vite-plus/test";
import { detectLatexEngine, enginesSuggestedByLog, normalizeLatexEngine } from "./latex-engine.ts";

test("normalizes engine names", () => {
  expect(normalizeLatexEngine(" XeTeX ")).toBe("xelatex");
  expect(normalizeLatexEngine("lualatex")).toBe("lualatex");
  expect(normalizeLatexEngine("latex")).toBe("pdflatex");
  expect(normalizeLatexEngine("shipout")).toBeNull();
  expect(normalizeLatexEngine(null)).toBeNull();
});

test("Unicode font packages mean XeLaTeX", () => {
  expect(detectLatexEngine("\\documentclass{article}\n\\usepackage{fontspec}")).toBe("xelatex");
  expect(detectLatexEngine("\\usepackage[math-style=ISO]{unicode-math}")).toBe("xelatex");
  expect(detectLatexEngine("\\usepackage{amsmath, polyglossia}")).toBe("xelatex");
  expect(detectLatexEngine("\\setmainfont{TeX Gyre Termes}")).toBe("xelatex");
  expect(detectLatexEngine("\\documentclass[UTF8]{ctexart}")).toBe("xelatex");
});

test("Lua code means LuaLaTeX, also next to fontspec", () => {
  expect(detectLatexEngine("\\usepackage{fontspec}\n\\usepackage{luacode}")).toBe("lualatex");
  expect(detectLatexEngine("\\directlua{tex.print(1)}")).toBe("lualatex");
});

test("a magic comment wins over the packages", () => {
  expect(detectLatexEngine("% !TEX program = lualatex\n\\usepackage{fontspec}")).toBe("lualatex");
  expect(detectLatexEngine("%!TeX TS-program = pdflatex\n\\usepackage{fontspec}")).toBe("pdflatex");
  expect(detectLatexEngine("% !TEX program = xelatex\n\\documentclass{article}")).toBe("xelatex");
});

test("says nothing for plain pdfLaTeX sources, commented-out packages and unknown programs", () => {
  expect(detectLatexEngine("\\documentclass{article}\n\\usepackage[T1]{fontenc}")).toBeNull();
  expect(detectLatexEngine("% \\usepackage{fontspec}\n\\usepackage{graphicx}")).toBeNull();
  expect(detectLatexEngine("\\usepackage{graphicx} % \\directlua{}")).toBeNull();
  expect(detectLatexEngine("% !TeX program = shipout-unicode\n\\documentclass{beamer}")).toBeNull();
  expect(detectLatexEngine("")).toBeNull();
});

test("a failed build that names the engine it needs suggests it once", () => {
  const fontspec =
    "! Fatal Package fontspec Error: The fontspec package requires either XeTeX or\n(fontspec)                      LuaTeX.";
  expect(enginesSuggestedByLog(fontspec, ["pdflatex"])).toEqual(["xelatex", "lualatex"]);
  expect(enginesSuggestedByLog(fontspec, ["pdflatex", "xelatex"])).toEqual(["lualatex"]);
  expect(enginesSuggestedByLog(fontspec, ["pdflatex", "xelatex", "lualatex"])).toEqual([]);
  expect(
    enginesSuggestedByLog("! Class Error: This class must be compiled with XeLaTeX.", ["pdflatex"]),
  ).toEqual(["xelatex"]);
  expect(enginesSuggestedByLog("! Undefined control sequence.\nl.12 \\foo", ["pdflatex"])).toEqual(
    [],
  );
});
