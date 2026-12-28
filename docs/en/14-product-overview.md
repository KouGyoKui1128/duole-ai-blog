# 14 Product Overview

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-14 |
| Version | 1.0 |
| Date | 2026-12-20 |
| Chinese original | [../zh/14-product-overview.md](../zh/14-product-overview.md) |

> For anyone meeting the project for the first time, such as visitors and interviewers: what it is, what it does, and what is worth a look technically. The first three chapters need no technical background. Screenshots are of the live site on 2026-12-20, in the default dark theme; the site's interface is in Chinese.

## 1. What it is

**DuoLe AI Blog** is an AI technology blog written and run by one person, and also the author's job-search portfolio.

- **For visitors**: a quiet, readable technical blog about building projects with AI. At `https://duole.vip`.
- **For the author**: an admin for writing articles whenever, plus two "assistants" that work every day: one picks the AI articles worth reading and posts them to a Feishu group each morning (AI Daily); the other selects a batch of outside articles every 3 days, translates them into Chinese and puts them in a reading area only the author and friends can open (好文共享, shared reading).
- **For interviewers**: a complete system where one person built the front end, back end, database, deployment, operations and the LLM application, running at almost no cost, with a full document set written to Chinese delivery standards.

## 2. Who uses it

| User | What they can do | Sign-in |
|---|---|---|
| Visitor | Read articles, read series in order, see projects and resume, search the site, switch dark/light | None |
| Shared-reading reader (the author's friends) | Read the selected outside articles and their Chinese translations, search, filter by source, see which ones the author favourited | The shared password |
| The author | All of the above; write and manage content in the admin; favourite shared articles; read the digest in Feishu | Admin account; the author's password for shared reading |

## 3. Features

### 3.1 Home

![Home page](../assets/home.png)

Below the large headline ("Building AI Agents, writing the process down") are a one-line introduction and two entry points (projects, resume). The animation on the right is an AI agent flow (START → plan → retrieve / tool_call → reflect → respond → END) whose nodes light up in turn, setting out the blog's theme. Latest articles follow below.

### 3.2 Blog

![Blog list](../assets/blog-list.png)

- Chinese and English articles share one section and can be filtered by language and tag, or searched by title and summary on the page.
- English articles are the author's own originals, not translations.
- Articles without a cover get a generated abstract one.

### 3.3 Reading an article

![Article page](../assets/article.png)

- **A centred reading column**: a width suited to long reading; code blocks with copy buttons; tables, coloured text and image captions.
- **Contents on the right**: click to jump, with the current section highlighted; on narrow screens it folds into a "contents and progress" button at the bottom.
- **A dot-matrix panel on the left**: like an LED display, it shows the current section, percentage read and minutes left; below it a small pixel game sends a robot to collect an item each time you finish a stretch.
- An article in a series shows "part N of M" and previous / next links.

### 3.4 Series

![Series](../assets/series.png)

The author arranges several articles in one language into a fixed reading order, such as a series on building a personal Feishu assistant. Series differ from tags: tags say what an article is about, a series says what to read first.

### 3.5 Search, theme, projects and resume

- **Search**: press `Ctrl K` on any page for a command palette that searches articles and projects as you type, or open the full search page. Search runs in the browser, with no wait for a server.
- **Dark / light**: dark by default, one click at top right to switch; the browser remembers the choice.
- **Projects, resume**: the pages are built; their content is still being prepared (13 §10).
- Readable on phones, tablets and desktops.

### 3.6 Shared reading (password required)

![Shared-reading password page](../assets/share-login.png)

`duole.vip/share/` is a private reading area. A password is required first, and the page carries a copyright note: the articles come from outside sites, are for personal study only and are not public.

Inside:

- Articles are grouped by batch, newest first; each has a Chinese title, the original title, source, tags and a one-line summary.
- Filter by source (papers, lab blogs, Hacker News, Chinese communities) and tag, or search.
- English articles switch between the Chinese translation and the English original; papers show only the abstract and links.
- Signed in with the author's own password, the author can favourite articles. Favourites stay for good; the rest go offline after 6 months.

The content is under copyright, so no screenshot is shown here.

### 3.7 Admin (author only)

![Admin sign-in](../assets/admin-login.png)

`admin.duole.vip` is the author's writing desk:

- **Writing**: a Markdown editor with a toolbar (headings, bold, lists, code blocks, links and more) and shortcuts; an edit / preview toggle whose preview matches the live site exactly; images upload in place and are stored in Cloudflare R2.
- **Content**: create, edit and delete articles, series, projects, tags and the resume; articles can be saved as drafts, published and withdrawn.
- **Account**: change password.

### 3.8 AI Daily (in Feishu)

Runs once a day: collects the previous day's articles from 13 sources including OpenAI, Anthropic, Hugging Face, arXiv, Hacker News and 机器之心 (Synced), removes duplicates, has a model score them for relevance, depth and novelty, picks at most 10, writes a one-line Chinese summary for each, and posts them as a card to the Feishu group.

Each day brings one of three cards: a digest with picks, "nothing high-quality today", or a red failure alert. The current known issue is that arrival times are unreliable; see 13 §10 item 1.

### 3.9 Shared-article pipeline (runs in the background)

Articles scored by the digest go into a candidate pool. Every 3 days:

1. Take the 30 highest-scoring candidates and fetch their full text;
2. A model reads each one and scores it for being cutting-edge, readable, deep, insightful and relevant, with veto conditions;
3. Pick at most 10 and translate the English ones in full into Chinese;
4. Write them as files, deploy them to shared reading automatically, and post "shared reading updated" to the Feishu group.

The author can edit any translation; edited ones are marked reviewed and never overwritten.

## 4. Technical highlights

For readers who want the details. The full design is in [03 High-Level Design](03-high-level-design.md).

### 4.1 Readers only touch static files

```mermaid
flowchart LR
    R[Reader] --> CF[Cloudflare<br/>static pages + images]
    A[Author] --> V[Admin on Vercel] --> API[Back end on Render] --> DB[(Neon PostgreSQL)]
    GH[GitHub Actions<br/>builds and schedules] -->|reads content| API
    GH -->|uploads| CF
    GH --> FS[Feishu group]
```

Every page of the public site is generated at build time, and readers' requests go only to Cloudflare, never to the back end or database. That one decision solves three problems:

- **Access from mainland China**: `vercel.app` is blocked there, so the public site moved to Cloudflare under its own domain;
- **A free back end that sleeps**: Render's free instance sleeps after 15 idle minutes, but readers never call it;
- **Privacy**: the full text of shared articles is not in the public repository; it is fetched from a private one at build time.

### 4.2 One codebase, two builds

The same Next.js code builds two sites: a static build (public site and shared reading) and a server build (admin). File names decide: `page.admin.tsx` goes only into the admin, `page.static.tsx` only into the static build. The admin build, which has no lock, does not contain the shared-reading routes at all.

### 4.3 A password lock at the edge

The shared-reading lock is middleware on Cloudflare Pages Functions, not a password box in the page (which cannot protect static files):

- The path is normalised before any decision, so spellings such as `/SHARE/` or `/%73hare/` cannot get past it;
- Cookies are HMAC-signed with a key that includes the password, so changing the password invalidates every old cookie;
- Sign-in is rate-limited by a WAF rule; locked responses carry `no-store` and `noindex`.

### 4.4 A testable LLM pipeline

- The core of the digest and the pipeline is a pure flow that reads no environment variables and touches no files or Git;
- Tests use recorded real web pages as input, with fake model, Feishu and GitHub, so all 292 tests run offline;
- Scoring criteria, thresholds and sources are configuration, so tuning needs no code change;
- The model is called through an OpenAI-compatible API, so the provider can change; translation has a monthly budget and falls back to summaries when it runs out.

### 4.5 Almost no running cost

Servers, database, deployment, image storage and scheduled jobs are all on free plans; only the domain and model usage are paid (13 §6).

### 4.6 Documents written to delivery standard

The 17 documents of this set are tailored from GB/T 8567-2006 and written in Chinese and English. Requirements, design and tests are cross-referenced by ID, and the traceability matrix is generated and checked by a script ([09](09-traceability-matrix.md)). The documents describe the system as built; while writing them, every statement was checked against the code and run history, and the problems found are recorded honestly (13 §7.3).

## 5. Technology

| Part | Technology |
|---|---|
| Front end | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Radix UI |
| Back end | Python 3.12, FastAPI, SQLAlchemy 2 (async), PostgreSQL |
| Shared-reading lock | Cloudflare Pages Functions, D1 |
| AI Daily and pipeline | Python 3.12, httpx, feedparser, trafilatura, an OpenAI-compatible API (DeepSeek) |
| Deployment | Cloudflare Pages, Vercel, Render, Neon, Cloudflare R2, GitHub Actions |
| Messaging | Feishu group bot |

## 6. Some numbers

As of 2026-12-20:

| Item | Count |
|---|---|
| Blog articles / series | 4 / 2 |
| Days with a digest | 26 (since 2026-11-23) |
| Shared articles | 25 in 3 batches |
| Automated tests | 379 (back end 79, ai-daily 292, deployment script 8), all passing |
| Code | About 17,000 lines (tests excluded) |
| Documents | 17, one set in each language |
| Monthly running cost | 0 apart from the domain and model usage |

## 7. Links

| Content | Address |
|---|---|
| Blog | https://duole.vip |
| Source code | The `duole-ai-blog` repository on GitHub (ai-daily is private) |
| Document overview | [00 Document Overview](00-overview.md) |
| Close-out summary | [13 Project Summary Report](13-project-summary.md) |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-20 | First edition |
