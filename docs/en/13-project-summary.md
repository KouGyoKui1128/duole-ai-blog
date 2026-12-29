# 13 Project Summary Report

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-13 |
| Version | 1.3 |
| Date | 2026-12-20 |
| Chinese original | [../zh/13-project-summary.md](../zh/13-project-summary.md) |

> The close-out summary of the project so far: how far the goals were met, how the schedule compared with the plan, what it cost, how good the quality is, what went wrong, and what is left. It corresponds to the "project development summary report" in GB/T 8567; the "software version description" is folded in here too (§9).
>
> This is a personal project that continues, so the report is a snapshot. Sources: both repositories' commit history, GitHub Actions run history (queried on 2026-12-20), and the test runs of 2026-12-19. Data that was never recorded, such as hours worked, is reported as not recorded, not estimated.

## 1. Project overview

| Item | Content |
|---|---|
| System | Single-author AI technology blog and portfolio; a password-protected shared-reading area; AI Daily and the shared-article pipeline |
| Developer | The author alone, with an AI coding assistant for design, code and documents |
| Period | First commit 2026-07-22; public launch 2026-11-05; this report as of 2026-12-20 |
| Repositories | `duole-ai-blog` (public), `ai-daily` (private) |
| Live addresses | `https://duole.vip` (public site), `https://admin.duole.vip` (admin) |
| Method | Iterative: larger features get a design document first, are built once it is agreed, and go live on merge (01 chapter 6) |

## 2. Goals

Against the goals in 01 §2.2:

| ID | Goal | Result | Verdict |
|---|---|---|---|
| G1 | A personal technology blog that is publicly and reliably reachable | Own domain `duole.vip`, working from outside China; 37 static-site deployments, 2 failed, with the previous version kept live each time (§7.2). Access from mainland China not yet measured (TC-OPS-15) | Partly met (mainland to be verified) |
| G2 | A job-search portfolio showing full-stack and AI engineering skills | Code public, full document set done, 4 articles and 2 series. **The projects and resume pages are still empty on the live site** ("还没有项目", "简历还在整理中") | Partly met |
| G3 | The author can write and manage content easily | The admin handles articles, projects, series, tags and the resume; images upload straight to R2 | Met |
| G4 | High-quality AI news every day, automatically | Runs every day since 2026-11-23 and each run posts a card. But GitHub's schedule often starts hours late: **not one digest arrived before 08:30**, and 12-01 and 12-15 had no digest (12 §1.2) | Partly met |
| G5 | Regular close reading of outside articles, with Chinese translations of English ones | 3 batches, 25 articles (2026-12-12, 12-16, 12-19), English ones fully translated; the area has a password lock and favourites | Met |
| G6 | Running cost close to zero | Servers, database, deployment and image storage all on free plans (§6) | Met |

## 3. Requirements

Per 02 and 09:

| Kind | Count | Implemented | Partly | Not implemented |
|---|---|---|---|---|
| Functional | 83 | 78 | 1 (FR-DLY-01: arrival before 08:30) | 4 (FR-BLOG-17 RSS and sitemap, FR-BLOG-18 AI Q&A, FR-PIP-15 X crawler, FR-OPS-09 removing Vercel Blob) |
| Non-functional | 34 | 30 | 2 (NFR-ACC-02 fallback for the admin in mainland China, NFR-AVL-03 a card every day) | 2 (NFR-SEC-10 admin sign-in rate limit, NFR-MNT-04 front-end automated tests) |

NFR-ACC-01 is implemented, but its speed in mainland China has not been measured.

Test coverage: of the 125 requirements in 02 (constraints included), 110 have test cases; the other 15 each have a reason in 09.

## 4. Schedule

### 4.1 Milestones

Details are in 01 §7.1.

| Milestone | Dates | Duration |
|---|---|---|
| M0 Learning prototype | 2026-07-22 to 08-20 | About 4 weeks |
| (Pause) | 2026-08-21 to 11-02 | No commits |
| M1 Public launch | 2026-11-03 to 11-06 | 4 days |
| M2 Content features | 2026-11-08 to 11-15 | 8 days |
| M3 AI Daily live | 2026-11-17 to 11-23 | 7 days |
| M4 Cloudflare move and shared reading | 2026-12-07 to 12-10 | 4 days |
| M5 Polish | 2026-12-10 to 12-12 | 3 days |
| M6 Project documents | 2026-12-19 to 12-20 | 2 days |

### 4.2 Plan versus actual

The shared-reading area and the Cloudflare move were the only work scheduled in advance (`docs/design/share.md` §10, finalised 2026-12-07). Actual progress:

| Work | Planned | Actual | Difference |
|---|---|---|---|
| Phase 1: Pages project, deployment workflow, public site on Cloudflare, `admin` subdomain, `/share/` skeleton and lock | 2027-01 | 2026-12-08 | About 1 month early |
| Images to R2 | 2027-02 | 2026-12-10 | About 2 months early |
| Phase 2: shared-article pipeline | 2027-02 | 2026-12-09 | About 2 months early |
| Phase 3: X crawler | 2027-03 | Not started | On plan |
| Removing Vercel Blob | Two weeks after the migration | Planned after 2026-12-24 | On plan |

Why it was early: the design document had already spelled out the approach, the steps and the test focus, so implementation needed almost no rework; the steps only the author could do in the dashboards (sign-ups, tokens, DNS) were done together within two or three days.

### 4.3 Commits by month

| Month | duole-ai-blog | ai-daily |
|---|---|---|
| 2026-07 | 12 | — |
| 2026-08 | 5 | — |
| 2026-11 | 17 | 22 |
| 2026-12 | 22 | 37 |
| Total | 56 | 59 |

Of ai-daily's commits, 26 are the daily archive commits made by Actions and 3 are shared-article batches. The document set in duole-ai-blog is not yet committed and is not counted.

## 5. Effort and size

Hours were not recorded. The size of the output (2026-12-20, files in git only):

| Part | Size |
|---|---|
| Front end `apps/` (ts, tsx, mjs, css) | 105 files, about 10,800 lines |
| Back end `backend/app/` | 19 files, about 2,000 lines |
| Back-end tests | About 850 lines, 79 tests |
| Deployment scripts and workflows (`.github/`, `scripts/`) | About 590 lines, plus 8 tests |
| ai-daily `ai_daily/` | 34 files, about 4,000 lines |
| ai-daily tests | About 3,200 lines, 292 tests |
| Project documents (this set, 17 in each language) | About 9,000 lines |

## 6. Cost

| Item | Platform | Cost |
|---|---|---|
| Public site, shared reading, favourites, images | Cloudflare Pages / D1 / R2 free plans | 0 |
| Admin | Vercel Hobby | 0 |
| Back end | Render Free | 0 |
| Database | Neon Free | 0 |
| CI, scheduled jobs | GitHub Actions | 0 |
| Feishu bot | Feishu | 0 |
| Domain `duole.vip` | Tencent Cloud | Paid yearly; see the Tencent Cloud bill |
| Model | DeepSeek | Pay per use; see the provider's bill. The key has a monthly spending cap, and translation is held to ¥50 a month (NFR-CST-02) |

Neither the repositories nor the documents record the actual domain and model amounts, so no figures are given here. Apart from those two, the running cost is 0, which meets G6.

## 7. Quality

### 7.1 Tests

| Scope | Tests | Result (2026-12-19) |
|---|---|---|
| Back end | 79 | All passed |
| Deployment alert script | 8 | All passed |
| ai-daily | 292 | All passed |
| Front end | 0 | No automated tests |

There are 111 test cases: 51 with automated tests, 60 manual or inspection only (08 §9). The shared-reading lock is the key to keeping content private, yet only 1 of its 27 cases is automated. Front-end lint: 0 errors, 14 warnings.

### 7.2 Production runs

GitHub Actions run history (as of 2026-12-20):

| Workflow | Runs | Failed | Reason |
|---|---|---|---|
| duole-ai-blog `deploy-static` | 37 | 2 | One was a deliberate failure to test the alert card; one was the scheduled run on 12-13, where Turbopack reported resolve errors during the build. The next run was fine. The cause, found later, was a failed font download (12 §9.4) |
| ai-daily `daily` | 28 | 1 | The first manual run on 11-23, with a wrong address in the Secrets |
| ai-daily `site` | 11 | 0 | — |
| ai-daily `share-notify` | 3 | 0 | — |

When a deployment failed, the previous successful version stayed live and readers were unaffected.

### 7.3 Problems found and fixed while writing the documents

Writing the documents as-built meant checking each statement against the code and run history. That turned up:

| Finding | Action |
|---|---|
| The digest schedule was never on time and two days had no digest; 02 had marked FR-DLY-01 and NFR-AVL-03 as implemented | Changed to partly implemented (02 v1.1); 12 §1.2 describes what really happens; listed as an open item |
| 07's description of the lock middleware's order of checks and of the sign-in checks was inaccurate | Corrected from the code |
| The section numbers in 07's Chinese module table were wrong | Corrected |
| 08 missed the deployment alert script's 8 tests | Added |
| The projects and resume pages are empty on the live site | Listed as an open item |
| A few small issues: a wrong line in `start-dev.ps1`, `setup.ps1` not installing test dependencies, and so on | Recorded in 10 §11; the code was not changed |

### 7.4 Known defects

| Defect | Effect | See |
|---|---|---|
| The digest schedule is unreliable; a whole day can pass with no digest and no alert | Timeliness of the digest | 12 §1.2 |
| No rate limit on admin sign-in | The admin password can be guessed repeatedly (it is at least 12 characters) | NFR-SEC-10 |
| No automated tests for the front end or the lock middleware | Regressions can only be found by hand | NFR-MNT-04 |
| Tests do not run on push | Testing depends on discipline | 10 §9.5 |
| Public content updates wait for a redeployment | Up to the next day after publishing, unless deployed by hand | 03 §8 |

## 8. Problems and lessons

| # | Problem | How it was solved | Lesson |
|---|---|---|---|
| 1 | Only after the 2026-11 launch did it become clear that `vercel.app` is blocked in mainland China, where the author will live | The public site became a static site on Cloudflare Pages under a new domain; the admin moved to `admin.duole.vip` | Check that the platform works on the target users' network first. The dev machine's internet exit is in Japan, so passing locally says nothing about China |
| 2 | Render's free instance sleeps when idle and takes a minute to wake | The public site does not depend on the back end; only builds call it, after waking it for up to 3 minutes | Free-plan limits can be designed around: keep anything that sleeps off the reader's path |
| 3 | Shared articles must stay private, but the blog repository and its Actions logs are public | Full text lives only in the private repository and is fetched at build time with a read-only token; URLs use opaque IDs; logs print only file counts | A public repository's logs are public too; include them when designing for privacy |
| 4 | Pages Functions match paths by folder: a middleware under `functions/share/` would not see spellings such as `/%73hare/` | The middleware sits at the root and normalises the path before deciding; only the literal `/share/__login` signs in, so the rate limit cannot be bypassed either | Security decisions must use the normalised path, with tests for encoded spellings |
| 5 | arXiv's RSS keeps only the latest issue; by 08:17 it may have moved on, so one issue never fell inside any window | Read arXiv's listing pages instead (they keep the last 5 issues) | Learn an outside source's update times and retention before relying on it |
| 6 | The model provider retired the old model name, and the new model thinks by default, which is slower and dearer | The model name is a setting; thinking is turned off in the settings | Outside services change; keep anything that can change in configuration, not code |
| 7 | GitHub Actions' schedule is often hours late and sometimes slips past midnight | Not solved yet; open item 1 | Time-sensitive jobs cannot rely on Actions cron alone. After going live, read the actual run history, not just "succeeded" |
| 8 | If the local development database pointed at production, demo data and the local password would be written there | The documents forbid it; tests only use databases whose names end in `_test`; production data is exported before changes, and the image migration wrote undo SQL | Guard anything that touches production data: back up first, make it undoable, and tell test and production databases apart by name |
| 9 | On 2026-12-08, merging in a working folder shared by several conversations pushed another conversation's commit to main | Switched back afterwards; since then every git operation starts by checking the branch and changes, using `git worktree` when needed | In a shared working folder, the git state seen at the start goes stale |
| 10 | Checking the documents against the code and run history found the inconsistencies in §7.3 | Each was corrected | Writing as-built documents is itself a review. Statuses need evidence (code, run history), not memory |

## 9. Version record

The project has no formal version numbers; a push to `main` is a release. Notable points:

| Date | Commit / tag | Content |
|---|---|---|
| 2026-11-05 | — | First deployment to Vercel + Render + Neon |
| 2026-11-15 | `de2371d`, tag `vercel-final` | The last all-Vercel version before the Cloudflare move, kept on branch `vercel` |
| 2026-12-08 | `68f435a` | Static site deployed to Cloudflare Pages |
| 2026-12-08 | `7d67f59` | Shared reading live |
| 2026-12-09 | `6e148b3` | Feishu alert on deployment failure |
| 2026-12-10 | `73f55c6` | Images uploaded straight to R2 |
| 2026-12-12 | `f729ff9` | Favourite buttons shown to every reader, unlocked with the author's password |
| 2026-12-12 | `eb6b508` | The latest live code when this report was written |

ai-daily: daily digests since 2026-11-23; the shared-article pipeline went live on 2026-12-09 and produced its first batch on 2026-12-12. The latest remote commit when this report was written was `5b46a39` (the 2026-12-19 batch).

## 10. Open items

In suggested order of priority:

| # | Item | Related | Suggested approach | Priority |
|---|---|---|---|---|
| 1 | The digest schedule is unreliable; a whole day can pass with no digest | FR-DLY-01, NFR-AVL-03 | Use a punctual external scheduler (for example a Cloudflare Workers Cron Trigger) to call the GitHub API at 08:17 and trigger `workflow_dispatch`; also add a "no run today" check with an alert | High |
| 2 | Projects and resume pages are empty | G2 | Enter projects (this blog and ai-daily, for a start) and the resume in the admin | High |
| 3 | No automated tests for the lock middleware (except its image endpoint) or the front end | NFR-MNT-04 | Extend the tests of `functions/_middleware.ts` first (`lib/share-images.test.mjs` shows how), covering 08's TC-SHR bypass cases; then unit-test the pure functions in `lib/` | High |
| 4 | Tests do not run on push | 10 §9.5 | Add a workflow running pytest, the Node tests and lint | Medium |
| 5 | No rate limit on admin sign-in | NFR-SEC-10 | Count failed sign-ins in the back end, or add a WAF rule for `admin.duole.vip`'s sign-in endpoint | Medium |
| 6 | Measure access from mainland China; the fallback for the admin there | NFR-ACC-01, NFR-ACC-02, TC-OPS-15 | Measure in the first week after returning, then decide whether to move the admin to Cloudflare | After return |
| 7 | Remove Vercel Blob and its code | FR-OPS-09 | After 2026-12-24 | On plan |
| 8 | Fill in the expiry dates of the domain and the two GitHub tokens | 12 §5, §6 | The author looks them up at Tencent Cloud and GitHub | Author |
| 9 | RSS and sitemap | FR-BLOG-17 | Generate at static build time | Low |
| 10 | AI Q&A over the author's own articles | FR-BLOG-18 | A portfolio extra; needs its own design | Low |
| 11 | X crawler | FR-PIP-15 | As planned, 2027-03 (phase 3) | Low |
| 12 | Cause of the Turbopack build failure on 12-13 | 12 §9.4 | Found and fixed on 2026-12-28 ([PR 1](https://github.com/KouGyoKui1128/duole-ai-blog/pull/1)) | Done |
| 13 | The small issues in 10 §11 | 10 §11 | Fix in passing | Low |
| 14 | Test plan and test report | 00 §5 | Write after front-end tests exist and one round of system testing has run | Low |

## 11. Conclusion

In five months (with a pause of about ten weeks in the middle), the project went from a learning prototype to a complete, running system: a public blog, an admin, a protected shared-reading area, a daily AI digest and a shared-article pipeline every three days, costing only the domain and model usage. The most important architectural decision was "readers only touch static files": it solved access from mainland China, the sleeping back end and keeping shared articles private, all at once.

The main shortcomings are three: the digest's timeliness suffers from GitHub's schedule; the projects and resume pages, the heart of a portfolio, are still empty; and the front end and the lock lack automated tests. They are the first three items in §10.

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-20 | First edition |
| 1.1 | 2026-12-28 | Open item 12: cause found and fixed |
| 1.2 | 2026-12-29 | §3 now counts deleting shared articles, added after closure |
| 1.3 | 2026-12-29 | Open item 3: the image endpoint now has automated tests |
