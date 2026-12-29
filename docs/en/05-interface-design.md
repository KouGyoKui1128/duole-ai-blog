# 05 Interface Design

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-05 |
| Version | 1.2 |
| Date | 2026-12-19 |
| Chinese version | [../zh/05-interface-design.md](../zh/05-interface-design.md) (authoritative) |

> Written as-built; replaces the former `docs/API.md`. The authoritative definition of the backend API is the OpenAPI document generated at run time (`/docs`, `/redoc`, exported to `backend/openapi.json`); where this document disagrees, the code wins.

## 1. Interfaces at a glance

```mermaid
flowchart LR
    ADMUI[Admin pages] -->|IF-01 REST| API[Backend API]
    BUILD[Static build] -->|IF-01 REST| API
    ADMUI -->|IF-02 upload signing| UP["/api/uploads"]
    ADMUI -->|IF-03 cache invalidation| RV["/api/revalidate"]
    UP -->|IF-04 presigned PUT| R2[(R2)]
    SHRUI[Shared Reading pages] -->|IF-05 sign-in and favourites| MW[Password-lock middleware]
    MW --> D1[(D1)]
    BUILD -->|IF-06 Cloudflare API| D1
    AID[ai-daily] -->|IF-07 shared-article files| BUILD
    AID -->|IF-08 repository_dispatch| CI[deploy-static]
    AID -->|IF-09 Feishu webhook| FS[Feishu]
    CI -->|IF-09| FS
    AID -->|IF-10 language model| LLM[Model service]
    AID -->|IF-11 sources| SRC[Outside sources]
```

| ID | Interface | Provider | Caller |
|---|---|---|---|
| IF-01 | Backend REST API | Backend (Render) | Admin pages, static build |
| IF-02 | Image upload signing `/api/uploads` | Admin site (Vercel) | Admin pages |
| IF-03 | Cache invalidation `/api/revalidate` | Admin site (Vercel) | Admin pages |
| IF-04 | R2 presigned upload | Cloudflare R2 | Browser |
| IF-05 | Shared Reading sign-in and favourites | Pages Functions middleware | Shared Reading pages |
| IF-06 | D1 query | Cloudflare API | Deploy workflow |
| IF-07 | Shared-article files | ai-daily repository | Static build |
| IF-08 | Deploy trigger | GitHub API | ai-daily |
| IF-09 | Feishu bot | Feishu | ai-daily, deploy workflow |
| IF-10 | Language model | Model provider | ai-daily |
| IF-11 | Sources | Each site | ai-daily |

## 2. IF-01 Backend REST API

### 2.1 Conventions

| Item | Convention |
|---|---|
| Address | Production: `https://duole-ai-blog-api.onrender.com`; in the admin site forwarded through same-origin `/api/v1/*` |
| Prefix | `/api/v1` (except the health check) |
| Format | JSON, UTF-8 |
| Authentication | Cookie `access_token` (JWT, HS256) set by the sign-in endpoint; write endpoints and `/admin` reads require the author |
| Pagination | `page` from 1, `page_size` 1–50 |

**Success**

```json
{ "code": 200, "message": "success", "data": {} }
```

**Paginated data** (inside `data`)

```json
{ "items": [], "page": 1, "page_size": 10, "total": 0, "total_pages": 0 }
```

**Errors** (FastAPI default)

```json
{ "detail": "这个 slug 已被占用，请换一个" }
```

| HTTP status | Meaning |
|---|---|
| 400 | Unreasonable request (wrong current password, new password too short) |
| 401 | Not signed in or invalid token |
| 403 | Not the author |
| 404 | Record to change not found (admin endpoints) |
| 409 | Slug taken |
| 422 | Validation failed (slug or date format, language mismatch with the series, unknown series) |

Note: the public "read by slug" endpoints (article, project, series detail) and the résumé endpoint answer HTTP 200 when nothing is found, with the body `{"code": 404, "message": "not found", "data": null}`. The front end checks whether `data` is empty.

### 2.2 Health

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Returns `{"data": {"status": "healthy"}}`; used after deploys and to wake the backend before builds |

### 2.3 Authentication

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/auth/login` | Public | Body `{email, password}`; on success sets the cookie (HttpOnly, SameSite=Lax, Secure in production, 7 days by default) and returns `{id, username, email, role}`; 401 on failure |
| POST | `/auth/logout` | Public | Deletes the cookie |
| GET | `/auth/me` | Author | The current user; the admin pages and the Next.js server use it to check the session |
| POST | `/auth/change-password` | Author | Body `{current_password, new_password}`; 400 if the current password is wrong or the new one is shorter than 8 characters |

### 2.4 Articles

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/articles?page&page_size&tag&language` | Public | Published articles, newest first; `language` defaults to `zh`, one language per call; `tag` is a tag slug |
| GET | `/articles/admin?page&page_size` | Author | Every article, drafts and both languages included |
| GET | `/articles/admin/{id}` | Author | One article, drafts included |
| GET | `/articles/{slug}` | Public | One published article plus `series`: `{title, slug, position, total, previous, next}`, counting published articles only; `null` when not in a series |
| GET | `/articles/{slug}/related?limit=2` | Public | Published articles in the same language sharing tags, most shared tags first |
| POST | `/articles` | Author | Create |
| PUT | `/articles/{id}` | Author | Update |
| POST | `/articles/{id}/publish` | Author | Body `{"is_public": true / false}`: publish or return to draft |
| DELETE | `/articles/{id}` | Author | Delete, along with its tag links |

**Body (create, update)**

| Field | Type | Required | Notes |
|---|---|---|---|
| title | string | yes | |
| slug | string | no | Trimmed; when not empty must match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Empty on create generates `post-YYYYMMDD-xxxx` (UTC date + 4 hex digits); empty on update keeps the current one |
| summary | string | yes | |
| content | string | yes | Markdown |
| published_at | string | no | `YYYY-MM-DD`; filled in on the day of publishing when empty |
| read_time | int | yes | Minutes |
| tag_slugs | string[] | no | Tag slugs |
| is_public | bool | no | Draft when omitted on create |
| language | `zh` / `en` | no | `zh` when omitted on create; unchanged when omitted on update |
| series_id | int / null | no | Omitted on update keeps the series, `null` takes the article out; language must match the series |
| series_order | int ≥ 1 | no | Empty puts it last in the series |

**Article object**: `{id, title, slug, summary, content, published_at, read_time, is_public, language, series_id, series_order, created_by, updated_by, tags: [{name, slug, color}]}`

### 2.5 Series

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/series?language` | Public | Series with at least one published article, by `sort` ascending; all languages when `language` is omitted |
| GET | `/series/{slug}` | Public | Series data and `articles` (published, by `series_order`); `data` is `null` when it has no published article |
| GET | `/series/admin` | Author | Every series; `article_count` includes drafts |
| POST | `/series` | Author | Body `{title, slug, summary, language, sort}` |
| PUT | `/series/{id}` | Author | The language cannot change while the series holds articles in another language (422) |
| DELETE | `/series/{id}` | Author | Articles are kept and taken out of the series |

### 2.6 Projects

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/projects?page&page_size` | Public | Published projects, newest id first |
| GET | `/projects/admin?page&page_size` | Author | Every project |
| GET | `/projects/{slug}` | Public | One project |
| POST | `/projects` | Author | Create; 409 when the slug is taken |
| PUT | `/projects/{id}` | Author | Update |
| POST | `/projects/{id}/publish` | Author | `{"is_public": bool}` |
| DELETE | `/projects/{id}` | Author | Delete |

Body: `{title, slug, summary, description, tech_stack: string[], repo_url, demo_url?, cover_url?, is_public?}`

### 2.7 Tags

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/tags` | Public | Every tag |
| POST | `/tags` | Author | `{name, slug, color}`, 1–100 / 1–100 / 1–50 characters |
| PUT | `/tags/{id}` | Author | Update |
| DELETE | `/tags/{id}` | Author | Also deletes its article links |

### 2.8 Search

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/search?q&scope&page&page_size` | Public | `scope` is `all`, `articles` or `projects`; case-insensitive substring match on title, summary and body (and tech stack for projects); empty `q` returns nothing |

Returns `{query, scope, articles, projects, items, page, page_size, total, total_pages}`. Article results include both languages, each with `language`. With `scope=all` both kinds use the same page parameters and `items` merges the two current pages.

The public site does not call this endpoint; it searches the build-time `/search-index.json` in the browser (see 07).

### 2.9 Résumé

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/resume` | Public | The résumé |
| PUT | `/resume` | Author | `{name, title, bio, email, github, website, skills, experience, education}`; the last three are arrays shaped as in 04 §2.2 |

### 2.10 Caching

With Redis configured, public article lists, project lists and search results are cached for 300 seconds under keys starting `duole:v1:`. Every write by the author deletes the affected keys. Without Redis this layer is skipped.

## 3. IF-02 Image upload signing

| Item | Content |
|---|---|
| Address | `POST https://admin.duole.vip/api/uploads` (server build only) |
| Access | Author (admin cookie checked) |
| Request | `{"folder": "articles" or "projects", "contentType": "image/jpeg" etc., "size": bytes}` |
| Limits | JPG, PNG, WebP and GIF only; at most 5 MB |
| Success | `{"uploadUrl": "...", "headers": {"Content-Type": "...", "Cache-Control": "..."}, "url": "https://img.duole.vip/<folder>/<uuid>.<ext>"}` |
| Failure | 401 not signed in; 400 wrong folder / type / size; 500 R2 not configured |

File names are random UUIDs, so one URL always means one file and the cache header is `public, max-age=31536000, immutable`.

## 4. IF-03 Cache invalidation

| Item | Content |
|---|---|
| Address | `POST https://admin.duole.vip/api/revalidate` |
| Access | Author |
| Effect | `revalidatePath("/", "layout")`: the admin site's cached public pages are invalidated at once |
| When | Called automatically after every save, publish or delete in the admin; a failure does not affect the save |

The static site is unaffected; it updates only on the next deploy.

## 5. IF-04 R2 presigned upload

The browser `PUT`s the file straight to the `uploadUrl` with the `headers` from IF-02:

- Signing: AWS Signature V4 (S3-compatible) in the query string, valid for 5 minutes
- Signed headers: `Content-Type`, `Cache-Control`, `Content-Length`. If the browser sends a different size or type, R2 refuses
- R2 CORS: PUT allowed only from `https://admin.duole.vip` and `http://localhost:3000`
- Once uploaded, readers load it from `https://img.duole.vip/<key>`

## 6. IF-05 Shared Reading sign-in and favourites

All handled by `apps/functions/_middleware.ts`, every path under `/share/`.

| Method | Path | Access | Request | Response |
|---|---|---|---|---|
| POST | `/share/__login` | Public (WAF rate-limited) | `{"password": "...", "role"?: "owner"}`, at most 2 KB | 204 + Set-Cookie; 401 wrong password; 405 not POST; 413 too large; 503 no password configured |
| GET | `/share/__favorites` | Signed in | — | `{"canEdit": bool, "canUnlock": bool, "ids": [...], "removed": [...]}`. `ids` are the favourites, most recent first; `removed` are the articles the author deleted |
| PUT | `/share/__favorites/<id>` | Author identity | — | 204; adding twice is not an error |
| DELETE | `/share/__favorites/<id>` | Author identity | — | 204 |
| PUT | `/share/__removed/<id>` | Author identity | — | 204, deletes the article from the site; deleting twice is not an error |
| GET, HEAD | `/share/img/<article ID>/<20-digit hash>.<extension>` | Signed in | — | The copy of an article image; the extension is webp, png, jpg, gif or avif. 404 no such image; 503 R2 is not bound |
| POST | `/share/__owner-exit` | Author identity | — | 204, swaps in a reader cookie; 403 for a reader |

- With `role: "owner"` only the author password is accepted; this unlocks favourites from reader identity.
- Favourites and deleting: 401 when not signed in, 403 when a reader tries to change a favourite or delete, 503 when D1 is not bound.
- An image's type comes from its extension, with `X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=31536000, immutable`: the name is a content hash and never changes, and only the reader's own browser caches it.
- There is no endpoint for bringing an article back; that is done in the D1 console (12 §3.4).
- Only the literal path `/share/__login` signs in; encoded or differently cased variants are locked like any other request (which keeps the WAF limit effective).

**Cookie `share_session`**

| Item | Reader | Author |
|---|---|---|
| Value | `<expiry>.<signature>` | `owner.<expiry>.<signature>` |
| Signature | HMAC-SHA256, key = `SHARE_COOKIE_SECRET` + `SHARE_PASSWORD` | key = `SHARE_COOKIE_SECRET` + `SHARE_OWNER_PASSWORD` |
| Max-Age | 30 days | 7 days |
| Attributes | `HttpOnly; Secure; SameSite=Lax; Path=/share` | Same |

**Responses for protected content**

| Case | Response |
|---|---|
| Valid cookie | Passed through with `Cache-Control: private, no-store` and `X-Robots-Tag: noindex` |
| Not signed in, a browser asking for a page (GET/HEAD, Accept includes text/html, no RSC header) | 302 to `/share-login/?next=<normalised path>` |
| Not signed in, anything else | 401 with the body "password required" |

## 7. IF-06 Cloudflare API (reading favourites and deleted articles)

`apps/scripts/fetch-share-favorites.mjs` in the deploy workflow:

| Item | Content |
|---|---|
| Call | Cloudflare D1 query API; database ID from `SHARE_FAVORITES_DB_ID` |
| Credentials | `CLOUDFLARE_API_TOKEN` (needs Account → D1 → Read), `CLOUDFLARE_ACCOUNT_ID` |
| Output | `apps/content/share-favorites.json` and `apps/content/share-removed.json` (both untracked) |
| Failure | When configured but unreadable it exits non-zero and the deploy stops (FR-OPS-04) |

## 8. IF-07 Shared-article files (between the repositories)

| Item | Contract |
|---|---|
| Location | ai-daily repository `site/share/YYYY/MM/<id>.md` and `<id>.en.md` |
| Transfer | At deploy time `site/share/` is sparse-checked-out with the read-only `SHARE_CONTENT_TOKEN` and copied to `apps/content/share/`, never committed or printed |
| Format | YAML front matter + Markdown body; fields in 04 §4.5; the full definition is `docs/design/share.md` §6 |
| File names | Only `.md` files named by a hex ID are read; others are ignored |
| Validation | Both sides: ai-daily's `site/writer.py` checks against the blog's rules before writing; the blog's `lib/share.ts` checks on reading and fails the build otherwise, naming only the file path |
| Body rules | `kind: abstract` bodies are the abstract; an X thread separates posts with a line containing only `---`, the same number in both languages; with `translation_failed: true` the Chinese body is ignored |
| Changing the format | Both sides change together, along with the sample files they share (CON-06) |

## 9. IF-08 Deploy trigger

| Item | Content |
|---|---|
| Request | `POST https://api.github.com/repos/KouGyoKui1128/duole-ai-blog/dispatches` |
| Body | `{"event_type": "share-updated", "client_payload": {}}` |
| Credential | `BLOG_DISPATCH_TOKEN`: a fine-grained token with Contents: Read and write on duole-ai-blog only |
| Success | HTTP 204 |
| Sent by | ai-daily's `site` workflow (after each batch) and `share-notify` workflow (after the author pushes hand edits to `site/share/`) |
| Received by | duole-ai-blog's `deploy-static` (`repository_dispatch: types: [share-updated]`) |

## 10. IF-09 Feishu bot

| Item | Content |
|---|---|
| Address | `FEISHU_WEBHOOK_URL` (custom group bot) |
| Signing | `timestamp` in seconds; HMAC-SHA256 with `"{timestamp}\n{secret}"` as key and an empty message, Base64-encoded as `sign`; `timestamp` and `sign` go into the body |
| Message type | Interactive card |
| Cards | Digest, no high-quality updates, Shared Reading updated, no new articles this batch (grey), red alerts of various kinds |
| Sent by | ai-daily's three workflows; duole-ai-blog's `deploy-static` (`.github/scripts/feishu-alert.mjs`) |

## 11. IF-10 Language model

| Item | Content |
|---|---|
| Protocol | OpenAI-compatible Chat Completions via the openai Python SDK |
| Configuration | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`; `SITE_LLM_MODEL` can name a separate model for translation |
| Calls | JSON mode (`response_format: json_object`) where structured output is needed, temperature 0; provider-specific parameters can be added in configuration (such as turning DeepSeek's thinking mode off) |
| Uses | Digest scoring, Chinese summaries, selection review, translation, title translation + summary + tags |
| Timeouts | 90 seconds by default; 300 seconds per translation chunk |
| Failure | Retried when the reply is malformed; otherwise each step degrades by its own rules (see 07) |

## 12. IF-11 Sources

| Kind | Sources | Access |
|---|---|---|
| Papers | HF Daily Papers; arXiv cs.CL, cs.LG | JSON API; arXiv listing pages and API |
| Official blogs | OpenAI, Anthropic, Google DeepMind; Meta AI (disabled) | RSS or page parsing |
| Engineering practice | Simon Willison, LangChain Blog, Hugging Face Blog | RSS |
| Engineering practice (Chinese) | Juejin, "AI" category | The recommendation endpoint its own list page uses, newest first, paging back |
| Industry news (Chinese) | Jiqizhixin, QbitAI | API / RSS; QbitAI pages back 4 pages and counts as failed if its newest item is older than 36 hours |
| Mixed | Hacker News | Algolia HN Search API |

Every fetcher has a timeout and retries, and returns a "source failed" result instead of raising. Full-text fetches to the same site are 1.5 seconds apart. The authoritative list is ai-daily's `config/sources.toml`.

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition, replacing `docs/API.md` |
| 1.1 | 2026-12-29 | IF-05 gains the delete endpoint; IF-06 reads one more table |
| 1.2 | 2026-12-29 | IF-05 gains reading article images |
