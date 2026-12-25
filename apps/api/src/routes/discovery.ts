import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { resolver, validator as zValidator } from "hono-openapi";
import {
  listInstitutionSummaries,
  listLanguageSummaries,
  listTemplateIndex,
} from "../registry/template-read-model.ts";
import {
  InstitutionSummary,
  LanguageSummary,
  ListInstitutionsQuery,
  TemplateIndexEntry,
} from "../schemas.ts";

export const languagesRouter = new Hono().get(
  "/",
  describeRoute({
    tags: ["Templates"],
    summary: "List the languages templates are written in",
    responses: {
      200: {
        description: "Languages, most templates first",
        content: { "application/json": { schema: resolver(LanguageSummary.array()) } },
      },
    },
  }),
  async (c) => c.json(await listLanguageSummaries()),
);

export const institutionsRouter = new Hono().get(
  "/",
  describeRoute({
    tags: ["Templates"],
    summary: "Find universities, publishers and other institutions with templates",
    responses: {
      200: {
        description: "Institutions, most templates first",
        content: { "application/json": { schema: resolver(InstitutionSummary.array()) } },
      },
    },
  }),
  zValidator("query", ListInstitutionsQuery),
  async (c) => c.json(await listInstitutionSummaries(c.req.valid("query"))),
);

export const templateIndexRouter = new Hono().get(
  "/",
  describeRoute({
    tags: ["Templates"],
    summary: "List the name and last change of every template",
    responses: {
      200: {
        description: "All templates by name",
        content: { "application/json": { schema: resolver(TemplateIndexEntry.array()) } },
      },
    },
  }),
  async (c) => {
    c.header("cache-control", "public, max-age=300");
    return c.json(await listTemplateIndex());
  },
);
