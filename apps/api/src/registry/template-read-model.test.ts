import { db, templates } from "@loadclass/db";
import { and } from "drizzle-orm";
import { expect, test } from "vite-plus/test";
import { TEMPLATE_SORTS } from "@loadclass/registry-contract";
import { templateSearchConditions, templateSortOrder } from "./template-read-model.ts";

// Building a query does not connect to the database.
function listSql(search: Parameters<typeof templateSearchConditions>[0], sort = "downloads") {
  return db
    .select({ id: templates.id })
    .from(templates)
    .where(and(...templateSearchConditions(search)))
    .orderBy(...templateSortOrder(sort as (typeof TEMPLATE_SORTS)[number]))
    .toSQL();
}

test("every sort ends on the unique template name, so pages never overlap", () => {
  for (const sort of TEMPLATE_SORTS) {
    const { sql } = listSql({ q: undefined, category: undefined }, sort);
    expect(sql).toMatch(/order by "templates"\."[a-z_]+" desc, "templates"\."name" asc$/);
  }
  expect(listSql({ q: undefined, category: undefined }, "downloads").sql).toContain(
    'order by "templates"."download_count" desc, "templates"."name" asc',
  );
});

test("the verified filter keeps templates verified directly or through their organization", () => {
  const all = listSql({ q: undefined, category: undefined });
  expect(all.sql).not.toContain("is_verified");

  const verified = listSql({ q: undefined, category: "articles", verified: true });
  expect(verified.sql).toContain('"templates"."category" = $1');
  expect(verified.sql).toContain('("templates"."is_verified" or exists (select "id"');
  expect(verified.sql).toContain('"organization"."id" = "templates"."owner_org_id"');
  expect(verified.sql).toContain('"organization"."is_verified" = $2');
  expect(verified.params).toEqual(["articles", true]);
});

test("search matches name, title and description", () => {
  const { sql, params } = listSql({ q: "thesis", category: undefined });
  expect(sql).toContain('"templates"."name" ilike $1');
  expect(sql).toContain('"templates"."title" ilike $2');
  expect(sql).toContain('"templates"."description" ilike $3');
  expect(params).toEqual(["%thesis%", "%thesis%", "%thesis%"]);
});
