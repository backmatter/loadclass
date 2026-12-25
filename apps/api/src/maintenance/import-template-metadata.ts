#!/usr/bin/env node
// Sets the language, institution, institution aliases and editorial order of
// existing templates from a JSON file, for templates published without them:
//
//   [{ "name": "kth-thesis-template", "language": "en",
//      "institution": "KTH Royal Institute of Technology",
//      "institutionAliases": "Kungliga Tekniska högskolan", "curationRank": 1 }]
//
// A field that is left out is not changed; null clears the language or institution.
// `updatedAt` stays as it is, because the template's files do not change.
// Prints what it would change; nothing is written without --apply.
//
//   node --env-file-if-exists=../../.env src/maintenance/import-template-metadata.ts <file|-> [--apply]
//
// "-" reads standard input. It needs only DATABASE_URL.
import { readFileSync } from "node:fs";
import { db, pool, templates } from "@loadclass/db";
import { eq } from "drizzle-orm";
import { z } from "zod";

const Entries = z.array(
  z.strictObject({
    name: z.string(),
    language: z
      .string()
      .regex(/^[a-z]{2}$/)
      .nullable()
      .optional(),
    institution: z.string().trim().min(1).max(200).nullable().optional(),
    institutionAliases: z.string().trim().max(1000).optional(),
    curationRank: z.number().int().min(-10).max(10).optional(),
  }),
);

const FIELDS = ["language", "institution", "institutionAliases", "curationRank"] as const;
const APPLY = process.argv.includes("--apply");

try {
  const file = process.argv.slice(2).find((arg) => arg === "-" || !arg.startsWith("--"));
  if (!file) throw new Error("Usage: import-template-metadata.ts <file|-> [--apply]");
  const entries = Entries.parse(JSON.parse(readFileSync(file === "-" ? 0 : file, "utf8")));
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  if (byName.size !== entries.length) throw new Error("A template name is listed twice.");

  await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: templates.id,
        name: templates.name,
        language: templates.language,
        institution: templates.institution,
        institutionAliases: templates.institutionAliases,
        curationRank: templates.curationRank,
      })
      .from(templates)
      .orderBy(templates.name);

    let changed = 0;
    for (const row of rows) {
      const entry = byName.get(row.name);
      if (!entry) {
        console.log(`no entry for ${row.name}`);
        continue;
      }
      byName.delete(row.name);
      const fields = FIELDS.filter(
        (field) => entry[field] !== undefined && entry[field] !== row[field],
      );
      if (fields.length === 0) continue;
      changed += 1;
      const patch = Object.fromEntries(fields.map((field) => [field, entry[field]]));
      console.log(`${row.name}: ${JSON.stringify(patch)}`);
      if (APPLY) await tx.update(templates).set(patch).where(eq(templates.id, row.id));
    }
    for (const name of byName.keys()) console.log(`no template named ${name}`);
    console.log(
      `${changed} of ${rows.length} templates ${APPLY ? "changed" : "would change; pass --apply to write"}.`,
    );
  });
} finally {
  await pool.end();
}
