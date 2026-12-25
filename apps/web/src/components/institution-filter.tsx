import { Combobox } from "@base-ui/react/combobox";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CheckIcon, ChevronDownIcon, X } from "lucide-react";
import { useState } from "react";
import { institutionsQuery } from "@/lib/api";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useRuntimeConfig } from "@/lib/runtime-config";

/** Type-ahead filter: there are too many universities and publishers for a plain list. */
export function InstitutionFilter({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string | undefined;
  onChange: (institution: string | undefined) => void;
}) {
  const runtimeConfig = useRuntimeConfig();
  const [open, setOpen] = useState(false);
  // Only what is typed searches; the name of the selected institution does not.
  const [typed, setTyped] = useState("");
  const query = useDebouncedValue(typed.trim(), 200);
  const { data, isError, isFetching } = useQuery({
    ...institutionsQuery(runtimeConfig, query),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const found = data ?? [];
  const names = found.map((entry) => entry.institution);
  const counts = new Map(found.map((entry) => [entry.institution, entry.templateCount]));

  return (
    <Combobox.Root
      items={value && !names.includes(value) ? [...names, value] : names}
      filteredItems={names}
      value={value ?? null}
      onValueChange={(next: string | null) => {
        setTyped("");
        onChange(next ?? undefined);
      }}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTyped("");
      }}
      onInputValueChange={(next, { reason }) => {
        if (reason === "input-change" || reason === "input-clear") setTyped(next);
      }}
    >
      <Combobox.InputGroup className="relative flex h-7 w-full max-lg:h-9 max-lg:text-sm min-w-0 items-center rounded-md border border-input bg-input/20 text-xs/relaxed transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 dark:bg-input/30">
        <Combobox.Input
          id={id}
          placeholder="Any institution"
          className="h-full w-full min-w-0 flex-1 truncate rounded-md bg-transparent pl-2 outline-none placeholder:text-foreground pointer-coarse:text-base"
        />
        {value && (
          <Combobox.Clear
            aria-label="Clear institution"
            className="flex h-full w-6 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X className="size-3" />
          </Combobox.Clear>
        )}
        <Combobox.Trigger
          aria-label="Show institutions"
          className="flex h-full w-6 shrink-0 items-center justify-center text-muted-foreground"
        >
          <ChevronDownIcon className="size-3.5" />
        </Combobox.Trigger>
      </Combobox.InputGroup>

      <Combobox.Portal>
        <Combobox.Positioner className="isolate z-50 outline-none" sideOffset={4} align="end">
          <Combobox.Popup
            aria-busy={isFetching || undefined}
            className="max-h-[min(var(--available-height),20rem)] w-72 max-w-(--available-width) overflow-y-auto overscroll-contain rounded-lg bg-popover p-1 text-xs/relaxed text-popover-foreground shadow-md ring-1 ring-foreground/10"
          >
            <Combobox.Status className="px-2 text-muted-foreground not-empty:py-1.5">
              {isError
                ? "Could not load institutions."
                : !data
                  ? "Loading…"
                  : query
                    ? null
                    : "Type a name or short form, e.g. KTH"}
            </Combobox.Status>
            <Combobox.Empty className="px-2 text-muted-foreground not-empty:py-1.5">
              {data && !isFetching ? "No institution found." : null}
            </Combobox.Empty>
            <Combobox.List>
              {(name: string) => (
                <Combobox.Item
                  key={name}
                  value={name}
                  className="flex min-h-7 cursor-default items-center gap-2 rounded-md px-2 py-1 outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:min-h-9"
                >
                  <span className="min-w-0 flex-1">{name}</span>
                  <Combobox.ItemIndicator>
                    <CheckIcon className="size-3.5" />
                  </Combobox.ItemIndicator>
                  <span className="text-muted-foreground tabular-nums">{counts.get(name)}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
