import { decodeHtmlEntities } from "@loadclass/registry-contract";

const MANIFEST_TEXT_FIELDS = ["title", "description", "publisher"] as const;

/** The plain-text columns of a template that still hold HTML entities, decoded. */
export function plainTextTemplatePatch(row: {
  title: string;
  description: string;
  publisher: string | null;
}): { title?: string; description?: string; publisher?: string } | null {
  const patch: { title?: string; description?: string; publisher?: string } = {};
  const title = decodeHtmlEntities(row.title);
  if (title !== row.title) patch.title = title;
  const description = decodeHtmlEntities(row.description);
  if (description !== row.description) patch.description = description;
  if (row.publisher != null) {
    const publisher = decodeHtmlEntities(row.publisher);
    if (publisher !== row.publisher) patch.publisher = publisher;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** The same repair for a published version: its description and the stored manifest copy. */
export function plainTextVersionPatch(row: {
  description: string | null;
  manifest: unknown;
}): { description?: string; manifest?: Record<string, unknown> } | null {
  const patch: { description?: string; manifest?: Record<string, unknown> } = {};

  if (row.description != null) {
    const description = decodeHtmlEntities(row.description);
    if (description !== row.description) patch.description = description;
  }

  if (row.manifest && typeof row.manifest === "object" && !Array.isArray(row.manifest)) {
    const manifest = { ...(row.manifest as Record<string, unknown>) };
    let changed = false;
    for (const field of MANIFEST_TEXT_FIELDS) {
      const value = manifest[field];
      if (typeof value !== "string") continue;
      const decoded = decodeHtmlEntities(value);
      if (decoded === value) continue;
      manifest[field] = decoded;
      changed = true;
    }
    if (changed) patch.manifest = manifest;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}
