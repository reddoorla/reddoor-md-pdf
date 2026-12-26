# Reddoor Markdown → PDF — Work Journal

Running log of build work: what was done, why, and where it landed.
Chronological — newest entry at the bottom. [README.md](../README.md) says what
the app is and how to run it; this is the history of getting it there.

The convention is in [CLAUDE.md](../CLAUDE.md) under "The work journal". In
short: every working session appends a dated entry, prose over bullets, why
over what, and history is never edited to be right — a later entry corrects an
earlier one and says so.

---

## 2026-09-05 — Journal opened, and 39 commits of history summarised rather than reconstructed (`chore/work-journal`)

The journal starts today, so this first entry is a **backfill**: a coarse
summary written from the commit log, not from memory. Detail below this line is
trustworthy; detail above it is not, and nothing here should be cited as though
someone wrote it down at the time. The commit log remains the record for
anything before 2026-09-05.

**What this repo is.** A single-page SvelteKit / Svelte 5 app on `adapter-node`:
paste markdown, get a Reddoor-branded PDF. `POST /api/generate` hands the body
to `md-to-pdf`, which drives a system Chromium through `puppeteer-core`, using
the page config lifted from `reddoor-starter`'s `export:rfp-pdf` so a hosted
paste and a local export produce the same document. It runs as a Docker image
on Render's free tier, deliberately single-tenant: no auth and no markdown
sanitisation, because whoever pastes is the only consumer of the result.

**Three eras, and only one of them is development.** Thirty-three of the
thirty-nine commits landed on **one day, 2026-04-29**: spec, scaffold, then
helper by helper — size cap, rate limiter, filename derivation, the
30s-timeout renderer, the endpoint — then a run of deploy-shaped fixes that were
the real cost of shipping it. `ORIGIN` set to stop a CSRF 403 in production,
corepack bypassed in the Dockerfile around a pnpm signing-key bug, and
`/healthz` demoted from a Chromium smoke-launch to a cheap 200 because Render's
health check would not pass while it did the real thing. That trade still
stands: the health check proves the process is up, not that it can render.

Then three months of silence and **one commit, 2026-07-21**, worth more than its
size: `h2 { break-before: page }` forced a break before every `##`, so documents
using `##` for subsections fragmented into near-empty pages — a 63-page export
collapsed to 28 once breaks keyed off `#`. A regression test in
`tests/unit/pdf-config.test.ts` is the only thing keeping that from drifting
back. **August–September 2026 is fleet maintenance**, not work here: Renovate
and CI onboarding with 24 Dependabot alerts cleared (#1), CI on `staging` (#4),
lockfile and a pnpm security bump (#5, #6).

**State as of this entry.** On `main` at `48bd336`, tree clean, **five commits
behind `origin/main` (`aa55487`)** — all five that maintenance work, so this
checkout has a stale lockfile and no `.github/` in it at all. This branch was
cut from the local tip and adds two files. No open PRs; the two stale local
branches are already contained in `origin/main`.

## 2026-10-26 — SvelteKit 3 and adapter-node 6 (kit 3 migration PR)

Kit 2 → 3.1.0 and adapter-node 5 → 6.0.0, for GHSA-27mw-82g8-phjj. This supersedes Renovate's #22 (kit 3) and #16 (adapter-node 6). One PR into `main`, as the operator chose today for reddoor-starter-blux and canvas-starter. This repo's `CLAUDE.md` says nothing about `staging`, and the staging flow's machinery is Netlify's, which this Render service does not use. Render auto-deploys `main`, so the merge is the deploy.

The port is small, because this app uses almost none of kit's surface:

- `svelte.config.js` became `sveltekit.config.js`, passed to `sveltekit(kitConfig)`;
- `tsconfig` extends `$app/tsconfig`;
- the `$lib` alias is declared, because kit 3 no longer supplies it: without it svelte-check found 4 unresolved `$lib/server/*` imports in `api/generate`;
- the `json` helper is still exported in 3.1.0, so the endpoints are unchanged.

Belief corrected on contact: that the Docker image's Node would do. Kit 3.1.0's `engines` asks for Node >= 22.17. The Dockerfile pinned `node:22.13-slim` in both stages, and CI's `node-version: 22` resolves to a current 22.x, so CI would never have shown it. Both stages are now `node:22.22-slim`.

Measured. Lint, svelte-check (0/0), the build, and 26 unit tests pass, the renderer test included, with a real Chromium. Both builds were run with `node build` on Node 22.22 as the image runs them, head and `main` side by side. They return the same `/healthz`, and the same 2-page, 25,957-byte PDF for the same markdown. A bad body gets the same 400, and the page and 404 statuses match. The Playwright test passes with `PUPPETEER_EXECUTABLE_PATH` set. Without it, the dev server's renderer falls back to `/usr/bin/chromium`, which a cloud container lacks, so the test times out waiting for the download; that is the environment, not kit 3.

Round 1 of the review found that the migration had silently dropped the production CSRF fix from 2026-04-29. adapter-node 5 read `ORIGIN` from the environment at runtime, and `render.yaml` set it. adapter-node 6 no longer reads it; its origin is kit's `paths.origin`, fixed at build time, and otherwise the request's `Host` with `https`. So a form-encoded POST from `https://reddoor-md-pdf.onrender.com` to a server reached under another host answered 403 where it had been let through. It had no effect today, because the UI posts JSON, which kit's CSRF check skips, and behind Render `Host` is the public hostname. `paths.origin` now carries the same URL, and the dead `ORIGIN` entry is gone from `render.yaml`. The same three requests now behave as on `main`: the Render origin passes the CSRF check and gets the endpoint's own 400; a foreign origin with a matching `Host` gets 403; a JSON render is 200. The review also found a pre-existing 500 on any filename above U+00FF, equal on `main` (#26).

## 2026-12-22 — The renderer ignores front matter (#44)

`md-to-pdf` merges a document's front matter over its whole config. Through `/api/generate` that let a pasted document name a file for the server to read (`stylesheet`, `script`) or a path to write (`dest`, `pdf_options.path`). Measured on a local `node build` before the change: a `stylesheet` pointing at a canary file, with `as_html: true`, returned the canary's text in the response body, and a `dest` created a file where none was; a document with no front matter returned a PDF with no canary in it. The README's trust model said a malicious paste could reach only the user's own PDF. That was written about raw HTML and did not hold for front matter.

`renderer.ts` now hands gray-matter three engines (`yaml`, `json`, `javascript`) that parse to nothing. The block is still stripped from the page, as before, and none of it reaches the config. The cost: a `document_title` or a footer set in front matter has no effect in this app. The `md-to-pdf` CLI is untouched, and that is how the workspace's PDFs with front matter are rendered.

Tried and dropped: an allowlist that keeps `document_title` and the harmless `pdf_options`. It needs a YAML parser in this package, a new dependency, to save a feature the app has no record of anyone using. If someone does want a title or footer from the web form, that allowlist is the change.

Belief corrected on contact: that `launch_options` in front matter could pick the browser binary. It cannot through the API: `mdToPdf` launches the browser from the caller's config before the front matter is read.

Three tests, each red before the change. Mutations: without the `yaml` engine the two YAML tests fail; without the `json` engine the JSON test fails. After the change the same two local requests return a PDF with no canary and write nothing, and `---toml` is still the 502 it was.

Review round 1 (one reviewer, three lenses) found one real gap and no way through the fix. `mdToPdf` merges config shallowly, so passing `gray_matter_options` replaces md-to-pdf's own guard on the JS engine, and the `javascript` entry became the only thing between a paste and gray-matter's `eval`. No test covered it: with that one key deleted, all five renderer tests passed and `---js` front matter ran `require("fs").writeFileSync` in the server. `main` was never open to this, so a later edit dropping the key would have left the app worse than before, on a green suite. A fourth test now renders `---js` and `---javascript` front matter with a side effect and asserts it did not run.

Two smaller things the round measured, recorded here and not changed. Front matter in a language gray-matter has no engine for (`---toml`, `---JSON`) is a 502, as on `main`; it is refused, not ignored. And a document whose front matter is broken YAML was a 502 on `main` and is now a 200 with the block dropped, so a document that opens with a `---` rule and has a second one later loses the text between them without an error where it used to get one.

## 2026-12-22 — The unused `puppeteer-core` is gone, and six alerts with it (#45)

`package.json` listed `puppeteer-core` as a direct dependency, and nothing imports it: `renderer.ts` calls `md-to-pdf`, which brings its own full `puppeteer` (26.3.0 today). The direct entry held a second copy at 24.43.1, and every open Dependabot alert on this repo sat under that copy: `basic-ftp` (three, through `proxy-agent`), `extract-zip` (two, through `@puppeteer/browsers`) and `zod` 3 (one, through `chromium-bidi`). The oldest had been open since 2026-08-13. Dependabot's own update for `basic-ftp` failed three times between 12-15 and 12-21, and Renovate's lock file maintenance could not lift it, because the fix is outside the range the 24.x tree asks for.

Belief corrected: the 2026-09-05 entry in this file says `md-to-pdf` "drives a system Chromium through `puppeteer-core`", and `CLAUDE.md` implied the same ("`puppeteer-core` downloads nothing"). Rendering never did. Only the first `/healthz` imported it, to smoke-launch Chromium, for one commit on 2026-04-29 (`b4fc165`, removed in `ae12c72`); that is why the dependency existed.

Measured after `pnpm remove puppeteer-core`: `basic-ftp` and `extract-zip` appear 0 times in the lockfile and one `zod` remains (4.6.7); lint, the build and 30 tests pass with a real Chrome; a `node build` render of a one-line document returns the same 8,982-byte PDF as before. Renovate's open major for `puppeteer-core` (#18) has nothing left to update.

## 2026-12-22 — A render script, because the CLI recipe failed silently three ways (#46)

Sessions in the home base render PDFs with the `md-to-pdf` CLI and a config converted from `pdf-config.ts`. Of the 23 journal entries there that name this tool, 18 report a hung, silent or failed render, at 5 to 25 minutes each. All three modes reproduce, and each is a line of `md-to-pdf`'s `cli.js`. It awaits stdin before anything else (line 77): with stdin closed a render took 2 s, with stdin held open for 20 s it took 21 s. With text on stdin it renders stdin to stdout and never writes the file: exit 0, no PDF. And a `--config-file` it cannot use is a warning at most: the `.ts` config loads with none, its default export is never applied, and the PDF comes out A4 in the system font. A fourth failure, "Could not load style" after a session resumes, was the converted config holding a stale proxy port.

`scripts/render.mjs` calls the library's API. Nothing reads stdin, the config is imported and so cannot be skipped silently (a plain `.ts` import needs Node 22.18 or later, and fails loudly below it), and the proxy is read from `HTTPS_PROXY` on each run. The API already serves images from the document's own folder, so an image above that folder (`../shared/x.png`) comes out broken with exit 0. Front matter is honoured here, unlike in the app (#44): the documents are the author's own, and the home base's proposals set `document_title` and a footer that way.

Measured. The test spawns the script with text on an open stdin; it exits 0 before stdin closes and writes a PDF whose MediaBox is 612 × 792. Mutation: without `...config` the same test fails on the page size. A real document, the home base's `moving-from-blux.md` with its `images/` folder and front matter, rendered through a cloud proxy to the same title, 3 pages, letter size, five fonts (Pragmatica and Besley among them) and 2 images as the PDF committed beside it.

Not covered by a test: the image path, checked by that one real render, and the proxy flag. The fonts load in this container without the flag, so the render does not show it is needed; a dead proxy port does make the render fail with "Could not load style", so the flag is applied.

Review rounds 1 and 2: round 1, three lenses, was dirty on one major: the test did not show the PDF came from the file, so a script that rendered stdin's text to the right path passed. The first fix read the PDF's title for the file's name, and round 2 found that half closed: the title names the URL Chrome loaded, and `md-to-pdf` builds that from `path` even when it is handed other text to render. The file now sets `document_title` in its front matter and the test expects exactly that title, which only the file's own text can give. The test also kills the child and gives up after 30 s instead of 60. Round 3, on that fix alone, was minors only. Minors folded in: the printed path is now the one `md-to-pdf` reports (front matter `dest` used to make the line name a file that was not written), a `basedir` that repeated the API's default and a guard the library already makes are gone, and the wording about the config is corrected. Left as they are, all inherited from `md-to-pdf`: a non-ASCII file or image name crashes the render, a `%` in the name breaks relative images, and the PDF title is a localhost URL when no `document_title` is set.

Belief corrected: the hang was called random for two months. A home-base entry on 2026-11-17 had already found that `</dev/null` cured it, and seven later entries hit it again because the finding never reached the rule that sessions read.

## 2026-12-26 — pnpm 12.10.0, in `package.json` and the Dockerfile (reddoorla/reddoor-maintenance#754)

The nightly sweep compares every repo's `packageManager` with the version most of the fleet pins, and this repo was on 11.11.0 while 26 of 34 were on 12.10.0. It moves to 12.10.0 and not to the 12.31.0 that Renovate's #31 proposes, for two reasons. The sweep would report 12.31.0 as a mismatch too. And 12.10.0 is the first 12.x with the fix for the one advisory open on that line (GHSA-jg5c-8mvg-5wph, critical, below 12.10.0). Merging this leaves #31 with only a minor bump to offer, which the org preset switches off for pnpm.

The Dockerfile had drifted on its own: it installed 11.8.0 while `package.json` said 11.11.0, and nothing compares the two. pnpm switches itself to the `packageManager` version, so builds were right by a second download rather than by the pin. Both are 12.10.0 now, and the comment says which one the other follows.

pnpm 12 writes itself into `pnpm-lock.yaml` as a first YAML document. The project's own document is unchanged, so no dependency moved.

Measured: lint, the build and 31 tests pass with a real Chromium, and `pnpm install --prod --frozen-lockfile` passes in a folder holding only the three files the Dockerfile copies, with an npm-installed 12.10.0. The image itself was not built.
