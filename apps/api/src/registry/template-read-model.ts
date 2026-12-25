import {
  normalizeLatexEngine,
  templateThumbnailPath,
  type TemplateSort,
} from "@loadclass/registry-contract";
import {
  categories,
  db,
  distTags,
  member,
  organization,
  templateVersions,
  templates,
  user as userTable,
} from "@loadclass/db";
import { and, asc, desc, eq, exists, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import { RegistryError } from "./errors.ts";
import {
  canManageTemplate,
  listOrganizationTemplates,
  listUserOwnedTemplates,
  type TemplateManagementScope,
  type TemplateRow,
} from "./ownership.ts";
import {
  correctedQuery,
  institutionTextCondition,
  templateTextSearch,
  type TemplateTextSearch,
} from "./template-search.ts";
import { fetchUpstreamTemplateDetail } from "./upstream.ts";

type TemplateVersionRow = typeof templateVersions.$inferSelect;

function publicThumbnailUrl(row: TemplateRow): string | null {
  if (!row.thumbnailUrl) return null;
  if (row.thumbnailUrl.startsWith("s3://")) {
    // The version lets browsers keep the image until a new one is published.
    const version = row.latestVersion ? `?v=${encodeURIComponent(row.latestVersion)}` : "";
    return `${templateThumbnailPath(row.name)}${version}`;
  }
  return row.thumbnailUrl;
}

export interface TemplateSearch {
  q: string | undefined;
  category: string | undefined;
  language?: string | undefined;
  institution?: string | undefined;
  sort: TemplateSort;
  page: number;
  perPage: number;
  /** Only templates the registry has verified, directly or through their organization. */
  verified?: boolean | undefined;
}

export function toTemplateSummary(row: TemplateRow, verification: { orgVerified?: boolean } = {}) {
  const isOrgVerified = verification.orgVerified ?? false;
  const isTemplateVerified = row.isVerified;

  return {
    id: row.id,
    name: row.name,
    title: row.title,
    namespace: row.namespace,
    description: row.description,
    license: row.license,
    homepage: row.homepage,
    repository: row.repository,
    sourceType: row.sourceType,
    sourceUrl: row.sourceUrl,
    publisher: row.publisher,
    category: row.category,
    language: row.language,
    institution: row.institution,
    readme: row.readme,
    thumbnailUrl: publicThumbnailUrl(row),
    ownerUserId: row.ownerUserId,
    ownerOrgId: row.ownerOrgId,
    isVerified: isTemplateVerified || isOrgVerified,
    isTemplateVerified,
    isOrgVerified,
    isDeprecated: row.isDeprecated,
    deprecationMessage: row.deprecationMessage,
    isLocal: true,
    upstreamRegistry: null,
    latestVersion: row.latestVersion,
    downloadCount: row.downloadCount,
    weeklyDownloads: row.weeklyDownloads,
    starCount: row.starCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toVersionSummary(row: TemplateVersionRow) {
  return {
    id: row.id,
    templateId: row.templateId,
    version: row.version,
    description: row.description,
    archiveUrl: row.archiveUrl,
    archiveSize: row.archiveSize,
    archiveSha256: row.archiveSha256,
    manifest: row.manifest,
    publishedById: row.publishedById,
    isYanked: row.isYanked,
    yankedReason: row.yankedReason,
    downloadCount: row.downloadCount,
    engine: normalizeLatexEngine(row.engine),
    createdAt: row.createdAt.toISOString(),
  };
}

/** Matches the `isVerified` flag of a template summary. */
export function verifiedTemplateCondition(): SQL {
  return sql`(${templates.isVerified} or ${exists(
    db
      .select({ id: organization.id })
      .from(organization)
      .where(and(eq(organization.id, templates.ownerOrgId), eq(organization.isVerified, true))),
  )})`;
}

export function templateFilterConditions(
  search: Partial<Pick<TemplateSearch, "category" | "language" | "institution" | "verified">>,
): SQL[] {
  const conditions: SQL[] = [];
  if (search.category) conditions.push(eq(templates.category, search.category));
  if (search.language) conditions.push(eq(templates.language, search.language));
  if (search.institution) conditions.push(eq(templates.institution, search.institution));
  if (search.verified) conditions.push(verifiedTemplateCondition());
  return conditions;
}

/**
 * Sort order for a template listing. Counters tie often (a new catalogue is all
 * zeros), so ties go to the better match, then to the editorial order, and the
 * unique name comes last so that pages never overlap or skip rows.
 */
export function templateSortOrder(sort: TemplateSort, score?: SQL): SQL[] {
  const match = score ? [desc(score)] : [];
  const byName = asc(templates.name);
  const byCuration = desc(templates.curationRank);
  const byDownloads = desc(templates.downloadCount);
  if (sort === "newest") return [desc(templates.createdAt), byName];
  if (sort === "recommended")
    return [asc(templates.isDeprecated), ...match, byCuration, byDownloads, byName];
  const counter =
    sort === "weekly_downloads"
      ? desc(templates.weeklyDownloads)
      : sort === "stars"
        ? desc(templates.starCount)
        : byDownloads;
  return [counter, ...match, byCuration, byName];
}

/** Search text the way the `search_*` columns store it. */
async function normalizedSearchText(value: string | undefined): Promise<string> {
  if (!value?.trim()) return "";
  const result = await db.execute<{ text: string }>(
    sql`select loadclass_search_text(${value}) as text`,
  );
  return result.rows[0]?.text ?? "";
}

/** Every word of the titles and institutions, with the number of templates that use it. */
async function searchVocabulary() {
  const result = await db.execute<{ word: string; count: number }>(
    sql`select word, count(*)::int as count from ${templates}, unnest(string_to_array(btrim(${templates.searchTitle} || ${templates.searchInstitution}), ' ')) as word where word <> '' group by word`,
  );
  return result.rows;
}

async function templateRowsPage(search: TemplateSearch, text: TemplateTextSearch | null) {
  const where = and(text?.condition, ...templateFilterConditions(search));
  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(templates)
      .where(where)
      .orderBy(...templateSortOrder(search.sort, text?.score))
      .limit(search.perPage)
      .offset((search.page - 1) * search.perPage),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(templates)
      .where(where),
  ]);
  return { rows, total: Number(countRows[0]?.count ?? 0) };
}

export async function listTemplatesPage(search: TemplateSearch) {
  const query = await normalizedSearchText(search.q);
  // A query of punctuation only has no words, so it cannot match anything.
  const unsearchable = Boolean(search.q?.trim()) && !query.trim();
  let result = unsearchable
    ? { rows: [], total: 0 }
    : await templateRowsPage(search, templateTextSearch(query));
  if (result.total === 0 && query.trim()) {
    const corrected = correctedQuery(query, await searchVocabulary());
    if (corrected) result = await templateRowsPage(search, templateTextSearch(corrected));
  }

  const { rows, total } = result;
  const orgVerification = await getOrganizationVerification(rows);

  return {
    templates: rows.map((row) =>
      toTemplateSummary(row, {
        orgVerified: row.ownerOrgId ? (orgVerification.get(row.ownerOrgId) ?? false) : false,
      }),
    ),
    total,
    page: search.page,
    perPage: search.perPage,
  };
}

export async function listLanguageSummaries() {
  const templateCount = sql<number>`count(*)::int`;
  const rows = await db
    .select({ language: templates.language, templateCount })
    .from(templates)
    .where(isNotNull(templates.language))
    .groupBy(templates.language)
    .orderBy(desc(templateCount), asc(templates.language));
  return rows.map((row) => ({ language: row.language!, templateCount: Number(row.templateCount) }));
}

export async function listInstitutionSummaries(search: { q?: string | undefined; limit: number }) {
  const query = await normalizedSearchText(search.q);
  if (search.q?.trim() && !query.trim()) return [];
  const templateCount = sql<number>`count(*)::int`;
  const rows = await db
    .select({ institution: templates.institution, templateCount })
    .from(templates)
    .where(and(isNotNull(templates.institution), institutionTextCondition(query)))
    .groupBy(templates.institution)
    .orderBy(desc(templateCount), asc(templates.institution))
    .limit(search.limit);
  return rows.map((row) => ({
    institution: row.institution!,
    templateCount: Number(row.templateCount),
  }));
}

/** Every template with its last change, for sitemaps and mirrors. */
export async function listTemplateIndex() {
  const rows = await db
    .select({ name: templates.name, updatedAt: templates.updatedAt })
    .from(templates)
    .orderBy(asc(templates.name));
  return rows.map((row) => ({ name: row.name, updatedAt: row.updatedAt.toISOString() }));
}

async function getOrganizationVerification(rows: TemplateRow[]) {
  const orgIds = [...new Set(rows.map((row) => row.ownerOrgId).filter((id) => id != null))];
  const orgVerification = new Map<string, boolean>();
  if (orgIds.length > 0) {
    const orgRows = await db
      .select({ id: organization.id, isVerified: organization.isVerified })
      .from(organization)
      .where(inArray(organization.id, orgIds));
    for (const row of orgRows) orgVerification.set(row.id, row.isVerified);
  }
  return orgVerification;
}

export async function listManageableTemplatesPage(rows: TemplateRow[]) {
  const orgVerification = await getOrganizationVerification(rows);

  return {
    templates: rows.map((row) =>
      toTemplateSummary(row, {
        orgVerified: row.ownerOrgId ? (orgVerification.get(row.ownerOrgId) ?? false) : false,
      }),
    ),
    total: rows.length,
    page: 1,
    perPage: rows.length,
  };
}

export async function getTemplateDetail(
  templateName: string,
  userId?: string,
  scope?: TemplateManagementScope,
) {
  const tmpl = await db.query.templates.findFirst({ where: eq(templates.name, templateName) });
  if (!tmpl) {
    const upstream = await fetchUpstreamTemplateDetail(templateName);
    if (upstream) return upstream;
    throw new RegistryError("Template not found", 404);
  }

  const [versions, tags, starRow, ownerInfo] = await Promise.all([
    db
      .select()
      .from(templateVersions)
      .where(eq(templateVersions.templateId, tmpl.id))
      .orderBy(desc(templateVersions.createdAt)),
    db.select().from(distTags).where(eq(distTags.templateId, tmpl.id)),
    userId
      ? db.query.stars.findFirst({
          where: (s, { and, eq }) => and(eq(s.userId, userId), eq(s.templateId, tmpl.id)),
        })
      : Promise.resolve(null),
    tmpl.ownerUserId
      ? db.query.user.findFirst({
          where: eq(userTable.id, tmpl.ownerUserId),
          columns: { id: true, name: true, image: true },
        })
      : tmpl.ownerOrgId
        ? db.query.organization.findFirst({
            where: eq(organization.id, tmpl.ownerOrgId),
            columns: { id: true, name: true, slug: true, isVerified: true, logo: true },
          })
        : Promise.resolve(null),
  ]);

  const owner =
    ownerInfo && "slug" in ownerInfo
      ? { type: "org" as const, ...ownerInfo }
      : ownerInfo
        ? { type: "user" as const, ...ownerInfo }
        : null;

  const isOrgVerified = owner?.type === "org" ? owner.isVerified : false;
  const canManage = userId ? await canManageTemplate(db, userId, tmpl, scope) : false;

  return {
    ...toTemplateSummary(tmpl, { orgVerified: isOrgVerified }),
    owner,
    isStarred: starRow != null,
    canManage,
    versions: versions.map(toVersionSummary),
    distTags: Object.fromEntries(tags.map((tag) => [tag.tag, tag.version])),
  };
}

export async function getUserProfile(userId: string) {
  const user = await db.query.user.findFirst({ where: eq(userTable.id, userId) });
  if (!user) throw new RegistryError("User not found", 404);

  const { rows, templateCount } = await listUserOwnedTemplates(userId);
  return {
    id: user.id,
    name: user.name,
    image: user.image,
    createdAt: user.createdAt.toISOString(),
    templates: rows.map((template) => toTemplateSummary(template)),
    templateCount,
  };
}

export async function getOrganizationProfile(slug: string) {
  const org = await db.query.organization.findFirst({ where: eq(organization.slug, slug) });
  if (!org) throw new RegistryError("Organization not found", 404);

  const [orgTemplates, members] = await Promise.all([
    listOrganizationTemplates(org.id),
    db
      .select({ id: userTable.id, name: userTable.name, image: userTable.image, role: member.role })
      .from(member)
      .innerJoin(userTable, eq(member.userId, userTable.id))
      .where(eq(member.organizationId, org.id)),
  ]);

  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    logo: org.logo,
    isVerified: org.isVerified,
    createdAt: org.createdAt.toISOString(),
    templates: orgTemplates.rows.map((template) =>
      toTemplateSummary(template, { orgVerified: org.isVerified }),
    ),
    templateCount: orgTemplates.templateCount,
    members,
  };
}

export async function listCategorySummaries(options: { verified?: boolean | undefined } = {}) {
  const rows = await db
    .select({
      slug: categories.slug,
      label: categories.label,
      description: categories.description,
      templateCount: sql<number>`count(${templates.id})::int`,
    })
    .from(categories)
    .leftJoin(
      templates,
      and(
        eq(templates.category, categories.slug),
        options.verified ? verifiedTemplateCondition() : undefined,
      ),
    )
    .groupBy(categories.slug, categories.label, categories.description, categories.displayOrder)
    .orderBy(categories.displayOrder);

  return rows.map((row) => ({ ...row, templateCount: Number(row.templateCount) }));
}

export async function listAdminTemplates() {
  const rows = await db.select().from(templates).orderBy(desc(templates.createdAt));
  const orgVerification = await getOrganizationVerification(rows);
  return {
    templates: rows.map((row) =>
      toTemplateSummary(row, {
        orgVerified: row.ownerOrgId ? (orgVerification.get(row.ownerOrgId) ?? false) : false,
      }),
    ),
  };
}

export async function listAdminOrganizations() {
  const rows = await db.select().from(organization).orderBy(organization.name);
  return { orgs: rows };
}
