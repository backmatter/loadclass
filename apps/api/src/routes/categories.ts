import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import { resolver, validator as zValidator } from "hono-openapi";
import { listCategorySummaries } from "../registry/template-read-model.ts";
import { Category, ListCategoriesQuery } from "../schemas.ts";

export const categoriesRouter = new Hono().get(
  "/",
  describeRoute({
    tags: ["Templates"],
    summary: "List template categories",
    responses: {
      200: {
        description: "Category list",
        content: { "application/json": { schema: resolver(Category.array()) } },
      },
    },
  }),
  zValidator("query", ListCategoriesQuery),
  async (c) => {
    const { verified } = c.req.valid("query");
    return c.json(await listCategorySummaries({ verified: verified === "true" }));
  },
);
