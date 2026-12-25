# loadclass

Self-hostable LaTeX template registry.

## What It Does

- Browse, search, star, and download LaTeX templates
- Publish versioned template archives with API keys
- Store archives in S3-compatible storage such as MinIO or HiDrive S3
- Use PostgreSQL, Better Auth, Hono, TanStack Start, and Node.js
- Expose OpenAPI at `/openapi.json` and API docs at `/docs`

## Local Development

Requirements:

- Node.js 26 and [Vite+](https://viteplus.dev) (`vp`; it installs pnpm)
- Docker + Docker Compose

```bash
vp install
cp .env.example .env
```

The example env contains dev-only local secrets so the app can start without extra setup.
Replace them before deploying anywhere public.

Start dependencies:

```bash
docker compose up postgres minio minio-init -d
vp run db:migrate
vp run @loadclass/db#seed
```

Run API and web in separate terminals:

```bash
vp run dev:api
```

```bash
vp run dev
```

Open:

- Web: http://localhost:3001
- API docs: http://localhost:8080/docs

## Self-Hosting

```bash
cp .env.example .env
# Fill in secrets and public URLs.
docker compose up -d
```

Important production env vars:

```env
DATABASE_URL=
LOADCLASS_RUNTIME_ENV=production
BETTER_AUTH_SECRET=
LOADCLASS_AUTH_COOKIE_DOMAIN=
LOADCLASS_PUBLIC_API_URL=
LOADCLASS_SITE_URL=
LOADCLASS_INTERNAL_API_URL=
TRUSTED_ORIGINS=
CORS_ORIGINS=
S3_ENDPOINT=
S3_BUCKET=
S3_ACCESS_KEY=
S3_SECRET_KEY=
POSTGRES_PASSWORD=
MINIO_ROOT_PASSWORD=
PREVIEW_WORKER_TOKEN=
RATE_LIMIT_STORE=postgres
LOADCLASS_SMTP_HOST=
LOADCLASS_SMTP_PORT=
LOADCLASS_SMTP_USER=
LOADCLASS_SMTP_PASS=
LOADCLASS_EMAIL_FROM=
LOADCLASS_GOOGLE_CLIENT_ID=
LOADCLASS_GOOGLE_CLIENT_SECRET=
LOADCLASS_GITHUB_CLIENT_ID=
LOADCLASS_GITHUB_CLIENT_SECRET=
```

Generate `PREVIEW_WORKER_TOKEN` with `openssl rand -base64 32`. Publishing requires the
preview worker: uploaded templates must compile in the sandbox and produce a PNG thumbnail
before the API writes the package to storage.

Rate limits are enabled by default for auth, API reads, mutations, downloads, and publishing.
They use the existing PostgreSQL database by default, so no Redis/Valkey service is required.
Keep `TRUST_PROXY_HEADERS=false` unless the API is behind a trusted proxy that overwrites
client IP headers (`X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`, `True-Client-IP`): a header
the proxy passes on unchanged lets clients choose their own address. With it set to `true`, requests
without any of these headers count as internal, as those of the web server do, and skip the API read
limit; do not publish the API's port next to the proxy.

Optional hosted-instance controls:

```env
ALLOW_REGISTRATION=true
ALLOW_PUBLISHING=true
MAX_ARCHIVE_BYTES=26214400
MAX_PUBLISH_BODY_BYTES=
MAX_TEMPLATES_PER_USER=5
MAX_VERSIONS_PER_TEMPLATE=10
LOADCLASS_AUTH_PROVIDERS=
LOADCLASS_EMAIL_PASSWORD_AUTH_ENABLED=true
LOADCLASS_CITET_URL=
TRUST_PROXY_HEADERS=false
RATE_LIMIT_AUTH_PER_MINUTE=20
RATE_LIMIT_API_PER_MINUTE=600
RATE_LIMIT_MUTATION_PER_MINUTE=120
RATE_LIMIT_DOWNLOAD_PER_MINUTE=120
RATE_LIMIT_PUBLISH_PER_HOUR=5
RATE_LIMIT_PUBLISH_IP_PER_HOUR=20
```

## Verified templates

Anyone with a verified email address can publish while `ALLOW_PUBLISHING=true`. An admin marks
templates (or whole organizations) as verified; clients that should only show reviewed templates
ask for them with `GET /v1/templates?verified=true` and `GET /v1/categories?verified=true`.

## Finding templates

`GET /v1/templates` searches and filters:

- `q`: every word has to match, in any order, in the title, name, institution, author or
  description. Accents are ignored, words such as "thesis", "slides" or "German" also match the
  category or language, and small typos are corrected when nothing matches.
- `category`, `language` (ISO 639-1 code), `institution` (exact name) and `verified=true`.
- `sort`: `recommended` (the default: best matches first, then the registry's editorial order),
  `downloads`, `weekly_downloads`, `stars` or `newest`.

`GET /v1/languages` and `GET /v1/institutions?q=` list the filter values, and
`GET /v1/template-index` lists every template name with its last change (used by the sitemap).

A template states its `language` and `institution` in `loadclass.json`; both are optional.

## Metadata backfill

Each published version records the LaTeX engine that built its preview (`versions[].engine`), and
titles and descriptions are stored as plain text. For versions published before that, run the
backfill inside the API container. It prints what it would change and writes only with `--apply`:

```bash
docker compose exec api node src/maintenance/backfill-template-metadata.ts
docker compose exec api node src/maintenance/backfill-template-metadata.ts --apply
```

`--verify-owner <userId>` also marks every template of a curated import account as verified.

Language, institution, other spellings of the institution and the editorial order
(`curationRank`, higher first; never shown as a rating) can be set for existing templates from a
JSON file. The format is described at the top of the script; `-` reads standard input:

```bash
docker compose exec -T api node src/maintenance/import-template-metadata.ts - < metadata.json
docker compose exec -T api node src/maintenance/import-template-metadata.ts - --apply < metadata.json
```

## Tests

```bash
vp run test
```

## License

MIT
