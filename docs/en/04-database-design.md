# 04 Database Design

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-04 |
| Version | 1.2 |
| Date | 2026-12-19 |
| Chinese version | [../zh/04-database-design.md](../zh/04-database-design.md) (authoritative) |

> Written as-built. The schema follows `backend/app/models/article.py` and `backend/app/migrations.py`.

## 1. Introduction

### 1.1 Purpose

To describe where the system's data lives, how it is structured and what constraints and retention rules apply. It also covers GB/T 8567's "data requirements description".

### 1.2 Data stores

The system has four stores, each holding one kind of data (R2 has two buckets):

| Store | Where | Holds | Read/written by |
|---|---|---|---|
| PostgreSQL | Neon (Singapore region) | Author account, articles, series, tags, projects, résumé | The backend; static builds read through it |
| Cloudflare R2 | bucket `duole-media` | Images | Written by direct upload from the admin; read through `img.duole.vip` |
| Cloudflare R2 | bucket `duole-share-images` (private) | Shared-article images whose address expires, keyed `<article ID>/<content hash>.<extension>` | Written by ai-daily when it publishes an article; read by the Shared Reading middleware |
| Cloudflare D1 | database `duole-share` | Shared-article favourites | The Shared Reading middleware; read at build time |
| Files in a Git repository | ai-daily (private) | Digest state, candidate pool, batch state, archives, shared-article Markdown | ai-daily workflows; the blog build reads only `site/share/` |

The backend can also use Redis as a cache (`REDIS_URL`). Production has none configured; the cache only speeds things up and holds nothing that must be kept.

## 2. PostgreSQL

### 2.1 ER diagram

```mermaid
erDiagram
    users ||--o{ articles : "created_by / updated_by"
    users ||--o{ projects : "created_by / updated_by"
    users ||--o{ resume : "created_by / updated_by"
    series |o--o{ articles : "series_id"
    articles ||--o{ article_tags : ""
    tags ||--o{ article_tags : ""

    users {
      int id PK
      varchar username UK
      varchar email UK
      varchar password_hash
      varchar role
      bool is_active
      timestamptz created_at
    }
    articles {
      int id PK
      varchar title
      varchar slug UK
      text summary
      text content
      varchar published_at
      int read_time
      bool is_public
      varchar language
      int series_id FK
      int series_order
      int created_by FK
      int updated_by FK
      timestamptz created_at
    }
    series {
      int id PK
      varchar title
      varchar slug UK
      text summary
      varchar language
      int sort
    }
    tags {
      int id PK
      varchar name UK
      varchar slug UK
      varchar color
    }
    article_tags {
      int article_id PK,FK
      int tag_id PK,FK
    }
    projects {
      int id PK
      varchar title
      varchar slug UK
      text summary
      text description
      text tech_stack
      varchar repo_url
      varchar demo_url
      varchar cover_url
      bool is_public
      int created_by FK
      int updated_by FK
    }
    resume {
      int id PK
      varchar name
      varchar title
      text bio
      varchar email
      varchar github
      varchar website
      text skills
      text experience
      text education
      int created_by FK
      int updated_by FK
    }
```

### 2.2 Tables

**users (author account)**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | integer | no | serial | Primary key |
| username | varchar(100) | no | | Unique; set to the part of the email before `@` |
| email | varchar(255) | no | | Unique; used to sign in |
| password_hash | varchar(255) | no | | pbkdf2_sha256 hash, never plain text |
| role | varchar(20) | no | `admin` | Always `admin` for the author; a leftover of the early multi-user design, with a single value now |
| is_active | boolean | no | true | false blocks sign-in |
| created_at | timestamptz | | `now()` | |

A single-author site has one row. Only when no user with `role = 'admin'` exists does the backend create one at start-up from `AUTHOR_EMAIL` and `AUTHOR_PASSWORD` (FR-ADM-02).

**articles**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | integer | no | serial | Primary key |
| title | varchar(255) | no | | |
| slug | varchar(255) | no | | Unique; pattern `^[a-z0-9]+(?:-[a-z0-9]+)*$`; generated as `post-YYYYMMDD-xxxx` when empty |
| summary | text | no | | Summary shown in lists and cards |
| content | text | no | | Markdown body; images referenced as `https://img.duole.vip/...` |
| published_at | varchar(50) | no | `''` | Publication date as a `YYYY-MM-DD` string; today's date if empty on publishing |
| read_time | integer | no | 0 | Reading time in minutes, entered by the author |
| is_public | boolean | no | true | false = draft, true = published. Created as a draft when not given (decided by the API) |
| language | varchar(2) | no | `zh` | `zh` or `en` |
| series_id | integer | yes | | FK → series.id, set to null when the series is deleted |
| series_order | integer | yes | | Position in the series, from 1 |
| created_by | integer | yes | | FK → users.id |
| updated_by | integer | yes | | FK → users.id |
| created_at | timestamptz | | `now()` | |

Indexes: `ix_articles_public_id (is_public, id)`, `ix_articles_created_by_id (created_by, id)`, unique index on slug.

**series**

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | integer | no | serial | Primary key |
| title | varchar(255) | no | | |
| slug | varchar(255) | no | | Unique, same rule as articles |
| summary | text | no | `''` | |
| language | varchar(2) | no | `zh` | All articles in a series share one language |
| sort | integer | no | 0 | Order in the series list, ascending |

**tags**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | Primary key |
| name | varchar(100) | no | Unique display name |
| slug | varchar(100) | no | Unique, used in URLs and filters |
| color | varchar(50) | no | Tag colour |

**article_tags (article–tag link)**

| Column | Type | Notes |
|---|---|---|
| article_id | integer | Part of the primary key, FK → articles.id |
| tag_id | integer | Part of the primary key, FK → tags.id |

The foreign keys have no cascading delete. Deleting an article or tag first deletes its link rows in the API, then the record itself.

**projects**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | Primary key |
| title | varchar(255) | no | |
| slug | varchar(255) | no | Unique |
| summary | text | no | |
| description | text | no | Body of the detail page |
| tech_stack | text | no | Stored comma-joined; an array of strings in the API |
| repo_url | varchar(500) | no | Source repository URL |
| demo_url | varchar(500) | yes | Demo URL |
| cover_url | varchar(500) | yes | Cover image URL |
| is_public | boolean | no | Draft / published |
| created_by, updated_by | integer | yes | FK → users.id |

Indexes: `ix_projects_public_id (is_public, id)`, `ix_projects_created_by_id (created_by, id)`.

**resume**

| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | Primary key; only the first row is used |
| name, title, email, github, website | varchar(255) | no | |
| bio | text | no | |
| skills | text | no | JSON: `[{category, items: [string]}]` |
| experience | text | no | JSON: `[{company, role, period, description}]` |
| education | text | no | JSON: `[{school, degree, period}]` |
| created_by, updated_by | integer | yes | FK → users.id |

### 2.3 Business rules

| Rule | Enforced by |
|---|---|
| Articles and projects are either draft or published (CON-08) | The boolean `is_public` |
| Slugs are unique and well-formed | Unique index + API validation (409 when taken, 422 when malformed) |
| An article's language matches its series | API validation (422); a series' language cannot change while it holds articles in another language |
| An article belongs to at most one series | Single-valued FK `articles.series_id` |
| Deleting a series keeps its articles | FK `ON DELETE SET NULL` |
| Public endpoints return only published content | `is_public = true` in queries; series count published articles only |
| Published articles newest first | `ORDER BY published_at DESC, id DESC` (dates are `YYYY-MM-DD` strings, so lexical order is time order) |

### 2.4 Creating tables and migrating

- On every start the backend runs `Base.metadata.create_all`, which only creates missing tables.
- New columns on existing tables go in `COLUMN_UPGRADES` in `migrations.py`; each statement uses `IF NOT EXISTS` and is safe to repeat on every start. There are three: `articles.language`, `articles.series_id`, `articles.series_order`.
- `fill_blank_article_slugs` in the same file gives early articles without a slug one.
- No migration tool such as Alembic. With few tables and few changes, running at start-up is simplest. The price is that migrations cannot be rolled back, so the database is backed up before a schema change (see 12 Operations Manual).

### 2.5 Demo data

With `SEED_DEMO_DATA=true` and an empty database, start-up writes demo articles, projects and a résumé, for local development only. Production must have it false and holds only real content the author entered.

## 3. Cloudflare D1: favourites and deleted articles

Database `duole-share`, bound to the Pages project as `SHARE_DB`. It has two tables; the middleware runs `CREATE TABLE IF NOT EXISTS` when it handles a request, so nobody creates them by hand:

```sql
CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY,      -- shared-article ID (10 hex digits)
  created_at TEXT NOT NULL  -- when it was favourited, ISO 8601
);
CREATE TABLE IF NOT EXISTS removed (
  id TEXT PRIMARY KEY,      -- a shared article the author deleted from the site
  created_at TEXT NOT NULL  -- when it was deleted, ISO 8601
);
```

| Operation | Statement |
|---|---|
| List favourites | `SELECT id FROM favorites ORDER BY created_at DESC, id` (most recent first) |
| Add a favourite | `INSERT ... ON CONFLICT (id) DO NOTHING` (adding twice is not an error) |
| Remove a favourite | `DELETE FROM favorites WHERE id = ?` |
| List deleted | `SELECT id FROM removed ORDER BY id` |
| Delete an article | `INSERT INTO removed ... ON CONFLICT (id) DO NOTHING` (deleting twice is not an error) |

Deleting only adds a row to `removed`. The file in ai-daily stays, and because it is there the pipeline never picks the same article again; the row in `favorites` stays too, so an article brought back (12 §3.4) is still a favourite.

Why D1, not a write-back to ai-daily or KV: writing back would need a token on Cloudflare that can write the private repository, plus a deploy on every click; KV can take about a minute to become consistent after a write, so a refresh might show the old state.

At deploy time `apps/scripts/fetch-share-favorites.mjs` reads the IDs in both tables through the Cloudflare API into `apps/content/share-favorites.json` and `share-removed.json` (both untracked), which the build uses to decide which articles older than six months to keep and which articles get no page.

## 4. File-based data (ai-daily repository)

### 4.1 Layout

```
ai-daily/
  state/
    seen.json          # posted items (digest de-duplication)
    site_pool.json     # shared-article candidate pool
    site_state.json    # last batch date, this month's translation usage
    x/YYYY-MM-DD.json  # X crawler candidates (phase three, none yet)
  archive/
    YYYY/MM/YYYY-MM-DD.md        # digest archive
    site/YYYY/MM/YYYY-MM-DD.md   # batch log
  site/share/
    YYYY/MM/<id>.md     # shared article: front matter + Chinese body
    YYYY/MM/<id>.en.md  # English original (English articles only)
```

### 4.2 state/seen.json

```json
{
  "pushed": [
    {
      "url": "normalised URL",
      "arxiv_id": "2611.26722 or null",
      "fingerprint": "normalised title (lower case, no punctuation, single spaces)",
      "title": "original title",
      "first_pushed": "2026-11-23"
    }
  ]
}
```

- Used for cross-day de-duplication of the digest (FR-DLY-04).
- Only the last 60 days are kept; expired entries are removed on every run.
- The "first seen" time of candidates without a publication time is also kept in the state, for 60 days as well.

### 4.3 state/site_pool.json

```json
{
  "entries": [
    {
      "id": "shared-article ID",
      "added": "2026-12-11",
      "candidate": { "source_id": "...", "title": "...", "url": "...", "published_at": "...", "summary_or_abstract": "...", "group_hint": "...", "extra": {} },
      "score": { "relevance": 8, "depth": 7, "novelty": 7, "group": "论文", "reason": "...", "total": 7.4 }
    }
  ]
}
```

- Scored digest candidates with a total ≥ 6.0 enter the pool (FR-PIP-01).
- Only entries `added` within the last 9 days are kept.
- Entries left out only because a group or the batch was full stay for the next batch; vetoed, below-the-bar and unfetchable ones are removed.

### 4.4 state/site_state.json

```json
{ "last_batch": "2026-12-19", "month": "2026-12", "tokens": 293443 }
```

| Field | Meaning |
|---|---|
| last_batch | Date of the last batch. An empty batch counts too, or a grey card would arrive every day |
| month | The month the count belongs to (Beijing time) |
| tokens | Tokens used by the pipeline this month (input + output, including review, translation and tagging); reset each month |

### 4.5 Shared-article files

The format is defined by `docs/design/share.md` §6 (CON-06). The field meanings are listed here; the interface contract is in 05 Interface Design.

| Field | Required | Meaning |
|---|---|---|
| id | yes | First 10 hex digits of the SHA-1 of the normalised original URL; also the file name and site URL |
| title | yes | Chinese title |
| title_original | English articles | Original title |
| url | yes | Original URL; for papers always `https://arxiv.org/abs/<id>` |
| source_id, source_name | yes | Source |
| source_type | yes | `paper`, `lab`, `hn`, `x`, `zh` |
| author, published_at | no | Omitted when unsure |
| batch | yes | Batch date (Beijing time); decides the folder and the six-month retention |
| tags | yes | 1–3 from the controlled tag list |
| summary | yes | One-sentence Chinese summary |
| kind | yes | `full`, `abstract`, `summary_only` |
| languages | yes | `[zh]` or `[zh, en]` |
| score | yes | Selection total |
| translation_failed | yes | true: show English only |
| reviewed | yes | true: edited by the author, never overwritten by ai-daily |
| hidden | yes | true: not published |
| x, arxiv | matching sources only | Engagement data; arXiv ID, category, submission date |

## 5. Retention and backup

| Data | Kept | Backup |
|---|---|---|
| All PostgreSQL tables | Long term | `scripts/export-production.ps1` exports `database.dump` |
| R2 images | Long term | The same script downloads every image the database references |
| D1 favourites and deleted articles | Long term | No separate backup; the data is tiny, and losing it takes articles older than six months offline and brings deleted ones back |
| ai-daily files | Long term (state files pruned by their own rules) | Already in Git with full history |
| Shared articles on the site | Six months from the batch date, favourites for good | Recomputed by every build |

The exported zip contains the author's email and password hash, and the script refuses to save it inside the repository (NFR-PRV-03). Restore steps are in 12 Operations Manual.

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
| 1.1 | 2026-12-29 | §3 adds the `removed` table (deleting shared articles) |
| 1.2 | 2026-12-29 | §1 adds the private bucket `duole-share-images` |
