# 03 High-Level Design

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-03 |
| Version | 1.1 |
| Date | 2026-12-19 |
| Chinese version | [../zh/03-high-level-design.md](../zh/03-high-level-design.md) (authoritative) |

> Written as-built; replaces the former `docs/ARCHITECTURE.md`. Requirement IDs are defined in [02 Software Requirements Specification](02-requirements.md).

## 1. Introduction

### 1.1 Purpose

To describe what parts the system has, where each runs and how they work together, along with the main technology choices, the security design and the non-functional design. Module internals are in 07 Detailed Design.

### 1.2 Design principles

| Principle | How it shows |
|---|---|
| Readers never depend on the backend | The public site is written out as static files at build time, so a sleeping or failed backend does not affect reading (NFR-AVL-01) |
| One codebase, two builds | The same front-end code builds a server version (admin) and a static version (public site), told apart by file extensions |
| A lock must really lock | The Shared Reading password is checked on the server, and the content exists only under protected paths |
| The public repository hides nothing | No secrets and no shared-article content enter `duole-ai-blog`, nor its logs |
| Core flows are pure modules | ai-daily's collection, filtering, scoring, review and translation read no environment variables and never touch Git, which keeps them testable and portable |
| Failures must be seen | Every scheduled job alerts Feishu on failure; the digest posts a card every day |
| Free tiers first | Every component runs on a platform that can stay free indefinitely |

## 2. System structure

### 2.1 Logical structure

```mermaid
flowchart TB
    subgraph Readers[Browsers]
      PUBUI[Public blog pages]
      SHRUI[Shared Reading pages]
      ADMUI[Admin pages]
    end

    subgraph Blog[duole-ai-blog]
      FE[Front end Next.js<br/>apps/]
      MW[Password-lock middleware<br/>apps/functions/]
      BE[Backend FastAPI<br/>backend/]
      CI[Deployment pipeline<br/>.github/workflows/deploy-static.yml]
    end

    subgraph Daily[ai-daily]
      DP[Digest flow<br/>ai_daily/pipeline.py]
      SP[Shared-article pipeline<br/>ai_daily/site/]
      ST[(State and archives<br/>state/, archive/)]
      SF[(Shared-article files<br/>site/share/)]
    end

    PUBUI --> FE
    SHRUI --> MW --> FE
    ADMUI --> FE --> BE
    BE --> DB[(PostgreSQL)]
    FE --> R2[(R2 images)]
    MW --> D1[(D1 favourites)]
    DP --> ST
    DP --> SP --> SF
    SF --> CI
    BE --> CI
    CI --> FE
```

### 2.2 Subsystems and code

| Subsystem | Main code | Runs on |
|---|---|---|
| Public blog (BLOG) | `apps/app/**/page.tsx`, `apps/components/blog`, `apps/lib/content.ts` | Cloudflare Pages (static files) |
| Admin (ADM) | `apps/app/admin/**/page.admin.tsx`, `apps/app/api/**/route.admin.ts`, `apps/lib/admin-api.ts` | Vercel |
| Backend API | `backend/app/` | Render |
| Shared Reading (SHR) | `apps/app/share/**/*.static.tsx`, `apps/lib/share.ts`, `apps/components/share`, `apps/functions/_middleware.ts` | Cloudflare Pages (static files + Functions) |
| AI Daily (DLY) | ai-daily `ai_daily/` (apart from `site/`), `.github/workflows/daily.yml` | GitHub Actions |
| Shared-article pipeline (PIP) | ai-daily `ai_daily/site/`, `.github/workflows/site.yml`, `share-notify.yml` | GitHub Actions |
| Deployment and operations (OPS) | `.github/workflows/deploy-static.yml`, `apps/scripts/`, `scripts/export-production.ps1`, `render.yaml` | GitHub Actions, the author's computer |

### 2.3 The two front-end builds

One Next.js codebase; the environment variable `STATIC_EXPORT` decides which build is made:

| | Server build | Static build |
|---|---|---|
| Command | `npm run build` | `npm run build:static` (`STATIC_EXPORT=1`) |
| Deployed to | Vercel, `admin.duole.vip` | Cloudflare Pages, `duole.vip` |
| Page files accepted | `*.admin.tsx`, `*.admin.ts`, `*.tsx`, `*.ts` | `*.static.tsx`, `*.static.ts`, `*.tsx`, `*.ts` |
| Contains | Public pages + admin + upload endpoint + cache invalidation endpoint | Public pages + Shared Reading |
| Data | Fetched from the backend at request time, cached 60 seconds | Fetched from the backend once at build time and written as HTML |
| `/api/v1` | Forwarded to the backend (same origin, so the cookie is first-party) | Absent |
| Search engines | `robots.txt` disallows everything | Search engines allowed, AI-training crawlers blocked |

The benefit: admin code never appears on the public site, and Shared Reading never appears in the Vercel build, which has no lock (FR-SHR-01).

## 3. Deployment

### 3.1 Deployment diagram

```mermaid
flowchart LR
    U[Reader's browser]
    subgraph CF[Cloudflare]
      DNS[DNS<br/>duole.vip]
      PAGES[Pages project duole-ai-blog<br/>static files + Functions]
      R2[(R2 bucket duole-media<br/>img.duole.vip)]
      R2S[(R2 bucket duole-share-images<br/>private, read through Functions)]
      D1[(D1 duole-share)]
      WAF[WAF rate-limit rule]
    end
    subgraph VC[Vercel]
      ADMIN[Next.js server build<br/>admin.duole.vip]
    end
    subgraph RD[Render]
      API[FastAPI<br/>duole-ai-blog-api.onrender.com]
    end
    subgraph NE[Neon]
      PG[(PostgreSQL<br/>Singapore)]
    end
    subgraph GH[GitHub]
      BLOGREPO[duole-ai-blog public repo<br/>Actions: deploy-static]
      DAILYREPO[ai-daily private repo<br/>Actions: daily / site / share-notify]
    end
    FS[Feishu group]
    LLM[Language model service]
    SRC[Outside sources]

    U --> DNS --> WAF --> PAGES
    U -->|images| R2
    U -->|admin| ADMIN --> API --> PG
    ADMIN -->|presigned upload| R2
    PAGES --> D1
    BLOGREPO -->|wrangler upload| PAGES
    BLOGREPO -->|content at build time| API
    BLOGREPO -->|favourites at build time| D1
    DAILYREPO -->|repository_dispatch| BLOGREPO
    BLOGREPO -->|read-only token pulls articles| DAILYREPO
    DAILYREPO --> SRC
    DAILYREPO --> LLM
    DAILYREPO --> FS
    BLOGREPO -->|failure alert| FS
```

### 3.2 Domains

| Domain | Points to | Proxied | Use |
|---|---|---|---|
| `duole.vip` | Cloudflare Pages | Managed by Pages | Public blog, Shared Reading |
| `www.duole.vip` | 301 to `duole.vip` | Yes (orange cloud) | Visits with www |
| `img.duole.vip` | R2 bucket | Managed by R2 | Images |
| `admin.duole.vip` | Vercel | No (DNS only) | Admin |
| `duole-ai-blog-api.onrender.com` | Render | — | Backend, used only by the admin site and builds |

The domain is registered at Tencent Cloud with DNS hosted at Cloudflare and no ICP filing (CON-04). Configuration is in 11 Deployment Guide.

### 3.3 Platform choices

| Component | Platform | Why | Free-tier limits |
|---|---|---|---|
| Public site | Cloudflare Pages | Takes our own domain, more reachable from mainland China than `vercel.app`; Functions can run a server-side lock | 20,000 files per deploy; 100,000 Functions requests a day |
| Admin | Vercel Hobby | Native Next.js support, deploy on push | Personal non-commercial use; `vercel.app` is blocked in the mainland, hence our own subdomain |
| Backend | Render Free | Runs Python; the service is described in `render.yaml` | Sleeps after 15 idle minutes, about a minute to wake; no persistent disk |
| Database | Neon Free | Managed PostgreSQL with branching | Storage and compute quotas |
| Images | Cloudflare R2 | S3-compatible, no egress fees, on the same platform as the public site | 10 GB |
| Favourites | Cloudflare D1 | Bound directly to Pages Functions; consistent right after a write (KV can take about a minute) | Ample for one person |
| Schedules and CI | GitHub Actions | No always-on machine; both repositories already on GitHub | 2,000 minutes a month for private repositories |
| Messaging | Feishu group bot | Easy to set up, comfortable to read on a phone | Card buttons can only open links, no callbacks |
| Language model | DeepSeek (OpenAI-compatible API) | Cheap; a standard API, so the provider can change | Pay per use |

Why not:

- **Render's free database**: it expires after 30 days.
- **Pages' own Git-integrated builds**: the build must wake Render and pull a private repository, which is simplest in Actions, and Pages builds are capped at 20 minutes.
- **Cloudflare Access for the Shared Reading lock**: its sign-in page is not the "password plus copyright notice" the author wanted.
- **A password box in the browser**: it cannot lock static files.

## 4. Technology

| Layer | Technology | Version / notes |
|---|---|---|
| Front-end framework | Next.js (App Router) | 16 |
| UI | React, TypeScript, Tailwind CSS, Radix UI | React 19, Tailwind 4; components in the shadcn style |
| Markdown | react-markdown, remark-gfm, rehype-highlight, rehype-slug, rehype-raw + rehype-sanitize | Whitelisted HTML for the author's articles; no rehype-raw for shared articles |
| Shared Reading lock | Cloudflare Pages Functions (TypeScript) | Web Crypto for HMAC and constant-time comparison |
| Backend framework | FastAPI | Python 3.12 |
| ORM and database | SQLAlchemy 2.0 (async), asyncpg, PostgreSQL | `create_all` plus incremental migrations at start-up |
| Authentication | python-jose (JWT, HS256), passlib (pbkdf2_sha256) | Token in an HttpOnly cookie |
| Cache (optional) | Redis | Skipped when not configured; queries go straight to the database |
| Image upload | AWS S3-compatible signing (R2) | Presigned PUT |
| Content pipeline | Python 3.12, httpx, feedparser, trafilatura, PyYAML, openai SDK | TOML configuration |
| Tests | pytest | Backend and ai-daily; external dependencies faked |
| Deployment tools | GitHub Actions, wrangler | Node 24 |

## 5. Key data flows

### 5.1 The author publishes an article to the public site

```mermaid
sequenceDiagram
    participant A as Author's browser
    participant V as Admin (Vercel)
    participant B as Backend (Render)
    participant DB as PostgreSQL
    participant GH as GitHub Actions
    participant P as Cloudflare Pages

    A->>V: POST /api/v1/articles (with cookie)
    V->>B: forward
    B->>DB: write article and tags
    B-->>V: ok
    V-->>A: ok
    A->>V: POST /api/revalidate
    V-->>A: admin cache invalidated
    Note over GH: manual Run workflow, or daily at 03:23
    GH->>B: wake (wait up to 3 minutes)
    GH->>B: read all public content
    GH->>GH: next build (static)
    GH->>P: wrangler pages deploy
    P-->>A: the new article is live
```

### 5.2 A visitor reads

A visitor's requests stop at Cloudflare: pages and the search index are static files and images come from `img.duole.vip`. Vercel, Render and Neon are never touched (NFR-PERF-01).

### 5.3 The author signs in

```mermaid
sequenceDiagram
    participant A as Author's browser
    participant V as Admin (Vercel)
    participant B as Backend
    participant DB as PostgreSQL
    A->>V: POST /api/v1/auth/login (email, password)
    V->>B: forward
    B->>DB: find the author, verify the password hash
    B-->>V: Set-Cookie access_token (HttpOnly, 7 days)
    V-->>A: the cookie belongs to admin.duole.vip
    A->>V: later requests carry the cookie
```

The browser talks only to `admin.duole.vip`, and Next.js forwards `/api/v1/*` to the backend, so the cookie is first-party and no cross-origin requests are needed (NFR-SEC-03).

### 5.4 Uploading an image

```mermaid
sequenceDiagram
    participant A as Author's browser
    participant V as Admin /api/uploads
    participant R as R2
    A->>V: file type, size, purpose
    V->>V: check author session, type, size (≤ 5 MB)
    V-->>A: presigned PUT URL (5 minutes) + public URL
    A->>R: PUT the image
    R-->>A: ok
    A->>A: insert https://img.duole.vip/... into the body
```

The R2 keys stay on Vercel's server; the browser only ever gets a single-use URL (FR-ADM-09, NFR-SEC-07).

### 5.5 The digest and a batch

```mermaid
sequenceDiagram
    participant D as daily (08:17)
    participant S as site (09:17)
    participant SRC as Sources
    participant L as Language model
    participant F as Feishu
    participant R as ai-daily repository
    participant B as duole-ai-blog deploy-static

    D->>SRC: collect
    D->>L: score, summarise
    D->>F: digest card
    D->>R: commit archive, state, candidate pool
    S->>R: read state: three days passed?
    alt three days passed
      S->>SRC: fetch full text
      S->>L: review, translate, tag
      S->>R: commit site/share/ and state
      S->>B: repository_dispatch share-updated
      S->>F: batch card
      B->>R: read-only token pulls site/share/
      B->>B: build and deploy
    else fewer than three days
      S->>S: exit
    end
```

Both workflows share the `concurrency` group `ai-daily`, so they never write `state/` at the same time.

### 5.6 Opening Shared Reading

```mermaid
sequenceDiagram
    participant U as Browser
    participant M as Middleware
    participant P as Static files
    U->>M: GET /share/3fa9c0e1d2/
    M->>M: normalise the path, check the share_session cookie
    alt valid cookie
      M->>P: pass through
      P-->>U: page (no-store, noindex)
    else not signed in, asking for a page
      M-->>U: 302 /share-login/?next=...
    else not signed in, any other request
      M-->>U: 401
    end
```

## 6. Security design

### 6.1 Threats and countermeasures

| Threat | Countermeasure | Requirement |
|---|---|---|
| Secrets leaking into the public repository or logs | Secrets only in GitHub Secrets, Vercel/Render/Cloudflare environment variables and untracked local files; documents give names only | NFR-SEC-01 |
| Forging an admin identity | JWTs signed with a private key of at least 32 characters, published sample keys rejected; every write endpoint depends on the same "current author" check | NFR-SEC-02, NFR-SEC-04 |
| Stealing the admin cookie | HttpOnly, Secure in production, SameSite=Lax; same-origin forwarding, no cross-origin access | NFR-SEC-03 |
| Getting around the Shared Reading lock | The middleware sits at the root; each request's ASCII escapes are decoded repeatedly, slashes unified, `.` and `..` resolved and the path lower-cased before deciding whether it is under `/share`; with no password configured everything stays locked | NFR-SEC-05 |
| Forging a Shared Reading cookie | `<expiry>.<signature>`, where the signature is HMAC-SHA256 with the cookie secret plus the matching password as key; the author's cookie has an `owner.` prefix and is signed with the author password, so a reader cannot turn theirs into one | NFR-SEC-05 |
| Brute-forcing the shared password | WAF rate limit per IP; only the literal path `/share/__login` signs in, so encoded variants cannot dodge the limit; passwords at least 12 random characters | NFR-SEC-06 |
| Brute-forcing the admin password | **No rate limit yet**; relies on password strength | NFR-SEC-10 (not implemented) |
| Abusing uploads | Presigned URLs valid for 5 minutes with type and size signed in; R2 CORS allows only the admin domain and local development | NFR-SEC-07 |
| Cross-site scripting | Sanitised Markdown output: the author's articles allow only `font`, `span style=color`, `u`, `mark`, `sup`, `sub`; shared articles render no raw HTML at all | NFR-SEC-08 |
| Token misuse | Every token gets least privilege | NFR-SEC-09 |
| Shared-article content becoming public | See 6.2 | NFR-PRV-01 |

### 6.2 Keeping shared articles from leaking

Shared-article text exists in only two places: the private ai-daily repository and the protected `/share/` on Cloudflare Pages.

| Possible leak | Countermeasure |
|---|---|
| The duole-ai-blog repository | `apps/content/share/` is in `.gitignore` and only copied in temporarily during the build |
| Public Actions logs | Only file counts are printed; URLs use the first 10 hex digits of the SHA-1 of the normalised URL, so the route list reveals nothing; build output is never uploaded |
| The Vercel build | Shared Reading pages use the `.static.tsx` extension, which the server build ignores, so `/share/` is a 404 |
| Site search | The site-wide `search-index.json` holds no shared articles; they have their own index under `/share/`, behind the lock |
| Search engines and caches | The middleware adds `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`; pages carry a noindex meta tag; `robots.txt` disallows `/share/` |

### 6.3 Permissions

| Action | Visitor | Shared reader | Author |
|---|---|---|---|
| Read public content | ✓ | ✓ | ✓ |
| Read shared articles | — | ✓ | ✓ |
| See favourite marks | — | ✓ | ✓ |
| Change favourites | — | — | ✓ (signed in with the author password) |
| Read and write in the admin | — | — | ✓ (admin sign-in) |

The Shared Reading identities (shared password / author password) and the admin identity (email + password) are separate and unrelated.

## 7. Non-functional design

| Aspect | Design | Requirement |
|---|---|---|
| Performance | The public site is all static files from Cloudflare's edge; hashed `/_next/static/*` files bypass Functions | NFR-PERF-01 |
| Availability | The public site does not depend on the backend; a failed deploy keeps the previous version; Pages can roll back | NFR-AVL-01, 02 |
| Fault tolerance | Sources, full-text fetches and translations fail one item at a time; Redis falls back to the database | NFR-AVL-04 |
| Sleeping backend | The server build caches public data for 60 seconds and shows the last copy while the backend sleeps; static builds wake it first | NFR-PERF-02 |
| Capacity | Shared articles stay on the site for six months, about two files each | NFR-CAP-01 |
| Cost | Free tiers throughout; the translation budget is counted monthly in code | NFR-CST-01, 02 |
| Observability | The three scheduled workflows and the deploy workflow send a red Feishu card on failure | NFR-OBS-01 |
| Portability | One-command export that restores on any PostgreSQL | NFR-PRT-01 |

## 8. Known gaps and direction

| Gap | Direction |
|---|---|
| Backend route functions hold much of the business logic | Extract a service/repository layer as content grows |
| No rate limit on the admin sign-in | Count failed sign-ins or add a WAF rule |
| No front-end automated tests | Start with unit tests for the pure functions in `lib/` (Markdown handling, shared-article parsing, search) |
| The admin site may be unreachable from mainland China | Fallback plan: make the admin static on Cloudflare too, with the API proxied to Render through `api.duole.vip` |
| Search is substring matching | Consider full-text search as content grows |
| Public-site updates wait for a redeploy | Today: the daily 03:23 deploy or a manual run; publishing in the admin could trigger a deploy |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition, replacing `docs/ARCHITECTURE.md` |
| 1.1 | 2026-12-29 | Deployment diagram gains the private bucket `duole-share-images` |
