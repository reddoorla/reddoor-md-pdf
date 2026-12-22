# Reddoor Markdown → PDF

A tiny SvelteKit app: paste markdown, get a Reddoor-branded PDF.

The PDF rendering pipeline mirrors `reddoor-starter`'s `pnpm export:rfp-pdf` — same fonts, same brand colors, same page layout — lifted into a hosted form so anyone with the URL can use it. The config (`src/lib/server/pdf-config.ts`) is bundled into the production build.

## Develop

    pnpm install
    pnpm dev

Visit http://localhost:5173.

## Test

    pnpm test          # vitest unit
    pnpm test:e2e      # playwright happy path

## Render a file without the app

    node scripts/render.mjs path/to/file.md    # writes path/to/file.pdf

Same config as the app. It reads Chrome from `CHROME_PATH` (or `PUPPETEER_EXECUTABLE_PATH`) and passes `HTTPS_PROXY` to it, so the brand fonts load in a cloud session. Unlike the app, it honours front matter (`document_title`, `pdf_options`).

## Deploy

Hosted on Render.com (free tier). Connect this repo as a Blueprint in the Render dashboard once; subsequent pushes to `main` auto-deploy.

Local container check:

    docker build -t reddoor-md-pdf .
    docker run --rm -p 8080:8080 reddoor-md-pdf

## Trust model

This app is intentionally single-tenant: anyone with the URL can render markdown to a Reddoor-branded PDF, and the user who pastes is the consumer of the resulting PDF. There is no authentication, and the server does not sanitize the markdown — raw HTML in the input (including `<script>` tags) is rendered by the headless Chromium. The headless context has no cookies, no auth, and no access to secrets, so the worst-case impact of a malicious paste is limited to the user's own PDF. Front matter is the exception the server closes: `md-to-pdf` would let a document's front matter set any option, including files to read and write on the server, so the renderer ignores it (`src/lib/server/renderer.ts`). A title or footer set in front matter therefore has no effect here; the `md-to-pdf` CLI still honours it. If you ever extend this app to multi-tenant or unauthenticated public use beyond Reddoor staff, sanitize the markdown first (e.g. with `sanitize-html`) and consider blocking outbound network from Chromium.

## Limits

- 1 MB per markdown body
- 10 generations per IP per minute
- 30 s render timeout

See [`docs/superpowers/specs/2026-04-29-md-to-pdf-microapp-design.md`](docs/superpowers/specs/2026-04-29-md-to-pdf-microapp-design.md) for the full design.
