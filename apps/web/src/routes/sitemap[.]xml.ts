import { templateIndexPath, type TemplateIndexEntry } from "@loadclass/registry-contract";
import { createFileRoute } from "@tanstack/react-router";
import { absoluteUrl, templateWebPath } from "@/lib/site-metadata";
import { internalApiUrl } from "@/lib/runtime-config";

// The sitemap protocol allows 50,000 addresses in one file.
const MAX_SITEMAP_ENTRIES = 50_000;

interface SitemapEntry {
  path: string;
  lastmod?: string | null;
  changefreq?: "daily" | "weekly" | "monthly";
  priority?: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => {
      const loc = escapeXml(absoluteUrl(entry.path));
      const lastmod = entry.lastmod
        ? `<lastmod>${escapeXml(new Date(entry.lastmod).toISOString())}</lastmod>`
        : "";
      const changefreq = entry.changefreq ? `<changefreq>${entry.changefreq}</changefreq>` : "";
      const priority = entry.priority ? `<priority>${entry.priority}</priority>` : "";
      return `<url><loc>${loc}</loc>${lastmod}${changefreq}${priority}</url>`;
    })
    .join("");

  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`
  );
}

async function fetchTemplateEntries(): Promise<SitemapEntry[]> {
  const response = await fetch(`${internalApiUrl()}${templateIndexPath()}`);
  if (!response.ok) throw new Error(`Failed to load templates for sitemap: ${response.status}`);

  const templates = (await response.json()) as TemplateIndexEntry[];
  return templates.map((template) => ({
    path: templateWebPath(template.name),
    lastmod: template.updatedAt,
    changefreq: "weekly" as const,
    priority: "0.8",
  }));
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const staticEntries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/templates", changefreq: "daily", priority: "0.9" },
          { path: "/docs", changefreq: "monthly", priority: "0.5" },
        ];

        // An error, not a short sitemap: search engines then keep the last good one.
        const templateEntries = await fetchTemplateEntries().catch((error: unknown) => {
          console.error("[sitemap]", error);
          return null;
        });
        if (!templateEntries) return new Response("Sitemap unavailable", { status: 503 });

        const entries = [...staticEntries, ...templateEntries].slice(0, MAX_SITEMAP_ENTRIES);
        return new Response(sitemapXml(entries), {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
