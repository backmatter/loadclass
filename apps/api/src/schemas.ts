import {
  AdminOrganization as ContractAdminOrganization,
  AdminOrganizationsResponse as ContractAdminOrganizationsResponse,
  AdminTemplatesResponse as ContractAdminTemplatesResponse,
  Category as ContractCategory,
  DistTagResponse as ContractDistTagResponse,
  DownloadStatsResponse as ContractDownloadStatsResponse,
  DownloadUrlResponse as ContractDownloadUrlResponse,
  ErrorResponse as ContractErrorResponse,
  InstitutionSummary as ContractInstitutionSummary,
  LanguageSummary as ContractLanguageSummary,
  ListTemplatesResponse as ContractListTemplatesResponse,
  OrganizationMember as ContractOrganizationMember,
  OrganizationProfile as ContractOrganizationProfile,
  OrganizationVerificationResponse as ContractOrganizationVerificationResponse,
  OwnerInfo as ContractOwnerInfo,
  PublishResponse as ContractPublishResponse,
  RegistryInfo as ContractRegistryInfo,
  TEMPLATE_SORTS,
  TemplateDetail as ContractTemplateDetail,
  TemplateIndexEntry as ContractTemplateIndexEntry,
  TemplateManifest as ContractTemplateManifest,
  TemplateSummary as ContractTemplateSummary,
  TemplateVerificationResponse as ContractTemplateVerificationResponse,
  UserProfile as ContractUserProfile,
  VersionSummary as ContractVersionSummary,
} from "@loadclass/registry-contract";
import { z } from "zod";
import { THUMBNAIL_WIDTHS } from "./registry/thumbnail-image.ts";

// Shared primitives

export const TemplateNameParam = z
  .object({
    name: z.string().describe("Template name, e.g. thesis-template or @acm/ieee-paper"),
  })
  .meta({ id: "TemplateNameParam" });

export const VersionParam = z
  .object({
    version: z.string().describe("Semver version string"),
  })
  .meta({ id: "VersionParam" });

export const PaginationQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    per_page: z.coerce.number().int().min(1).max(100).default(20),
  })
  .meta({ id: "PaginationQuery" });

// Registry contract shapes

export const TemplateSummary = ContractTemplateSummary.meta({ id: "TemplateSummary" });
export const VersionSummary = ContractVersionSummary.meta({ id: "VersionSummary" });
export const OwnerInfo = ContractOwnerInfo.meta({ id: "OwnerInfo" });
export const TemplateDetail = ContractTemplateDetail.meta({ id: "TemplateDetail" });
export const ListTemplatesResponse = ContractListTemplatesResponse.meta({
  id: "ListTemplatesResponse",
});
export const TemplateManifest = ContractTemplateManifest.meta({ id: "TemplateManifest" });
export const PublishResponse = ContractPublishResponse.meta({ id: "PublishResponse" });
export const DistTagResponse = ContractDistTagResponse.meta({ id: "DistTagResponse" });
export const DownloadUrlResponse = ContractDownloadUrlResponse.meta({ id: "DownloadUrlResponse" });
export const DownloadStatsResponse = ContractDownloadStatsResponse.meta({
  id: "DownloadStatsResponse",
});
export const Category = ContractCategory.meta({ id: "Category" });
export const LanguageSummary = ContractLanguageSummary.meta({ id: "LanguageSummary" });
export const InstitutionSummary = ContractInstitutionSummary.meta({ id: "InstitutionSummary" });
export const TemplateIndexEntry = ContractTemplateIndexEntry.meta({ id: "TemplateIndexEntry" });
export const UserProfile = ContractUserProfile.meta({ id: "UserProfile" });
export const OrganizationMember = ContractOrganizationMember.meta({ id: "OrganizationMember" });
export const OrganizationProfile = ContractOrganizationProfile.meta({ id: "OrganizationProfile" });
export const AdminTemplatesResponse = ContractAdminTemplatesResponse.meta({
  id: "AdminTemplatesResponse",
});
export const AdminOrganization = ContractAdminOrganization.meta({ id: "AdminOrganization" });
export const AdminOrganizationsResponse = ContractAdminOrganizationsResponse.meta({
  id: "AdminOrganizationsResponse",
});
export const OrganizationVerificationResponse = ContractOrganizationVerificationResponse.meta({
  id: "OrganizationVerificationResponse",
});
export const TemplateVerificationResponse = ContractTemplateVerificationResponse.meta({
  id: "TemplateVerificationResponse",
});
export const RegistryInfo = ContractRegistryInfo.meta({ id: "RegistryInfo" });
export const ErrorResponse = ContractErrorResponse.meta({ id: "ErrorResponse" });

// Request/query shapes

const VerifiedFilter = z
  .enum(["true", "false"])
  .optional()
  .describe(
    "Set to true to return only templates verified by the registry, directly or through their organization",
  );

export const ListTemplatesQuery = PaginationQuery.extend({
  q: z
    .string()
    .max(200)
    .optional()
    .describe(
      "Search words. Every word has to match, in any order, in the title, name, institution, author or description; words for a kind of document or a language match too. When nothing matches, small typos are corrected.",
    ),
  category: z.string().optional(),
  language: z.string().optional().describe('ISO 639-1 code, e.g. "en"'),
  institution: z.string().optional().describe("Exact name, as listed by /v1/institutions"),
  sort: z
    .enum(TEMPLATE_SORTS)
    .default("recommended")
    .describe("recommended: best matches first, or an editorial order without a search"),
  verified: VerifiedFilter,
}).meta({ id: "ListTemplatesQuery" });

export const ListCategoriesQuery = z
  .object({ verified: VerifiedFilter })
  .meta({ id: "ListCategoriesQuery" });

export const ListInstitutionsQuery = z
  .object({
    q: z.string().max(200).optional().describe("Part of the name, or a short form such as KTH"),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .meta({ id: "ListInstitutionsQuery" });

export const ThumbnailQuery = z
  .object({
    width: z
      .enum(THUMBNAIL_WIDTHS)
      .optional()
      .describe("Return a WebP of this width instead of the full PNG"),
    v: z.string().max(100).optional().describe("Version marker that allows long caching"),
  })
  .meta({ id: "ThumbnailQuery" });

export const DistTagBody = z
  .object({
    version: z.string(),
  })
  .meta({ id: "DistTagBody" });

export const YankBody = z
  .object({
    reason: z.string().optional(),
  })
  .meta({ id: "YankBody" });

export const DeprecateBody = z
  .object({
    message: z.string().optional(),
  })
  .meta({ id: "DeprecateBody" });

export const DownloadStatsQuery = z
  .object({
    period: z.enum(["day", "week", "month"]).default("week"),
  })
  .meta({ id: "DownloadStatsQuery" });
