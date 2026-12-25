import type { LatexEngine } from "@loadclass/registry-contract";

function counted(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString("en")} ${count === 1 ? singular : plural}`;
}

export function downloadsLabel(count: number): string {
  return counted(count, "download", "downloads");
}

export function starsLabel(count: number): string {
  return counted(count, "star", "stars");
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language", fallback: "code" });

/** "sv" → "Swedish"; an unknown code is shown as it is. */
export function languageLabel(code: string): string {
  try {
    return languageNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const ENGINE_LABELS: Record<LatexEngine, string> = {
  pdflatex: "pdfLaTeX",
  xelatex: "XeLaTeX",
  lualatex: "LuaLaTeX",
};

export function engineLabel(engine: LatexEngine): string {
  return ENGINE_LABELS[engine];
}

/** Host name of a source link, for "Source: example.org". */
export function linkHost(url: string): string | null {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "https:" && protocol !== "http:") return null;
    return hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
