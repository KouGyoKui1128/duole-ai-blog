# 00 Documentation Overview

| Item | Value |
|---|---|
| System | DuoLe AI Blog, including the ai-daily content pipeline |
| Document ID | DUOLE-DOC-00 |
| Version | 1.7 |
| Date | 2026-12-19 |
| Chinese version | [../zh/00-overview.md](../zh/00-overview.md) (authoritative) |

## 1. What this documentation set is

This is the full project documentation for the DuoLe AI Blog. It follows the conventions of software delivery in China and uses the document types of **GB/T 8567-2006 *Specification for Computer Software Documentation***, tailored to the size of a one-person project.

Two notes:

- **Written as-built.** During development the project produced a few design documents and decision records, not a waterfall sequence of requirements first and design second. This set was reconstructed on 2026-12-19 from the code, the commit history and those design documents, and it describes the system as it is now. It does not invent reviews, meetings or sign-offs that never happened.
- **No secrets.** duole-ai-blog is a public repository. These documents name secrets and environment variables but never give their values. The full text of shared articles never appears here either.

## 2. The system in one paragraph

A single-author AI engineering blog that doubles as the author's job-search portfolio. It publishes articles, projects and a résumé; the author manages content in an admin area; and a password-protected reading area called Shared Reading holds outside articles that ai-daily collects, selects and translates every three days. ai-daily also posts a daily AI digest to a Feishu group.

| Subsystem | Description | Code |
|---|---|---|
| Public blog | `duole.vip`, a static site on Cloudflare Pages | `duole-ai-blog/apps` (static build) |
| Admin | `admin.duole.vip` on Vercel, where the author manages content | `duole-ai-blog/apps` (server build) + `duole-ai-blog/backend` |
| Backend API | FastAPI on Render, data in Neon PostgreSQL | `duole-ai-blog/backend` |
| Shared Reading | `duole.vip/share/`, password lock and favourites | `duole-ai-blog/apps` (`*.static.tsx`, `functions/`) |
| AI Daily | Collects, scores and summarises articles every day; posts to Feishu | `ai-daily` (private) `ai_daily/` |
| Shared-article pipeline | Every three days selects and translates articles, writes the files and triggers a blog deploy | `ai-daily` (private) `ai_daily/site/` |

## 3. Document list

| ID | Document | Contents | Phase |
|---|---|---|---|
| 00 | [Documentation Overview](00-overview.md) | This file | — |
| 01 | [Project Plan](01-project-plan.md) | Background, goals, feasibility, scope, milestones, risks | Initiation |
| 02 | [Software Requirements Specification](02-requirements.md) | Roles, use cases, functional and non-functional requirements, constraints | Requirements |
| 03 | [High-Level Design](03-high-level-design.md) | System and deployment architecture, technology choices, security design | High-level design |
| 04 | [Database Design](04-database-design.md) | ER diagram, table definitions, D1, file-based data | High-level design |
| 05 | [Interface Design](05-interface-design.md) | Backend REST API, external interfaces, shared-article file format | High-level design |
| 06 | [UI Design](06-ui-design.md) | Screen list, screen flow, each screen | High-level design |
| 07 | [Detailed Design](07-detailed-design.md) | Module design, processing flows, key logic | Detailed design |
| 08 | [Test Case Specification](08-test-cases.md) | Test scope and environment, test cases, automated coverage | Testing |
| 09 | [Requirements Traceability Matrix](09-traceability-matrix.md) | Requirement → design section → test case | Throughout |
| 10 | [Development and Environment Setup Guide](10-development-guide.md) | Local environment, configuration, coding conventions, branching | Development |
| 11 | [Deployment Guide](11-deployment-guide.md) | Deploying each platform, domain and DNS, R2 | Release |
| 12 | [Operations Manual](12-operations-manual.md) | Monitoring and alerts, backup and restore, secret inventory, incident handling | Operations |
| 13 | [Project Summary Report](13-project-summary.md) | Goals met, actual schedule, cost, lessons, open items | Closure |
| 14 | [Product Overview](14-product-overview.md) | Introduction for visitors and interviewers | Delivery |
| 15 | [User Manual](15-user-manual.md) | The author's everyday tasks: writing, managing content, favourites, ai-daily | Delivery |
| 16 | [Glossary](16-glossary.md) | Chinese–English terms | Throughout |

## 4. Suggested reading order

| Reader | Order |
|---|---|
| Interviewers, anyone wanting a quick look | 14 → 03 → 13 |
| A developer taking over | 00 → 02 → 03 → 07 → 10 |
| Whoever deploys and operates it | 03 → 11 → 12 |
| The author, day to day | 15 → 12 |
| Anyone studying how a documentation set is organised | 00 → 01 → 02 → 09 → 13 |

## 5. Mapping to GB/T 8567-2006

GB/T 8567-2006 lists more than twenty document types. The table shows where each one lives in this project, or why it is left out.

| GB/T 8567 document | In this project |
|---|---|
| Feasibility Analysis (Study) Report | Chapter 3 of 01 |
| Software Development Plan | 01 |
| Software Configuration Management Plan, Software Quality Assurance Plan | Key points in chapter 8 of 01; practice in 10 |
| Operational Concept Description | Operating scenarios in 02 |
| System/Subsystem Specification, Software Requirements Specification | Merged into 02 (the system is too small for two levels) |
| Interface Requirements Specification | External interface requirements in 02 |
| Data Requirements Description | 04 |
| System/Subsystem Design Description | 03 |
| Software Design Description | Split into 03 (structure) and 07 (module detail) |
| Database Design Description | 04 |
| Interface Design Description | 05 |
| (not a separate GB/T 8567 type) UI design | 06, a separate volume as is common practice |
| Software Test Plan | **Not written yet.** Scope, environment and approach open document 08 |
| Software Test Description | 08 |
| Software Test Report | **Not written yet.** To follow once front-end tests exist and a round of system testing has been run |
| Software Installation Plan | Part of 11 |
| Computer Programming Manual | Part of 10 |
| Computer Operation Manual | 12 |
| Software User Manual | 15 |
| Software Product Specification | Replaced by 14, a reader-facing product overview |
| Software Version Description | Version history in 13 |
| Project Development Summary Report | 13 |
| Development Progress Monthly Report | **Not applicable.** One-person project; progress is the commit history |
| Software Transition Plan | **Not applicable.** Nobody to hand over to |
| Firmware Support Manual | **Not applicable.** No firmware |
| (throughout) Requirements traceability | 09, a volume of its own for easy lookup |

## 6. Original design records

These design documents and mock-ups were written during development and record the decisions and their reasons. The new documents refer to them and leave them unchanged.

| File | Contents |
|---|---|
| `docs/design/share.md` | Design of Shared Reading and the move to Cloudflare, with decision records |
| `docs/design/duole-site.html`, `docs/design/article-detail.html` | Visual designs of the public site and the article page |
| `docs/prototypes/duole-share-prototype.html` | Prototype of the Shared Reading pages |
| `docs/design.md` in the ai-daily repository | Design of AI Daily and the shared-article pipeline, with decision records. ai-daily is private, so public readers cannot open it |

## 7. Conventions

- **IDs**: functional requirements are `FR-<subsystem>-<n>`, non-functional `NFR-<category>-<n>`, constraints `CON-<n>`, test cases `TC-<subsystem>-<n>`. IDs are never reused; a dropped requirement keeps its ID and is marked "cancelled".
- **Subsystem codes**: `BLOG` public blog, `ADM` admin, `SHR` Shared Reading, `DLY` AI Daily, `PIP` shared-article pipeline, `OPS` deployment and operations.
- **Diagrams**: Mermaid inside the Markdown, rendered by GitHub.
- **Dates**: always explicit (e.g. 2026-12-08); times are Beijing time unless stated.
- **Terms**: as defined in 16 Glossary. For example "the author" is the site's only writer, never "the administrator"; an "article" is one the author wrote, a "shared article" is an outside article in Shared Reading.
- **Languages**: Chinese is the original; each English document matches one Chinese document with the same file name under `docs/en/`. Where they differ, the Chinese version wins.

## 8. Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition: 00, 01, 02 |
| 1.1 | 2026-12-19 | Added 03–07; the former `docs/ARCHITECTURE.md` merged into 03 and `docs/API.md` into 05 |
| 1.2 | 2026-12-19 | Added 08 and 09; 09 is generated by `docs/tools/build-traceability.py` |
| 1.3 | 2026-12-19 | Added 10–12; the old `docs/DEVELOPMENT.md` and root `CONFIGURATION.md` merged into 10, `docs/DEPLOYMENT.md` and `docs/DOMAIN.md` into 11 and 12. 08 now lists the deployment alert script's Node tests |
| 1.4 | 2026-12-20 | Added 13–16; the old root `GLOSSARY.md` merged into 16. The run history showed the digest schedule is unreliable, so FR-DLY-01 and NFR-AVL-03 in 02 are now partly implemented, and 12 records what actually happens and the incidents |
| 1.5 | 2026-12-28 | 12 records the cause and fix of the intermittent static build failures; 07, 10 and 13 updated to match |
| 1.6 | 2026-12-29 | Shared Reading gains deleting (FR-SHR-16): 02, 04–09, 12, 13, 15 and 16 updated to match |
| 1.7 | 2026-12-29 | Shared-article images (掘金) are copied: 02–05, 07, 08, 10–13 and 16 updated to match |
