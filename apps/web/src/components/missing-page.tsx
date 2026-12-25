import { Link } from "@tanstack/react-router";

/** Full-page message for a template, user or organization that is missing or failed to load. */
export function MissingPage({ title, detail }: { title: string; detail?: string }) {
  return (
    <main className="flex min-h-svh items-center justify-center px-4 text-center">
      <div>
        <h1 className="font-medium text-foreground">{title}</h1>
        {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
        <Link to="/templates" className="mt-3 block text-sm text-primary hover:underline">
          Back to browse
        </Link>
      </div>
    </main>
  );
}
