import { db, templates } from "@loadclass/db";
import { expect, test } from "vite-plus/test";
import {
  correctedQuery,
  editDistance,
  institutionTextCondition,
  searchTerms,
  templateTextSearch,
} from "./template-search.ts";

// Building a query does not connect to the database.
function searchSql(query: string) {
  return db.select().from(templates).where(templateTextSearch(query)?.condition).toSQL();
}

test("a query is split into words; filler words are dropped unless nothing else is left", () => {
  expect(searchTerms(" latex template for a kth thesis ").map((term) => term.word)).toEqual([
    "kth",
    "thesis",
  ]);
  expect(searchTerms(" latex template ").map((term) => term.word)).toEqual(["latex", "template"]);
  expect(searchTerms("  ")).toEqual([]);
});

test("words for a kind of document or a language also match the category or language", () => {
  expect(searchTerms(" dissertation ")[0]?.category).toBe("theses");
  expect(searchTerms(" slides ")[0]?.category).toBe("presentations");
  expect(searchTerms(" german ")[0]?.language).toBe("de");
  expect(searchTerms(" deutsch ")[0]?.language).toBe("de");
  expect(searchTerms(" posters ")[0]).toMatchObject({ stem: "poster", category: "posters" });
  expect(searchTerms(" thesis business ").map((term) => term.stem)).toEqual(["thesi", "business"]);
});

test("every word has to match and word order does not matter", () => {
  const forward = searchSql(" kth uppsala ");
  const backward = searchSql(" uppsala kth ");
  expect(forward.sql).toBe(backward.sql);
  expect(forward.sql).toContain(") and (");
  expect(forward.sql).toContain('"templates"."search_institution" like');
});

test("short words match only at the start of a word, long ones anywhere", () => {
  expect(new Set(searchSql(" mit ").params)).toEqual(new Set(["% mit%"]));
  expect(searchSql(" beamer ").params).toContain("%beamer%");
  expect(searchSql(" 论文 ").params).toContain("%论文%");
});

test("institutions are found by the start of their words", () => {
  const { params } = db
    .select()
    .from(templates)
    .where(institutionTextCondition(" kth royal "))
    .toSQL();
  expect(params).toEqual(["% kth%", "%royal%"]);
});

test("edit distance counts a swap of neighbouring letters once", () => {
  expect(editDistance("thesis", "thesis")).toBe(0);
  expect(editDistance("thesis", "thseis")).toBe(1);
  expect(editDistance("upsala", "uppsala")).toBe(1);
  expect(editDistance("oxford", "cambridge")).toBeGreaterThan(2);
});

test("unknown words become the closest known one, known words stay", () => {
  const vocabulary = [
    { word: "uppsala", count: 4 },
    { word: "oxford", count: 5 },
    { word: "oxfam", count: 1 },
  ];
  expect(correctedQuery(" upsala thesys ", vocabulary)).toBe(" uppsala thesis ");
  expect(correctedQuery(" presentaton oxfrod ", vocabulary)).toBe(" presentation oxford ");
  expect(correctedQuery(" oxford uppsala ", vocabulary)).toBeNull();
  expect(correctedQuery(" zzzzzz kth ", vocabulary)).toBeNull();
});
