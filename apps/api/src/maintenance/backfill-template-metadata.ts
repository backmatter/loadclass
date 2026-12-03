#!/usr/bin/env node
// Repairs metadata of templates published before the registry recorded it:
//
//   1. Titles, descriptions and publishers that still contain HTML entities
//      ("Astronomy &amp; Computing") become plain text.
//   2. Versions without a recorded engine are built once more by the preview
//      worker, and the engine that built the preview is stored.
//   3. With --verify-owner <userId>, every template owned by that account is
//      marked verified (for a curated import account).
//
// Prints what it would change; nothing is written without --apply.
//
//   node --env-file-if-exists=../../.env src/maintenance/backfill-template-metadata.ts [--apply]
//     [--skip-engines] [--all-engines] [--verify-owner <userId>]
//
// It needs the API's environment: DATABASE_URL, the S3_* settings and, for the
// engines, TEMPLATE_PREVIEW_WORKER_URL with PREVIEW_WORKER_TOKEN.
import { db, pool, templateVersions, templates } from "@loadclass/db";
import { validateTemplateManifest } from "@loadclass/registry-contract";
import { and, asc, eq, isNull } from "drizzle-orm";
import { readStorageObject } from "../storage.ts";
import {
  plainTextTemplatePatch,
  plainTextVersionPatch,
} from "../registry/template-metadata-repair.ts";
import { generateTemplateThumbnailReport } from "../registry/template-preview.ts";

const APPLY = process.argv.includes("--apply");
const SKIP_ENGINES = process.argv.includes("--skip-engines");
const ALL_ENGINES = process.argv.includes("--all-engines");
const VERIFY_OWNER = valueArg("--verify-owner");

function valueArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (index >= 0 && (!value || value.startsWith("--"))) {
    throw new Error(`${name} needs a value`);
  }
  return value;
}

async function readArchive(key: string): Promise<Buffer> {
  const object = await readStorageObject(key);
  if (!object.Body) throw new Error(`archive object has no body: ${key}`);
  return Buffer.from(await object.Body.transformToByteArray());
}

async function repairText(): Promise<void> {
  const templateRows = await db
    .select({
      id: templates.id,
      name: templates.name,
      title: templates.title,
      description: templates.description,
      publisher: templates.publisher,
    })
    .from(templates)
    .orderBy(asc(templates.name));

  let changedTemplates = 0;
  for (const row of templateRows) {
    const patch = plainTextTemplatePatch(row);
    if (!patch) continue;
    changedTemplates += 1;
    console.log(`text  ${row.name}: ${Object.keys(patch).join(", ")}`);
    if (patch.title) console.log(`      title: ${patch.title}`);
    if (APPLY) await db.update(templates).set(patch).where(eq(templates.id, row.id));
  }

  const versionRows = await db
    .select({
      id: templateVersions.id,
      name: templates.name,
      version: templateVersions.version,
      description: templateVersions.description,
      manifest: templateVersions.manifest,
    })
    .from(templateVersions)
    .innerJoin(templates, eq(templates.id, templateVersions.templateId))
    .orderBy(asc(templates.name), asc(templateVersions.version));

  let changedVersions = 0;
  for (const row of versionRows) {
    const patch = plainTextVersionPatch(row);
    if (!patch) continue;
    changedVersions += 1;
    console.log(`text  ${row.name}@${row.version}: ${Object.keys(patch).join(", ")}`);
    if (APPLY) await db.update(templateVersions).set(patch).where(eq(templateVersions.id, row.id));
  }

  console.log(
    `Text: ${changedTemplates} of ${templateRows.length} templates and ${changedVersions} of ${versionRows.length} versions ${APPLY ? "repaired" : "need repair"}.`,
  );
}

async function recordEngines(): Promise<void> {
  if (!process.env.TEMPLATE_PREVIEW_WORKER_URL?.trim()) {
    console.log("Engines: skipped, TEMPLATE_PREVIEW_WORKER_URL is not set.");
    return;
  }

  const rows = await db
    .select({
      id: templateVersions.id,
      name: templates.name,
      version: templateVersions.version,
      archiveUrl: templateVersions.archiveUrl,
      manifest: templateVersions.manifest,
      engine: templateVersions.engine,
    })
    .from(templateVersions)
    .innerJoin(templates, eq(templates.id, templateVersions.templateId))
    .where(
      and(
        eq(templateVersions.isYanked, false),
        ALL_ENGINES ? undefined : isNull(templateVersions.engine),
      ),
    )
    .orderBy(asc(templates.name), asc(templateVersions.version));

  const counts = new Map<string, number>();
  const count = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);

  for (const row of rows) {
    const label = `${row.name}@${row.version}`;
    try {
      const report = await generateTemplateThumbnailReport({
        manifest: validateTemplateManifest(row.manifest),
        archiveBuffer: await readArchive(row.archiveUrl),
        skipIfManifestThumbnail: false,
      });
      if (report.status !== "generated") {
        count("preview failed");
        console.log(`engine ${label}: preview failed (${report.issue?.code ?? "unknown"})`);
        continue;
      }
      if (!report.engine) {
        count("packaged PDF");
        console.log(`engine ${label}: none, the preview is a PDF shipped in the archive`);
        continue;
      }
      count(report.engine);
      console.log(`engine ${label}: ${report.engine}`);
      if (APPLY && report.engine !== row.engine) {
        await db
          .update(templateVersions)
          .set({ engine: report.engine })
          .where(eq(templateVersions.id, row.id));
      }
    } catch (error) {
      count("error");
      console.log(`engine ${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const summary =
    [...counts].map(([key, value]) => `${value} ${key}`).join(", ") || "nothing to do";
  console.log(`Engines: ${rows.length} versions checked: ${summary}.`);
}

async function verifyOwner(userId: string): Promise<void> {
  const rows = await db
    .select({ id: templates.id, name: templates.name })
    .from(templates)
    .where(and(eq(templates.ownerUserId, userId), eq(templates.isVerified, false)))
    .orderBy(asc(templates.name));

  for (const row of rows) console.log(`verify ${row.name}`);
  if (APPLY && rows.length > 0) {
    await db
      .update(templates)
      .set({ isVerified: true })
      .where(and(eq(templates.ownerUserId, userId), eq(templates.isVerified, false)));
  }
  console.log(
    `Verification: ${rows.length} templates of ${userId} ${APPLY ? "marked verified" : "would be marked verified"}.`,
  );
}

try {
  console.log(APPLY ? "Applying changes." : "Dry run: pass --apply to write the changes.");
  await repairText();
  if (!SKIP_ENGINES) await recordEngines();
  if (VERIFY_OWNER) await verifyOwner(VERIFY_OWNER);
} finally {
  await pool.end();
}
