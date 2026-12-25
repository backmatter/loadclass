import { templates } from "@loadclass/db";
import { and, eq, like, or, sql, type SQL } from "drizzle-orm";

/** Words that say nothing about which template is wanted; dropped unless the query has no others. */
const FILLER_WORDS = new Set(
  (
    "latex tex template templates overleaf plantilla vorlage modelo " +
    "a an the of for in on at to and with by from de la el del da do das dos der die und fur"
  ).split(" "),
);

/** Words people use for a kind of document, matched to the category as well as to the text. */
const CATEGORY_WORDS: Record<string, string> = {
  articles:
    "article articles paper papers journal journals manuscript conference preprint articulo artigo artikel",
  theses:
    "thesis theses dissertation dissertations tese tesis these memoire tcc masterarbeit bachelorarbeit abschlussarbeit",
  presentations:
    "presentation presentations slide slides beamer talk deck presentacion apresentacao prasentation vortrag folien",
  cvs: "cv cvs resume resumes curriculum vitae lebenslauf curriculo",
  books: "book books livro libro buch",
  reports: "report reports informe relatorio rapport bericht",
  posters: "poster posters",
  assignments: "assignment assignments homework exam exams worksheet",
  letters: "letter letters carta lettre",
  bibliographies: "bibliography bibliographies bibtex biblatex",
  cheatsheets: "cheatsheet cheatsheets cheat",
};

const LANGUAGE_CODES = (
  "ar bg bn bs ca cs da de el en es et eu fa fi fr ga gl he hi hr hu id is it ja ko lt lv mk ms " +
  "nl no pl pt ro ru sk sl sq sr sv ta th tr uk ur vi zh"
).split(" ");

function plainWord(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

const CATEGORIES_BY_WORD = new Map(
  Object.entries(CATEGORY_WORDS).flatMap(([category, words]) =>
    words.split(" ").map((word) => [word, category] as const),
  ),
);

/** Language names in English and in the language itself: "german" and "deutsch". */
const LANGUAGES_BY_WORD = new Map(
  LANGUAGE_CODES.flatMap((code) =>
    ["en", code].flatMap((locale) => {
      const name = new Intl.DisplayNames([locale], { type: "language" }).of(code);
      return name ? [[plainWord(name), code] as const] : [];
    }),
  ),
);

export interface SearchTerm {
  word: string;
  /** The word without a plural "s"; equal to `word` when there is none. */
  stem: string;
  category?: string | undefined;
  language?: string | undefined;
}

/** The words of a query that PostgreSQL's `loadclass_search_text` has normalized. */
export function searchTerms(normalizedQuery: string): SearchTerm[] {
  const words = [...new Set(normalizedQuery.split(" ").filter(Boolean))].slice(0, 12);
  const telling = words.filter((word) => !FILLER_WORDS.has(word));
  return (telling.length > 0 ? telling : words).map((word) => ({
    word,
    stem: /^[a-z]{3,}[^s]s$/.test(word) ? word.slice(0, -1) : word,
    category: CATEGORIES_BY_WORD.get(word),
    language: LANGUAGES_BY_WORD.get(word),
  }));
}

/**
 * Short words count only at the start of a word ("mit" is not in "submit");
 * longer ones, and scripts written without spaces, count anywhere.
 */
function matchesInside(word: string): boolean {
  return word.length >= 5 || /[^a-z0-9]/.test(word);
}

function termCondition(term: SearchTerm): SQL | undefined {
  const prefix = `% ${term.stem}%`;
  const inside = matchesInside(term.stem) ? `%${term.stem}%` : prefix;
  return or(
    like(templates.searchTitle, inside),
    like(templates.searchInstitution, inside),
    like(templates.searchDetails, /[^a-z0-9]/.test(term.stem) ? inside : prefix),
    term.category ? eq(templates.category, term.category) : undefined,
    term.language ? eq(templates.language, term.language) : undefined,
  );
}

function termScore(term: SearchTerm): SQL {
  const whole = `% ${term.word} %`;
  const prefix = `% ${term.stem}%`;
  const inside = `%${term.stem}%`;
  const nameField = (column: typeof templates.searchTitle | typeof templates.searchInstitution) =>
    sql`case when ${column} like ${whole} then 6 when ${column} like ${prefix} then 5 when ${column} like ${inside} then 2 else 0 end`;
  const scores = [
    nameField(templates.searchTitle),
    nameField(templates.searchInstitution),
    sql`case when ${templates.searchDetails} like ${whole} then 2 else 1 end`,
  ];
  if (term.category) {
    scores.push(sql`case when ${templates.category} = ${term.category} then 3 else 0 end`);
  }
  if (term.language) {
    scores.push(sql`case when ${templates.language} = ${term.language} then 4 else 0 end`);
  }
  const best = sql`greatest(${sql.join(scores, sql`, `)})`;
  // "cover letter" means a letter before an article in "Physics Letters".
  return term.category
    ? sql`${best} + case when ${templates.category} = ${term.category} then 2 else 0 end`
    : best;
}

export interface TemplateTextSearch {
  condition: SQL | undefined;
  score: SQL;
}

/** Every word has to match, in any order. */
export function templateTextSearch(normalizedQuery: string): TemplateTextSearch | null {
  const terms = searchTerms(normalizedQuery);
  if (terms.length === 0) return null;
  const phrase = `%${normalizedQuery}%`;
  const phraseScore = sql`case when ${templates.searchTitle} like ${phrase} or ${templates.searchInstitution} like ${phrase} then 3 else 0 end`;
  return {
    condition: and(...terms.map((term) => termCondition(term))),
    score: sql`(${sql.join([phraseScore, ...terms.map((term) => termScore(term))], sql` + `)})`,
  };
}

/** Letters to insert, drop, replace or swap to get from one word to the other. */
export function editDistance(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      let distance = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        distance = Math.min(distance, beforeLast[j - 2]! + 1);
      }
      row.push(distance);
    }
    beforeLast = last;
    last = row;
  }
  return last[b.length]!;
}

/**
 * Replaces the words no title or institution contains by the closest one that
 * exists, more frequent ones first: "upsala thesys" becomes "uppsala thesis".
 * Null when there is nothing to correct.
 */
export function correctedQuery(
  normalizedQuery: string,
  vocabulary: ReadonlyArray<{ word: string; count: number }>,
): string | null {
  const known = [
    ...vocabulary,
    ...[...CATEGORIES_BY_WORD.keys(), ...LANGUAGES_BY_WORD.keys()].map((word) => ({
      word,
      count: 1,
    })),
  ].sort((a, b) => b.count - a.count);
  let changed = false;

  const words = normalizedQuery
    .split(" ")
    .filter(Boolean)
    .map((word) => {
      if (word.length < 4 || !/^[a-z]+$/.test(word)) return word;
      if (FILLER_WORDS.has(word) || known.some((entry) => entry.word.startsWith(word))) return word;
      const allowed = word.length < 8 ? 1 : 2;
      let best: { word: string; distance: number } | null = null;
      for (const entry of known) {
        if (Math.abs(entry.word.length - word.length) > allowed) continue;
        const distance = editDistance(word, entry.word);
        if (distance <= allowed && (!best || distance < best.distance)) {
          best = { word: entry.word, distance };
        }
      }
      if (!best) return word;
      changed = true;
      return best.word;
    });

  return changed ? ` ${words.join(" ")} ` : null;
}

/** Institutions are looked up by the start of each word of their name or aliases. */
export function institutionTextCondition(normalizedQuery: string): SQL | undefined {
  const words = normalizedQuery.split(" ").filter(Boolean).slice(0, 12);
  return and(
    ...words.map((word) =>
      like(templates.searchInstitution, matchesInside(word) ? `%${word}%` : `% ${word}%`),
    ),
  );
}
