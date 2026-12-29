# 16 Glossary

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-16 |
| Version | 1.2 |
| Date | 2026-12-20 |
| Chinese original | [../zh/16-glossary.md](../zh/16-glossary.md) |

> The terms used in these documents, the interface and the code, in Chinese and English. The domain terms in §1 are a convention: documents, interface text and code names follow them, and the "Avoid" column lists confusable wording to stay away from.
>
> The old root `GLOSSARY.md` has been merged into §1.

## 1. Domain terms

### 1.1 People

| Chinese | English | Definition | Avoid |
|---|---|---|---|
| 作者 | Author | The site's only writer and manager, and the only person who can sign in to the admin | admin, editor, user, administrator |
| 访客 | Visitor | Someone who reads public content without signing in | user, reader account, viewer |
| 好文读者 | Shared-reading reader | Someone with the shared password who can open shared reading (the author's friends) | member, subscriber |

### 1.2 The author's content

| Chinese | English | Definition | Avoid |
|---|---|---|---|
| 文章 | Article | An article the author wrote. "Article" alone never includes shared articles | post, blog post (fine in speech, not in documents) |
| 英文文章 | English Article | An original article the author wrote in English. It stands on its own; it is not a translation of a Chinese article | translation, English version, excerpt, repost |
| 草稿 | Draft | An article or project only the author can see | under review, pending, taken down |
| 已发布 | Published | An article or project visitors can see | approved, reviewed, public |
| 合集 | Series | A reading order the author sets for articles in one language. An article belongs to at most one series. Tags say what an article is about; a series says which to read first | column, series tag, category, collection |
| 标签 | Tag | A label saying what an article is about; an article can have several | category, keyword |
| 项目 | Project | A piece of work by the author, shown on the projects page | case study, portfolio item (fine in speech) |
| 简历 | Resume | The author's headline, introduction, experience, skills and education; there is one | CV, profile |
| slug | Slug | The name of an article, series, project or tag in its address; lowercase letters, digits and hyphens only | alias, path, ID |

### 1.3 Shared reading

| Chinese | English | Definition | Avoid |
|---|---|---|---|
| 好文共享 | Shared Reading | The password-protected reading area (`/share/`) holding outside articles picked automatically, for the author and those with the password only | repost area, news, subscription, public section |
| 好文 | Shared Article | One article in shared reading. Its author is the outside original author, not the site's author; the content is produced by ai-daily, never passes through the admin and is not in the database. English ones come with a machine-translated Chinese full text | article (that means the author's own), English Article (the author's English original), draft |
| 共享密码 | Shared password | The password for shared-reading readers (`SHARE_PASSWORD`). Changing it makes everyone who used it sign in again | access code, passphrase |
| 作者密码 | Author's password | The author's own password for shared reading (`SHARE_OWNER_PASSWORD`); only signing in with it allows favouriting and deleting. Not the admin password | administrator password, admin password |
| 收藏 | Favorite | A mark the author puts on a shared article. Favourites stay on the site for good, outside the retention period. Only the author can favourite; readers can see favourites but not change them | like, pin, select (selecting is a pipeline step) |
| 批次 | Batch | The group of shared articles ai-daily produces every 3 days, at most 10. The list is grouped by batch | issue, round |
| 保留期 | Retention period | Shared articles stay on the site for 6 months from the day they were added, then go offline automatically; favourites excepted | validity, expiry |
| 已审阅 | Reviewed | A shared article the author has edited by hand (`reviewed: true`); never overwritten automatically | proofread, confirmed |
| 下线 | Hidden | A shared article marked `hidden: true` in its ai-daily file and no longer shown, for example at the original author's request | deleted (that is done on the page) |
| 删除好文 | Deleted | A poor shared article the author took off the site with the delete button. Its ID is kept in D1 and the ai-daily file stays, so it is never picked again | hidden, unfavourited |
| 示例数据 | Samples | Fictional shared articles used to build when the real ones are absent (`apps/content/share-samples/`); the page says so | test data, fake data |

### 1.4 AI Daily and the shared-article pipeline

| Chinese | English | Definition | Avoid |
|---|---|---|---|
| AI 日报 | AI Daily digest | The card posted to the Feishu group each day, listing the day's selected AI articles with one-line Chinese summaries | news, briefing, push |
| ai-daily | ai-daily | The private repository and program that produce the digest and shared articles | crawler (it does more than crawl) |
| 信息源 | Source | A site or API the digest collects from, such as arXiv or Hacker News, configured in `config/sources.toml` | channel, feed |
| 统计区间 | Window | The publication-time range one digest covers. For push date D it is [D-2 22:00, D-1 22:00) Beijing time | period, cycle |
| 粗筛 | Pre-filter | Removing clearly irrelevant candidates by rule (keywords, source, caps) before scoring | filter, first pass |
| 打分 | Scoring | A model scoring digest candidates for relevance, depth and novelty | review (that is the shared-article step) |
| 候选池 | Candidate pool | Articles the digest scored above the line, waiting for shared-article review (`state/site_pool.json`) | material library, queue |
| 评审 | Review | A model reading the full text and scoring a shared-article candidate against the selection criteria, deciding whether it is picked | scoring (that is the digest step), moderation |
| 精选标准 | Selection criteria | The dimensions and veto conditions used in review, configured in `config/site.toml` | rules, algorithm |
| 卡片 | Card | A message card in the Feishu group: digest, nothing today, alert, batch | notification, message |
| 告警 | Alert | The red card sent to the Feishu group when something fails | alarm, error notice |
| 归档 | Archive | The Markdown record of each digest and batch, including rejected candidates and why | log, backup |
| 试运行 | Dry run | `--dry-run`: runs normally but posts nothing and writes no state; output goes to a temporary folder | test run, rehearsal |

## 2. System parts

| Chinese | English | Definition |
|---|---|---|
| 公开站 | Public site | `duole.vip`, the front end's static build, on Cloudflare Pages |
| 后台 | Admin | `admin.duole.vip`, the front end's server build, on Vercel, where the author manages content |
| 后端 | Back end | The FastAPI service on Render, used only by the admin and static builds |
| 静态版 / 静态构建 | Static build | The front-end build with `STATIC_EXPORT=1`, generating an HTML file per page; contains `*.static.tsx` and plain pages only |
| 服务器版 | Server build | The default front-end build; contains `*.admin.tsx` and plain pages only |
| 密码锁 | Password lock | The Pages Functions middleware protecting `/share/` (`apps/functions/_middleware.ts`) |
| 部署工作流 | Deployment workflow | duole-ai-blog's `deploy-static`: builds the static site and uploads it to Cloudflare Pages |
| 唤醒 | Wake-up | Before a static build, requesting the back end repeatedly until the sleeping Render instance is up, for at most 3 minutes |
| 休眠 | Sleep / spin-down | Render's free instance stops after 15 idle minutes and takes about a minute to answer the next request |
| 生成封面 | Generated cover | The abstract cover generated for articles without a cover image |
| 点阵面板 | Dot-matrix panel | The LED-style reading-progress panel on the left of the article page, with a pixel game |
| 命令面板 | Command palette | The search box opened with `Ctrl K` |

## 3. Technical terms

| Term | Meaning |
|---|---|
| As-built | Documents describe the system as it actually is, not as planned. This set is written that way |
| GB/T 8567-2006 | The Chinese national standard "Specification for computer software documentation", listing the documents a software project should have. This set is tailored from it (00 §5) |
| JWT | JSON Web Token, issued on admin sign-in and kept in the `access_token` cookie for 7 days |
| HttpOnly cookie | A cookie page scripts cannot read, so malicious scripts cannot steal it |
| HMAC | Signing content with a secret key. Shared-reading cookies are signed this way with a key that includes the password, so changing the password invalidates old cookies |
| Path normalisation | Turning spellings such as `/SHARE/`, `/%73hare/` or `//share/` into one standard form before deciding, so the lock cannot be bypassed |
| Presigned URL | A short-lived upload address signed by the server; the browser uses it to send the image straight to R2 without passing through the server |
| CORS | Cross-origin resource sharing. R2 accepts uploads only from the admin domain and local development |
| WAF rate limit | A Cloudflare firewall rule; shared-reading sign-in is blocked for 10 seconds after more than 4 attempts in 10 seconds |
| Cloudflare Pages | Static-site hosting, where the public site lives |
| Pages Functions | Functions run on Cloudflare's edge; the password lock is one |
| Direct Upload | A Pages deployment mode: build elsewhere (here, GitHub Actions) and upload the result |
| R2 | Cloudflare's object storage, holding images: the blog's are public at `img.duole.vip`, the copies of shared-article images are in a private bucket behind the password |
| D1 | Cloudflare's SQLite database, holding shared-article favourites |
| Neon | Hosted PostgreSQL. The pooled address is for the back end, the direct one for export and migrations |
| Render | The platform hosting the back end, configured in `render.yaml` |
| Vercel | The platform hosting the admin |
| GitHub Actions | GitHub's automation, used here for deployment and scheduled jobs |
| Scheduled job | An Actions `schedule` (cron). GitHub does not promise punctuality; runs are often hours late (12 §1.2) |
| `workflow_dispatch` | Runs a workflow at once, by hand or through the API |
| `repository_dispatch` | Triggers a workflow from another repository through the API. ai-daily uses it to tell the blog to deploy (type `share-updated`) |
| Fine-grained token | A GitHub access token that can be limited to one permission on one repository; it expires |
| GitHub Secrets | Encrypted secrets stored in a repository, available only while a workflow runs |
| Turbopack | Next.js's build tool |
| OpenAI-compatible API | A model API in the same format as OpenAI's; changing provider means changing only the address, key and model name |
| Real-name verification (实名认证) | The identity check every domain registered with a Chinese registrar needs; the domain does not resolve until it passes |
| ICP filing (ICP 备案) | The filing required for sites hosted on mainland Chinese servers. This project has none (CON-04) |
| NS (nameservers) | Decide who resolves a domain. `duole.vip`'s nameservers point to Cloudflare |

## 4. ID schemes

| ID | Meaning | Defined in |
|---|---|---|
| G1–G6 | Project goals | 01 §2.2 |
| M0–M6 | Milestones | 01 §7.1 |
| FR-`<subsystem>`-nn | Functional requirements | 02 |
| NFR-`<category>`-nn | Non-functional requirements | 02 |
| CON-nn | Constraints | 02 |
| BLOG, ADM, SHR, DLY, PIP, OPS | Subsystems: public blog, admin, shared reading, AI Daily, shared-article pipeline, deployment and operations | 00 §7 |
| IF-nn | Interfaces | 05 |
| P01–P11, S01–S03, A01–A10 | Screens: public blog, shared reading, admin | 06 |
| TC-`<subsystem>`-nn | Test cases | 08 |
| E1–E5 | Test environments | 08 §2.2 |
| `B`, `D`, `N` | Sources of automated tests in 08: back end, ai-daily, deployment alert script | 08 §2.4 |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-20 | First edition. Merges the old root `GLOSSARY.md` |
| 1.1 | 2026-12-29 | Added "deleted" |
| 1.2 | 2026-12-29 | The R2 entry covers the private bucket for shared-article images |
