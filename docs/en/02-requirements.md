# 02 Software Requirements Specification

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-02 |
| Version | 1.3 |
| Date | 2026-12-19 |
| Chinese version | [../zh/02-requirements.md](../zh/02-requirements.md) (authoritative) |

> This specification is written as-built (see [00 Overview](00-overview.md) §1). Every requirement carries a **status**: implemented, partly implemented or not implemented. Requirements not yet implemented stay here as future work.

## 1. Introduction

### 1.1 Purpose

To define what the system must do (functional requirements), how well it must do it (non-functional requirements) and what limits it (constraints). The design documents (03–07) and the test cases (08) refer to the IDs defined here; 09 Requirements Traceability Matrix links them.

### 1.2 Scope

The six subsystems of [00 Overview](00-overview.md) §2: public blog (BLOG), admin (ADM), Shared Reading (SHR), AI Daily (DLY), shared-article pipeline (PIP), deployment and operations (OPS). The backend API is not a subsystem of its own; its requirements appear under BLOG and ADM.

### 1.3 Terms

As defined in 16 Glossary. The ones used most here:

| Term | Meaning |
|---|---|
| Author | The site's only writer and manager, the only person who can sign in to the admin area |
| Visitor | Someone who reads public content without signing in |
| Shared reader | Someone the author has given the shared password, who can enter Shared Reading |
| Article | An article the author wrote, in Chinese or English |
| Shared article | An outside article in Shared Reading, produced by ai-daily and never stored in the database |
| Batch | One set of shared articles from ai-daily, at most one every three days |
| Draft / Published | The only two states of an article or project |

### 1.4 Priorities

| Priority | Meaning |
|---|---|
| Must | Without it the system misses its goals |
| Should | Important, but can come later or has a workaround |
| Could | Nice to have |

## 2. Overall description

### 2.1 Product positioning

A single-author AI engineering blog that is also a job-search portfolio. The public part lets visitors and interviewers get to know the author; the admin area makes writing easy; Shared Reading and AI Daily help the author keep up with the AI field.

### 2.2 System context

```mermaid
flowchart LR
    V([Visitor]) -->|reads| PUB[Public blog<br/>duole.vip]
    R([Shared reader]) -->|enters shared password| SHR[Shared Reading<br/>duole.vip/share/]
    A([Author]) -->|manages content| ADM[Admin<br/>admin.duole.vip]
    A -->|reads, favourites| SHR
    A -->|reads in Feishu| FS[Feishu group]
    ADM --> API[Backend API]
    API --> DB[(PostgreSQL)]
    ADM -->|uploads images directly| R2[(Image storage)]
    SRC[Outside sources<br/>papers, blogs, communities] --> AID[ai-daily]
    AID -->|model calls| LLM[Language model service]
    AID -->|digest, alerts| FS
    AID -->|article files, deploy trigger| CI[Deployment pipeline]
    API -->|content at build time| CI
    CI -->|publishes static files| PUB
    CI -->|failure alert| FS
```

### 2.3 User roles

| Role | How many | Can | Cannot |
|---|---|---|---|
| Visitor | Anyone | Read articles, series, projects and the résumé; search the site; switch theme | Enter the admin area or Shared Reading |
| Shared reader | A few (the author's friends) | Read, filter and search shared articles; see favourite marks | Change favourites; enter the admin area |
| Author | 1 | All of the above; manage all content; favourite shared articles; edit shared-article files; operate the system | — |

Non-human actors:

| Actor | Description |
|---|---|
| GitHub Actions schedules | Run the digest, check for a batch, redeploy the static site every day |
| Feishu group bot | Receives digests, batch cards and alerts |
| Outside sources | Paper sites, official blogs, engineering communities, Hacker News |
| Language model service | Scoring, summaries, review, translation, tagging |

### 2.4 Operating environment

| Part | Environment |
|---|---|
| Readers | Current desktop and mobile browsers (recent Chrome, Edge, Safari, Firefox) |
| Public blog, Shared Reading | Cloudflare Pages (static files + Pages Functions) |
| Admin | Vercel (Next.js server) |
| Backend | Render (Python 3.12, FastAPI) |
| Data | Neon PostgreSQL, Cloudflare R2, Cloudflare D1 |
| ai-daily | GitHub Actions (Ubuntu, Python 3.12) |

### 2.5 Operating scenarios

| ID | Scenario | What happens |
|---|---|---|
| S1 | A visitor browses | The visitor opens `duole.vip`, goes from the home page to the blog, filters by a tag, reads an article, follows its series to the next one and searches another topic with Ctrl K. The backend is never called |
| S2 | The author publishes | The author signs in, creates an article, writes Markdown with the toolbar, inserts an image (uploaded straight to image storage), previews, picks tags and a series, and publishes. After a manual deploy, or the automatic one early next morning, it is on the static site |
| S3 | The morning digest | At 08:17 the schedule starts, collects from every source, de-duplicates, pre-filters and scores, picks at most 10, writes Chinese summaries, posts the Feishu card before 08:30 and commits the archive back to the repository |
| S4 | A shared-article batch | At 09:17 the schedule checks whether three days have passed since the last batch. If so it takes 30 from the candidate pool, reads their full text, reviews them, selects at most 10, translates the English ones, commits the files, triggers a blog deploy and posts a Feishu card. Minutes later the new articles are live |
| S5 | The author reads and favourites | The author opens `/share/`, enters the author password, reads the latest batch in Chinese or English and favourites the good ones. A favourite stays on the site beyond six months |
| S6 | A deployment fails | A deploy fails because the backend did not wake; the Feishu group gets a red alert and the site keeps the previous version. The author re-runs the workflow |

### 2.6 Constraints

| ID | Constraint | Source |
|---|---|---|
| CON-01 | Single-author personal site: no multiple authors, submissions, review or comments | Direction set on 2026-11-05 |
| CON-02 | Free tiers only for hosting, database and deployment | Cost goal G6 |
| CON-03 | `duole-ai-blog` is public: no secrets, no shared-article content, and its Actions logs are public too | The portfolio needs public code |
| CON-04 | No ICP filing, no mainland servers | Personal site; slower mainland access accepted |
| CON-05 | Vercel Hobby is for personal, non-commercial use only | Platform terms |
| CON-06 | The shared-article file format is defined by `docs/design/share.md` §6 and changed in both repositories together | Both sides validate the same format |
| CON-07 | Papers: translate only title and abstract | arXiv's default licence does not allow redistributing full text |
| CON-08 | Articles and projects are either draft or published | Single author; no review needed |

### 2.7 Assumptions and dependencies

- The free tiers of Cloudflare, Vercel, Render, Neon and GitHub stay available for the foreseeable future.
- Sources keep their current access methods; a change affects only that source.
- The model service offers an OpenAI-compatible API.
- The author handles every account, secret and console operation.

## 3. Use cases

### 3.1 Use case diagram

```mermaid
flowchart LR
    V([Visitor])
    R([Shared reader])
    A([Author])
    T([Schedule])

    subgraph BLOG[Public blog]
      UC01(Browse the home page)
      UC02(Browse and filter articles)
      UC03(Read an article)
      UC04(Browse series, projects, résumé)
      UC05(Search the site)
      UC06(Switch theme)
    end
    subgraph ADM[Admin]
      UC10(Sign in and out)
      UC11(Manage articles)
      UC12(Upload images)
      UC13(Manage projects, series, tags, résumé)
      UC14(Change password)
    end
    subgraph SHR[Shared Reading]
      UC20(Enter with a password)
      UC21(Browse, filter, search shared articles)
      UC22(Read a shared article)
      UC23(Favourite a shared article)
    end
    subgraph AID[ai-daily and operations]
      UC30(Produce and post the digest)
      UC31(Produce a batch)
      UC32(Deploy the static site)
      UC33(Send a failure alert)
      UC34(Export a backup)
      UC35(Edit a shared article by hand)
    end

    V --- UC01 & UC02 & UC03 & UC04 & UC05 & UC06
    R --- UC20 & UC21 & UC22
    A --- UC10 & UC11 & UC12 & UC13 & UC14
    A --- UC20 & UC23 & UC34 & UC35
    T --- UC30 & UC31 & UC32 & UC33
```

The author can also do everything a visitor or shared reader can; those links are not repeated.

### 3.2 Main use cases

**UC11 Manage articles**

| Item | Content |
|---|---|
| Actor | Author |
| Precondition | Signed in to the admin area |
| Main flow | 1. Open the article list → 2. Create or edit → 3. Write Markdown in the editor, with preview → 4. Fill in title, summary, language, tags, series and position, publication date, slug → 5. Save as draft or publish → 6. The system confirms the save |
| Alternatives | 4a. Slug left empty: the system generates `post-YYYYMMDD-xxxx`; 4b. Slug malformed or taken: an error is shown and nothing is saved; 4c. Article and series languages differ: an error is shown; deleting asks for confirmation first |
| Postcondition | The admin site's cache is invalidated at once; the static site updates at the next deploy |

**UC20 Enter Shared Reading with a password**

| Item | Content |
|---|---|
| Actor | Shared reader, author |
| Precondition | The author has set the shared password in Cloudflare |
| Main flow | 1. Click "Shared Reading" in the navigation → 2. Not signed in: taken to the password page, which shows the copyright notice → 3. Enter the password → 4. Correct: back to the page originally requested |
| Alternatives | 3a. Wrong password: "wrong password"; 3b. Too many attempts within 10 seconds: "too many attempts"; 3c. No password configured: "no password has been set" |
| Postcondition | The browser stays signed in: 30 days with the shared password, 7 days with the author password |

**UC31 Produce a batch**

| Item | Content |
|---|---|
| Actor | Schedule (daily at 09:17), author (manual run) |
| Precondition | The candidate pool has entries |
| Main flow | 1. Exit if less than three days since the last batch → 2. Take 30 → 3. Fetch full text → 4. Model review, select at most 10 → 5. Detect language, translate English → 6. Tag → 7. Write and commit the files → 8. Trigger a blog deploy → 9. Post a Feishu card |
| Alternatives | 4a. Nothing passes the bar: no batch is published and a grey "no new articles" card is posted; 5a. One translation fails: that article is published in English only and marked; 5b. The month's translation budget is used up: the rest are published as Chinese summaries only; any program error: a red alert |
| Postcondition | The new shared articles go live within minutes |

## 4. Functional requirements

### 4.1 Public blog (BLOG)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-BLOG-01 | The home page shows the author's title and tagline, an animated agent-flow diagram, projects, the latest articles (Chinese and English together) and a way to get in touch | Must | Implemented |
| FR-BLOG-02 | The blog list shows only published articles, newest first; it can be filtered by language (all / Chinese / English) and by tag, and is paginated | Must | Implemented |
| FR-BLOG-03 | The article page renders Markdown: GitHub extensions (tables, task lists, etc.), code highlighting, one-click code copy; when the body uses `#`, every heading moves down one level, and a first `#` repeating the page title is dropped | Must | Implemented |
| FR-BLOG-04 | The article page has a table of contents and reading progress; on narrow screens the contents move into a bottom sheet | Should | Implemented |
| FR-BLOG-05 | For an article in a series, its position and the previous/next article are shown (published articles only) | Should | Implemented |
| FR-BLOG-06 | Up to 2 related articles at the bottom: same language, sharing tags, most shared tags first | Should | Implemented |
| FR-BLOG-07 | The author's articles may contain a little HTML: coloured text, underline, highlight, superscript and subscript; colours stay readable in both themes; all other HTML is removed | Could | Implemented |
| FR-BLOG-08 | `/english` lists English articles, equivalent to the blog's English filter | Should | Implemented |
| FR-BLOG-09 | The series list shows only series with at least one published article; a series page lists its articles in the author's order | Should | Implemented |
| FR-BLOG-10 | Project list and project detail | Must | Implemented |
| FR-BLOG-11 | Résumé page: name, title, bio, contact, experience, skills, education | Must | Implemented |
| FR-BLOG-12 | Site search: a `/search` page and a Ctrl/⌘ + K command palette over Chinese and English articles and projects; the static site searches a build-time index in the browser, and that index never contains shared articles | Must | Implemented |
| FR-BLOG-13 | Dark and light themes, dark by default, the reader's choice remembered | Should | Implemented |
| FR-BLOG-14 | An article without a cover image gets a generated monochrome line-art cover | Could | Implemented |
| FR-BLOG-15 | A 404 page for missing pages and an error page for failures | Must | Implemented |
| FR-BLOG-16 | The public site may be indexed by search engines but not by AI-training crawlers; the server build on Vercel may not be indexed at all | Should | Implemented |
| FR-BLOG-17 | RSS and sitemap | Should | Not implemented |
| FR-BLOG-18 | AI question answering over the author's own articles | Could | Not implemented |

### 4.2 Admin (ADM)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-ADM-01 | The author signs in with email and password; the session lives in an HttpOnly cookie, valid for 7 days by default; the author can sign out | Must | Implemented |
| FR-ADM-02 | On first start, if the database has no author, the backend creates one from configuration; an existing author is never overwritten | Must | Implemented |
| FR-ADM-03 | The author can change the password, at least 8 characters; a restart does not reset it | Must | Implemented |
| FR-ADM-04 | The dashboard shows the number of articles, the number of projects and total reading time | Could | Implemented |
| FR-ADM-05 | The article list includes both languages and drafts; articles can be created, edited, deleted (after confirmation), published or returned to draft; saves and deletes are confirmed with a notice | Must | Implemented |
| FR-ADM-06 | Article editor: Markdown toolbar and preview (rendered by the same rules as the public page); fields for title, summary, language, tags, series and position, publication date, slug | Must | Implemented |
| FR-ADM-07 | Slug rules: lowercase letters, digits and hyphens only; generated as `post-YYYYMMDD-xxxx` when left empty; an error when taken; error messages in Chinese | Must | Implemented |
| FR-ADM-08 | An empty publication date means the day of publishing | Should | Implemented |
| FR-ADM-09 | Image upload: the browser sends the file straight to image storage, not through the backend; the upload URL is valid for 5 minutes and fixes the image type and size | Must | Implemented |
| FR-ADM-10 | Project management: create, edit, delete, publication state, cover image | Must | Implemented |
| FR-ADM-11 | Tag management: create, rename, delete | Must | Implemented |
| FR-ADM-12 | Series management: create, edit, delete, order; a series' language cannot change while it holds articles in another language; deleting a series keeps its articles and only takes them out | Should | Implemented |
| FR-ADM-13 | Résumé editing | Must | Implemented |
| FR-ADM-14 | After a content change, the admin site's page cache is invalidated at once | Should | Implemented |

### 4.3 Shared Reading (SHR)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-SHR-01 | The navigation has a "Shared Reading" item on the static site only; the Vercel build has no such section and returns 404 | Must | Implemented |
| FR-SHR-02 | The password page is public, shows a copyright notice and a password field, and contains no shared content; it distinguishes wrong password, too many attempts and no password configured | Must | Implemented |
| FR-SHR-03 | The lock works on the server: when not signed in, a browser asking for a page is sent to the password page and any other request (page data, search index) gets 401; no way of writing the path gets around it | Must | Implemented |
| FR-SHR-04 | Two passwords: the shared password for shared readers, remembered for 30 days; the author password for the author only, remembered for 7 days. Changing the shared password signs out everyone who used it | Must | Implemented |
| FR-SHR-05 | The list is grouped by batch, newest first; each entry shows the Chinese title (plus the original title for English articles), source, author, tags, a one-sentence summary and a full-text marker | Must | Implemented |
| FR-SHR-06 | The list can be filtered by source type (paper / lab blog / Hacker News / X / Chinese community) and by tag | Should | Implemented |
| FR-SHR-07 | Shared-article search covers only shared articles (title, summary, body) and is completely separate from site search | Should | Implemented |
| FR-SHR-08 | Article page: English articles switch between Chinese and English, Chinese by default, the choice remembered, no request on switching; papers show title and abstract with links to the arXiv abstract page, HTML version and PDF; summary-only articles point the reader to the original; failed translations show English only with a notice | Must | Implemented |
| FR-SHR-09 | An X thread is shown post by post, each with its own language switch | Could | Implemented (its source, the X crawler, is not) |
| FR-SHR-10 | The article page has the original link, contents, previous/next within the batch and a copyright notice at the bottom; images load from the original site, lazily, with a placeholder when they fail; images whose address expires (掘金) are copied and need the password like the articles | Should | Implemented |
| FR-SHR-11 | Raw HTML in a shared article's Markdown is never rendered | Must | Implemented |
| FR-SHR-12 | Favourites: the author can add and remove them; shared readers see the marks and can filter by them but not change them — the button opens an author-password unlock dialog, and once unlocked the action completes by itself; the author can step back to reader identity | Should | Implemented |
| FR-SHR-13 | The site keeps only shared articles whose batch date is within the last six months; favourites stay for good; `hidden` articles never go live | Must | Implemented |
| FR-SHR-14 | Without real shared articles the build uses fictional samples from the repository and the page says it is showing sample data | Should | Implemented |
| FR-SHR-15 | Shared articles are never indexed by search engines and never appear on the home page, the blog list or site search | Must | Implemented |
| FR-SHR-16 | Deleting: the author can delete a poor shared article from the site, after a confirmation; it stops showing at once, gets no page from the next deployment on, and is never picked again; favourites can be deleted too | Should | Implemented |

### 4.4 AI Daily (DLY)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-DLY-01 | Runs automatically at 08:17 Beijing time and arrives before 08:30; can be re-run for a given date; has a dry run (no posting, no state written) | Must | Partly: GitHub's schedule often starts hours late, so arrival before 08:30 is not met (12 §1.2) |
| FR-DLY-02 | For posting date D the window is [D-2 22:00, D-1 22:00); when the publication time is missing or clearly wrong, the first time the item was seen is used | Must | Implemented |
| FR-DLY-03 | Collects from the sources in the configuration file — currently 14 configured, 13 enabled — covering papers, official blogs, engineering practice, Chinese communities and Hacker News; one failing source does not stop the run | Must | Implemented |
| FR-DLY-04 | De-duplication by normalised URL, arXiv ID and title fingerprint; for the same event the official post or paper wins; posting records kept for 60 days; re-running a day does not treat that day's own posts as duplicates | Must | Implemented |
| FR-DLY-05 | Rule pre-filter: arXiv keeps only papers also on HF Daily Papers or matching keywords; Hacker News needs ≥ 100 points and an AI connection; at most 150 after the pre-filter | Must | Implemented |
| FR-DLY-06 | The model scores relevance, depth and novelty; total = 0.4 × relevance + 0.3 × depth + 0.3 × novelty; ≥ 6.5 qualifies, at most 10, with a cap per group; a malformed reply is retried once | Must | Implemented |
| FR-DLY-07 | A Chinese one-sentence summary of at most 60 characters for each pick; titles stay in their original language | Must | Implemented |
| FR-DLY-08 | A Feishu card every day without fail: the digest, "no high-quality updates today" or a red alert; the webhook is signed | Must | Implemented |
| FR-DLY-09 | Each day's result is written as a Markdown archive (including filtered-out candidates and each source's result) and committed with the state files | Should | Implemented |
| FR-DLY-10 | When some sources fail the digest still goes out and names them at the bottom; when all sources fail, the model is unavailable or the program crashes, a red alert is sent | Must | Implemented |
| FR-DLY-11 | Sources, focus areas, weights and thresholds are set in configuration files, not code | Should | Implemented |

### 4.5 Shared-article pipeline (PIP)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-PIP-01 | After each digest, scored candidates with a total ≥ 6.0 go into the candidate pool; entries are kept 9 days; articles already on the site are not added; a failure here does not affect the digest | Must | Implemented |
| FR-PIP-02 | Checked daily at 09:17; a new batch only when three days have passed since the last; the first batch waits until the pool is three days old; a batch can be forced by hand; never runs at the same time as the digest | Must | Implemented |
| FR-PIP-03 | Shortlist: the top 30 by digest total, at most 6 of them papers | Must | Implemented |
| FR-PIP-04 | Full text is extracted as Markdown, keeping headings, lists, code, tables, images and links; under 500 characters, paywalls and empty shells count as failures and are not reviewed; requests to the same site are 1.5 seconds apart | Must | Implemented |
| FR-PIP-05 | Selection review: the model reads the body and scores frontier value, readability, depth, insight and relevance; marketing, funding and personnel news, roundups and reposts are vetoed; a total ≥ 7.5 (papers ≥ 8.0) qualifies, at most 10; at most 2 papers, 5 from Chinese communities and 3 from X | Must | Implemented |
| FR-PIP-06 | Text more than half Chinese is not translated; English full text is translated into Chinese; papers only have title and abstract translated | Must | Implemented |
| FR-PIP-07 | Translation keeps code, formulas, link and image URLs unchanged and leaves proper names in English; the result is checked, retried and split smaller on mismatch, and if it still fails the article is published in English only and marked | Must | Implemented |
| FR-PIP-08 | Translation usage is tracked per month; once over budget the remaining articles are published as Chinese summaries only, and the card says so | Should | Implemented |
| FR-PIP-09 | Each article gets 1–3 tags from a controlled tag list | Should | Implemented |
| FR-PIP-10 | Files are written in the agreed format and checked against the blog's rules first; a file the author marked `reviewed: true` is never overwritten | Must | Implemented |
| FR-PIP-11 | After committing, a blog deploy is triggered; a push of hand-edited shared-article files triggers one too | Must | Implemented |
| FR-PIP-12 | Feishu cards: on success the new articles are listed; when nothing passes, a grey card; on failure, a red card | Must | Implemented |
| FR-PIP-13 | Each batch's review (picked, vetoed and below-the-bar articles, with reasons) is written to a batch log | Should | Implemented |
| FR-PIP-14 | Given articles can be re-translated without producing a new batch | Could | Implemented |
| FR-PIP-15 | X crawler: on the author's computer, visit allow-listed accounts daily and feed high-engagement posts and threads into the candidates; alert on failure | Should | Not implemented (phase three) |

### 4.6 Deployment and operations (OPS)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-OPS-01 | The static site is built and deployed on a push to main, daily at 03:23 Beijing time, by hand, and on a shared-article update notice; two deploys never overlap | Must | Implemented |
| FR-OPS-02 | The backend is woken before the build, waiting up to 3 minutes | Must | Implemented |
| FR-OPS-03 | The build pulls shared articles with a read-only token, never committing or printing their content; without the token it builds from the samples | Must | Implemented |
| FR-OPS-04 | The build reads the favourites and the deleted articles; when configured but unreadable the deploy stops, so favourites are not taken offline and deleted articles do not come back | Must | Implemented |
| FR-OPS-05 | A failed, cancelled or timed-out deploy sends a red Feishu alert with a link to the run; the card can be tested by hand | Should | Implemented |
| FR-OPS-06 | The admin site (Vercel) and backend (Render) deploy automatically after a push to main | Must | Implemented |
| FR-OPS-07 | The backend creates its tables and runs incremental migrations at start-up | Must | Implemented |
| FR-OPS-08 | One command exports production data (database, referenced images and a manifest) that restores on a new server | Should | Implemented |
| FR-OPS-09 | Once R2 has proved stable, remove Vercel Blob and the build code that copies Blob images | Could | Not implemented (planned after 2026-12-24) |

## 5. External interface requirements

### 5.1 User interface

- A refined, restrained look: near-black background, large serif headings, generated monochrome line-art covers, very few accent colours.
- Works on wide screens and phones: under 600px the navigation folds into a menu button; under 900px the contents move into a bottom sheet.
- The admin interface is entirely in Chinese; public-site text follows the page's language.
- Screens are detailed in 06 UI Design.

### 5.2 Software interfaces

| Counterpart | Use | Means |
|---|---|---|
| Backend REST API | Admin reads and writes; static build reads | HTTPS + JSON under `/api/v1` |
| PostgreSQL (Neon) | Articles, projects, series, tags, résumé, author account | Async driver asyncpg |
| Cloudflare R2 | Images | S3-compatible presigned PUT |
| Cloudflare D1 | Shared-article favourites | Pages Functions binding; read through the API at build time |
| GitHub | Deploy triggers, pulling private shared articles, committing archives | Actions, `repository_dispatch`, read-only token |
| Feishu bot | Digests and alerts | Signed webhook |
| Language model service | Scoring, summaries, review, translation, tagging | OpenAI-compatible API |
| Outside sources | Candidate articles | RSS, JSON APIs, web pages |

Detailed definitions are in 05 Interface Design.

### 5.3 Interface between the two repositories

Shared articles are exchanged as Markdown files: ai-daily writes `site/share/YYYY/MM/<id>.md` (and the English original `<id>.en.md`), and the blog reads them at build time. The format is defined by `docs/design/share.md` §6 (CON-06).

## 6. Data requirements

| Data | Where | Retention |
|---|---|---|
| Author account | PostgreSQL | Long term |
| Articles, projects, series, tags, résumé | PostgreSQL | Long term |
| Images | R2 | Long term |
| Shared-article text | ai-daily repository (private) | Long term in the repository; six months on the site, favourites for good |
| Favourites | D1 | Long term |
| Digest posting records | ai-daily `state/` | 60 days |
| Candidate pool | ai-daily `state/` | 9 days |
| Digest and batch archives | ai-daily `archive/` | Long term |
| Backups | A backup folder outside the repository | Managed by the author |

Details are in 04 Database Design.

## 7. Non-functional requirements

### 7.1 Performance

| ID | Requirement | Status |
|---|---|---|
| NFR-PERF-01 | Public pages are static files served from a CDN and never call the backend | Implemented |
| NFR-PERF-02 | While the backend sleeps, the first admin request may wait about a minute for it to wake; accepted | Implemented (accepted) |
| NFR-PERF-03 | About 3 minutes from a manual deploy to live | Implemented |

### 7.2 Availability and reliability

| ID | Requirement | Status |
|---|---|---|
| NFR-AVL-01 | The public site stays readable when the backend or admin site is down | Implemented |
| NFR-AVL-02 | A failed deploy leaves the last successful version live; Cloudflare offers one-click rollback | Implemented |
| NFR-AVL-03 | The digest posts a card every day; a missing card means something broke | Partly: every run posts a card, but when the schedule slips into the next day, that day has no card and no alert (2026-12-01, 12-15; 12 §1.2) |
| NFR-AVL-04 | One failing source, full-text fetch or translation does not affect the whole batch | Implemented |

### 7.3 Regional access

| ID | Requirement | Status |
|---|---|---|
| NFR-ACC-01 | The public site uses its own domain and opens both in mainland China and abroad, not relying on `vercel.app`, which is blocked in the mainland | Implemented; real mainland speed to be measured after the author moves back |
| NFR-ACC-02 | The admin site uses its own subdomain `admin.duole.vip`; if it cannot be reached from the mainland, a VPN is the fallback, and if necessary it moves to Cloudflare as a whole | Partly implemented (the fallback plan is not built) |

### 7.4 Security

| ID | Requirement | Status |
|---|---|---|
| NFR-SEC-01 | Secrets never enter the repository; they live only in GitHub Secrets, platform environment variables and untracked local files | Implemented |
| NFR-SEC-02 | The JWT signing key is at least 32 characters and the backend refuses to start without a strong one; the author's initial password is at least 12 characters | Implemented |
| NFR-SEC-03 | The session cookie is HttpOnly and Secure in production; the admin site forwards `/api/v1` on its own domain to the backend, so no cross-origin requests are needed | Implemented |
| NFR-SEC-04 | Every write endpoint is author-only | Implemented |
| NFR-SEC-05 | Shared Reading lock: paths are normalised before the check (against encoding tricks); cookies are HMAC-signed with a key that includes the password; passwords are compared in constant time; with no password configured everything stays locked | Implemented |
| NFR-SEC-06 | Rate limit on the Shared Reading sign-in: more than 4 attempts from one IP within 10 seconds blocks it for 10 seconds | Implemented |
| NFR-SEC-07 | Upload URLs are valid for 5 minutes with type and size signed in; image storage accepts uploads only from the admin domain and local development | Implemented |
| NFR-SEC-08 | Markdown output is sanitised: the author's articles allow only whitelisted HTML; shared articles render no raw HTML | Implemented |
| NFR-SEC-09 | Every token has least privilege (e.g. the deploy token can only edit Pages and read D1; the token that pulls shared articles can only read one repository) | Implemented |
| NFR-SEC-10 | Rate limit on the admin sign-in against brute force | Not implemented (known gap) |

### 7.5 Privacy and copyright

| ID | Requirement | Status |
|---|---|---|
| NFR-PRV-01 | Shared-article text exists only in the private repository and behind the lock; the public repository's Actions logs never show a shared-article title; URLs use opaque IDs | Implemented |
| NFR-PRV-02 | Every shared article carries a copyright notice and a link to the original, and can be taken down when its author asks | Implemented |
| NFR-PRV-03 | Data exports contain the author's email and password hash and may not be saved inside the repository | Implemented |

### 7.6 Maintainability and portability

| ID | Requirement | Status |
|---|---|---|
| NFR-MNT-01 | Tunable parameters live in configuration files (`.env`, `config/*.toml`), not code | Implemented |
| NFR-MNT-02 | ai-daily's core flow is a set of pure modules (no environment variables, no Git) that can move to another system | Implemented |
| NFR-MNT-03 | The backend and ai-daily have automated tests with external dependencies faked | Implemented |
| NFR-MNT-04 | The front end has automated tests | Not implemented |
| NFR-MNT-05 | Both repositories validate the shared-article format, tested with the same samples | Implemented |
| NFR-PRT-01 | Data can be exported and restored on any PostgreSQL | Implemented |

### 7.7 Cost and capacity

| ID | Requirement | Status |
|---|---|---|
| NFR-CST-01 | Running cost is zero apart from the domain and model usage | Implemented |
| NFR-CST-02 | Shared-article translation stays within ¥50 a month | Implemented |
| NFR-CAP-01 | A static deploy stays below Cloudflare Pages' limit of 20,000 files (kept there by the six-month retention) | Implemented |
| NFR-CAP-02 | ai-daily's Actions usage stays within the private repository's 2,000 free minutes a month | Implemented |

### 7.8 Observability

| ID | Requirement | Status |
|---|---|---|
| NFR-OBS-01 | Failed deploys, digests and batches all send a red Feishu alert with a link to the run | Implemented |
| NFR-OBS-02 | Digests and batches have Markdown archives, so the selection can be reviewed afterwards | Implemented |

## 8. Summary

| Subsystem | Functional requirements | Implemented | Partly / not implemented |
|---|---|---|---|
| BLOG | 18 | 16 | 2 (RSS and sitemap, AI Q&A) |
| ADM | 14 | 14 | 0 |
| SHR | 16 | 16 | 0 (FR-SHR-09's content depends on the X crawler) |
| DLY | 11 | 10 | 1 (arrival before 08:30) |
| PIP | 15 | 14 | 1 (X crawler) |
| OPS | 9 | 8 | 1 (remove Vercel Blob) |
| Total | 83 | 78 | 5 |

There are 34 non-functional requirements. Not complete: NFR-ACC-02 and NFR-AVL-03 (partly), NFR-SEC-10 and NFR-MNT-04; the mainland measurement for NFR-ACC-01 waits until the author moves back.

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
| 1.1 | 2026-12-20 | After checking GitHub's run history, FR-DLY-01 and NFR-AVL-03 are now partly implemented |
| 1.2 | 2026-12-29 | Added FR-SHR-16 (deleting shared articles) |
| 1.3 | 2026-12-29 | FR-SHR-10 covers images whose address expires |
