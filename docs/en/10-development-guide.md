# 10 Development and Environment Setup Guide

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-10 |
| Version | 1.2 |
| Date | 2026-12-19 |
| Chinese original | [../zh/10-development-guide.md](../zh/10-development-guide.md) |

> For whoever takes over development: how to run the system on your own machine, what each setting means, the coding conventions, and the checks to pass before committing. It corresponds to the "computer programming manual" in GB/T 8567; the concrete configuration-management and quality-assurance practice (01 chapter 8) is also written here. Going live is in [11 Deployment Guide](11-deployment-guide.md); day-to-day operation is in [12 Operations Manual](12-operations-manual.md).
>
> The old `docs/DEVELOPMENT.md` and the root `CONFIGURATION.md` have been merged into this document.

## 1. Repositories and layout

The system is made of two repositories:

| Repository | Visibility | Default branch | Content |
|---|---|---|---|
| `duole-ai-blog` | Public | `main` | Front end (`apps/`), back end (`backend/`), deployment workflow, this document set |
| `ai-daily` | Private | `master` | AI Daily and the shared-article pipeline (`ai_daily/`), settings (`config/`), the shared-article files it produces (`site/share/`) |

Main folders of duole-ai-blog:

```text
duole-ai-blog/
  apps/                    Next.js front end: public site, admin, 好文共享 (shared articles)
    app/                   Routes. page.admin.tsx = admin build only, page.static.tsx = static build only
    components/            UI parts. components/ui holds the generic ones
    lib/                   Data access, Markdown, search, R2, shared-article reading
    functions/_middleware.ts   The shared-article password lock (Cloudflare Pages Functions)
    scripts/               Static build, favourites, image migration
    content/share-samples/ Fictional shared articles, used when the real ones are absent
  backend/                 FastAPI back end
    app/                   Entry point, settings, auth, endpoints, models, migrations
    tests/                 pytest
    scripts/export_openapi.py  Writes openapi.json
  scripts/export-production.ps1   Exports the production data
  .github/workflows/deploy-static.yml   Static-site deployment
  .github/scripts/feishu-alert.mjs      Deployment failure alert
  docs/                    Documents (this set is in docs/zh and docs/en)
  render.yaml              Render service description
  neon.ts                  Neon project settings (read by the neon CLI)
  setup.ps1 / start-dev.ps1 / stop-dev.ps1   Local setup, start, stop
```

The layout of ai-daily is in the module table in 07 §1.

## 2. Development environment

| Software | Version | Used for | Notes |
|---|---|---|---|
| Windows + PowerShell | Windows 11, PowerShell 5.1 | Local development | The scripts are `.ps1`. macOS / Linux work too, with the commands translated |
| Node.js | 20 or later; CI uses 24, the dev machine 24.18 | Front end, builds, wrangler | `setup.ps1` requires 20+ |
| Python | 3.12 | Back end, ai-daily | Render pins 3.12.16 (`render.yaml`); ai-daily's Actions use 3.12. See §11 |
| PostgreSQL | 18 on the dev machine | Local database, test database | Tests create a `*_test` database themselves |
| PostgreSQL client (`pg_dump`, `psql`) | Not older than the production server | Export and restore | Operations only (12 §4) |
| Git | — | Version control | |
| neon CLI | — | Fetches the production connection strings | The `@neon/*` packages in the root `package.json` are its settings |
| uv | — | ai-daily's virtual environment | Downloads Python 3.12 if it is missing |
| wrangler | Dev dependency of `apps` (4.x) | Runs the static build with the lock locally; deploys Pages | Use `npx wrangler`; no global install |

## 3. First-time setup

### 3.1 Initialise

At the repository root:

```powershell
.\setup.ps1
```

It does four things: checks Node and npm; runs `npm install` in `apps/`; creates `backend/.venv` and installs `requirements.txt`; copies the three `.env.example` files to `.env` (existing files are kept).

`setup.ps1` does not install the test dependencies. To run the back-end tests, also run:

```powershell
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
```

### 3.2 Prepare a local database

1. Create an empty database in your local PostgreSQL, for example `duole_blog`.
2. Fill in `DATABASE_URL`, `SECRET_KEY`, `AUTHOR_EMAIL` and `AUTHOR_PASSWORD` in `backend/.env` (§4.1). For local development keep the template's `COOKIE_SECURE=false` and `SEED_DEMO_DATA=true`.
3. On first start the back end creates the tables and the author account and writes demo content.

**Do not point the local `DATABASE_URL` at the production database.** The local `SEED_DEMO_DATA=true` would write demo articles into it, and the author account would be created with the local password, after which Render's `AUTHOR_PASSWORD` no longer applies. To debug with production data, create a branch with the neon CLI first (`neon checkout dev --create`); new branches expire after 7 days (`neon.ts`).

### 3.3 Image uploads (optional)

Uploading images in the admin uses Cloudflare R2. Skip this unless you are testing uploads. To test them, put the five `R2_*` variables in `apps/.env.local` (not in git, §4.2); R2's CORS already allows `http://localhost:3000` (11 §9).

## 4. Settings

Settings live only in environment variables and configuration files, never in code (NFR-MNT-01). The repository holds only `.env.example` templates; the real `.env` and `.env.local` files are excluded by `.gitignore`. This section lists names and meanings only, **never values**.

### 4.1 Back end: `backend/.env`

Template: `backend/.env.example`.

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `DATABASE_URL` | Yes | None | PostgreSQL connection string. Hosted URLs such as Neon's can be pasted as they are; the back end converts them to the asyncpg form |
| `SECRET_KEY` | Yes | None | JWT signing key, at least 32 characters. The back end refuses to start if it is missing, too short or the sample value (NFR-SEC-02) |
| `AUTHOR_EMAIL` | On first start | None | The author account's email |
| `AUTHOR_PASSWORD` | On first start | None | The author account's initial password, at least 12 characters |
| `COOKIE_SECURE` | No | `true` | Set to `false` for local http development |
| `SEED_DEMO_DATA` | No | `false` | Writes demo content into an empty database. Local only |
| `CORS_ORIGINS` | No | The two `localhost:3000` addresses | Comma-separated origins. The admin uses same-origin forwarding (§4.2), so production does not rely on it |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `10080` | Sign-in lifetime in minutes; 7 days by default |
| `BACKEND_HOST` / `BACKEND_PORT` | No | `127.0.0.1` / `8000` | Read only by `start-dev.ps1` |
| `REDIS_URL` | No | Empty | Empty means no cache; the database is queried directly. Not set in production |
| `REDIS_DEFAULT_TTL` | No | `300` | Cache lifetime in seconds |

The author account is created once, only when the database has no author. Changing `AUTHOR_EMAIL` or `AUTHOR_PASSWORD` afterwards has no effect; change the password on the admin's 修改密码 (change password) page (A10). Restarting does not reset it.

The tests also read `TEST_DATABASE_URL` (§9.1).

### 4.2 Front end: `apps/.env` and `apps/.env.local`

Template: `apps/.env.example`. Next.js reads both files, and `.env.local` wins. The convention: `SERVER_API_BASE` goes in `.env`, the real `R2_*` values in `.env.local`.

| Variable | Required | Meaning |
|---|---|---|
| `SERVER_API_BASE` | Yes | The back-end API address, ending in `/api/v1`. Used by server rendering and by the `/api/v1` forwarding. On Vercel the build fails without it |
| `R2_ACCOUNT_ID` | For uploads | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | For uploads | The two halves of the R2 API token; used on the server only |
| `R2_BUCKET` | For uploads | The image bucket (`duole-media` in production) |
| `R2_PUBLIC_BASE` | For uploads | Public address prefix of the images (`https://img.duole.vip` in production) |

The browser only calls the site's own `/api/v1`, which `next.config.ts` forwards to `SERVER_API_BASE`. The sign-in cookie therefore belongs to the site itself and no cross-origin requests are needed (NFR-SEC-03). The forwarding rule is generated at build time, so after changing `SERVER_API_BASE` rebuild or redeploy.

The build mode is set by `STATIC_EXPORT`: unset gives the server build (admin), `STATIC_EXPORT=1` the static build (public site). `npm run build:static` sets it for you.

### 4.3 Password lock: Cloudflare Pages variables

These exist only in the Cloudflare Pages project settings (production) or in the local `wrangler pages dev` arguments (§6), never in a file:

| Name | Type | Meaning |
|---|---|---|
| `SHARE_PASSWORD` | Secret | The shared password, given to readers |
| `SHARE_OWNER_PASSWORD` | Secret | The author's password, which can favourite. Must differ from `SHARE_PASSWORD` |
| `SHARE_COOKIE_SECRET` | Secret | Part of the cookie signing key |
| `SHARE_DB` | D1 binding | The favourites database |
| `SHARE_IMAGES` | R2 binding | The private bucket with copies of article images. Unbound, those images return 503 and nothing else changes |

Without `SHARE_PASSWORD` or `SHARE_COOKIE_SECRET`, `/share/` stays locked and sign-in returns 503 (NFR-SEC-05).

### 4.4 ai-daily: `.env`

Template: ai-daily's `.env.example`. Local only; Actions use repository secrets with the same names (12 §5).

| Variable | Meaning |
|---|---|
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | The Feishu group bot's address and signing secret |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | OpenAI-compatible model endpoint, the key reserved for ai-daily, the model name |
| `SITE_LLM_MODEL` | Optional. A separate model for translating shared articles |
| `BLOG_DISPATCH_TOKEN` | Optional. GitHub token that tells the blog to deploy |

Tunable parameters are in `config/sources.toml`, `config/scoring.toml` and `config/site.toml`; edit and commit. ai-daily's README explains each one; the rules such as score thresholds are in 07 §6 and §7.

### 4.5 Others

- The root `.env.example` (`FRONTEND_URL`, `BACKEND_URL`, `API_PREFIX`) is an early template that no code reads; `setup.ps1` still copies it.
- The root `.env.local` is written by `neon env pull` and holds the production connection strings (`DATABASE_URL` pooled, `DATABASE_URL_UNPOOLED` direct). Only the export script uses it (12 §4).

## 5. Start and stop

### 5.1 One-step start

```powershell
.\start-dev.ps1
```

It opens two PowerShell windows, one running the back end (`uvicorn`, reading `BACKEND_HOST` / `BACKEND_PORT` from `backend/.env`) and one the front end (`npm run dev`). Double-clicking `start-dev.bat` does the same.

| Address | Content |
|---|---|
| `http://localhost:3000` | Front end (server build: public pages and admin) |
| `http://localhost:3000/admin/login` | Admin sign-in |
| `http://127.0.0.1:8000/health` | Back-end health check; returns `healthy` |
| `http://127.0.0.1:8000/docs` | Back-end OpenAPI docs |

To stop:

```powershell
.\stop-dev.ps1
```

Note: `stop-dev.ps1` matches processes by command line and ends **every** process on the machine containing `uvicorn` or `next dev`, other projects' included.

### 5.2 Launch configurations in `.claude/launch.json`

This file is for the Claude desktop app's preview pane; its arguments also work by hand.

| Name | Port | Content |
|---|---|---|
| `backend` | 8000 | Local back end |
| `frontend` | 3000 | `npm run dev` |
| `backend-8001` | 8001 | A second back end, for testing a production build |
| `frontend-build-3001` | 3001 | `npm run start` (after `npm run build`), using the 8001 back end |
| `frontend-build-live-api-3002` | 3002 | `npm run start` against the production back end (browse only; do not sign in and edit here) |
| `static-out-4000` | 4000 | Python's static server on `apps/out/`, without the lock |
| `static-out-with-lock-8788` | 8788 | `wrangler pages dev` with the lock and a local D1 (§6) |

## 6. Running the static build and the lock locally

The static build is what `duole.vip` serves, and the only build with 好文共享.

1. Build it (the back end must be reachable; the production one works too, as the build only reads):

   ```powershell
   cd apps
   $env:SERVER_API_BASE = "http://127.0.0.1:8000/api/v1"
   npm run build:static
   ```

   The result is in `apps/out/`. The build first wakes the back end, waiting up to 3 minutes, then runs `next build` with `STATIC_EXPORT=1`. Without real shared articles (`apps/content/share/` absent), 好文共享 is built from the fictional samples in `content/share-samples/`, and the page says so.

2. Serve it with the middleware (in `apps/`):

   ```powershell
   npx wrangler pages dev out --port 8788 --d1 SHARE_DB=share-favorites-local --r2 SHARE_IMAGES=share-images-local --binding SHARE_PASSWORD=<local test password> SHARE_OWNER_PASSWORD=<another local test password> SHARE_COOKIE_SECRET=<local random string>
   ```

   Open `http://127.0.0.1:8788/share/`; it should send you to the password page. wrangler keeps the local D1 in `apps/.wrangler/`; the table is created on the first favourite.

Use local values only for test passwords, never the production ones.

## 7. ai-daily local development

At the ai-daily root, create the virtual environment **in your own terminal** (an environment created inside the Claude desktop app has Python in the app's private folder, which your own terminal cannot find):

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv -r requirements-site.txt
```

`requirements-site.txt` includes `requirements.txt` plus trafilatura and PyYAML for the shared-article batch.

Common commands (`.venv/Scripts/python` on Windows, `.venv/bin/python` on macOS / Linux):

| Command | What it does |
|---|---|
| `python -m pytest` | Runs all tests; they must pass before committing |
| `python -m ai_daily run --dry-run --out out/dry-run` | Trial run of the digest: no Feishu push, no `state/` writes; archive and card JSON go to `--out`. With a `.env` it really calls the model; without one, scoring is skipped |
| `python -m ai_daily run --dry-run --date 2026-11-17` | Previews one day |
| `python -m ai_daily site --dry-run --force --pool out/dry-run/site_pool.json --out out/site` | Trial shared-article batch into a temporary folder (really calls the model) |

**A local run without `--dry-run` really pushes to the Feishu group and writes `archive/` and `state/`.** Normally only Actions run it that way.

## 8. Coding conventions

### 8.1 General

- Chinese is the main language of the UI and documents; code, comments and commit messages are in English.
- Secrets are read from environment variables only, never written into code, logs or documents (NFR-SEC-01). The public repository's Actions logs are public too, so build steps never print shared-article titles or text.
- The full text of shared articles lives only in the private ai-daily repository, never in duole-ai-blog (`apps/content/share/` and `share-favorites.json` are in `.gitignore`).

### 8.2 Front end (`apps/`)

- Strict TypeScript. Page components sit under `app/` by route; generic parts go in `components/ui`.
- Back-end calls are gathered in a few files in `lib/`: public reads in `public-api.ts` / `content.ts`, admin reads and writes in `admin-api.ts`, server-side sign-in checks in `server-api.ts`, addresses in `api-base.ts`.
- **The file name decides which build a page is in** (`pageExtensions` in `next.config.ts`):
  - `page.tsx` / `route.ts`: both builds
  - `page.admin.tsx` / `route.admin.ts`: server build (admin) only. New admin pages must be named this way, or they get built into the public site
  - `page.static.tsx` / `route.static.ts`: static build (shared articles) only. The server build has no lock, so these routes must never appear there
- The static build cannot have anything that needs a server: filtering, paging and search all run in the browser.
- Markdown rendering lets through allow-listed HTML only; shared articles render no raw HTML at all (NFR-SEC-08, 07 §3.3).

### 8.3 Back end (`backend/`)

- Route functions are named verb–object; request bodies (Pydantic payloads) and responses are defined separately.
- Every write endpoint takes the author dependency (NFR-SEC-04).
- All database access uses async sessions.
- **Schema changes**: new tables are created by `create_all` at start-up; to add a column to an existing table, add a statement to `COLUMN_UPGRADES` in `backend/app/migrations.py`. Each statement must be safe to run on every start (`ADD COLUMN IF NOT EXISTS`). The project does not use Alembic (04 §2.4).
- When endpoints change, run `backend\.venv\Scripts\python.exe backend\scripts\export_openapi.py` to update `backend/openapi.json`, and update 05.

### 8.4 ai-daily

- `pipeline.py` is pure: no environment variables, files or Git (NFR-MNT-02). Reading settings and writing files belong in `__main__.py` and `site/command.py`.
- Only `llm.py` imports openai; `feishu.py` uses the standard library only, so failure alerts still go out when dependencies failed to install.
- Adding an RSS source: copy an existing block in `config/sources.toml` (`fetcher = "rss"`), give it a priority in `[source_priority]` in `scoring.toml` and a type in `[source_types]` in `site.toml`. A test checks the priority.
- Changes to the shared-article file format are made in both repositories together: the format is defined in `docs/design/share.md` §6, each side validates it, and both test against the same samples (NFR-MNT-05).

## 9. Tests and checks

Before committing, run at least the group that covers your change. The mapping between cases and test functions is in [08 Test Case Specification](08-test-cases.md).

### 9.1 Back end

```powershell
backend\.venv\Scripts\python.exe -m pytest -q
```

- The tests start the real application against local PostgreSQL. The database name is the one in `DATABASE_URL` in `backend/.env` plus `_test` (for example `duole_blog_test`), created if missing; `TEST_DATABASE_URL` sets it directly.
- The tests refuse to run on a database whose name does not end in `_test`, so production data cannot be wiped by mistake. **Never point `TEST_DATABASE_URL` at production.**
- 2026-12-19: all 79 passed.

### 9.2 Deployment alert script

```powershell
node --test .github/scripts/feishu-alert.test.mjs
```

2026-12-19: all 8 passed.

### 9.3 Front end

```powershell
cd apps
npm test
npm run lint
npm run build
```

- `npm test` covers build-time request retries (`lib/fetch-retry.ts`, 9 tests) and the article images behind the lock (`lib/share-images.test.mjs`, 3 tests that call the middleware). Pages, components and the rest of the lock still have no automated tests (NFR-MNT-04).
- Do not use `next/font/google`: it makes the build depend on Google (12 §9.4). Fonts live in `app/fonts/`; `node scripts/update-fonts.mjs` downloads them and generates the code. To add or refresh a font, change and run that script rather than editing the generated files.
- Type checking comes from the server build (`npm run build`): the static build turns it off, because leaving out the admin routes produces false errors.
- Lint on 2026-12-19: 0 errors, 14 warnings (`useEffect` dependencies, `<img>` tags and so on), all in older code.
- After changing public pages or 好文共享, also build the static site as in §6 and look at it.

### 9.4 ai-daily

```bash
.venv/Scripts/python -m pytest
```

2026-12-19: all 292 passed on the latest remote version.

### 9.5 No CI tests

The Actions in both repositories only deploy and run scheduled jobs; **nothing runs the tests on push**. Developers run them locally before committing. This is a known gap, listed in 13's open items.

## 10. Branches and commits

### 10.1 Branches

| Branch | Purpose |
|---|---|
| `main` | Production. A push makes Vercel, Render and Cloudflare Pages all deploy |
| `feature/*`, `fix/*`, `docs/*` | Features, fixes, design documents; merged back into `main` when done (mostly fast-forward in this repository so far) |
| `vercel` + tag `vercel-final` | The all-Vercel version before the move to Cloudflare (de2371d), kept for reference; no further work |
| `static-cdn` | The static-site migration branch, merged |

**Pushing to `main` is releasing.** Before pushing, make sure the tests and the build pass; for schema changes, export the production data first (12 §4).

ai-daily's default branch is `master`, and scheduled workflows run only there. Actions commit archives and state to `master` every day, so `git pull` before working locally.

### 10.2 Commit messages

Conventional Commits, in English, saying what changed:

| Prefix | Use |
|---|---|
| `feat:` | New feature |
| `fix:` | Fix |
| `docs:` | Documents |
| `refactor:` | Refactoring |
| `chore:` | Maintenance |
| `ci:` | Workflows |

Commits made by ai-daily's Actions start with `daily:` or `site:`.

### 10.3 When one working folder is shared

The author sometimes has several conversations or tools working in the same folder at once. Before a commit, branch switch, merge or push, check:

```powershell
git status -sb
git log --oneline -3
```

If there are changes that are not yours, or the branch is wrong, work in another folder with `git worktree` instead of switching branches in the shared one.

## 11. Known issues

| Issue | Effect | Suggestion |
|---|---|---|
| The dev machine's `backend/.venv` is Python 3.10; production is 3.12 | The code runs on both today, but something could be written that works on only one | Use 3.12 next time the environment is rebuilt |
| In `start-dev.ps1`, `$env:PYTHONPATH` inside the double-quoted back-end command is expanded too early, so that statement fails in the new window | One extra error line; the back end starts from `backend/` and runs normally | Escape the `$` in that statement, or remove it |
| `setup.ps1` does not install `requirements-dev.txt` | The first back-end test run has no pytest | Install it by hand as in §3.1 |
| Nothing reads the variables in the root `.env.example` | Looks like something to configure | Remove it later and update `setup.ps1` |
| `.claude/launch.json` is in the public repository and contains local test passwords for 好文共享 | No risk as long as they differ from the production passwords | Generate the production passwords separately; better, read them from a local file outside git |
| No automated tests on push (§9.5) | Testing depends on discipline | Add a workflow that runs pytest and lint |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition. Merges the old `docs/DEVELOPMENT.md` and the root `CONFIGURATION.md` |
| 1.1 | 2026-12-28 | §9.3 adds `npm test` and how to refresh the local fonts |
| 1.2 | 2026-12-29 | Adds the `SHARE_IMAGES` binding and its tests |
