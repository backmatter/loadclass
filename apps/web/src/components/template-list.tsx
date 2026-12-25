import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { TemplateSummaryRow } from "@/components/template-summary-row";
import { Button } from "@/components/ui/button";
import type { TemplateSummary } from "@/lib/api";

const STEP = 50;

/** Rows of templates, a step at a time: an account can own thousands. */
export function TemplateList({
  templates,
  total = templates.length,
  emptyVersionLabel,
}: {
  templates: TemplateSummary[];
  /** All templates there are, when `templates` holds only the first of them. */
  total?: number;
  emptyVersionLabel?: string;
}) {
  const [shown, setShown] = useState(STEP);

  return (
    <div className="space-y-2">
      {templates.slice(0, shown).map((template) => (
        <TemplateSummaryRow
          key={template.id}
          template={template}
          emptyVersionLabel={emptyVersionLabel}
        />
      ))}
      {shown < templates.length ? (
        <Button variant="outline" size="sm" onClick={() => setShown((count) => count + STEP)}>
          Show more
        </Button>
      ) : (
        total > templates.length && (
          <p className="text-sm text-muted-foreground">
            The first {templates.length.toLocaleString("en")} of {total.toLocaleString("en")} are
            listed here.{" "}
            <Link to="/templates" className="text-primary hover:underline">
              Browse all templates
            </Link>
          </p>
        )
      )}
    </div>
  );
}
