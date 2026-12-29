# 06 UI Design

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-06 |
| Version | 1.1 |
| Date | 2026-12-19 |
| Chinese version | [../zh/06-ui-design.md](../zh/06-ui-design.md) (authoritative) |

> Written as-built. The visual designs are `docs/design/duole-site.html` (public site), `docs/design/article-detail.html` (article page) and `docs/prototypes/duole-share-prototype.html` (Shared Reading); open them in a browser. Screenshots of the live site are in 14 Product Overview.

## 1. Design rules

### 1.1 Style

Refined and restrained, in the manner of Linear, Stripe Press and Vercel:

| Element | Rule |
|---|---|
| Background | Dark (near black) by default, light on request; the choice is kept in localStorage |
| Type | Large serif headings, sans-serif body, monospace code |
| Accent | Sparse: links, the current item and a few markers |
| Covers | Without an image, a monochrome line drawing generated from the tags or slug (six kinds: chain, graph, rings, loop, lines, bars); the same article always gets the same drawing, recoloured with the theme |
| Labels | Small capitals or short words; secondary information in grey |
| Motion | Little: the agent-flow animation on the home page, reading progress, hover feedback |

### 1.2 Breakpoints

| Width | Change |
|---|---|
| ≥ 900px | Article and shared-article pages show a right-hand rail (contents, progress, actions) |
| < 900px | The rail folds into a bottom button that opens a bottom sheet |
| < 600px | The top navigation folds into a menu button at the top right |

### 1.3 Interface language

- Public-site text follows the page's language: Chinese pages in Chinese; English article pages and `/english` in English (`SECTION_COPY` in `lib/article-language.ts`).
- The admin is entirely in Chinese, error messages included (such as the slug rule).
- Shared Reading's interface is in Chinese; the body switches between Chinese and English.

### 1.4 Shared components

| Component | Description |
|---|---|
| Top navigation | Site name `DuoLe` on the left; "Blog, Series, Projects, Résumé" in the middle, plus "Shared Reading" on the static site; search and theme switch on the right; a menu button on narrow screens |
| Command palette | Ctrl K (⌘K on a Mac) on any page; searches articles, projects and pages as you type; arrow keys to choose, Enter to go |
| Footer | Site information and links |
| Confirmation dialog | Shown before deleting in the admin; built on Radix Dialog |
| Notices | Bottom-right notices after saving, deleting or an error in the admin |

## 2. Screen list

### 2.1 Public blog

| ID | Screen | Path | Requirements |
|---|---|---|---|
| P01 | Home | `/` | FR-BLOG-01 |
| P02 | Blog list | `/blog` | FR-BLOG-02 |
| P03 | Article | `/blog/<slug>` (English articles `/english/<slug>`) | FR-BLOG-03–07 |
| P04 | English articles | `/english` | FR-BLOG-08 |
| P05 | Series list | `/series` | FR-BLOG-09 |
| P06 | Series | `/series/<slug>` | FR-BLOG-09 |
| P07 | Project list | `/projects` | FR-BLOG-10 |
| P08 | Project | `/projects/<slug>` | FR-BLOG-10 |
| P09 | Résumé | `/resume` | FR-BLOG-11 |
| P10 | Search | `/search` | FR-BLOG-12 |
| P11 | 404 / error | Any missing path | FR-BLOG-15 |

### 2.2 Shared Reading (static site only)

| ID | Screen | Path | Requirements |
|---|---|---|---|
| S01 | Password page | `/share-login/` | FR-SHR-02 |
| S02 | Shared-article list | `/share/` | FR-SHR-05–07, 12 |
| S03 | Shared article | `/share/<id>/` | FR-SHR-08–12 |

### 2.3 Admin (server build only)

| ID | Screen | Path | Requirements |
|---|---|---|---|
| A01 | Sign-in | `/admin/login` | FR-ADM-01 |
| A02 | Dashboard | `/admin` | FR-ADM-04 |
| A03 | Article list | `/admin/articles` | FR-ADM-05 |
| A04 | New article | `/admin/articles/new` | FR-ADM-06–09 |
| A05 | Edit article | `/admin/articles/<id>` | FR-ADM-06–09 |
| A06 | Series | `/admin/series` | FR-ADM-12 |
| A07 | Projects | `/admin/projects` | FR-ADM-10 |
| A08 | Tags | `/admin/tags` | FR-ADM-11 |
| A09 | Résumé | `/admin/resume` | FR-ADM-13 |
| A10 | Change password | `/admin/password` | FR-ADM-03 |

## 3. Screen flow

### 3.1 Public blog and Shared Reading

```mermaid
flowchart LR
    P01[Home] --> P02[Blog list]
    P01 --> P07[Project list]
    P01 --> P03[Article]
    P02 --> P03
    P02 -->|English filter| P04[English articles]
    P04 --> P03
    P03 -->|series previous / next| P03
    P03 -->|related articles| P03
    P03 --> P06[Series]
    P05[Series list] --> P06 --> P03
    P07 --> P08[Project]
    NAV{{Navigation}} --> P02 & P05 & P07 & P09[Résumé]
    NAV -->|Ctrl K| CP[Command palette] --> P03 & P08
    CP -->|all results| P10[Search] --> P03 & P08
    NAV -->|Shared Reading| GATE{Signed in?}
    GATE -->|no| S01[Password page] -->|correct password| S02
    GATE -->|yes| S02[Shared-article list] --> S03[Shared article]
    S03 -->|previous / next in batch| S03
```

### 3.2 Admin

```mermaid
flowchart LR
    A01[Sign-in] -->|success| A02[Dashboard]
    SIDE{{Sidebar}} --> A02 & A03[Article list] & A06[Series] & A07[Projects] & A08[Tags] & A09[Résumé] & A10[Change password]
    A03 -->|new| A04[New article]
    A03 -->|edit| A05[Edit article]
    A04 & A05 -->|save| A03
    SIDE -->|back to site| PUB[duole.vip]
    SIDE -->|sign out| A01
    ANY[Any admin page] -->|not signed in| A01
```

## 4. Screens

### P01 Home

```
┌──────────────────────────────────────────────────────────┐
│ DuoLe   Blog  Series  Projects  Résumé  Shared   🔍  ☾   │
├──────────────────────────────────────────────────────────┤
│ Title (from the résumé)              ┌──────────────────┐ │
│ Build AI agents,                     │ Agent-flow       │ │
│ write the process down.              │ START→plan→...   │ │
│ Introduction                         └──────────────────┘ │
├──────────────────────────────────────────────────────────┤
│ Projects        [card] [card] [card]                      │
│ Latest articles date · title · tags (both languages, EN)  │
│ Want to talk about AI applications?  contact              │
└──────────────────────────────────────────────────────────┘
```

- The agent-flow animation is a node graph drawn on a Canvas (START → plan → retrieve / tool_call → reflect → respond → END), recoloured with the theme.
- Latest articles mix both languages by publication date. (The live page text is in Chinese.)

### P02 Blog list / P04 English articles

- A language filter at the top (all / Chinese / English, with counts), a tag filter and a search box.
- Each article shows its cover (image or generated), date, title, summary, tags and reading time.
- Paginated. On the static site, filtering and paging happen in the browser.
- `/english` is the same component, listing only English articles with English interface text.

### P03 Article

```
┌────────┬──────────────────────────────────┬────────────┐
│ Dot-   │ Breadcrumb                       │ Progress   │
│ matrix │ Title                            │ Contents   │
│ panel  │ date · reading time · tags       │ Series     │
│ read % │ ──────────────────────────────── │ Actions:   │
│ pixel  │ Body (centred reading column)    │ copy link  │
│ game   │ code blocks with a copy button   │ back to top│
│        │ Series: ← previous   next →      │            │
│        │ About the author                 │            │
│        │ Related articles (up to 2)       │            │
└────────┴──────────────────────────────────┴────────────┘
```

- **Centre**: a centred reading column. The title is the page's only h1; body headings start at h2 (rules in 07).
- **Right rail** (wide screens): reading progress, contents (click to jump, current section highlighted), the article's place in its series, "copy link" and "back to top". On narrow screens it moves into the bottom sheet.
- **Left dot-matrix panel**: the top half shows reading progress like an LED display; the bottom half is a small game in which a pixel robot patrols the floor and runs to collect an item each time reading passes a threshold, captioned "read N% · items x/y". A playful touch carried over from the design mock-up.
- The body may use coloured text, highlights and a little other HTML (FR-BLOG-07).

### P05 / P06 Series

- The list is grouped by language; each series shows its title, summary and article count.
- A series page shows its article count and lists the published articles in the author's order. The article page's right rail shows "part N of M".

### P07 / P08 Projects

- The list is cards with cover, title, summary and tech stack.
- The detail page has the title, body, tech stack, repository and demo links.

### P09 Résumé

- Title, name, bio, contact (email, GitHub, website), then experience, skills (by category) and education.
- Until the résumé is filled in, the page says it is still being prepared.

### P10 Search / command palette

- Command palette: searches as you type, up to 5 article and project results, plus "all results" leading to the search page.
- Search page: scope switch (all / articles / projects), results marked with their language.

### S01 Password page

```
┌─────────────────────────────┐
│ Shared Reading              │
│ Copyright notice (a para.)  │
│ [ password          ] [Go]  │
│ wrong password / too many   │
└─────────────────────────────┘
```

- Contains no shared content.
- Messages follow the endpoint: 401 "wrong password", 429 "too many attempts", 503 "no password has been set".
- After signing in, returns to the page originally asked for (only addresses starting `/share/`).

### S02 Shared-article list

```
┌──────────────────────────────────────────────────────────┐
│ Shared Reading      [search]                              │
│ Source: all papers lab-blogs HN X Chinese   Tags: ...     │
│ [Favourites N]            N articles · author · sign out  │
├──────────────────────────────────────────────────────────┤
│ 19 Dec · 10 articles                                      │
│  Chinese title                       [delete] [bookmark]  │
│  Original Title (English articles)                        │
│  source · author · tags · full / summary / abstract       │
│  One-sentence summary                                     │
│ 16 Dec · 10 articles                                      │
│  ...                                                      │
└──────────────────────────────────────────────────────────┘
```

- Grouped by batch, newest first.
- Filtering and search happen in the browser; search covers shared articles only.
- Each entry has a bookmark at the top right: the author clicks it directly; a reader's click opens the unlock dialog; without an author password configured only filled marks for existing favourites are shown.
- Left of the bookmark is a delete button, shown only to the author. It first opens a confirmation (naming the title, and saying that no reader will see it and that the page cannot bring it back) with the focus on Cancel. The entry then disappears at once, the article count drops and a notice confirms it; a failure is reported inside the dialog.
- With sample data the page says so at the top.

### S03 Shared article

- Same centred reading column as the article page.
- Top: title, a prominent link to the original, favourite button, delete button (author only; returns to the list afterwards), author, source, original publication time, batch, tags.
- English articles have a Chinese / English switch, Chinese by default.
- Papers: abstract only, with links to the arXiv abstract page, HTML version and PDF. Summary only: "the body could not be fetched automatically, please read the original". Failed translation: a notice that only the original is shown.
- X threads: post by post, each with its own language switch; the header shows the author, @handle and engagement.
- Images that fail to load show an "image unavailable" placeholder.
- Bottom: previous / next in the batch, copyright notice.

### A01 Sign-in

- Email, password, sign-in button. On failure an error is shown (by default "sign-in failed, check your email and password").
- After a domain change the author signs in once more (the cookie belongs to the current domain only).

### A02 Dashboard

- Three stat cards: articles, projects, total reading time (minutes).
- A collapsible sidebar on the left: dashboard, articles, series, projects, tags, résumé, change password; at the bottom "back to site" (to `duole.vip`) and sign out.

### A03 Article list

- Every article (drafts and both languages included), each with title, publication date, reading time and state (published / draft).
- Each has edit, publish / return to draft, and delete. Deleting asks for confirmation first; results appear as notices.

### A04 / A05 Article editor

```
┌──────────────────────────────────────────────────────────┐
│ Title [                                 ] Language [zh▾] │
│ slug [            ] (empty = generated)  Date [        ] │
│ Summary [                                              ] │
│ Tags [x Agent] [x RAG] [+]   Series [none▾]  part [ ]    │
│ Reading time [ ] min                                     │
│ Toolbar: H2 H3 bold italic strikethrough quote code      │
│          code block link ordered list bullet list |      │
│          image caption [ ] [upload]                      │
│ [Edit | Preview]                                         │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Markdown input ("Preview" renders as the public page) │ │
│ └──────────────────────────────────────────────────────┘ │
│                         [Publish]  [Save draft]  [Cancel]│
└──────────────────────────────────────────────────────────┘
```

- Creating and editing share one editor component.
- Toolbar buttons are plain text transforms: switching a heading, list or quote replaces the existing marker instead of stacking another; bold and italic have Ctrl+B and Ctrl+I.
- A toggle switches between editing and previewing; the preview uses the same rendering rules as the public page.
- Uploading an image: optionally type a caption (the file name otherwise); after choosing a file the editor asks for an upload URL, uploads straight to R2 and inserts the Markdown image at the cursor position from before the upload.
- Malformed or taken slugs and language/series mismatches show Chinese errors on the form.

### A06–A08 Series, projects, tags

- A creation form at the top of the page and the list below; each row can be edited or deleted (with confirmation).
- Series have a language and an order; projects have a cover (uploaded image), tech stack, links and publication state; tags have a name, slug and colour.

### A09 Résumé

- A form for the basics (name, title, bio, email, GitHub, website) plus the three lists — experience, skills, education — edited entry by entry.

### A10 Change password

- Current password, new password (at least 8 characters), confirm new password; nothing is sent if the two new entries differ.

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
| 1.1 | 2026-12-29 | S02 and S03 gain the delete button |
