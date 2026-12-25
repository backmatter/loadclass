import { createFileRoute, Link } from "@tanstack/react-router";
import { AppNav } from "@/components/app-nav";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { organizationJsonLd, pageMeta, websiteJsonLd } from "@/lib/site-metadata";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () =>
    pageMeta({
      title: "Loadclass - LaTeX templates for papers, theses, and presentations",
      path: "/",
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [websiteJsonLd(), organizationJsonLd()],
      },
    }),
});

const FEATURES = [
  {
    num: "01",
    heading: "All in one place",
    body: "Conference papers, theses, presentations — stop hunting across journal and university websites.",
  },
  {
    num: "02",
    heading: "Any document type",
    body: "Papers, theses, posters, slides, CVs — whatever you're writing or submitting to.",
  },
  {
    num: "03",
    heading: "Free to browse",
    body: "No account needed. Find and download any template.",
  },
  {
    num: "04",
    heading: "Open source",
    body: "Universities and departments can run their own private instance.",
  },
];

function HomePage() {
  const navigate = Route.useNavigate();

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <AppNav />
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 flex-col justify-center py-10">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-10">
            <BrandLogo variant="wordmark" imgClassName="mb-6 h-10 w-auto sm:h-12" />
            <h1 className="max-w-4xl font-serif text-4xl leading-[1.1] text-foreground sm:text-6xl xl:text-7xl">
              A template registry to unify the LaTeX ecosystem.
            </h1>
            <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
              Find the right template for your paper, thesis, or presentation.
            </p>
            {/* A plain form, so it also works before the scripts have loaded. */}
            <form
              action="/templates"
              role="search"
              className="mt-6 flex max-w-md gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const q = new FormData(event.currentTarget).get("q");
                const text = typeof q === "string" ? q.trim() : "";
                void navigate({ to: "/templates", search: { q: text || undefined } });
              }}
            >
              <Input
                name="q"
                type="search"
                aria-label="Search templates"
                placeholder="KTH thesis, IEEE conference…"
                className="h-9"
              />
              <Button type="submit" className="h-9">
                Search
              </Button>
            </form>
            <Link
              to="/templates"
              className="mt-3 inline-block text-sm text-primary hover:underline"
            >
              Browse all templates
            </Link>
          </div>
        </div>

        <div className="shrink-0 border-t border-border">
          <div className="mx-auto w-full max-w-7xl px-4 py-3 sm:px-6 lg:px-10">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
              {FEATURES.map(({ num, heading, body }) => (
                <Tooltip key={num}>
                  <TooltipTrigger>
                    <span className="border-b border-dotted border-muted-foreground/50 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground">
                      {num} {heading}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top">{body}</TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
