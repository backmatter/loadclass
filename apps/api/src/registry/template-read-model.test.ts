import { db, templates } from "@loadclass/db";
import { and } from "drizzle-orm";
import { expect, test } from "vite-plus/test";
import { TEMPLATE_SORTS, type TemplateSort } from "@loadclass/registry-contract";
import { templateFilterConditions, templateSortOrder } from "./template-read-model.ts";
import { templateTextSearch } from "./template-search.ts";

// Building a query does not connect to the database.
function listSql(
  filters: Parameters<typeof templateFilterConditions>[0],
  sort: TemplateSort = "downloads",
  query = "",
) {
  const text = templateTextSearch(query);
  return db
    .select({ id: templates.id })
    .from(templates)
    .where(and(text?.condition, ...templateFilterConditions(filters)))
    .orderBy(...templateSortOrder(sort, text?.score))
    .toSQL();
}

test("every sort ends on the unique template name, so pages never overlap", () => {
  for (const sort of TEMPLATE_SORTS) {
    expect(listSql({}, sort).sql).toMatch(/, "templates"\."name" asc$/);
  }
});

test("ties in a counter go to the editorial order", () => {
  expect(listSql({}, "downloads").sql).toContain(
    'order by "templates"."download_count" desc, "templates"."curation_rank" desc, "templates"."name" asc',
  );
});

test("the recommended order puts the best matches first and deprecated templates last", () => {
  expect(listSql({}, "recommended").sql).toContain(
    'order by "templates"."is_deprecated" asc, "templates"."curation_rank" desc, "templates"."download_count" desc, "templates"."name" asc',
  );
  expect(listSql({}, "recommended", " kth ").sql).toContain(
    'order by "templates"."is_deprecated" asc, (case when',
  );
});

test("filters by category, language and institution", () => {
  const { sql, params } = listSql({ category: "theses", language: "sv", institution: "KTH" });
  expect(sql).toContain('"templates"."category" = $1');
  expect(sql).toContain('"templates"."language" = $2');
  expect(sql).toContain('"templates"."institution" = $3');
  expect(params).toEqual(["theses", "sv", "KTH"]);
});

test("the verified filter keeps templates verified directly or through their organization", () => {
  expect(listSql({}).sql).not.toContain("is_verified");

  const verified = listSql({ category: "articles", verified: true });
  expect(verified.sql).toContain('"templates"."category" = $1');
  expect(verified.sql).toContain('("templates"."is_verified" or exists (select "id"');
  expect(verified.sql).toContain('"organization"."id" = "templates"."owner_org_id"');
  expect(verified.sql).toContain('"organization"."is_verified" = $2');
  expect(verified.params).toEqual(["articles", true]);
});
