import { smallThumbnailUrl, TEMPLATE_SORTS } from "@loadclass/registry-contract";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState } from "react";
import { useInView } from "react-intersection-observer";
import { z } from "zod";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InstitutionFilter } from "@/components/institution-filter";
import { AppNav } from "@/components/app-nav";
import { Download, Star, X } from "lucide-react";
import { categoriesQuery, languagesQuery, templatesInfiniteQuery } from "@/lib/api";
import { pageMeta, siteUrl } from "@/lib/site-metadata";
import { downloadsLabel, languageLabel, starsLabel } from "@/lib/template-labels";
import { runtimeConfigFromContext, useRuntimeConfig } from "@/lib/runtime-config";

// Router search values are JSON, so "?q=2025" arrives as a number.
const searchText = z.coerce.string().trim().optional().catch(undefined);

// Everything optional, so the plain page keeps the plain address "/templates".
const searchSchema = z.object({
  q: searchText,
  category: searchText,
  language: searchText,
  institution: searchText,
  sort: z.enum(TEMPLATE_SORTS).optional().catch(undefined),
});

type SearchParams = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/templates/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    const runtimeConfig = runtimeConfigFromContext(context);
    return Promise.all([
      context.queryClient.ensureQueryData(categoriesQuery(runtimeConfig)),
      context.queryClient.ensureQueryData(languagesQuery(runtimeConfig)),
      context.queryClient.prefetchInfiniteQuery(templatesInfiniteQuery(runtimeConfig, deps)),
    ]);
  },
  head: () =>
    pageMeta({
      title: "Browse LaTeX Templates - Loadclass",
      description:
        "Search and download LaTeX templates for journal articles, conference papers, theses, presentations, CVs, posters, reports, and assignments.",
      path: "/templates",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Browse LaTeX templates",
        description:
          "Search and download LaTeX templates for journal articles, conference papers, theses, presentations, CVs, posters, reports, and assignments.",
        url: `${siteUrl()}/templates`,
      },
    }),
  component: TemplatesBrowsePage,
});

type SortValue = NonNullable<SearchParams["sort"]>;

const DEFAULT_SORT: SortValue = "recommended";

const SORT_OPTIONS: Array<{ value: SortValue; label: string }> = [
  { value: "recommended", label: "Recommended" },
  { value: "downloads", label: "Most downloaded" },
  { value: "weekly_downloads", label: "Trending" },
  { value: "stars", label: "Most starred" },
  { value: "newest", label: "Newest" },
];

const ALL_VALUE = "__all__";

/** The label is for screen readers only on small screens, where the value says enough. */
function FilterField({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Field className="min-w-0">
      <FieldLabel htmlFor={id} className="max-lg:sr-only">
        {label}
      </FieldLabel>
      {children}
    </Field>
  );
}

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <FilterField id={id} label={label}>
      <Select value={value} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger id={id} className="w-full min-w-0 max-lg:h-9! max-lg:text-sm">
          <SelectValue>
            {options.find((option) => option.value === value)?.label ?? value}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="end" alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterField>
  );
}

/** The box answers at once; the address and the request follow when typing pauses. */
function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  const applied = useRef(value);
  const apply = useRef(onChange);
  apply.current = onChange;

  // The address changed from elsewhere, such as Back or "Clear filters".
  useEffect(() => {
    if (value === applied.current) return;
    applied.current = value;
    setText(value);
  }, [value]);

  useEffect(() => {
    const next = text.trim();
    if (next === applied.current) return;
    const timer = setTimeout(() => {
      applied.current = next;
      apply.current(next);
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <InputGroup className="mt-4 h-9 sm:mt-5">
      <InputGroupInput
        type="search"
        aria-label="Search templates"
        placeholder="Search by title, university or publisher, e.g. KTH thesis"
        className="[&::-webkit-search-cancel-button]:hidden"
        value={text}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setText(event.target.value)}
      />
      {text && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton aria-label="Clear search" onClick={() => setText("")} size="icon-xs">
            <X />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}

function TemplateCardSkeleton() {
  return (
    <Card size="sm" className="h-full min-h-52">
      <CardHeader>
        <Skeleton className="h-4 w-28" />
        <CardAction>
          <Skeleton className="h-5 w-14 rounded-full" />
        </CardAction>
      </CardHeader>
      <CardFooter className="mt-auto gap-3">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-3 w-10" />
      </CardFooter>
    </Card>
  );
}

function TemplatesBrowsePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const runtimeConfig = useRuntimeConfig();
  const { data: allCategories } = useSuspenseQuery(categoriesQuery(runtimeConfig));
  // An empty category only leads to "No templates found"; keep the selected one visible.
  const categoryList = allCategories.filter(
    (category) => category.templateCount > 0 || category.slug === search.category,
  );
  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isPlaceholderData,
    status,
  } = useInfiniteQuery(templatesInfiniteQuery(runtimeConfig, search));

  const { ref: sentinelRef } = useInView({
    rootMargin: "300px",
    onChange: (visible) => {
      if (visible && hasNextPage && !isFetching) {
        void fetchNextPage();
      }
    },
  });

  const { data: languages } = useSuspenseQuery(languagesQuery(runtimeConfig));
  const hasActiveFilters = !!(search.q || search.category || search.language || search.institution);
  const sort = search.sort ?? DEFAULT_SORT;
  const total = data?.pages[0]?.total;

  function setFilters(change: Partial<SearchParams>, options: { replace?: boolean } = {}) {
    void navigate({
      search: (previous) => ({ ...previous, ...change }),
      replace: options.replace ?? false,
      resetScroll: false,
    });
  }

  function clearAll() {
    void navigate({ search: { sort: search.sort } });
  }

  return (
    <div className="min-h-svh">
      <AppNav activePath="templates" />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">Browse templates</h1>
            <SearchBox
              value={search.q ?? ""}
              onChange={(q) => setFilters({ q: q || undefined }, { replace: true })}
            />
          </div>

          <aside
            aria-label="Filters"
            className="mt-3 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:border-l lg:pl-4"
          >
            <FieldGroup className="grid grid-cols-2 gap-2 lg:flex lg:gap-3">
              <FilterSelect
                id="filter-sort"
                label="Sort"
                value={sort}
                options={SORT_OPTIONS}
                onChange={(value) =>
                  setFilters({ sort: value === DEFAULT_SORT ? undefined : (value as SortValue) })
                }
              />
              {categoryList.length > 0 && (
                <FilterSelect
                  id="filter-category"
                  label="Category"
                  value={search.category ?? ALL_VALUE}
                  options={[
                    { value: ALL_VALUE, label: "All categories" },
                    ...categoryList.map((category) => ({
                      value: category.slug,
                      label: category.label,
                    })),
                  ]}
                  onChange={(value) =>
                    setFilters({ category: value === ALL_VALUE ? undefined : value })
                  }
                />
              )}
              {languages.length > 0 && (
                <FilterSelect
                  id="filter-language"
                  label="Language"
                  value={search.language ?? ALL_VALUE}
                  options={[
                    { value: ALL_VALUE, label: "All languages" },
                    ...languages.map(({ language, templateCount }) => ({
                      value: language,
                      label: `${languageLabel(language)} (${templateCount.toLocaleString("en")})`,
                    })),
                  ]}
                  onChange={(value) =>
                    setFilters({ language: value === ALL_VALUE ? undefined : value })
                  }
                />
              )}
              <FilterField id="filter-institution" label="University or publisher">
                <InstitutionFilter
                  id="filter-institution"
                  value={search.institution}
                  onChange={(institution) => setFilters({ institution })}
                />
              </FilterField>
            </FieldGroup>
          </aside>

          <section aria-label="Templates" className="min-w-0">
            <div className="mt-3 flex min-h-6 items-center justify-between gap-3">
              <p role="status" className="text-xs text-muted-foreground">
                {total == null
                  ? ""
                  : `${total.toLocaleString("en")} ${total === 1 ? "template" : "templates"}`}
              </p>
              {hasActiveFilters && (
                <Button type="button" onClick={clearAll} variant="ghost" size="xs">
                  Clear filters
                </Button>
              )}
            </div>

            {status === "error" && (
              <Alert variant="destructive" className="mt-6">
                <AlertTitle>Could not reach the registry API</AlertTitle>
                <AlertDescription>{error.message}</AlertDescription>
              </Alert>
            )}

            {status !== "error" && (
              <>
                <div
                  aria-busy={isPlaceholderData || undefined}
                  className="mt-3 grid auto-rows-fr gap-3 transition-opacity aria-busy:opacity-60 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3"
                >
                  {status === "pending"
                    ? Array.from({ length: 6 }).map((_, i) => <TemplateCardSkeleton key={i} />)
                    : data.pages.map((page) => (
                        <Fragment key={page.page}>
                          {page.templates.map((tmpl) => (
                            <Link
                              key={tmpl.id}
                              to="/templates/$name"
                              params={{ name: tmpl.name }}
                              className="group h-full"
                            >
                              <Card
                                size="sm"
                                className="h-full min-h-0 transition-colors group-hover:ring-primary max-sm:py-3"
                              >
                                <CardHeader className="max-sm:min-w-0 max-sm:px-3 max-sm:pb-1 max-sm:pt-0">
                                  <CardTitle className="line-clamp-3 group-hover:text-primary max-sm:text-sm">
                                    {tmpl.title}
                                  </CardTitle>
                                  {tmpl.publisher && (
                                    <CardDescription className="line-clamp-1">
                                      by {tmpl.publisher}
                                    </CardDescription>
                                  )}
                                  {tmpl.institution && tmpl.institution !== tmpl.publisher && (
                                    <CardDescription className="line-clamp-1">
                                      {tmpl.institution}
                                    </CardDescription>
                                  )}
                                  {tmpl.isVerified && (
                                    <CardAction>
                                      <Badge variant="secondary">verified</Badge>
                                    </CardAction>
                                  )}
                                </CardHeader>
                                {tmpl.thumbnailUrl && (
                                  <div className="flex h-48 w-full items-center justify-center overflow-hidden bg-background max-sm:h-64 sm:h-60 lg:h-72 xl:h-80">
                                    <img
                                      src={smallThumbnailUrl(tmpl.thumbnailUrl)}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      className="h-full w-auto max-w-full object-contain shadow-sm"
                                    />
                                  </div>
                                )}
                                <CardFooter className="mt-auto gap-2 text-muted-foreground max-sm:px-3 max-sm:pt-0 sm:gap-3">
                                  <Badge variant="ghost" title={downloadsLabel(tmpl.downloadCount)}>
                                    <Download aria-hidden />
                                    <span aria-hidden>
                                      {tmpl.downloadCount.toLocaleString("en")}
                                    </span>
                                    <span className="sr-only">
                                      {downloadsLabel(tmpl.downloadCount)}
                                    </span>
                                  </Badge>
                                  <Badge variant="ghost" title={starsLabel(tmpl.starCount)}>
                                    <Star aria-hidden />
                                    <span aria-hidden>{tmpl.starCount.toLocaleString("en")}</span>
                                    <span className="sr-only">{starsLabel(tmpl.starCount)}</span>
                                  </Badge>
                                </CardFooter>
                              </Card>
                            </Link>
                          ))}
                        </Fragment>
                      ))}
                </div>

                {status === "success" &&
                  data.pages.every((page) => page.templates.length === 0) && (
                    <Empty className="mt-20 border-0">
                      <EmptyHeader>
                        <EmptyTitle>No templates found</EmptyTitle>
                        {search.q && (
                          <EmptyDescription>
                            Every word has to match. Try fewer words or another spelling.
                          </EmptyDescription>
                        )}
                      </EmptyHeader>
                      {hasActiveFilters && (
                        <EmptyContent>
                          <Button type="button" variant="ghost" onClick={clearAll}>
                            Clear filters
                          </Button>
                        </EmptyContent>
                      )}
                    </Empty>
                  )}

                <div ref={sentinelRef} className="h-1" />

                {isFetchingNextPage && (
                  <div className="mt-6 grid auto-rows-fr gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <TemplateCardSkeleton key={i} />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
