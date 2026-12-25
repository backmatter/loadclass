import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { TemplateDetailView } from "@/components/template-detail-view";
import { useSession } from "@/lib/auth-client";
import { MissingPage } from "@/components/missing-page";
import { orNotFound, templateDetailQuery } from "@/lib/api";
import { absoluteUrl, pageMeta, templateWebPath } from "@/lib/site-metadata";
import { runtimeConfigFromContext, useRuntimeConfig } from "@/lib/runtime-config";

export const Route = createFileRoute("/templates/$name")({
  loader: ({ context, params }) =>
    orNotFound(
      context.queryClient.ensureQueryData(
        templateDetailQuery(runtimeConfigFromContext(context), params.name),
      ),
    ),
  head: ({ loaderData }) => ({
    ...pageMeta({
      title: `${loaderData?.title ?? "LaTeX Template"} - LaTeX Template | Loadclass`,
      description:
        loaderData?.description ?? "Download and inspect this LaTeX template package on Loadclass.",
      path: loaderData ? templateWebPath(loaderData.name) : "/templates",
      image: loaderData?.thumbnailUrl,
      type: "article",
      jsonLd: loaderData
        ? {
            "@context": "https://schema.org",
            "@type": "CreativeWork",
            name: loaderData.title,
            alternateName: loaderData.name,
            description: loaderData.description,
            url: absoluteUrl(templateWebPath(loaderData.name)),
            image: loaderData.thumbnailUrl ?? absoluteUrl("/og-image.png"),
            license: loaderData.license,
            isAccessibleForFree: true,
            inLanguage: loaderData.language ?? undefined,
            datePublished: loaderData.createdAt,
            dateModified: loaderData.updatedAt,
            keywords: ["LaTeX", "LaTeX template", loaderData.category],
          }
        : undefined,
    }),
  }),
  notFoundComponent: () => (
    <MissingPage
      title="Template not found"
      detail="This template doesn't exist on this registry."
    />
  ),
  errorComponent: () => (
    <MissingPage title="Could not load template" detail="Try again in a moment." />
  ),
  component: TemplateDetailPage,
});

function TemplateDetailPage() {
  const { name } = Route.useParams();
  const runtimeConfig = useRuntimeConfig();
  const { data: tmpl } = useSuspenseQuery(templateDetailQuery(runtimeConfig, name));
  const { data: session } = useSession();
  const navigate = Route.useNavigate();

  return (
    <TemplateDetailView
      tmpl={tmpl}
      session={session}
      onLoginRequired={() => navigate({ to: "/login" })}
    />
  );
}
