CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;--> statement-breakpoint
-- Lower case, no accents or apostrophes, punctuation as single spaces, with a
-- space at both ends: '% word%' finds the start of a word, '% word %' all of it.
-- unaccent() is only STABLE because its dictionary could change; this one is fixed.
CREATE FUNCTION public.loadclass_search_text(value text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN ' ' || btrim(regexp_replace(lower(public.unaccent('public.unaccent'::regdictionary, translate(value, '''’‘`´', ''))), '[^[:alnum:]]+', ' ', 'g')) || ' ';--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "institution" text;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "institution_aliases" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "curation_rank" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "search_title" text GENERATED ALWAYS AS (loadclass_search_text(title || ' ' || name)) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "search_institution" text GENERATED ALWAYS AS (loadclass_search_text(coalesce(institution, '') || ' ' || institution_aliases)) STORED NOT NULL;--> statement-breakpoint
ALTER TABLE "templates" ADD COLUMN "search_details" text GENERATED ALWAYS AS (loadclass_search_text(coalesce(publisher, '') || ' ' || description)) STORED NOT NULL;--> statement-breakpoint
CREATE INDEX "templates_language_idx" ON "templates" USING btree ("language");--> statement-breakpoint
CREATE INDEX "templates_institution_idx" ON "templates" USING btree ("institution");
