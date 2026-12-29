# 07 Detailed Design

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-07 |
| Version | 1.3 |
| Date | 2026-12-19 |
| Chinese version | [../zh/07-detailed-design.md](../zh/07-detailed-design.md) (authoritative) |

> Written as-built: each module's responsibility, processing flow and key logic. The system structure is in [03 High-Level Design](03-high-level-design.md) and interface formats in [05 Interface Design](05-interface-design.md). Paths start at the repository root; ai-daily paths are prefixed `ai-daily:`.

## 1. Modules

| Subsystem | Module | Files | Responsibility |
|---|---|---|---|
| Backend | Configuration | `backend/app/config.py` | Read environment variables, check key strength, convert the database URL |
| | Authentication | `backend/app/auth.py`, `api/v1/auth.py` | Password hashing, issuing and checking JWTs, the author dependency, sign-in endpoints |
| | Content endpoints | `backend/app/api/v1/{articles,series,projects,tags,resume,search}.py` | CRUD for each resource |
| | Slugs | `backend/app/slugs.py` | Slug rule and generation |
| | Start-up | `backend/app/main.py`, `migrations.py`, `seed_data.py` | Tables, migrations, author account, demo data |
| | Cache | `backend/app/cache.py` | Optional Redis reads, writes and invalidation |
| Front end | Build mode | `apps/next.config.ts`, `apps/lib/build-mode.ts` | Server build versus static build |
| | Data access | `apps/lib/content.ts`, `public-api.ts`, `admin-api.ts`, `server-api.ts`, `api-base.ts` | Public reads, admin reads and writes, server-side session check |
| | Markdown | `apps/lib/markdown.ts`, `markdown-html.ts`, `markdown-format.ts`, `components/blog/markdown-content.tsx` | Heading levels, HTML whitelist, editor toolbar |
| | Search | `apps/app/search-index.json/route.ts`, `apps/lib/search-api.ts`, `components/site/command-palette.tsx`, `search-view.tsx` | Index generation, in-browser search |
| | Upload | `apps/app/api/uploads/route.admin.ts`, `apps/lib/r2.ts` | Presigned uploads |
| | Reading | `components/blog/article-detail.tsx`, `article-rail.tsx`, `reading-panel.tsx`, `reading-progress.tsx`, `reader-sheet.tsx`, `apps/lib/cover-art.ts` | Article layout, contents, progress, dot-matrix panel, generated covers |
| Shared Reading | Content | `apps/lib/share.ts` | Read and validate shared-article files, retention, favourites |
| | Lock | `apps/functions/_middleware.ts` | Path normalisation, cookies, sign-in, favourites endpoints |
| | Pages | `apps/app/share/**/*.static.tsx`, `apps/components/share/*` | List, reader, favourite buttons, sign-in form |
| Deployment | Static build | `apps/scripts/build-static.mjs` | Wake the backend, build, tidy the output |
| | Favourites | `apps/scripts/fetch-share-favorites.mjs` | Read favourites from D1 |
| | Alerts | `.github/scripts/feishu-alert.mjs` | Deploy failure card |
| | Export and migration | `scripts/export-production.ps1`, `apps/scripts/migrate-images-to-r2.mjs` | Backup, image migration |
| AI Daily | Entry | `ai-daily:ai_daily/__main__.py` | CLI: read configuration and secrets, run the flow, write files |
| | Flow | `ai-daily:ai_daily/pipeline.py` | Pure flow: collect → de-duplicate → pre-filter → score → summarise |
| | Steps | `window.py`, `sources/*`, `dedup.py`, `prefilter.py`, `scoring.py`, `summarize.py`, `render.py`, `feishu.py`, `llm.py` | See §6 |
| Shared-article pipeline | Steps | `ai-daily:ai_daily/site/{pool,batch,fulltext,review,translate,writer,notify,command,config}.py` | See §7 |

## 2. Backend

### 2.1 Start-up

```mermaid
flowchart TB
    A[Read environment] --> B{SECRET_KEY at least 32 chars<br/>and not a sample value?}
    B -- no --> X[ConfigError, refuse to start]
    B -- yes --> C[Convert DATABASE_URL<br/>postgres:// → postgresql+asyncpg://<br/>sslmode → ssl, drop channel_binding]
    C --> D[create_all for missing tables]
    D --> E[Run COLUMN_UPGRADES]
    E --> F[Give slug-less articles a slug]
    F --> G{A user with role=admin exists?}
    G -- yes --> I
    G -- no --> H{AUTHOR_EMAIL set and<br/>AUTHOR_PASSWORD ≥ 12 chars?}
    H -- yes --> H1[Create the author] --> I
    H -- no --> X2[Error, start-up fails]
    I{SEED_DEMO_DATA and empty database?} -- yes --> J[Write demo data] --> K[Serve]
    I -- no --> K
```

### 2.2 Authentication

| Item | Implementation |
|---|---|
| Password hash | passlib `pbkdf2_sha256` |
| Token | JWT, HS256, `sub` = user id, `exp` = now + `ACCESS_TOKEN_EXPIRE_MINUTES` (10080 by default) |
| Cookie | `access_token`, HttpOnly, SameSite=Lax, Secure according to `COOKIE_SECURE`, Path=/ |
| `get_current_user` | Read the cookie → decode → find an `is_active` user; 401 if any step fails |
| `get_current_admin` | Additionally requires `role == "admin"`, else 403. Every write endpoint depends on it |
| `get_optional_user` | A non-raising variant returning None on failure |

### 2.3 Article endpoints

**Create**

```mermaid
flowchart TB
    A[Request body] --> B[Pydantic validation<br/>slug trimmed and checked<br/>published_at must be YYYY-MM-DD]
    B -- fails --> E422[422]
    B --> C{slug empty?}
    C -- yes --> C1[Generate post-YYYYMMDD-xxxx<br/>retry on collision, up to 5 times]
    C -- no --> C2{slug taken?}
    C2 -- yes --> E409[409]
    C2 -- no --> D
    C1 --> D{series given?}
    D -- yes --> D1{series exists and language matches?}
    D1 -- no --> E422b[422]
    D1 -- yes --> D2[empty series_order → last + 1]
    D -- no --> F
    D2 --> F[published without a date → today]
    F --> G[Write articles; write article_tags from tag_slugs]
    G --> H[Delete cache keys articles:public:* and search:*]
    H --> I[Return the article]
```

**Update**: an empty slug keeps the current one; an omitted `series_id` keeps the series and `null` removes it; otherwise as create.

**Related articles**: published articles in the same language sharing at least one tag with the current one, ordered by number of shared tags, then publication date, then id, all descending; the first `limit`.

**Series context** (`series_context`): counting only published articles in the series, ordered by `series_order` (unnumbered last), then publication date and id, it works out the current article's position, the total and the previous and next articles.

### 2.4 Search

`ILIKE '%keyword%'` on title, summary and body (plus description and tech stack for projects); articles and projects paginated separately, newest id first; with `scope=all` both are merged into `items`.

### 2.5 Cache

`cache.py` only works when `REDIS_URL` is set. Each use pings first; on failure it logs a warning and returns None, which callers treat as no cache and query the database. Read and write failures are only logged. Invalidation finds matching keys with `SCAN` and deletes them.

## 3. Front end

### 3.1 The two builds

`next.config.ts` returns one of two configurations depending on `STATIC_EXPORT` (03 §2.3). In addition:

- On Vercel the server build fails outright without `SERVER_API_BASE`, rather than shipping a site that cannot reach the backend.
- The static build uses `output: "export"` and `trailingSlash: true`, so every page becomes `<path>/index.html` that any CDN serves without rewrite rules.
- Type checking is off during the static build: the types generated by `next dev` and the server build list admin routes that the static build leaves out, so the check would report false errors. The server build checks the same code.
- The server build redirects `/welcome` permanently to `/`.

### 3.2 Reading public data

| Function | Notes |
|---|---|
| `fetchPublicJson(path)` | Calls a public backend endpoint. In the server build its data is cached for 60 seconds, so while the backend sleeps readers get the last copy |
| `renderAtRequestTime()` | Server build only: renders the page at request time so that server builds never depend on the backend being awake |
| `getLatestArticles(limit)` | Fetches each language and merges them by date, for the home page |
| `getAllArticles(language)` | Every published article in one language. The list API has no keyword filter and tag counts need every article; a single-author blog is small, so everything is fetched once and filtered on the server or in the browser |
| `staticSlugs` and `NO_PAGES_SLUG` | A static export needs at least one page per dynamic route. While a kind of content has none, the stand-in slug `__no-pages__` produces one page, which `build-static.mjs` deletes afterwards |

### 3.3 Markdown rendering

```mermaid
flowchart LR
    MD[Markdown] --> P[remark-parse + remark-gfm]
    P --> H[remarkArticleHeadings<br/>heading-level rules]
    H --> R{source}
    R -- author's article --> RAW[rehype-raw] --> SAN[rehype-sanitize<br/>GitHub schema + whitelist] --> TC[rehypeTextColor<br/>colours to class names]
    R -- shared article --> NORAW[raw HTML not parsed]
    TC --> SL[rehype-slug] --> HL[rehype-highlight] --> OUT[page]
    NORAW --> SL
```

**Heading levels** (`remarkArticleHeadings`; the contents builder `extractHeadings` applies the same rules):

1. The page title is the only h1; body headings start at h2.
2. A first `#` heading in the body that just repeats the page title is dropped.
3. If the body still uses `#`, every heading moves down one level (`#` → h2, `##` → h3 …), keeping `#` and `##` distinct.
4. A body that starts at `##` is left alone.

**HTML whitelist** (`markdown-html.ts`): GitHub's sanitisation schema plus `<font color>`, `<span style="color">`, `<u>`, `<mark>`, `<sup>` and `<sub>`. A colour becomes a class name and a CSS variable that the stylesheet mixes with the text colour using `color-mix`, so it stays readable in both themes. All other HTML is removed.

**Code blocks**: highlighted by rehype-highlight, with a copy button from `copy-button.tsx`.

### 3.4 Search

- At build time `app/search-index.json/route.ts` writes `/search-index.json`: title, summary, body and so on for every published article (both languages) and project, with whitelisted HTML tags stripped from bodies.
- The browser downloads it on the first search (retrying next time if that fails) and matches case-insensitive substrings on the same fields the backend searches.
- The command palette shows up to 5 results; the search page shows all.
- Shared articles have their own index, `/share/search-index.json`, behind the lock.

### 3.5 Admin reads and writes

- `admin-api.ts` always calls `/api/v1` (same origin) with `credentials: "include"` to send the cookie.
- After each save, publish or delete it calls `/api/revalidate` to invalidate the admin site's cache, ignoring failures.
- `isAuthorSession(cookie)` in `server-api.ts` passes the cookie to the backend's `/auth/me`; the upload and cache endpoints use it to check the author.

### 3.6 Editor toolbar

`markdown-format.ts` writes each button as a pure text transform: given text and selection, it returns new text and selection, and the editor only applies the result. Line-start markers (heading, quote, list) are removed before the new one is added, so they never stack. Pure functions make later unit tests easy.

### 3.7 Generated covers and the dot-matrix panel

- `cover-art.ts`: picks one of six figures from the article's tags (or the project's slug), seeds a pseudo-random generator from the title so the same article always draws the same picture, and repaints when the theme changes.
- `reading-panel.tsx`: the dot-matrix panel on the left of the article page, ported from `docs/design/article-detail.html`. Its top half shows reading progress; in the bottom half a pixel robot collects an item each time reading passes a threshold.

## 4. Shared Reading

### 4.1 Reading content: `lib/share.ts`

```mermaid
flowchart TB
    A[getShareLibrary] --> B{valid shared articles in content/share/?}
    B -- yes --> C[Read share-favorites.json<br/>and share-removed.json]
    C --> D[Drop deleted ones; keep the rest if the batch<br/>is within six months or it is a favourite]
    D --> E[Sort by batch desc, score desc, id]
    B -- no --> S[Read content/share-samples/<br/>isSample = true, samples never expire]
    S --> E
```

Per-file rules:

- Only `<id>.md` files named by 6–40 hex digits are read, with `<id>.en.md` read alongside; a README and the like are ignored.
- `hidden: true` is skipped outright, and an article the author deleted on the page gets no page either (both override a favourite).
- Every front-matter field is checked for type and allowed values (`source_type`, `kind`); a bad file throws and fails the build, naming only the file path, never the title.
- The result is computed once per build (cached in a module variable).

Other functions: `groupByBatch` groups by batch; `batchNeighbours` finds the previous and next article in the batch; `plainText` strips Markdown for the private search index.

### 4.2 The lock middleware: `functions/_middleware.ts`

**Path normalisation** (`resolvedPath`):

1. Decode ASCII `%XX` escapes only, one byte at a time, up to 5 rounds (which handles double encoding like `%2573`). Decoding only ASCII means a malformed escape elsewhere cannot make the whole decode fail and so hide an encoded "share".
2. Turn backslashes into `/` and collapse repeated `/`.
3. Resolve `.` and `..`.
4. Lower-case.
5. If the result is `/share` or starts with `/share/`, it is checked (`isLocked`).

**Request handling** (`onRequest`):

```mermaid
flowchart TB
    A[Request] --> C[Normalise path]
    C --> D{Under /share?}
    D -- no --> N[next: pass through]
    D -- yes --> B{Raw path exactly<br/>/share/__login?}
    B -- yes --> L[Sign-in]
    B -- no --> E{SHARE_PASSWORD and<br/>SHARE_COOKIE_SECRET configured?}
    E -- no --> LK[Treat as not signed in]
    E -- yes --> F{Cookie signature valid and unexpired?}
    F -- no --> LK
    F -- yes --> G{Path}
    G -- /share/__favorites...<br/>/share/__removed/... --> FV[Favourites and deleting]
    G -- /share/__owner-exit --> OX[Author exit]
    G -- /share/img/... --> IM[Read the image from private R2]
    G -- other --> OK[Pass through + no-store + noindex]
    LK --> H{Browser asking for a page?<br/>GET/HEAD, Accept has text/html, no RSC header}
    H -- yes --> R302[302 /share-login/?next=normalised path]
    H -- no --> R401[401 password required]
```

Only `/share/__login` written exactly signs in. Cloudflare's rate-limiting rule matches that literal path, so spellings like `/SHARE/__login` or `/%73hare/__login` cannot be used to sign in; they are locked like any other path, and the rate limit cannot be dodged.

**Sign-in**: not POST → 405; not configured → 503; body over 2 KB → 413; malformed JSON → 400; no password → 401. The input and the author and shared passwords are each hashed with SHA-256 and compared with `crypto.subtle.verify` (constant time); with `role: "owner"` only the author password is compared; an author password equal to the shared password counts as unset. Success returns 204 with a cookie for that identity.

**Cookie check** (`roleOf`): split off the `owner.` prefix, the expiry and the signature; expired means invalid; recompute the signature with the matching password and compare. Changing a password invalidates every cookie signed with it.

**Favourites and deleting** (`marks`): make sure the tables needed exist; GET returns `{canEdit, canUnlock, ids, removed}`; PUT and DELETE on favourites and PUT on deleted articles need the author identity and a hex id. The middleware does not block a deleted article's page: until the next deployment the file is still there (behind the password as before) and the browser hides it.

### 4.3 Page side

| Component | Responsibility |
|---|---|
| `share-login-form.tsx` | `fetch` the sign-in endpoint; on 204 `location.replace(next)`, where `next` must start with `/share/` and contain no `..`; messages by status code |
| `share-list.tsx` | Batch groups, source and tag filters, favourites filter, private search |
| `share-reader.tsx` | The article page: language switch (show/hide only, choice kept in localStorage), per-post switch for X, paper links, degraded-content notices |
| `favorites.tsx` | Reads favourite state after the page opens; a click changes it at once and rolls back with a notice on failure; without permission it opens the unlock dialog and repeats the action once unlocked; shows nothing favourite-related if the state cannot be read. Deleting lives here too: after the confirmation an article disappears only once that is saved (unlike a favourite, which changes first and rolls back); an expired author cookie opens the unlock dialog and the deletion then goes on; opening a deleted article before the next deployment returns to the list |
| `external-image.tsx` | Article images (the original address, or a copy under `/share/img/`): lazy, `referrerpolicy="no-referrer"`, placeholder on failure |

The "Shared Reading" navigation item is a plain `<a href="/share/">`, not Next.js `<Link>`: client-side routing would fetch the page data in the background and get only a 401 when signed out, whereas a full navigation lets the middleware send the reader to the password page.

## 5. Deployment scripts

### 5.1 `apps/scripts/build-static.mjs`

1. **Wake the backend**: request the backend's `/health` (each try waits up to 30 seconds), retrying 5 seconds apart for up to 3 minutes in total; on timeout the build fails and suggests checking `SERVER_API_BASE`.
2. **Build**: `STATIC_EXPORT=1 next build`, output in `apps/out/`. While pages are generated, `apps/lib/fetch-retry.ts` makes the requests to the back end: network errors and 5xx are retried after 2, 5 and 10 seconds, 4xx fails at once. The per-page timeout is 180 seconds to leave room for the retries. Fonts are read from `apps/app/fonts/` in the repository, not from Google.
3. **Flatten segment files**: segment data files that Next.js exports under `__next.*` folders are renamed to single dot-joined file names, and the folders removed.
4. **Remove stand-in pages**: every `__no-pages__` folder is deleted (see §3.2).
5. **Copy old images**: Vercel Blob images referenced by pages were rewritten to `/media/<store>/<path>` during the build; this step downloads them into `out/media/`. Since the move to R2 there are no such references, and this step and `toStaticMediaUrls` are due for removal after 2026-12-24 (FR-OPS-09).

### 5.2 `deploy-static.yml` steps

| Step | Notes | On failure |
|---|---|---|
| checkout | This repository | Alert |
| Test the alert (optional) | Fails on purpose when `test_alert` is ticked | Alert |
| Fetch shared articles | With `SHARE_CONTENT_TOKEN`, sparse-checks-out ai-daily's `site/share/` without keeping credentials | Alert |
| Place shared articles | Copies them to `apps/content/share/`, prints only the file count, removes the temporary folder | Alert |
| Read favourites | With `SHARE_FAVORITES_DB_ID`, runs `fetch-share-favorites.mjs`; otherwise warns | Deploy stops, alert |
| Install | `npm ci` | Alert |
| Build | `npm run build:static` | Alert |
| Create Pages project | On the first run, production branch `main` | Alert |
| Deploy | `wrangler pages deploy out --branch main`, run from `apps/` so `functions/` goes too | Alert |
| Alert | On `failure() || cancelled()` runs `feishu-alert.mjs`; the card names the trigger, commit, failed step and run link | — |

### 5.3 `scripts/export-production.ps1`

Reads the direct connection `DATABASE_URL_UNPOOLED` from `.env.local`, dumps the whole database with `pg_dump`, finds and downloads every R2 and Vercel Blob image the database references, writes `manifest.json` (time, row counts, image results) and zips it all as `duole-blog-<time>.zip`, by default in a backup folder next to the repository. It refuses to write inside the repository. Exit code 0 on success, 2 when some images failed.

## 6. AI Daily (ai-daily)

### 6.1 Data structures (`models.py`)

| Structure | Fields |
|---|---|
| `Candidate` | `source_id`, `title`, `url`, `published_at` (optional), `summary_or_abstract`, `group_hint`, `extra` (HN points, arXiv ID, author, …) |
| `SourceResult` | `source_id`, `name`, `ok`, `candidates`, `error`. A failed source has `ok=False` and never raises |
| `Score` | `relevance`, `depth`, `novelty`, `group`, `reason`, `total` |
| `ScoredItem` | Candidate + score + Chinese summary |
| `Rejection` | A dropped candidate, the stage (merged / prefilter / truncated / unscored / scored) and a reason |
| `Report` | Everything a run produced: status (daily / empty / alert / preview), source results, picks, rejections, counts |

### 6.2 Main flow

```mermaid
flowchart TB
    A[Posting date D] --> B[window: D-2 22:00 to D-1 22:00]
    B --> C[sources: fetch each, failures recorded]
    C --> C1{All sources failed?}
    C1 -- yes --> AL[Alert card]
    C1 -- no --> D[Filter by window<br/>missing or odd time → first seen]
    D --> E[dedup: drop posted items, merge same events]
    E --> F[prefilter: rules, cap at 150]
    F --> G[scoring: in batches of 20]
    G --> G1{Model entirely unavailable?}
    G1 -- yes --> AL
    G1 -- no --> H[Select: ≥ 6.5, at most 10, group caps]
    H --> I{No picks?}
    I -- yes --> EM[Nothing-new card]
    I -- no --> J[summarize: first 3000 chars, ≤ 60-char summary]
    J --> K[render: Feishu card + Markdown archive]
    K --> L[Send card, write archive and seen.json]
    EM --> L
    L --> M[Write candidate pool; errors only logged]
```

`pipeline.run` is a pure flow: configuration, current state and dependencies (fetchers, model, clock) come in as arguments and a result comes out; it reads no environment variables and never touches Git. The entry point `__main__.py` reads configuration and secrets, calls the flow, sends the webhook and writes files; the workflow commits.

### 6.3 Key logic

| Step | Logic |
|---|---|
| Time window | Time zone Asia/Shanghai; the window depends only on D, not on when the run starts; a publication time later than now, or more than a day after first seen, counts as wrong |
| URL normalisation | Lower-case host; drop `utm_*` and other tracking parameters, the fragment and a trailing `/`; arXiv abs/pdf/version forms become one ID |
| Title fingerprint | Lower case, no punctuation, single spaces; similarity ≥ 0.9 within a window means one event, keeping the higher-priority source (official posts and papers first) |
| Re-runs | Records first posted on D itself do not count as posted, so the same day can be re-run |
| Pre-filter | arXiv: on HF Daily Papers or matching the keyword list; HN: ≥ 100 points with an AI title or domain; other sources kept. Over 150, truncated by source priority then time, with the count in the archive |
| Scoring | The model sees only title and summary, scores the three dimensions against the focus areas and gives a group and reason; the total uses the weights; a JSON parse failure retries the batch once, then marks it "unscored" |
| Selection | Total ≥ 6.5, top 10 by score, each group within its cap (papers, engineering practice, industry news) |
| Summary | First ~3000 characters of the article (or the original summary), a Chinese summary of at most 60 characters; if too long the model is asked once for a shorter one, then it is cut |
| Signing | See 05 §10 |

### 6.4 Command line

| Command | Notes |
|---|---|
| `python -m ai_daily run [--date D] [--dry-run] [--out DIR]` | The digest; `--dry-run` sends nothing, writes no state and puts results in the output folder |
| `python -m ai_daily alert --message ... [--title ...]` | A red alert (used by workflow failure steps) |
| `python -m ai_daily site [--force] [--retranslate ID...] [--dry-run] [--pool FILE] [--date D]` | A shared-article batch |
| `python -m ai_daily share-notify [--summary FILE]` | Trigger a blog deploy; with `--summary` also send the batch card |

## 7. Shared-article pipeline (ai-daily)

### 7.1 Batch flow (`run_batch` in `site/batch.py`)

```mermaid
flowchart TB
    A[Today] --> B{Three days since last_batch?<br/>First batch: oldest pool entry three days old}
    B -- no and not forced --> SK[Skip]
    B -- yes --> C[shortlist: top 30 by digest total<br/>at most 6 papers]
    C --> D[fulltext: fetched in parallel<br/>1.5 s apart per site, empty pages retried after 8 s]
    D --> D1[Unfetchable ones leave the pool, not reviewed]
    D1 --> E[review: model reads the first 6000 chars]
    E --> F[pick: vetoes → bars 7.5 / papers 8.0<br/>→ group caps → at most 10]
    F --> G{No picks?}
    G -- yes --> GR[Counts as a batch, grey card]
    G -- no --> H[build_article for each]
    H --> H1[Language: more than half Chinese → no translation]
    H1 --> H2[Title translation + summary + tags<br/>in one call]
    H2 --> H3[Translate the English body<br/>budget used up → summary_only]
    H3 --> I[writer: check format, write md and en.md<br/>never overwrite reviewed: true]
    I --> J[Write the batch log archive/site/...]
    J --> K[Update pool and site_state]
    K --> L[Return summary: published / empty / retranslated]
```

The workflow commits `site/`, `archive/` and `state/` according to the returned status, then runs `share-notify --summary` to trigger the blog deploy and send the card.

### 7.2 Review (`site/review.py`)

- The prompt describes the reader (an engineer building LLM applications), the five dimensions and their weights (frontier value 0.25, readability 0.25, depth 0.20, insight 0.15, relevance 0.15) and the veto conditions.
- The model returns JSON: `scores` (1–10 per dimension), `veto` (the reason, empty if none) and `reason`. The total is computed in code from the weights, not taken from the model. An article with no valid answer after two attempts is not picked.
- `pick` order: drop vetoed → drop those under the bar → by total, highest first, skipping full groups (papers 2, Chinese communities 5, X 3) → stop at 10.
- Articles left out only because a group or the batch was full stay in the pool for next time; the rest leave it.

### 7.3 Translation (`site/translate.py`)

1. **Protect** (`protect`): code blocks, inline code, formulas, link URLs and image URLs become placeholders, with the originals kept.
2. **Chunk** (`chunks`): split at paragraphs and headings into chunks of about 3000 tokens, each carrying the previous chunk's last paragraph as context.
3. **Translate chunk by chunk**: paragraphs at the start or end of a chunk that are nothing but placeholders (an image, a code block, a rule) are not sent to the model and stay as they are.
4. **Check**: the placeholders in the translation must match the original one for one. On mismatch retry once; then split in half and translate each part, down to a single paragraph; if a single paragraph still fails, the whole article is marked `translation_failed: true`.
5. **Restore** (`restore`): placeholders go back to the originals.
6. A glossary goes into the prompt; proper names stay in English.

### 7.4 Budget

`_Budget` adds up the token counts the provider reports (input + output), including review and tagging calls, in `site_state.json`, reset each calendar month in Beijing time. Above `monthly_token_budget` (currently 2 million) the remaining articles are not translated in full but get a Chinese summary of at most 150 characters (`kind: summary_only`), and the card says so.

### 7.5 Writing files (`site/writer.py`)

- `check_article` checks each article against the blog's `lib/share.ts` rules and refuses to write a bad one.
- Output is `site/share/YYYY/MM/<id>.md` (front matter + Chinese body) and, with English, `<id>.en.md`.
- An existing target file with `reviewed: true` is skipped.
- Tests read each of the blog repository's 13 samples and write it back out, confirming that what the blog reads does not change.

### 7.6 Re-translation only (`retranslate`)

No new batch: the English comes from the existing `.en.md`, or for `summary_only` articles from a fresh full-text fetch; files stay in their original batch folder; `reviewed: true` articles are skipped.

## 8. Error handling summary

| Where | Error | Handling |
|---|---|---|
| Backend start-up | Weak key, no database URL | Refuses to start |
| Backend endpoints | Validation / duplicate / not signed in | 422 / 409 / 401, 403 |
| Redis | Unavailable | Warning logged, database queried |
| Upload | Wrong type or size, R2 not configured | 400 / 500 with a Chinese message |
| Cache invalidation after an admin save | Fails | Ignored; the save stands |
| Shared Reading middleware | No password configured | Everything locked; sign-in answers 503 |
| Shared-article file | Bad front matter | Build fails, naming only the path |
| Reading favourites (build) | Configured but unreadable | Deploy stops |
| Static build | Backend not awake within 3 minutes | Build fails with an alert; the live site keeps the last version |
| Digest | One source fails | Digest goes out, the card names it |
| Digest | All sources fail, model unavailable, crash | Red alert |
| Writing the candidate pool | Any error | Logged only; the digest is unaffected |
| Batch | One full-text fetch fails | Not reviewed |
| Batch | One translation fails | Published in English only, marked |
| Batch | Budget used up | Chinese summaries instead |
| Batch | Nothing passes | Grey card, counted as a batch |
| Deploy trigger | Dispatch fails | Red alert; re-run `share-notify` once fixed |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
| 1.1 | 2026-12-28 | §5.1 now covers build-time request retries and local fonts |
| 1.2 | 2026-12-29 | §4 covers deleting shared articles |
| 1.3 | 2026-12-29 | §4.2 covers reading article images |
