# 08 Test Case Specification

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-08 |
| Version | 1.3 |
| Date | 2026-12-19 |
| Chinese version | [../zh/08-test-cases.md](../zh/08-test-cases.md) (authoritative) |

> As agreed, this document holds test cases only, with no test plan or test report. Manual cases give steps and expected results and do not mean they have been run; only the automated results in §2.3 are an actual record. Requirement IDs are defined in [02 Software Requirements Specification](02-requirements.md); the mapping between requirements and cases is in [09 Requirements Traceability Matrix](09-traceability-matrix.md).

## 1. Scope

### 1.1 In scope

| Subsystem | Content |
|---|---|
| Public blog | Page content, filters, search, rendering rules, theme, search-engine rules |
| Admin and backend | Sign-in, content management, slug and date rules, image upload, permissions, start-up and migrations |
| Shared Reading | The lock (including bypass spellings), the two identities, list and reader, favourites, retention, leak prevention |
| AI Daily | Time window, sources, de-duplication, pre-filter, scoring, summaries, cards, archive, failure handling |
| Shared-article pipeline | Candidate pool, batch cadence, full text, review, translation, budget, writing files, deploy trigger |
| Deployment and operations | Static-site workflow, alerts, data export and restore |

### 1.2 Out of scope

- Requirements not implemented (FR-BLOG-17, FR-BLOG-18, FR-PIP-15, FR-OPS-09) have no cases.
- The third-party platforms themselves (Cloudflare, Vercel, Render, Neon, Feishu).
- Load testing. A single-author site sees little traffic, so performance is checked only for structural requirements such as "public pages never call the backend".
- There are no front-end automated tests yet (NFR-MNT-04, a known gap); every front-end case is manual.

## 2. Approach and environments

### 2.1 Test levels

| Level | Tool | Notes |
|---|---|---|
| Unit / integration (automated) | pytest | Backend: the real app over HTTP against a local PostgreSQL `*_test` database. ai-daily: sources use recorded real pages (`tests/fixtures/`); the model, Feishu and GitHub are fakes (`tests/fakes.py`); no network |
| System (manual) | Browser, curl | Run locally or against production, see below |
| Inspection | Reading configuration and logs | Workflow files, platform settings, Actions logs |

### 2.2 Environments

| ID | Environment | Parts | Used for |
|---|---|---|---|
| E1 | Local development | Local PostgreSQL 18; `backend` (8000) and `frontend` (3000) from `.claude/launch.json` | Admin, public pages (server build) |
| E2 | Local static site | After `npm run build:static`, `static-out-with-lock-8788`: `wrangler pages dev` with the lock middleware and a local D1; the test password is in the launch arguments | Shared Reading, static search, the lock |
| E3 | Production | `duole.vip` (Cloudflare Pages), `admin.duole.vip` (Vercel), the Render backend | Deployment, rate limiting, search-engine rules, release checks |
| E4 | ai-daily locally | Python 3.12 virtual environment; `--dry-run` and `--out` write only to a temporary folder | Dry runs of the digest and batches |
| E5 | GitHub Actions | Both repositories' workflows | Schedules, concurrency, alerts |

Test passwords and accounts are local test values only and are not written here.

### 2.3 Automated tests

Results on 2026-12-19 (ai-daily at the latest remote version):

| Repository | Test files | Tests | Result |
|---|---|---|---|
| duole-ai-blog `backend/tests/` | 6 | 79 | All passed |
| ai-daily `tests/` | 26 | 292 | All passed |
| duole-ai-blog `.github/scripts/` | 1 | 8 | All passed |
| duole-ai-blog `apps/` | 0 | 0 | No front-end tests |

Backend test files: `test_config` (configuration checks), `test_content` (articles and projects, permissions, dates), `test_language` (Chinese and English), `test_series` (series), `test_slugs` (slugs), `test_startup` (start-up, author account, migrations).

To run:

```powershell
backend\.venv\Scripts\python.exe -m pytest -q
```

The deployment alert script is tested with Node's built-in test runner, run at the repository root:

```powershell
node --test .github/scripts/feishu-alert.test.mjs
```

For ai-daily, run `python -m pytest -q` at the repository root.

### 2.4 Case format

- IDs are `TC-<subsystem>-nn`, with the same subsystems as the requirements: BLOG, ADM, SHR, DLY, PIP, OPS.
- **Method**: automated / manual / inspection; **Env**: an ID from §2.2.
- **Automated tests** lists test functions without the `test_` prefix. `B` is the backend and `D` is ai-daily, written `file › function`; for example `B content › visitor_cannot_write_content` is `backend/tests/test_content.py::test_visitor_cannot_write_content`. `N` is a Node test of the deployment alert script, written by its test name, for example `N feishu-alert › card for a cancelled run`.

## 3. Public blog (TC-BLOG)

| ID | Requirement | What is tested | Expected result | Method / Env | Automated tests |
|---|---|---|---|---|---|
| TC-BLOG-01 | FR-BLOG-01 | Open the home page | Title and tagline from the résumé, agent-flow animation, published projects, latest articles (both languages by date, English marked EN), contact; no drafts | Manual / E1, E3 | — |
| TC-BLOG-02 | FR-BLOG-02 | With published and draft articles on different dates, open the blog list | Only published articles, newest publication date first | Automated + manual / E1 | B content › articles_are_listed_newest_first_by_published_date; B content › new_article_without_a_status_is_a_draft |
| TC-BLOG-03 | FR-BLOG-02 | Filter by tag | Only articles with that tag; the filter stays within a language | Automated | B content › tag_filter_returns_only_matching_articles; B language › tag_filter_stays_within_a_language |
| TC-BLOG-04 | FR-BLOG-02, 08 | Switch the language filter to Chinese and English; open `/english` | Each shows only its language with correct counts; `/english` matches the English filter, with English interface text | Automated + manual / E1 | B language › the_default_list_leaves_out_english_articles; B language › english_articles_are_listed_on_their_own |
| TC-BLOG-05 | FR-BLOG-02 | With more than a page of articles on the static site, page through; put `?page=99` in the address | Paging works; an out-of-range page shows the last page without error | Manual / E2 | — |
| TC-BLOG-06 | FR-BLOG-03 | An article with a table, task list, strikethrough and code block; click the code block's copy button | All render; code is highlighted; copying gives the raw code | Manual / E1 | — |
| TC-BLOG-07 | FR-BLOG-03 | Three articles: ① body starts with `# Title` repeating the title, followed by `##`; ② body uses `#` and `##`; ③ body starts at `##` | One h1 per page (the title); ① the repeated heading is dropped; ② `#` becomes h2 and `##` h3, still distinct; ③ unchanged; contents match the body levels | Manual / E1 | — |
| TC-BLOG-08 | FR-BLOG-04 | Open a long article wide and scroll; narrow the window below 900px | Wide: contents and progress on the right, current section highlighted, clicking jumps; narrow: contents move to a bottom button that opens a sheet | Manual / E1 | — |
| TC-BLOG-09 | FR-BLOG-05 | A series with 3 published articles, 1 draft and one unnumbered article | Shows "part N of M" not counting the draft; the unnumbered one goes last; the first has no previous and the last no next; articles outside a series show no series | Automated + manual | B series › article_shows_its_place_in_the_series; B series › drafts_do_not_count_in_the_series_position; B series › article_without_a_number_goes_to_the_end; B series › article_outside_a_series_has_no_series |
| TC-BLOG-10 | FR-BLOG-06 | Articles sharing different numbers of tags with the current one, plus one in the other language and one with no shared tag | At most 2; more shared tags first; the other language and no-shared-tag ones never appear | Automated | B content › related_articles_prefer_shared_tags; B content › articles_without_a_shared_tag_are_not_related; B language › related_articles_stay_within_a_language |
| TC-BLOG-11 | FR-BLOG-07, NFR-SEC-08 | An article with `<font color>`, `<span style="color:…">`, `<u>`, `<mark>`, `<sup>`, `<sub>`, plus `<script>`, `<iframe>`, `<img onerror=…>`, `<a href="javascript:…">` | Whitelisted tags display, coloured text readable in both themes; scripts do not run, `iframe` and event attributes are removed, `javascript:` links are not clickable | Manual / E1 | — |
| TC-BLOG-12 | FR-BLOG-09 | Series A has published articles, series B only drafts, series C none | The public list has only A; A's page lists published articles in the author's order; B, C or an unknown series give "not found"; the list can be filtered by language | Automated | B series › visitors_see_only_series_with_a_published_article; B series › series_page_lists_published_articles_in_reading_order; B series › unknown_or_unpublished_series_is_not_found; B series › public_list_can_be_filtered_by_language |
| TC-BLOG-13 | FR-BLOG-10 | Open the project list and a project | Only published projects, newest first; detail has body, tech stack, repository and demo links | Automated + manual | B content › projects_follow_the_same_draft_and_publish_rules; B content › projects_are_listed_newest_first |
| TC-BLOG-14 | FR-BLOG-11 | Open the résumé; then on an empty database | All sections shown; without a résumé, a "still being prepared" message | Manual / E1 | — |
| TC-BLOG-15 | FR-BLOG-12 | Call the search endpoint with a word found in Chinese and English articles and in projects | Both languages are found and results say which | Automated | B language › search_finds_both_languages_and_says_which |
| TC-BLOG-16 | FR-BLOG-12, FR-SHR-15 | On the static site press Ctrl K (⌘K on a Mac), type, press Enter; click "all results"; inspect `out/search-index.json` | The palette shows at most 5, arrow keys select; the search page switches scope; the index holds no shared-article id or title | Manual / E2 | — |
| TC-BLOG-17 | FR-BLOG-13 | First visit; switch to light; reload | Dark by default; switching is immediate; light remains after reload | Manual / E1 | — |
| TC-BLOG-18 | FR-BLOG-14 | An article without a cover, reloaded a few times, theme switched | The same line drawing every time; recoloured with the theme | Manual / E1 | — |
| TC-BLOG-19 | FR-BLOG-15 | Open an unknown path and an unknown article slug | The 404 page; the endpoint answers an unknown slug with `{"code":404,"data":null}` (HTTP status 200) | Manual / E1, E3 | — |
| TC-BLOG-20 | FR-BLOG-16 | curl `https://duole.vip/robots.txt` and `https://admin.duole.vip/robots.txt` | The first allows indexing, has `Content-Signal` with `ai-train=no`, blocks AI training crawlers and has `Disallow: /share/`; the second is `Disallow: /` | Manual / E3 | — |

## 4. Admin and backend (TC-ADM)

| ID | Requirement | What is tested | Expected result | Method / Env | Automated tests |
|---|---|---|---|---|---|
| TC-ADM-01 | FR-ADM-01, NFR-SEC-03 | Sign in with the right email and password; inspect the cookie | Dashboard opens; `access_token` is HttpOnly, Path=/, valid 7 days, Secure in production | Automated + manual / E1, E3 | B content › session_cookie_is_secure_when_configured; B config › cookies_are_secure_unless_explicitly_disabled |
| TC-ADM-02 | FR-ADM-01 | Sign in with a wrong password | 401, an error on the page, no cookie | Manual / E1 | — |
| TC-ADM-03 | FR-ADM-01 | Sign out, then open any admin page | Cookie cleared, sent to sign-in | Manual / E1 | — |
| TC-ADM-04 | FR-ADM-02, NFR-SEC-02 | ① Start an empty database with an author email and a password of 12+ characters; ② start an empty database without author settings; ③ restart with different settings once an author exists | ① The author is created and no demo content is written; ② start-up is refused; ③ the author is unchanged | Automated | B startup › author_is_created_from_the_environment; B startup › empty_database_without_author_credentials_refuses_to_start; B startup › empty_database_starts_with_no_demo_content |
| TC-ADM-05 | FR-ADM-03 | Change password with a wrong current password; with a 7-character new one; with mismatched entries; correctly, then restart the backend | The first two give 400 with a message; mismatched entries are not sent; after a correct change the new password works, and still does after restart | Automated + manual / E1 | B startup › restart_keeps_a_changed_password |
| TC-ADM-06 | FR-ADM-04 | Open the dashboard | Article count, project count and total reading time match the database | Manual / E1 | — |
| TC-ADM-07 | FR-ADM-05 | Open the article list; publish a draft and return it to draft | The list has drafts and both languages; the public page gains and loses the article accordingly | Automated + manual | B content › author_list_includes_drafts; B content › author_can_publish_and_unpublish_an_article; B language › author_list_shows_both_languages |
| TC-ADM-08 | FR-ADM-05 | Delete an article, first cancelling the confirmation, then confirming | Cancel keeps it; confirm deletes it with a success notice | Manual / E1 | — |
| TC-ADM-09 | FR-ADM-06 | Select text and use each toolbar button; on one line choose "H2" then "H3"; on a list line choose "quote"; switch to preview | Each button inserts its marker; heading, list and quote replace each other instead of stacking; Ctrl+B / Ctrl+I work; preview matches the public page | Manual / E1 | — |
| TC-ADM-10 | FR-ADM-06 | Create without a language; with an unsupported language; edit without a language; change to English | Chinese by default; unsupported rejected; omitted keeps the current one; the language can change | Automated | B language › an_article_is_chinese_unless_stated; B language › unknown_language_is_rejected; B language › editing_without_a_language_keeps_the_current_one; B language › author_can_change_the_language |
| TC-ADM-11 | FR-ADM-07 | Create with an empty slug (twice); a slug with surrounding spaces; a slug with capitals or underscores | `post-YYYYMMDD-xxxx` is generated, different each time and avoiding existing ones; spaces trimmed; malformed gives 422 stating the rule (in Chinese) | Automated | B slugs › blank_slug_is_generated_from_today; B slugs › generated_slug_skips_one_already_in_use; B slugs › two_articles_with_blank_slugs_get_different_slugs; B slugs › slug_is_trimmed; B slugs › malformed_slug_is_rejected_with_the_rule |
| TC-ADM-12 | FR-ADM-07 | Edit with an empty slug; with another article's slug; keeping its own | Empty keeps the current one; a taken slug gives 409; its own is fine | Automated | B slugs › blank_slug_on_update_keeps_the_current_one; B slugs › update_to_another_articles_slug_is_a_conflict; B slugs › update_can_keep_its_own_slug |
| TC-ADM-13 | FR-ADM-08 | Publish without a date; publish a draft that had no date; publish with a date; a date written `2026/12/01` | The first two get today; a chosen date stays; the wrong format gives 422 | Automated | B content › published_article_with_a_blank_date_is_dated_today; B content › draft_without_a_date_is_dated_when_it_is_published; B content › publishing_keeps_a_date_the_author_chose; B content › malformed_published_date_is_rejected |
| TC-ADM-14 | FR-ADM-09 | Type a caption and upload a 1 MB PNG; put the cursor mid-body first and click elsewhere during the upload | The browser PUTs straight to R2 (the backend receives no image); the image is served from `img.duole.vip`; the Markdown image goes where the cursor was before the upload, with the typed caption | Manual / E1 | — |
| TC-ADM-15 | FR-ADM-09, NFR-SEC-07 | Call `/api/uploads`: signed out; `image/bmp`; 6 MB; size 0; a folder other than articles / projects; upload 5 minutes after getting the URL; upload with a type or size different from the request | 401; 400 "only JPG, PNG, WebP and GIF"; 400 "no more than 5 MB"; 400 "the image is empty"; 400 "unsupported image path"; R2 rejects the expired URL; R2 rejects the mismatched upload | Manual / E1 | — |
| TC-ADM-16 | FR-ADM-10 | Create a project, upload a cover, edit, publish and unpublish, delete | Each step works; unpublished projects are absent from public pages; delete asks first | Automated + manual / E1 | B content › projects_follow_the_same_draft_and_publish_rules |
| TC-ADM-17 | FR-ADM-11 | Create, rename and delete a tag | Works; articles show the new name; after deletion articles no longer carry the tag | Manual / E1 | — |
| TC-ADM-18 | FR-ADM-12 | Add a Chinese article to an English series; edit an article without series fields; delete a series; change a series' language while it has articles; duplicate or malformed slug | Language mismatch 422; omitted fields keep the series; deleting the series keeps its articles outside it; the language cannot change while it has articles; duplicate 409, malformed 422; the admin list includes empty series in sort order | Automated | B series › article_cannot_join_a_series_in_another_language; B series › update_without_series_fields_keeps_the_article_in_its_series; B series › deleting_a_series_keeps_its_articles; B series › series_language_cannot_change_while_it_has_articles; B series › series_slug_must_be_unique_and_well_formed; B series › author_list_includes_empty_series_in_sort_order |
| TC-ADM-19 | FR-ADM-13 | Change the résumé basics; add and remove an experience, skill and education entry | After saving, the résumé page and the home-page title follow | Manual / E1 | — |
| TC-ADM-20 | FR-ADM-14 | Rename a published article in the admin and open it on `admin.duole.vip` at once; call `/api/revalidate` signed out | The new title shows at once; signed out gives 401 | Manual / E1, E3 | — |
| TC-ADM-21 | NFR-SEC-04 | Call every write endpoint without a cookie; read a draft by id; call the removed multi-author endpoints | Writes give 401; visitors cannot read by id, the author can; multi-author endpoints do not exist | Automated | B content › visitor_cannot_write_content; B content › only_the_author_can_write_content; B series › visitor_cannot_write_series; B slugs › visitor_cannot_open_an_article_by_id; B slugs › author_can_open_a_draft_by_id; B content › multi_author_endpoints_are_gone |

## 5. Shared Reading (TC-SHR)

| ID | Requirement | What is tested | Expected result | Method / Env | Automated tests |
|---|---|---|---|---|---|
| TC-SHR-01 | FR-SHR-01 | Look at the navigation on the static site and on `admin.duole.vip`; open `/share/` on the server build; inspect the server build output | Only the static site has "Shared Reading"; `/share/` is 404 on the server build and its output has no shared-article pages | Manual / E1, E2 | — |
| TC-SHR-02 | FR-SHR-02 | Open `/share-login/`; enter a wrong password, try rapidly, and sign in where no password is configured | The page has only the copyright notice and the input, no shared content; messages for wrong password (401), too many attempts (429), no password set (503) | Manual / E2, E3 | — |
| TC-SHR-03 | FR-SHR-03 | Signed out: open `/share/` and `/share/<id>/` in a browser; curl `/share/<id>/index.txt`, `/share/search-index.json`, a request with the RSC header | Browser requests get 302 to `/share-login/?next=<path>`; the rest 401 | Manual / E2, E3 | — |
| TC-SHR-04 | FR-SHR-03, NFR-SEC-05 | Signed out, request `/SHARE/`, `//share/`, `/x/../share/`, `/%73hare/`, `/%2573hare/`, `/share%2F<id>%2F`, `/share%5C<id>`, `/%73hare/%ZZ` | All locked (302 or 401); none returns shared content | Manual / E2, E3 | — |
| TC-SHR-05 | FR-SHR-03, NFR-SEC-06 | Send the right password to `/SHARE/__login` and `/%73hare/__login` | No sign-in, locked like any path; only `/share/__login` as written signs in (so the rate limit cannot be dodged) | Manual / E2 | — |
| TC-SHR-06 | FR-SHR-02 | Sign in with `next` set to `/share/<id>/`, `https://example.com/`, `//example.com/`, `/share/../admin/` | The first returns to that page; the rest go to `/share/` | Manual / E2 | — |
| TC-SHR-07 | FR-SHR-04 | Sign in with the shared password, and as the author with the author password; inspect cookies; the author signs out | Reader cookie 30 days, author 7 days, both HttpOnly, Secure, Path=/share; after signing out the author is a reader | Manual / E2 | — |
| TC-SHR-08 | FR-SHR-04, NFR-SEC-05 | Visit with: an expired cookie; one with a signature character changed; one issued before the shared password changed; a forged `owner.` prefix | All treated as signed out | Manual / E2 | — |
| TC-SHR-09 | FR-SHR-04 | Set the author password equal to the shared password and sign in as author | No author identity (treated as no author password) | Manual / E2 | — |
| TC-SHR-10 | NFR-SEC-05 | Visit `/share/` with neither password configured | Always locked; sign-in answers 503 | Manual / E2 | — |
| TC-SHR-11 | NFR-SEC-06 | In production, send 5 wrong passwords to `/share/__login` within 10 seconds | From the 5th on, 429; back to normal after about 10 seconds | Manual / E3 | — |
| TC-SHR-12 | FR-SHR-02 | GET `/share/__login`; send a 3 KB body; send a non-JSON body | 405; 413; 400 | Manual / E2 | — |
| TC-SHR-13 | FR-SHR-05 | Open the list after signing in | Grouped by batch, newest first; each with Chinese title, original title for English articles, source, author, tags, one-sentence summary, full / summary / abstract marker | Manual / E2 | — |
| TC-SHR-14 | FR-SHR-06 | Filter by each source type and by a tag, then combine | Only matching articles, batch grouping kept | Manual / E2 | — |
| TC-SHR-15 | FR-SHR-07 | Search for a word found only in a shared article's body; search for it in site search | Found by the shared search; not by site search | Manual / E2 | — |
| TC-SHR-16 | FR-SHR-08 | Open an English article, switch language, reload; open the paper, `summary_only` and `translation_failed` samples | Chinese by default, no network request on switching, the choice survives reload; the paper has only title and abstract with arXiv abstract, HTML and PDF links; the other two show their notices | Manual / E2 | — |
| TC-SHR-17 | FR-SHR-09 | Open the X thread sample | Post by post, each with its own language switch; header with author, @handle and engagement | Manual / E2 | — |
| TC-SHR-18 | FR-SHR-10 | Open an article, follow the original link and the contents; look at the bottom; rebuild with one image URL broken | The original opens in a new window; contents jump; previous / next in batch and the copyright notice at the bottom; images lazy-load, the broken one shows "image unavailable" | Manual / E2 | — |
| TC-SHR-19 | FR-SHR-11, NFR-SEC-08 | Put `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>` in a shared article's body, build, open | No alert; the raw HTML is not rendered as elements | Manual / E2 | — |
| TC-SHR-20 | FR-SHR-12 | As author: favourite, unfavourite, reload. As reader: see the marks, filter by favourites, click a button and enter the author password | Author actions take effect at once and survive reload; the reader sees marks and the filter; clicking opens the unlock dialog and, once unlocked, the action completes by itself | Manual / E2 | — |
| TC-SHR-21 | FR-SHR-12 | PUT / DELETE with a reader cookie; request a non-hex id; POST to the favourites list | 403; 404; 405 | Manual / E2 | — |
| TC-SHR-22 | FR-SHR-12 | Make the endpoint fail during a favourite (stop the local D1); open the list with no author password configured | The button changes, then rolls back with a notice; without an author password only filled marks show, with nothing to click | Manual / E2 | — |
| TC-SHR-23 | FR-SHR-13 | Prepare: A in a batch over six months old (not a favourite), B the same but a favourite, C marked `hidden: true` (a favourite); build | A is not on the site; B is; C is not | Manual / E2 | — |
| TC-SHR-24 | FR-SHR-14 | Build without fetching shared articles | Built from the fictional samples; the page says sample data is shown | Manual / E2 | — |
| TC-SHR-25 | FR-SHR-15, NFR-PRV-01 | Signed in, inspect a shared page's response headers; look at the home page, blog list and site search | `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`; no shared articles on public pages; URLs carry only opaque ids | Manual / E2, E3 | — |
| TC-SHR-26 | NFR-PRV-01 | Read a `deploy-static` Actions log | Only the number of shared files; no titles or bodies | Inspection / E5 | — |
| TC-SHR-27 | NFR-MNT-05, CON-06 | Blog side: build with a shared file missing a field or with a wrong `source_type`; ai-daily side: run the writer tests | The blog build fails, naming only the file path; ai-daily's 13 samples are valid, writing them back leaves what the blog reads unchanged, and ai-daily refuses to write what the blog would refuse | Automated + manual / E2 | D site_writer › all_thirteen_samples_are_there_and_valid; D site_writer › writing_a_sample_back_gives_what_the_blog_reads_from_the_original; D site_writer › what_the_blog_would_refuse_is_refused |
| TC-SHR-28 | FR-SHR-16 | As author: delete one article from the list and one from its page (cancel once, then confirm), reload, open a deleted address directly. As reader: look at the list and an article page; send PUT `/share/__removed/<id>` with a reader cookie, DELETE to it, and a non-hex id | Cancelling changes nothing; confirming removes it at once, the count drops, it stays gone after a reload, and the article page returns to the list; the reader sees neither the delete buttons nor the deleted articles; 403; 405; 404 | Manual / E2 | — |
| TC-SHR-29 | FR-SHR-16, FR-SHR-13 | Prepare: `share-removed.json` lists A (not a favourite) and B (a favourite); build | Neither has a page, a list entry or an entry in the private search index | Manual / E2 | — |
| TC-SHR-30 | FR-SHR-10, FR-SHR-03 | Not signed in and with a forged cookie, request an image under `/share/img/` with every way of writing the path (encoded, other case, double slashes, `..`); signed in, request images that exist, do not exist or have another extension; leave R2 unbound | Not signed in: always 401 and the bucket is never read. Signed in: identical bytes, type from the extension, private browser caching only; missing or invalid 404; unbound 503 | Automated + manual / E2 | N share-images › without a valid cookie no image is read, however the path is written; N share-images › a reader gets the image, typed by its name and cached only in the browser; N share-images › anything that is not a stored image is refused |

## 6. AI Daily (TC-DLY)

| ID | Requirement | What is tested | Expected result | Method / Env | Automated tests |
|---|---|---|---|---|---|
| TC-DLY-01 | FR-DLY-01 | Inspect `daily.yml`; run without a date; `--dry-run` without and with a model key | Scheduled at 08:17 Beijing time, manual runs possible, minimal permissions; the default date is today in Beijing; a dry run sends nothing and writes no state, and with a model writes the card JSON to the output folder | Automated | D workflow › schedule_manual_trigger_and_permissions; D cli › default_push_date_is_today_in_beijing; D cli › dry_run_without_a_model_key_previews_and_touches_nothing; D cli › dry_run_with_a_model_writes_the_card_json |
| TC-DLY-02 | FR-DLY-02 | The window for date D, across a month and a year; a publication time missing, in the future, or more than a day after first seen | The window is [D-2 22:00, D-1 22:00), start inclusive, end exclusive, compared as instants; wrong times fall back to first seen, and never seen to now | Automated | D window › all 10 tests |
| TC-DLY-03 | FR-DLY-03 | Each source parsed from recorded real pages; server errors, client errors, parser crashes, unknown fetchers, disabled sources | Each source yields the right titles, links, times and summaries; 5xx retried up to 3 attempts, 4xx not retried; every failure becomes a failed result, never an exception, and other sources carry on; disabled sources are not fetched | Automated | D sources_base › all; D source_papers › all; D source_rss › all; D source_web › all |
| TC-DLY-04 | FR-DLY-04 | URL normalisation; every arXiv link form; similar titles, same URL, same arXiv ID; posted records; re-running a day; 60-day pruning | The same article is merged, official posts and papers preferred; posted items are skipped; the same day can be re-run; records over 60 days are pruned | Automated | D dedup › all; D pipeline › the_same_event_keeps_the_official_source; D pipeline › rerunning_the_same_day_can_push_the_same_articles_again |
| TC-DLY-05 | FR-DLY-05 | arXiv on / off HF Daily Papers, matching / not matching keywords; HN with too few points, AI / not AI; more than 150 | Kept or dropped by the rules with a reason; truncated to 150 by source priority, then time | Automated | D prefilter › all |
| TC-DLY-06 | FR-DLY-06 | Scoring: weights, batches, malformed replies, model errors. Selection: bar, group caps, total cap; fewer than 8 good articles | Total by the weights; a malformed reply retried once, then left unscored; exactly 6.5 is picked; no low scores padded in; group and total caps respected | Automated | D scoring › all; D pipeline › fewer_than_eight_good_articles_are_not_padded_with_low_scores |
| TC-DLY-07 | FR-DLY-07 | Summaries: body fetchable, not fetchable, too long, failing | Made from the start of the body; without a body, the original summary; too long, rewritten once and then cut to 60 characters; a failure retried once, then the original summary | Automated | D summarize › all |
| TC-DLY-08 | FR-DLY-08 | Signing; digest, nothing-new and alert cards; 10 long titles | The signature follows Feishu's documented algorithm; the three cards are correct, alerts red; 10 picks stay under 20 KB; Feishu error codes raise, network errors retried once | Automated | D feishu › all; D render › daily_card_layout; D render › empty_day_card; D render › alert_cards_are_red; D render › ten_long_picks_fit_feishus_20kb_limit |
| TC-DLY-09 | FR-DLY-09 | A normal run; a failed push | Normally: push first, then write archive, state and outputs; the archive has picks, every dropped candidate and source results. A failed push writes nothing and fails the run | Automated | D cli › run_pushes_then_writes_archive_state_and_github_outputs; D cli › a_failed_push_writes_nothing_and_fails_the_run; D render › archive_lists_every_dropped_candidate_in_collapsed_sections; D render › archive_source_table; D workflow › archive_and_state_are_committed_and_failures_alert |
| TC-DLY-10 | FR-DLY-10, NFR-AVL-03 | Some sources fail; all fail; the model is entirely unavailable; some batches unscored; no candidates; the run fails | Partial failure still posts and names the sources at the bottom; all failing and no model give a red alert (all failing never calls the model); unscored batches are archived, not posted; no candidates give the nothing-new card; a failed run's alert links to the run | Automated | D pipeline › partial_source_failure_still_pushes_and_names_the_failed_sources; D pipeline › all_sources_failing_sends_a_red_alert_and_never_calls_the_model; D pipeline › model_completely_unavailable_sends_a_red_alert; D pipeline › partly_unscored_batches_are_archived_not_pushed; D pipeline › no_candidates_at_all_is_an_empty_day_not_an_alert; D cli › alert_command_sends_a_red_card_with_the_run_link |
| TC-DLY-11 | FR-DLY-11, NFR-MNT-01 | Load the repository's configuration; invalid fields; weights for an unknown dimension | Every field read; invalid configuration refused with a reason | Automated | D config › all |
| TC-DLY-12 | NFR-MNT-02 | Inspect module dependencies | Only `llm` imports the OpenAI SDK; core modules read no environment variables; the alert command needs only the standard library | Automated | D layering › all |
| TC-DLY-13 | NFR-SEC-01 | Inspect the workflow | Secrets and outside input reach scripts through environment variables, never spliced into commands; a queued run checks out the branch tip | Automated | D workflow › secrets_and_untrusted_input_go_through_the_environment; D workflow › checkout_takes_the_branch_tip_so_a_queued_run_sees_the_latest_state |

## 7. Shared-article pipeline (TC-PIP)

| ID | Requirement | What is tested | Expected result | Method / Env | Automated tests |
|---|---|---|---|---|---|
| TC-PIP-01 | FR-PIP-01 | Inspect the pool after a digest; run the digest with a broken pool configuration | Totals ≥ 6.0 enter once, articles already on the site do not; entries over 9 days or published are pruned; with broken configuration the digest still completes | Automated | D site_pool › pool_takes_scores_at_or_above_the_line_once_and_skips_articles_on_the_site; D site_pool › prune_keeps_pool_days_including_today_and_drops_published; D cli › run_adds_what_it_scored_to_the_site_pool; D cli › a_broken_site_config_never_fails_the_digest |
| TC-PIP-02 | FR-PIP-02 | Under 3 days since the last batch, 3 days, forced; a first batch with a pool under 3 days old; inspect the workflow | Under 3 days skips and writes nothing, forcing runs anyway; the first batch waits for 3 days of pool; `site.yml` runs after the digest in the same concurrency group | Automated | D site_batch › not_due_is_skipped_and_force_runs; D site_batch › the_first_batch_waits_for_three_days_of_pool; D site_command › not_due_writes_nothing; D site_workflows › site_runs_daily_after_the_digest_and_shares_its_concurrency_group |
| TC-PIP-03 | FR-PIP-03 | Shortlist from a pool with many papers | Top 30 by digest total, at most 6 papers | Automated | D site_review › shortlist_takes_the_best_daily_scores_with_few_papers |
| TC-PIP-04 | FR-PIP-04 | Fetch full text from recorded real pages; a JavaScript shell, a paywall, a failed request, an empty page from a throttling site; repeated requests to one site | Markdown keeping code, images and links (made absolute), without duplicated titles or "more articles"; shells, paywalls and failures count as not fetched; an empty page is fetched once more after 8 s; requests to one site are spaced; unfetched articles are not reviewed | Automated | D site_fulltext › all; D site_batch › articles_without_full_text_are_not_reviewed |
| TC-PIP-05 | FR-PIP-05 | Review prompt; weighted total; malformed replies; pick rules | The prompt has the rubric and vetoes; the total is computed in code from the weights; a malformed reply is retried once, then given up; vetoes, the two bars, group caps and the batch cap apply in order; nothing passing picks nothing | Automated | D site_review › all; D site_batch › veto_and_full_groups |
| TC-PIP-06 | FR-PIP-06, CON-07 | A batch with an English article, a Chinese article and a paper | English translated in full; Chinese not translated; the paper only title and abstract | Automated | D site_batch › a_full_batch_english_chinese_and_paper; D site_fulltext › language |
| TC-PIP-07 | FR-PIP-07 | A body with code, links, formulas and images; the model dropping placeholders; a chunk failing repeatedly; a single paragraph failing repeatedly | Protected content unchanged; a dropped placeholder retried once; a failing chunk split in half; a paragraph that still fails publishes the article in English only, marked `translation_failed` | Automated | D site_translate › all; D site_batch › translation_failure_publishes_english_only |
| TC-PIP-08 | FR-PIP-08, NFR-CST-02 | Run a batch with this month's usage over budget | Remaining articles get Chinese summaries (`summary_only`) and the card says so; usage adds up the model's reported tokens and resets monthly | Automated | D site_batch › budget_used_up_publishes_summary_only; D llm › reported_token_usage_is_added_up; D site_pool › state_due_and_monthly_tokens |
| TC-PIP-09 | FR-PIP-09 | Check the tag list; generate title and tags for an English article | ai-daily's tag list matches the blog's; 1–3 tags each; an incomplete answer retried once | Automated | D site_config › tags_match_the_blog_list; D site_translate › meta_for_an_english_article; D site_translate › meta_retries_an_incomplete_answer_then_raises |
| TC-PIP-10 | FR-PIP-10 | Write: both languages, Chinese only, `summary_only`, `reviewed: true`, invalid | The right `.md` and `.en.md`; `reviewed: true` never overwritten; rewriting keeps `hidden` and the original batch folder; invalid articles are refused | Automated | D site_writer › all |
| TC-PIP-11 | FR-PIP-11 | Trigger a deploy after a batch; a refused dispatch; push a hand edit of a shared article | `share-updated` is sent; a refusal fails the run; a hand edit triggers `share-notify.yml`, which installs nothing; the blog's `deploy-static` then runs | Automated + inspection / E5 | D site_command › notify_without_summary_only_dispatches; D site_command › a_refused_dispatch_fails; D site_workflows › share_notify_fires_on_edits_to_shared_articles_and_needs_no_install |
| TC-PIP-12 | FR-PIP-12 | A normal batch; nothing passes; every review fails | Normally: files written, deploy triggered, a card listing the new articles; nothing passing gives a grey card and no deploy; every review failing gives a red card and leaves state alone | Automated | D site_command › site_writes_articles_log_state_and_a_summary_then_notify_dispatches_and_sends_the_card; D site_command › empty_batch_sends_a_grey_card_and_does_not_deploy; D site_command › alert_summary_sends_a_red_card; D site_batch › model_failing_every_review_alerts_and_keeps_the_state |
| TC-PIP-13 | FR-PIP-13, NFR-OBS-02 | Read the batch log after a batch | Picks, vetoes and articles under the bar, each with a reason | Automated + manual / E4 | D site_command › site_writes_articles_log_state_and_a_summary_then_notify_dispatches_and_sends_the_card |
| TC-PIP-14 | FR-PIP-14 | `--retranslate` a few articles, one with `reviewed: true` | Only those are re-translated, English from the existing `.en.md`; `reviewed: true` skipped; no new batch | Automated | D site_batch › retranslate_uses_the_english_file; D site_command › retranslate_skips_reviewed_articles |
| TC-PIP-15 | FR-PIP-02 | Run `--dry-run --pool <file>` | Reads the given pool, writes only to the output folder, the repository unchanged | Automated | D site_command › dry_run_reads_another_pool_and_writes_only_to_out |

## 8. Deployment and operations (TC-OPS)

| ID | Requirement | What is tested | Expected result | Method / Env | Automated tests |
|---|---|---|---|---|---|
| TC-OPS-01 | FR-OPS-01 | Inspect `deploy-static.yml`; push to main, run manually, dispatch from ai-daily; trigger twice almost together | All four triggers present (including 03:23 Beijing time daily); each deploys; the second waits for the first | Inspection + manual / E5 | — |
| TC-OPS-02 | FR-OPS-02 | Build with `SERVER_API_BASE` pointing nowhere | Retries every 5 seconds, fails after 3 minutes suggesting a check of `SERVER_API_BASE` | Manual / E5 | — |
| TC-OPS-03 | FR-OPS-03 | Run with and without `SHARE_CONTENT_TOKEN` | With it, shared articles are fetched, the log prints only a file count and no commit appears; without it, samples are used | Manual / E5 | — |
| TC-OPS-04 | FR-OPS-04 | `SHARE_FAVORITES_DB_ID` set but the token lacks D1 read permission | The favourites step fails, the deploy stops with an alert; production stays on the last version | Manual / E5 | — |
| TC-OPS-05 | FR-OPS-05, NFR-OBS-01 | Run manually with `test_alert` ticked | The run fails and Feishu gets a red card naming the trigger, commit, failed step and run link | Manual / E5; the card content and signature also have automated tests | N feishu-alert › sign matches ai-daily's feishu.sign; N feishu-alert › failedStep names the first failed step and ignores skipped ones; N feishu-alert › card for a failed dispatch deploy; N feishu-alert › card for a cancelled run; N feishu-alert › send throws when Feishu refuses |
| TC-OPS-06 | FR-OPS-06 | Push a change to main | Vercel and Render deploy it automatically | Manual / E3 | — |
| TC-OPS-07 | FR-OPS-07 | Start on a database with the old structure; start with slug-less articles | Language, series and other new columns are added; empty slugs are filled from the publication date | Automated | B language › startup_upgrades_a_database_from_before_languages; B series › restart_adds_series_columns_to_an_existing_database; B slugs › restart_fills_in_blank_slugs_from_the_published_date |
| TC-OPS-08 | FR-OPS-08, NFR-PRT-01, NFR-PRV-03 | Run `export-production.ps1`; restore into an empty local PostgreSQL; make one image download fail; set the output inside the repository | A zip with database, images and manifest; row counts after restore match the manifest; exit code 2 when an image fails; writing inside the repository is refused | Manual / E1 | — |
| TC-OPS-09 | NFR-SEC-02 | `SECRET_KEY` unset, too short, a sample value; `DATABASE_URL` unset; a hosted PostgreSQL URL | The first three and a missing database URL refuse to start; the hosted URL is converted for asyncpg; demo data is off by default; CORS origins come from the environment | Automated | B config › all |
| TC-OPS-10 | NFR-PERF-01, NFR-AVL-01 | Browse `duole.vip` with the network panel open; again while the backend sleeps | No request goes to the backend; a sleeping backend does not affect the public site | Manual / E3 | — |
| TC-OPS-11 | NFR-AVL-02 | Make a deploy fail; roll back to the previous deployment in Cloudflare | A failure leaves the previous version live; the rollback takes effect at once | Manual / E3 | — |
| TC-OPS-12 | NFR-PERF-03 | Trigger a deploy manually and time it | Live in about 3 minutes | Manual / E5 | — |
| TC-OPS-13 | NFR-CAP-01 | Count the files in `apps/out/` after a build | Under 20,000 | Manual / E2 | — |
| TC-OPS-14 | NFR-SEC-01, NFR-SEC-09, CON-03 | Search both repositories' full history for secret patterns; review each token's permissions | No secret values; the deploy token has only Pages edit and D1 read, and the shared-article token reads only the ai-daily repository | Inspection | — |
| TC-OPS-15 | NFR-ACC-01 | Open `duole.vip`'s pages from a mainland China network | They open (speed to be measured) | Manual / E3 (not yet run: the development machine's exit is outside the mainland, so local tests do not count) | — |

## 9. Case counts

| Subsystem | Cases | With automated tests | Manual / inspection only |
|---|---|---|---|
| BLOG | 20 | 8 | 12 |
| ADM | 21 | 11 | 10 |
| SHR | 30 | 2 | 28 |
| DLY | 13 | 13 | 0 |
| PIP | 15 | 15 | 0 |
| OPS | 15 | 3 | 12 |
| Total | 114 | 52 | 62 |

The Shared Reading lock relies mostly on manual cases: the middleware runs in Cloudflare's runtime, and automated tests cover only the image endpoint (TC-SHR-30). It is the key to leak prevention, so it should come first when front-end tests are added (see the open items in 13).

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
| 1.1 | 2026-12-19 | Added the deployment alert script's 8 Node tests (§2.3, TC-OPS-05) |
| 1.2 | 2026-12-29 | Added TC-SHR-28 and 29 (deleting shared articles) |
| 1.3 | 2026-12-29 | Added TC-SHR-30 (article images) |
