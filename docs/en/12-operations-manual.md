# 12 Operations Manual

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-12 |
| Version | 1.4 |
| Date | 2026-12-19 |
| Chinese original | [../zh/12-operations-manual.md](../zh/12-operations-manual.md) |

> For whoever runs the system day to day (today, the author): how to tell the system is healthy, what to do when it is not, how to back up and restore, which secrets need looking after, and what needs doing regularly. It corresponds to the "computer operation manual" in GB/T 8567. Platform configuration is in [11 Deployment Guide](11-deployment-guide.md); everyday use of the admin, such as writing articles, is in 15 User Manual.
>
> The "data export" part of the old `docs/DEPLOYMENT.md` and the "everyday operations" part of `docs/DOMAIN.md` have been merged into this document. Secrets are named only, never given.

## 1. What is operated

### 1.1 Overview

| Part | Platform | Always running? | Who notices first when it breaks |
|---|---|---|---|
| Public site `duole.vip` | Cloudflare Pages | No, static files | Every reader |
| 好文共享 (shared articles) `/share/` | Cloudflare Pages Functions + D1 | Per request | Readers with the password |
| Admin `admin.duole.vip` | Vercel | Per request | The author |
| Back-end API | Render Free | Sleeps after 15 idle minutes | The author (admin), static builds |
| Database | Neon Free | Hosted | The author (admin), static builds |
| Images `img.duole.vip` | Cloudflare R2 | Hosted | Every reader (images) |
| AI Daily, shared-article pipeline | GitHub Actions (ai-daily) | Scheduled | The Feishu group, 好文共享 |
| Static-site deployment | GitHub Actions (duole-ai-blog) | Scheduled and event-driven | Updates to the public site |

The public site does not depend on the back end: with the back end, database and admin all down, `duole.vip` stays readable; only new content cannot go out (NFR-AVL-01).

### 1.2 Scheduled jobs

| Beijing time | UTC | Repository | Workflow | Content |
|---|---|---|---|---|
| Daily 03:23 | 19:23 | duole-ai-blog | `deploy-static` | Rebuilds the public site with articles published or edited in the admin |
| Daily 08:17 | 00:17 | ai-daily | `daily` | The digest, pushed to Feishu |
| Daily 09:17 | 01:17 | ai-daily | `site` | A shared-article batch when 3 days have passed, then tells the blog to deploy |

**Scheduled runs do not start on time.** GitHub does not promise punctual schedules. From the run history:

- From 2026-11-24 to 12-20, `daily` ran 26 times on schedule and **never posted before 08:30 on its day**. Most runs started in the Beijing afternoon or evening; the latest was more than 20 hours late.
- A few slipped past midnight and posted the next day's digest. So **2026-12-01 and 12-15 had no digest at all**, and no alert either (the workflow never ran, so nothing could fail); 12-16 got two.
- `deploy-static` and `site` behave the same: the 03:23 deployment often runs in the daytime.

So a late digest is not a fault; investigate if nothing has arrived by 23:00 (§8). The real fix is in 13's open items (trigger `workflow_dispatch` from an external scheduler).

## 2. Monitoring and alerts

### 2.1 Where alerts come from

There is no dedicated monitoring service. Problems surface through these channels:

| Situation | Sent by | Sent to | Content |
|---|---|---|---|
| Static-site deployment fails, is cancelled or times out | duole-ai-blog `deploy-static` | Feishu group (red card) | Trigger, commit, failed step, run link |
| Digest workflow fails | ai-daily `daily` | Feishu group (red card) | Which step failed, run link |
| All sources fail / the model is completely unavailable | The ai-daily program itself | Feishu group (red card) | The run still counts as successful; the archive holds each source's error |
| Shared-article batch fails | ai-daily `site` | Feishu group (red card) | Which step failed; if committed but not notified, how to resend |
| A hand edit could not notify the blog | ai-daily `share-notify` | Feishu group (red card) | Suggests checking `BLOG_DISPATCH_TOKEN` |
| Any workflow fails | GitHub | The repository owner's email | GitHub's own failure notice |
| Back end fails to start or fails its health check | Render | Render dashboard (and the account's email notification settings) | A failed deploy keeps the old version live |

### 2.2 Checking health each day

**The Feishu group is enough.** The digest always sends one of three cards each day (NFR-AVL-03):

| Card | Meaning |
|---|---|
| 🤖 AI 日报 (blue) | Healthy, with picks. Failed sources are noted at the bottom |
| 🤖 AI 日报 · 今日无高质量更新 (grey) | Healthy; nothing passed the threshold |
| ⚠️ 运行失败 (red) | Something is wrong; follow the card (§8) |

A whole day without any card means trouble: either the workflow failed and its alert did not go out, or the schedule slipped past midnight (§1.2).

Shared-article batches run every 3 days; a healthy one sends "📚 好文共享已更新 · N 篇" or the grey "本批无新好文".

### 2.3 Gaps in monitoring

| Gap | Effect | Current workaround |
|---|---|---|
| No uptime monitoring of `duole.vip` or `admin.duole.vip` | A Cloudflare or Vercel outage sends no notice | Rely on the platforms' status pages; run the checks in §3.5 when needed |
| No error-log aggregation | Admin or back-end errors are found only while using them | Read the logs in the Vercel and Render dashboards |
| No usage warnings | Nothing warns as free quotas run low | Check each platform's usage monthly (§6) |

## 3. Everyday operations

### 3.1 Publishing an article right away

GitHub → duole-ai-blog → **Actions → deploy-static → Run workflow**; live in about 3 minutes (NFR-PERF-03). Otherwise the site updates by itself at 03:23 each day, and any push to `main` also deploys.

### 3.2 Re-running a day's digest

- **On Actions** (recommended): ai-daily → **Actions → daily → Run workflow**, `date` = `YYYY-MM-DD`. A card for that day is pushed again and the day's archive overwritten.
- **Local preview only**: `python -m ai_daily run --dry-run --date YYYY-MM-DD` (10 §7).

A day can be re-run any number of times: articles first pushed on that date do not count as "already pushed". For dates long past, some sources no longer list that day's articles, so the result is smaller.

### 3.3 Shared articles: a batch now, retranslation

| Task | How |
|---|---|
| A batch now instead of waiting 3 days | ai-daily → Actions → site → Run workflow, tick `force` |
| Retranslate some articles | Same, with `retranslate` = article IDs separated by spaces. Those with `reviewed: true` are skipped |

### 3.4 Shared articles: hand edits, taking down

Edit the files under `site/share/` in the ai-daily repository and push to `master`; `share-notify` tells the blog to deploy and the change is live in minutes.

| Task | What to change |
|---|---|
| Fix a translation so it is never overwritten | Edit the text and set `reviewed` to `true` |
| Stop showing an article (for example at the original author's request) | Set `hidden` to `true` (NFR-PRV-02) |

For an article that is simply not good enough to keep, deleting it on the `/share/` page is quicker (15 §6.4). When the original author asks for removal, use `hidden`: the page file is replaced on Cloudflare within minutes of the push, while deleting on the page only hides the article until the next deployment (every night, or a manual `deploy-static` run) drops the file.

**Bringing back an article deleted on the page**: Cloudflare dashboard → D1 → `duole-share` → Console. Find the ID, delete its row, then run `deploy-static` by hand:

```sql
SELECT id, created_at FROM removed ORDER BY created_at DESC;
DELETE FROM removed WHERE id = '<article ID>';
```

The file format is defined in `docs/design/share.md` §6.

### 3.5 Checking the live state

```powershell
curl.exe -s -o NUL -w "%{http_code}`n" https://duole.vip/
```

```powershell
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" https://www.duole.vip/blog/
```

```powershell
nslookup duole.vip 223.5.5.5
```

```powershell
curl.exe -s https://duole-ai-blog-api.onrender.com/health
```

Expected, in order: `200`; `301 https://duole.vip/blog/`; Cloudflare IPs (`104.21.x.x`, `172.67.x.x`); `healthy` (about a minute's wait if the back end is asleep). The full go-live checks are in 11 §11.

### 3.6 Changing passwords

| Password | Where | Afterwards |
|---|---|---|
| Admin (author) password | The admin's 修改密码 page (A10). Changing Render's `AUTHOR_PASSWORD` does nothing | Applies at once |
| Shared password `SHARE_PASSWORD` | Cloudflare Pages Variables and Secrets | Applies after a redeployment. The cookie signing key includes the password, so **every reader signed in with the shared password must sign in again**; give them the new one |
| Author's shared-article password `SHARE_OWNER_PASSWORD` | Same | Applies after a redeployment; the author signs in again, readers are unaffected. It must not equal the shared password, or the author's password stops working |
| `SHARE_COOKIE_SECRET` | Same | After a redeployment **everyone** signs in again. Change it if a cookie may have leaked |

## 4. Backup and restore

### 4.1 Backup policy

| Data | How it is backed up | When |
|---|---|---|
| All PostgreSQL tables + the R2 images they reference | `scripts/export-production.ps1` exports a zip | After each batch of new content; before schema changes or data migrations; at least monthly |
| D1 favourites and deleted articles | Not backed up separately. The data is tiny; losing it means shared articles older than 6 months go offline and deleted ones come back | — |
| ai-daily files (shared articles, archives, state) | In Git, with full history | Automatic |
| Code | GitHub | Automatic |

Neon's own point-in-time restore window is short (see the dashboard for the current length) and only helps right after an incident; long-term backups come from the export script.

Existing exports (in `duole-ai-blog-backups/` next to the repository):

| File | Context |
|---|---|
| `duole-blog-20261115-184223.zip` | First export |
| `duole-blog-20261207-205954.zip` | Before moving to Cloudflare |
| `duole-blog-20261210-210315.zip` | Before moving images to R2 |
| `undo-r2-migration-20261210T130606.sql` | Undo statements for the image migration (§9.2) |

### 4.2 Export

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-production.ps1
```

- Run `neon env pull` at the repository root first. The script reads `DATABASE_URL_UNPOOLED` from the root `.env.local` (the direct address; `pg_dump` cannot use the pooled one) and never prints it.
- A PostgreSQL client no older than the production server must be installed.
- The script only reads: it does not change the production database or start the back end.
- It writes `duole-blog-<time>.zip`, by default into `duole-ai-blog-backups/` next to the repository, containing:
  - `database.dump`: the whole database (`pg_dump` custom format)
  - `images/`: the R2 and Vercel Blob images the database references, at their original paths (`articles/...`, `projects/...`)
  - `manifest.json`: export time, row counts per table, image download results
- **The export contains the author's email and password hash.** The script refuses to save it inside the repository (NFR-PRV-03); do not send it to anyone.
- Exit code 0 is success; 2 means some images failed to download, listed under `images.failed` in `manifest.json`.
- Trial run against the local development database: add `-EnvFile backend\.env -Variable DATABASE_URL -OutputDir <folder outside the repository>`.

### 4.3 Restoring into a new database

1. Create an empty database and import **before the back end first connects to it**. The back end creates tables and the author account on start, so starting first makes the import conflict.

   ```bash
   unzip duole-blog-<time>.zip -d export
   pg_restore --no-owner --no-acl --file=- export/database.dump \
     | sed '/^ALTER TABLE ONLY .* SET (pg_attver=[0-9]*);/d' \
     | psql -v ON_ERROR_STOP=1 --single-transaction "$DATABASE_URL"
   ```

   The `sed` removes Neon's own `pg_attver` settings, which plain PostgreSQL does not understand, so `pg_restore --dbname` directly would fail. The whole import is one transaction: on failure nothing is applied.

   The author account and password are restored as they were; `AUTHOR_EMAIL` and `AUTHOR_PASSWORD` no longer apply.

2. Compare the row counts in `manifest.json` to confirm the import is complete.
3. Put the files from `export/images/` into the new image storage.
4. If the image addresses change, update them in the database. Skip this when staying on R2. The example uses `/uploads/`; use the real address:

   ```sql
   UPDATE articles SET content = regexp_replace(content, 'https://(img\.duole\.vip|[a-z0-9]+\.public\.blob\.vercel-storage\.com)/', '/uploads/', 'g');
   UPDATE projects SET cover_url = regexp_replace(cover_url, 'https://(img\.duole\.vip|[a-z0-9]+\.public\.blob\.vercel-storage\.com)/', '/uploads/', 'g') WHERE cover_url IS NOT NULL;
   ```

5. Point the back end's `DATABASE_URL` at the new database, redeploy the back end, then run `deploy-static` once.

## 5. Secrets and tokens

Names and locations only. **Values exist only in the places in the "Stored in" column**, never in a file, chat or document.

### 5.1 List

| Name | Stored in | Used by | Permission / requirement | Expiry |
|---|---|---|---|---|
| `SECRET_KEY` | Render environment (generated) | Back end, signing JWTs | At least 32 characters | None |
| `DATABASE_URL` | Render environment; root `.env.local` (`neon env pull`) | Back end; export script | Neon connection string including the database password | None |
| `AUTHOR_EMAIL` / `AUTHOR_PASSWORD` | Render environment | Only on first start, to create the author account | Password at least 12 characters | Spent after first use |
| `SERVER_API_BASE` | Vercel environment; duole-ai-blog Secrets | Admin forwarding; static build | An address, not a secret | — |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE` | Vercel environment (Production); local `apps/.env.local` | Admin, signing upload addresses | R2 token: Object Read & Write on `duole-media` only | See the R2 dashboard |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (a second set) | ai-daily Secrets | Storing copies of article images | R2 token: Object Read & Write on `duole-share-images` only | See the R2 dashboard |
| `CLOUDFLARE_API_TOKEN` | duole-ai-blog Secrets | Deploying Pages; reading D1 favourites | Pages: Edit + D1: Read; cannot change DNS | No expiration |
| `CLOUDFLARE_ACCOUNT_ID` | duole-ai-blog Secrets | Same | Not a secret | — |
| `SHARE_CONTENT_TOKEN` | duole-ai-blog Secrets | Fetching shared articles at build time | Fine-grained, read-only on ai-daily only | Fill in: ______ |
| `SHARE_FAVORITES_DB_ID` | duole-ai-blog Secrets | Reading favourites at build time | Not a secret | — |
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | Both repositories' Secrets; ai-daily local `.env` | Every Feishu card | Group bot with signature verification | None |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` / `SITE_LLM_MODEL` | ai-daily Secrets; local `.env` | Scoring, summaries, review, translation | Key reserved for ai-daily, with a monthly cap | See the provider |
| `BLOG_DISPATCH_TOKEN` | ai-daily Secrets | Telling the blog to deploy | Fine-grained, Contents read/write on duole-ai-blog only | Fill in: ______ |
| `SHARE_PASSWORD` / `SHARE_OWNER_PASSWORD` / `SHARE_COOKIE_SECRET` | Cloudflare Pages Secrets | Shared-article lock | Both passwords at least 12 characters, random, different from each other | None |

GitHub fine-grained tokens expire. Note the date GitHub shows when creating each one, fill in the blanks above, and set a reminder a week ahead in the calendar in §6.

### 5.2 Rotating secrets

| Name | Steps | Effect |
|---|---|---|
| `SECRET_KEY` | Change (or regenerate) it in Render, redeploy | The author signs in to the admin again |
| Database password | Reset in Neon → update `DATABASE_URL` in Render → redeploy → `neon env pull` locally again | Until updated, the admin and builds cannot reach the database |
| R2 keys | Create new ones in R2 → update Vercel and `apps/.env.local` → redeploy Vercel → confirm uploads work → delete the old ones | None: create first, delete last |
| `CLOUDFLARE_API_TOKEN` | Roll it on the API Tokens page (or create a new one and delete the old) → update the GitHub Secret | Deployments fail until updated; the live site is unaffected |
| `SHARE_CONTENT_TOKEN` / `BLOG_DISPATCH_TOKEN` | Regenerate (or create) in GitHub → update the repository's Secret → run `deploy-static` / `share-notify` once to verify | Shared articles cannot go live until updated |
| Feishu webhook | Regenerate in the Feishu group → update both repositories' Secrets and the local `.env` | No cards until updated, **alerts included** |
| Model key | Create a new one at the provider → update the ai-daily Secret → delete the old one | Red digest cards until updated |
| The three shared-article secrets | See §3.6 | See §3.6 |

If a secret may have leaked: rotate it first, then check what it could do (the permission column above), then review the platform's activity log.

## 6. Regular maintenance

| How often | Task |
|---|---|
| Daily | Check the Feishu group for the digest card (§2.2) |
| After each shared-article batch | Read the counts at the bottom of the batch card: failed translations, budget exhausted, full text not fetched |
| Monthly | Export the data (§4.2); check model usage and balance (translation stays under ¥50 a month, NFR-CST-02); check free-quota usage of Neon, R2, Cloudflare Pages and GitHub Actions |
| Within every 60 days | At least one commit to duole-ai-blog. GitHub disables scheduled workflows in public repositories with no activity for 60 days, after which the 03:23 deployment stops running (§8) |
| A week before a token expires | Rotate `SHARE_CONTENT_TOKEN` and `BLOG_DISPATCH_TOKEN` (§5.2) |
| Before the domain expires | Renew at Tencent Cloud. Expiry date: ______ (look it up in the Tencent Cloud domain console). An expired domain takes the site down |
| After 2026-12-24 | Delete Vercel Blob and the build code that copies Blob images (FR-OPS-09, 11 §12) |
| First week after returning to China | Test every page from a mainland network (TC-OPS-15) |

## 7. Rollback

| Part | How | Notes |
|---|---|---|
| Public site | Cloudflare → Workers & Pages → duole-ai-blog → **Deployments**, **Rollback** on an older version | Immediate (NFR-AVL-02). The next `deploy-static` deploys the latest code again, so fix the cause in the code |
| Admin | Vercel → project → Deployments, promote an older deployment to Production (Instant Rollback) | Rolls back front-end code only, not data |
| Back end | Render → service → Events / Deploys, roll back to an older deploy | Schema changes are not undone (no migration rollback, 04 §2.4) |
| Database | Restore the exported zip into a new database (§4.3) and switch `DATABASE_URL` | Changes after the export are lost, which is why exports come before schema changes |
| Code | `git revert` the bad commit and push to `main` | All three platforms redeploy |
| ai-daily shared articles | Revert the file in `site/share/` or set `hidden: true`, push | `share-notify` triggers a deployment |

A failed deployment keeps the previous successful version live, so it needs no rollback.

## 8. Troubleshooting

| Symptom | Usual cause | Action |
|---|---|---|
| Red `deploy-static` card, failed step Build static site | The Render back end did not wake within 3 minutes, or a build request to it still failed after 3 retries | Read the log first. Lines containing "秒后重试" (retrying in N seconds) mean the back end kept failing: check Render, then run it again |
| Same, and the log says `next/font/google queries have exactly one entry` | Some code uses `next/font/google` again and a font download failed during the build (§9.4) | Switch it to a local font (10 §9.3) |
| Failed step Fetch the 好文共享 articles | `SHARE_CONTENT_TOKEN` expired or deleted | Rotate it as in §5.2 |
| Failed step Fetch the 好文共享 favourites | The deployment token lacks D1 read, or `SHARE_FAVORITES_DB_ID` is wrong | Check the token (11 §8.3 step 4) and the ID. Stopping here is intentional |
| Failed step Deploy to Cloudflare Pages / Create the Pages project | `CLOUDFLARE_API_TOKEN` invalid or lacking permission | Recreate it as in 11 §7.1 and update the Secret |
| The batch card says "有配图没存下" (images not saved) | An image could not be downloaded, or ai-daily's R2 keys are invalid or lack permission | Look for `not saved` in the `site` workflow log: `R2 answered HTTP 403` means the keys, recreate them as in 11 §8.4; then fetch the article again with `retranslate` |
| Every 掘金 image in shared articles shows the placeholder | `SHARE_IMAGES` is not bound to Pages, or the site was not redeployed after binding | Check steps 2 and 5 of 11 §8.4 |
| An article published in the admin is missing on `duole.vip` | The public site has not been rebuilt | Run `deploy-static` by hand (§3.1) |
| No 03:23 deployment for several days | The public repository had no activity for 60 days and GitHub disabled the schedule | Re-enable it under Actions → deploy-static; push a commit |
| The admin is slow, the first sign-in times out | The Render back end is asleep | Wait about a minute and retry |
| Occasional TLS handshake failures right after binding the admin domain | Vercel has just issued the certificate | Wait a few minutes |
| Image upload fails | The admin was opened at the `vercel.app` address (R2's CORS allows only `admin.duole.vip`); R2 keys changed without a Vercel redeploy; the image is over 5 MB or not jpg/png/webp/gif | Use `admin.duole.vip`; redeploy Vercel; use another image |
| `/share-login/` returns 503 | `SHARE_PASSWORD` or `SHARE_COOKIE_SECRET` not set on Pages, or set without a redeployment | Set them as in 11 §8.2 and redeploy |
| Sign-in says "尝试太多次" (429) | The WAF rate limit tripped (more than 4 tries in 10 seconds) | Wait 10 seconds |
| The author sees no favourite button after signing in | Signed in with the shared password; or `SHARE_OWNER_PASSWORD` is not set, or equals the shared password | Sign in with the author's password; check the Pages variables |
| No digest card by 23:00 | GitHub's schedule is late (common, §1.2) or skipped; or the workflow failed before sending and the alert failed too | Look at ai-daily's Actions. If it is still queued or never ran, Run workflow by hand with today's date; if it failed, read the log |
| Red card: all sources failed | Network trouble or several sources changed at once | Read each source's error in the archive; change code if it persists the next day |
| Red card: model completely unavailable | Key expired, balance empty, spending cap reached, model name retired | Fix it at the provider, then re-run the day (§3.2) |
| Digest pushed but Commit archive and state failed | Actions lack write permission, or a push conflict | **Fix it first** (write permission, 11 §10.2), then re-run the day. Otherwise `state/seen.json` was not saved and tomorrow may repeat articles |
| The same source fails at the bottom of the card several days running | The source changed or blocks fetching | Read the archive's sources table; if needed set `enabled = false` in `config/sources.toml` |
| Batch committed, but "Tell the blog and send the batch card" failed | `BLOG_DISPATCH_TOKEN` invalid | Rotate the token, then Actions → share-notify → Run workflow to resend |
| A hand edit is not live minutes after pushing | `share-notify` failed (as above) | As above |
| Batch card says the budget is exhausted | This month's translation reached `monthly_token_budget` | English articles get summaries only this month and recover next month; raise the budget in `config/site.toml` if needed |
| The site does not open at all | Domain expired; Cloudflare outage | Check the domain status at Tencent Cloud first, then Cloudflare's status page |

After handling an incident, add a line to §9: time, symptom, cause, action.

## 9. Operations log

### 9.1 Configuration changes

| Date | Change |
|---|---|
| 2026-12-08 | Domain verification passed; nameservers moved to Cloudflare; first Pages deployment; `duole.vip` bound, `www` redirect, `admin.duole.vip` bound |
| 2026-12-09 | Shared-article pipeline live; `SHARE_CONTENT_TOKEN` and `BLOG_DISPATCH_TOKEN` created and tested; WAF rate-limit rule; deployment failure alert |
| 2026-12-10 | Feishu alert secrets set and test card received; admin uploads switched to direct R2 upload; old images moved to R2; D1 favourites and the author's password configured |

### 9.2 Moving images from Vercel Blob to R2 (2026-12-10)

All 9 images were moved to R2; the database has no Blob addresses left. The commands run, in order:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-production.ps1
```

```powershell
node apps\scripts\migrate-images-to-r2.mjs
```

```powershell
node apps\scripts\migrate-images-to-r2.mjs --apply
```

The second only reports; the third copies the images and updates the database. The script deletes nothing from Blob; before changing the database it wrote `undo-r2-migration-20261210T130606.sql` into the backup folder, to run with `psql` against production if the change must be undone. A `deploy-static` run afterwards made the static site use the new addresses. Once Blob is deleted (§6), the undo statements no longer work.

### 9.3 Incident log

| Date | Symptom | Cause | Action |
|---|---|---|---|
| 2026-11-23 | The first manual `daily` run failed, and so did its alert | An address in the Secrets was wrong: the run raised InvalidURL and the alert request got HTTP 404 | Re-run successfully within 35 minutes after fixing the Secrets |
| 2026-12-01, 12-15 | No digest that day | GitHub's schedule slipped past midnight (§1.2) | Not resent. The improvement is in 13's open items |
| 2026-12-13, 12-21, 12-28 (twice) | `deploy-static` failed at Build static site; Turbopack reported 202 resolve errors | A font download from Google failed during the build (§9.4) | Fonts moved into the repository, [PR 1](https://github.com/KouGyoKui1128/duole-ai-blog/pull/1) |
| 2026-12-28 | `deploy-static` failed at Build static site with `fetch failed`, `read ECONNRESET` | The back end dropped one connection during the build, and requests were not retried (§9.4) | Build-time requests now retry, same PR |

### 9.4 Intermittent static build failures (2026-12-13 to 12-28)

**Symptom**: the code stayed at `eb6b508`, yet `deploy-static` sometimes failed, and running it again usually worked. The previous version stayed live, so readers were unaffected; new content just arrived late. Dates are Beijing time.

| Run | Error |
|---|---|
| The scheduled runs on 12-13, 12-21 and 12-28 06:58; attempt 2 of the 12-28 19:25 run | `Turbopack build failed with 202 errors`, `next/font/google queries have exactly one entry` |
| Attempt 1 of the 12-28 19:25 run | `Error occurred prerendering page "/"`, `read ECONNRESET` |

**Cause**: two unrelated network problems. In both, the build depended on an outside service and gave up after one failure.

1. **Fonts**: `next/font/google` downloads the fonts from Google on every build. Chinese fonts are cut into many small files, 219 across the five fonts, and one failure ends the build. Turbopack's message does not mention the network, so it looks like a code problem.
2. **Back end**: `build-static.mjs` wakes the back end once at the start; the requests made while generating pages were not retried.

**Fix** ([PR 1](https://github.com/KouGyoKui1128/duole-ai-blog/pull/1)):

1. The five fonts are in the repository under `apps/app/fonts/` (10.67 MB, of which 10.04 MB is Chinese) and loaded with `next/font/local`. The files are byte-for-byte the ones Google served, cut the same way, so neither the pages' look nor readers' download size changes.
2. Build-time requests retry network errors and 5xx after 2, 5 and 10 seconds; 4xx is not retried (07 §5.1).

The workflow does not retry the whole build, because both causes are handled at the source.

**Verification**: with Google blocked on the development machine, the old code failed and the new code built without sending it a request. With the first request to every endpoint dropped, the old code failed and the new code built. After the merge to `main` on 2026-12-28 the [first deployment](https://github.com/KouGyoKui1128/duole-ai-blog/actions/runs/52289717818) succeeded in about 2 minutes, and all 219 font files on `duole.vip` load and match the repository. The failures were intermittent, so the scheduled runs over the next few weeks will show whether they are gone for good.

**Lessons**:

- Next.js merges identical GET requests within one render and reuses the result even when it is a failure. Wrapping `fetch` in a retry loop does nothing unless each attempt passes a new `signal`.
- Turbopack's `next/font/local` uses the JS constant's name as the font name in the CSS variable. A declared `font-family` must match the constant, or the build succeeds and pages show the wrong font.

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition. Merges the "data export" part of the old `docs/DEPLOYMENT.md` and the everyday operations and R2 migration record from `docs/DOMAIN.md` |
| 1.1 | 2026-12-20 | Rewrote §1.2 on scheduled runs from GitHub's run history; filled in the incident log §9.3 |
| 1.2 | 2026-12-28 | Found and fixed the intermittent static build failures: added §9.4, updated §8 and §9.3 |
| 1.3 | 2026-12-29 | §3.4 covers deleting on the page and bringing an article back |
| 1.4 | 2026-12-29 | Adds the article-image keys and troubleshooting |
