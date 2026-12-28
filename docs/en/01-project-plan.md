# 01 Project Plan

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-01 |
| Version | 1.0 |
| Date | 2026-12-19 |
| Chinese version | [../zh/01-project-plan.md](../zh/01-project-plan.md) (authoritative) |

> This plan is written as-built (see [00 Overview](00-overview.md) §1). The milestones in chapter 7 carry the dates on which things actually happened; anything not yet done is marked "planned".

## 1. Introduction

### 1.1 Purpose

To state why the project exists, what it should become, what resources and methods it uses, how it is paced and what its risks are, as the basis for the other documents.

### 1.2 Scope

Two repositories:

- `duole-ai-blog` (public): the public blog, the admin area, the backend API, the Shared Reading pages and the deployment pipeline
- `ai-daily` (private): AI Daily and the shared-article pipeline

### 1.3 References

| Reference | Use |
|---|---|
| GB/T 8567-2006 *Specification for Computer Software Documentation* | Document types |
| `docs/design/share.md` | Design of Shared Reading and the move to Cloudflare |
| ai-daily `docs/design.md` | Design of AI Daily and the shared-article pipeline |
| Commit history of both repositories | Evidence of the actual schedule |

## 2. Project overview

### 2.1 Background

The author is learning to build AI applications and needed somewhere to keep a running record of that learning, as well as a portfolio to show interviewers. Hosted blog platforms can publish articles but show nothing of the author's own engineering, so the author decided to build a blog from scratch and make the blog itself part of the portfolio.

The project went through two stages:

1. **Learning prototype (July–August 2026)**: front-end and back-end skeletons, user management, image upload, theme switching. At the time it was designed as a multi-author platform with a review workflow.
2. **Portfolio product (from November 2026)**: a feature review on 2026-11-05 set the current direction — a single-author personal site, portfolio first, ship before adding features. The multi-author and submission-review flows were removed. ai-daily and Shared Reading were added later.

### 2.2 Goals

| ID | Goal | Measure |
|---|---|---|
| G1 | A personal engineering blog, publicly online and reliably reachable | A proper domain that opens both inside and outside mainland China |
| G2 | A job-search portfolio that shows full-stack and AI engineering ability | Articles, projects and a résumé; public source code; complete documentation |
| G3 | Easy writing and content management for the author | Every operation on articles, projects, series, tags and the résumé can be done in the admin area |
| G4 | High-quality AI news gathered automatically every day | A card in the Feishu group every morning, without fail (digest, "nothing new" or alert) |
| G5 | Regular close reading of outside articles, with Chinese translations of English ones | A batch of at most 10 every three days, in a protected reading area |
| G6 | Running cost close to zero | Free tiers for hosting, database and deployment |

### 2.3 Deliverables

| Deliverable | Form |
|---|---|
| Public blog | `https://duole.vip` |
| Admin | `https://admin.duole.vip/admin/login` |
| Backend API | FastAPI service on Render |
| AI Daily | Feishu cards plus Markdown archives in the ai-daily repository |
| Shared Reading | `https://duole.vip/share/` (password required) |
| Source code | `duole-ai-blog` (public), `ai-daily` (private) |
| Project documentation | This set (`docs/zh/`, `docs/en/`) |

## 3. Feasibility

### 3.1 Technical feasibility

| Area | Conclusion |
|---|---|
| Front end | Next.js 16 + React 19 + TypeScript; one codebase builds both a server version (admin) and a static version (public site). Mature technology |
| Back end | FastAPI + SQLAlchemy 2.0 (async) + PostgreSQL; a simple API the author can maintain alone |
| Content pipeline | Python 3.12; httpx and feedparser for fetching, trafilatura for full text, an OpenAI-compatible model API (DeepSeek). All mature libraries |
| Deployment | GitHub Actions handles builds, schedules and notifications; no server of our own |
| Way of working | Led by the author with an AI coding assistant (Claude Code) helping with code and documents. 38 commits in duole-ai-blog and 26 in ai-daily carry an AI co-author trailer |

Main technical difficulties and responses:

| Difficulty | Response |
|---|---|
| `vercel.app` is blocked in mainland China | Build the public site as static files, deploy it to Cloudflare Pages and serve it from our own domain |
| A real password lock on a static site | Check a cookie server-side in a Cloudflare Pages Functions middleware rather than hiding content in the browser |
| The free Render instance sleeps | The public site is static and never calls the backend; only builds and the admin area wake it |
| Shared-article text must stay out of the public repository | The text lives only in private ai-daily and is pulled temporarily at deploy time with a read-only token |

### 3.2 Economic feasibility

| Resource | Choice | Cost |
|---|---|---|
| Public site hosting | Cloudflare Pages Free | 0 |
| Admin hosting | Vercel Hobby | 0 (personal, non-commercial use only) |
| Backend | Render Free | 0 (sleeps when idle) |
| Database | Neon Free (PostgreSQL) | 0 |
| Images | Cloudflare R2 | 0 (10 GB free, no egress fees) |
| Favourites | Cloudflare D1 | 0 |
| CI and schedules | GitHub Actions | 0 (free for public repositories; 2,000 minutes a month is enough for the private one) |
| Domain | `duole.vip` at Tencent Cloud | Yearly renewal (amount as billed) |
| Language model | DeepSeek (OpenAI-compatible API) | Pay as you go; a monthly spending cap on the key at the provider, and translation of shared articles held to ¥50 a month |

Conclusion: apart from the domain and model usage the running cost is zero, which one person can sustain indefinitely.

### 3.3 Operational and compliance feasibility

| Matter | Conclusion |
|---|---|
| ICP filing | Not filed. The site is not hosted on mainland servers; the price is somewhat slower access from mainland China, which the author accepts |
| Copyright of shared articles | Shared articles are copied from outside sites, which carries copyright risk. They are kept behind a password and not distributed publicly, every page shows a copyright notice and a link to the original, and an article is taken down if its author asks |
| Collecting from X (Twitter) | Automated browsing breaks X's terms of service. The plan is a secondary account, an allow-list and slow browsing from the author's own computer, never solving verification challenges automatically. This is phase three and not built yet |
| Search engines | The public site may be indexed but AI-training crawlers are blocked; Shared Reading and the Vercel-hosted admin may not be indexed |

## 4. Scope

### 4.1 In scope

- Public blog: home, blog (Chinese and English), series, projects, résumé, site search, dark and light themes
- Admin: sign-in, password change, management of articles, projects, series, tags and the résumé, image upload
- Shared Reading: password lock, list, article page, Chinese/English switch, private search, favourites
- AI Daily: multi-source collection, de-duplication, rule-based pre-filtering, model scoring, Chinese summaries, Feishu delivery, archive
- Shared-article pipeline: candidate pool, selection review, full-text extraction, translation, file writing, deploy trigger
- Deployment and operations: automatic deployment, failure alerts, data export for backup, domain and DNS

### 4.2 Out of scope

| Item | Reason |
|---|---|
| Multiple authors, submissions, review, comments | Decided on 2026-11-05: a single-author personal site |
| Whole-site localisation | English articles are original pieces by the author, not translations; there is no site-wide language switch |
| Comments, likes or per-person accounts in Shared Reading | It is mostly for the author; one shared password is enough |
| Full-text translation of papers | arXiv's default licence does not allow redistributing the full text |
| CSDN, Zhihu, WeChat official accounts as sources | High anti-scraping and maintenance cost; WeChat may be reconsidered later |

### 4.3 Later

- Better SEO, RSS
- AI question answering over the author's own articles (a portfolio feature that shows AI ability)
- The X crawler (phase three of Shared Reading)
- Front-end automated tests

## 5. Organisation and responsibilities

A one-person project; the author holds every role.

| Role | Who | Responsibility |
|---|---|---|
| Product owner | Author | Direction, priorities, acceptance |
| Development | Author + AI coding assistant | Design, code, tests, documents |
| Operations | Author | Platform accounts, secrets, domain, routine checks |
| Content | Author | Writing articles, editing shared articles by hand |

Only the author may: register platform accounts, create and enter secrets, change DNS, operate cloud consoles, and connect to the production database. The AI coding assistant never handles secret values.

## 6. Development method and process

**Iterative development**, each iteration delivering a feature that can go live:

1. **Design first**: larger features start with a design document listing goals, non-goals, the approach and a decision record; work begins once the author confirms it (e.g. `share.md`, ai-daily `design.md`).
2. **Branches**: work happens on `feature/*` or `fix/*` branches; commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`).
3. **Testing**: pytest for the backend and ai-daily, with fakes for the language model and the network; security-sensitive parts (such as the Shared Reading lock) are tested locally with `wrangler pages dev`.
4. **Merge and release**: merging to the main branch deploys automatically. Anything touching production data is backed up first and needs the author's explicit approval.
5. **Check in production**: after release the live site is opened and checked; failures raise a Feishu alert.

## 7. Schedule and milestones

### 7.1 Milestones reached

| Milestone | Dates | Main content |
|---|---|---|
| M0 Learning prototype | 2026-07-22 – 2026-08-20 | Static front-end pages, FastAPI skeleton, user management, start scripts, image upload, theme |
| M1 Public launch | 2026-11-03 – 2026-11-06 | Single-author direction; generated files untracked; deployed to Vercel + Render + Neon (11-05); public site rebuilt from the design mock-up; English articles section |
| M2 Content features | 2026-11-08 – 2026-11-15 | One-command export of production data; article slugs; Radix dialogs and delete confirmation; Markdown editor with toolbar and preview; series; article page with a centred reading column |
| M3 AI Daily live | 2026-11-17 – 2026-11-23 | ai-daily skeleton, sources, de-duplication, scoring, summaries, Feishu cards, scheduled Actions; daily posts from 11-23 |
| M4 Cloudflare and Shared Reading | 2026-12-07 – 2026-12-10 | Static build; deployed to Cloudflare Pages with `duole.vip` (12-08); admin moved to `admin.duole.vip`; Shared Reading and its lock live (12-08); shared-article pipeline live (12-09); Feishu alert on deploy failure (12-09); images moved to R2 (12-10); favourites (12-10) |
| M5 Polish | 2026-12-10 – 2026-12-12 | Chinese and English merged into one blog section; favourite buttons shown to every reader and unlocked with the author's password; coloured text in articles; overlapping contents entries fixed |
| M6 Project documentation | from 2026-12-19 | This set |

As of 2026-12-19: 56 commits in duole-ai-blog; 59 commits on the ai-daily remote, including the daily digest commits and 3 shared-article batch commits.

### 7.2 Planned work

| When | What |
|---|---|
| After 2026-12-24 | Once R2 has proved stable, delete Vercel Blob and the static-build code that copies Blob images |
| March 2027 | Phase three: the X crawler, run for 2–3 batches outside mainland China |
| Early April 2027 | Buffer: fix problems, set up the proxy on the computer, final check of upload, deployment and alerts before the author moves back to mainland China |
| First week after the move | Test in mainland China: main site, `/share/`, admin sign-in, publishing, image upload; decide whether the admin area must move to Cloudflare too |
| Undecided | SEO, RSS, AI question answering over the author's articles, front-end tests |

## 8. Quality assurance and configuration management

GB/T 8567 gives quality assurance and configuration management plans their own volumes. Here only the key points are recorded; the practice is in 10 Development Guide.

**Quality assurance**

- Core logic of the backend and ai-daily is unit-tested with pytest, external dependencies faked
- Design documents list "what to test"; implementation covers each point
- Changes touching security or production data are tested before release and checked with `curl` or a browser afterwards
- There are no front-end automated tests yet; a known gap

**Configuration management**

- Code: Git and GitHub; the main branch is protected by process (feature branches, release on merge)
- A tag is kept before a major change (e.g. `vercel-final`), and a full backup before risky operations
- Configuration: application settings live in the repository (`.env.example`, `config/*.toml`); secrets live only in GitHub Secrets, platform environment variables and untracked local `.env` files
- Documents: when a design changes, its status line and decision record are updated with it

## 9. Risk management

| Risk | Likelihood | Impact | Response |
|---|---|---|---|
| Slow or blocked access from mainland China | Medium | High | Public site on Cloudflare under our own domain; VPN as fallback for the admin area, which can move to Cloudflare if needed |
| Copyright complaint about a shared article | Low | Medium | Password lock, copyright notice, link to the original; set `hidden: true` on request |
| Shared-article text leaking (repository, logs, search, cache) | Low | High | Text only in the private repository; opaque IDs in URLs; titles never logged; `no-store` from the middleware; `curl` checks of bypass paths after release |
| Free-tier terms change or limits run out | Low | Medium | One-command export (database plus images) that restores on a new server |
| Sleeping Render instance slows builds | High | Low | Builds wait up to 3 minutes for it to wake; deployment runs in the background and readers are unaffected |
| Model spending runs away | Low | Medium | A dedicated key with a spending cap at the provider; monthly token estimate in code, degrading when exceeded |
| A source changes its API or blocks scraping | Medium | Low | One failing source does not stop the run and is named on the card; unstable sources are disabled |
| The X secondary account is banned | Medium | Low | Only the X source is affected; sign in with another account |
| A secret leaks | Low | High | No secrets in the public repository; tokens with least privilege; documented rotation steps (see 12 Operations Manual) |

## 10. Documentation plan

| Phase | Documents |
|---|---|
| Initiation | 01 Project Plan |
| Requirements | 02 Software Requirements Specification |
| Design | 03 High-Level Design, 04 Database Design, 05 Interface Design, 06 UI Design, 07 Detailed Design |
| Testing | 08 Test Case Specification, 09 Requirements Traceability Matrix |
| Release and operations | 10 Development Guide, 11 Deployment Guide, 12 Operations Manual |
| Closure and delivery | 13 Project Summary Report, 14 Product Overview, 15 User Manual, 16 Glossary |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
