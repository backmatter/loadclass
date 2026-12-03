export const LATEX_ENGINES = ["pdflatex", "xelatex", "lualatex"] as const;
export type LatexEngine = (typeof LATEX_ENGINES)[number];

/** Response header of the preview worker: the engine that built the preview PDF. */
export const PREVIEW_ENGINE_HEADER = "x-loadclass-engine";

export function normalizeLatexEngine(engine: string | null | undefined): LatexEngine | null {
  const normalized = engine?.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "latex" || normalized === "pdflatex" || normalized === "pdftex") {
    return "pdflatex";
  }
  if (normalized === "xelatex" || normalized === "xetex") return "xelatex";
  if (normalized === "lualatex" || normalized === "luatex") return "lualatex";
  return null;
}

const MAGIC_COMMENT_RE = /^\s*%+\s*!T[eE]X\s+(?:TS-)?program\s*=\s*([^\s]+)/m;
const PACKAGE_RE = /\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;
const LUA_PACKAGES = new Set(["luacode", "luatexja", "luatexja-fontspec", "lua-ul"]);
const UNICODE_PACKAGES = new Set([
  "fontspec",
  "unicode-math",
  "polyglossia",
  "mathspec",
  "xltxtra",
  "xunicode",
  "ctex",
  "xecjk",
]);

function withoutComments(source: string): string {
  return source.replace(/(^|[^\\])%.*$/gm, "$1");
}

function loadedPackages(source: string): Set<string> {
  const packages = new Set<string>();
  for (const match of source.matchAll(PACKAGE_RE)) {
    for (const name of (match[1] ?? "").split(",")) {
      const trimmed = name.trim().toLowerCase();
      if (trimmed) packages.add(trimmed);
    }
  }
  return packages;
}

/**
 * The engine a LaTeX source asks for, or null when it does not say.
 * A `% !TEX program = …` comment wins; otherwise Lua code means LuaLaTeX and
 * Unicode font packages mean XeLaTeX.
 */
export function detectLatexEngine(source: string): LatexEngine | null {
  const magicEngine = normalizeLatexEngine(source.match(MAGIC_COMMENT_RE)?.[1]);
  if (magicEngine) return magicEngine;

  const code = withoutComments(source);
  const packages = loadedPackages(code);

  if (/\\(?:directlua|luaexec|luadirect)\b/.test(code) || hasAny(packages, LUA_PACKAGES)) {
    return "lualatex";
  }

  if (
    hasAny(packages, UNICODE_PACKAGES) ||
    /\\(?:setmainfont|setsansfont|setmonofont|newfontfamily|setmathfont)\b/.test(code) ||
    /\\documentclass\s*(?:\[[^\]]*\])?\s*\{ctex/.test(code)
  ) {
    return "xelatex";
  }

  return null;
}

function hasAny(packages: Set<string>, names: Set<string>): boolean {
  for (const name of names) if (packages.has(name)) return true;
  return false;
}

/**
 * Engines worth trying after a failed build, read from the log: a document
 * that says it needs XeTeX or LuaTeX did not fail because of its content.
 */
export function enginesSuggestedByLog(log: string, tried: readonly LatexEngine[]): LatexEngine[] {
  const wantsXe =
    /\b(?:requires?|needs?|must be (?:compiled|run|used|processed) (?:with|under|using)|only (?:works|supported) (?:with|under))\b[^.!\n]{0,80}\bXe(?:La)?TeX\b/i.test(
      log,
    );
  const wantsLua =
    /\b(?:requires?|needs?|must be (?:compiled|run|used|processed) (?:with|under|using)|only (?:works|supported) (?:with|under))\b[^.!\n]{0,80}\bLua(?:La)?TeX\b/i.test(
      log,
    );
  // fontspec wraps its message over two lines: "requires either XeTeX or\n(fontspec) LuaTeX".
  const fontspec = /fontspec[^\n]*requires either XeTeX or/i.test(log);

  const suggested: LatexEngine[] = [];
  if (wantsXe || fontspec) suggested.push("xelatex");
  if (wantsLua || fontspec) suggested.push("lualatex");
  return suggested.filter((engine) => !tried.includes(engine));
}
