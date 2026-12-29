# 11 Deployment Guide

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-11 |
| Version | 1.1 |
| Date | 2026-12-19 |
| Chinese original | [../zh/11-deployment-guide.md](../zh/11-deployment-guide.md) |

> How the system is deployed and configured on each platform, to follow when rebuilding from scratch, changing platforms or tracking down a configuration problem. It corresponds to the "software installation plan" in GB/T 8567. The deployment structure and the reasons for each platform are in [03 High-Level Design](03-high-level-design.md) §3; day-to-day operation, backups and troubleshooting are in [12 Operations Manual](12-operations-manual.md).
>
> The old `docs/DEPLOYMENT.md` (deployment guide) and `docs/DOMAIN.md` (domain and Cloudflare configuration record) have been merged into this document and 12. Platform dashboards change; menu names are as they were when configured in 2026-12.
>
> **No secret values appear here.** Secrets are named only; their values exist only in GitHub Secrets and the platforms' environment variables. The full list of secrets is in 12 §5.

## 1. Overview

### 1.1 Parts

| Part | Platform | Address | How it is deployed |
|---|---|---|---|
| Public blog + 好文共享 (shared articles) | Cloudflare Pages (project `duole-ai-blog`) | `https://duole.vip` | Built and uploaded by the GitHub Actions workflow `deploy-static` (Direct Upload) |
| Admin | Vercel Hobby | `https://admin.duole.vip` | Vercel's Git integration; deploys on push to `main` |
| Back-end API | Render Free (service `duole-ai-blog-api`) | `https://duole-ai-blog-api.onrender.com` | Render Blueprint (`render.yaml`); deploys on push to `main` |
| Database | Neon Free, Singapore | — | Hosted; the back end creates tables and runs migrations on start |
| Images | Cloudflare R2 (bucket `duole-media`) | `https://img.duole.vip` | Uploaded directly from the admin |
| Shared-article favourites | Cloudflare D1 (`duole-share`) | — | Bound to the Pages project |
| AI Daily, shared-article pipeline | GitHub Actions (ai-daily) | — | Scheduled; nothing to deploy |
| Domain | Registered at Tencent Cloud, DNS at Cloudflare | `duole.vip` | Configured by hand |

The deployment diagram is in 03 §3.1.

### 1.2 Order when deploying from scratch

```mermaid
flowchart TD
    A[2 Accounts] --> B[3 Domain and DNS]
    A --> C[4 Database: Neon]
    C --> D[5 Back end: Render]
    D --> E[6 Admin: Vercel]
    B --> E
    B --> F[7 Public site: Cloudflare Pages]
    D --> F
    E --> G[9 Images: R2]
    B --> G
    F --> H[8 Shared articles]
    I[10 ai-daily] --> H
    G --> J[11 Go-live checks]
    H --> J
```

The back end comes before the admin and the public site: the admin needs its address, and the public site reads content from it at build time.

### 1.3 Routine deployments (once configured)

| Trigger | Admin (Vercel) | Back end (Render) | Public site (Pages) |
|---|---|---|---|
| Push to `main` | Automatic | Automatic | Automatic (`deploy-static`) |
| Every day at 03:23 Beijing time | — | — | Automatic; picks up articles published or edited in the admin |
| ai-daily publishes a batch / the author pushes a hand edit | — | — | Automatic (`repository_dispatch`, type `share-updated`) |
| By hand | Vercel dashboard: Redeploy | Render dashboard: Manual Deploy | GitHub → Actions → deploy-static → Run workflow |

The public site is static: an article published in the admin appears on `duole.vip` at the next build. To publish it at once, run `deploy-static` by hand (12 §3.1).

## 2. Accounts

| Account | Used for | Plan |
|---|---|---|
| GitHub | Both repositories, Actions, Secrets | Free |
| Tencent Cloud | Domain registration, real-name verification | Paid per domain |
| Cloudflare | DNS, Pages, R2, D1, WAF | Free |
| Vercel | Admin | Hobby (personal, non-commercial use only) |
| Render | Back end | Free |
| Neon | Database | Free |
| Feishu | Group bot for the digest and alerts | Free |
| Model provider | Digest scoring and summaries, shared-article review and translation | Pay per use, with a monthly spending cap |

## 3. Domain and DNS

### 3.1 Current state

| Item | State |
|---|---|
| Domain | `duole.vip`, registered at Tencent Cloud, real-name verified (passed 2026-12-08) |
| ICP filing | None (CON-04). The site is not hosted in mainland China, so access from there is somewhat slower |
| DNS | Cloudflare Free; nameservers `ace.ns.cloudflare.com` and `arya.ns.cloudflare.com` (active 2026-12-08) |
| `www.duole.vip` | 301 to `https://duole.vip`, keeping path and query |

Real-name verification and ICP filing are different things: every domain needs verification, while an ICP filing is needed only for sites hosted on mainland servers.

### 3.2 Buying and verifying the domain at Tencent Cloud

Console: `https://console.cloud.tencent.com/domain`

1. Buy the domain with these options:
   - **Transfer lock**: on, so the domain cannot be moved away maliciously.
   - **Update lock**: off at purchase, because verification and the nameserver change come next. It can be turned on once both are done; turn it off before changing nameservers or domain details again.
   - **Auto-renew**: optional. `.vip` usually renews at a higher price than the first year, so check before turning it on. Without it, remember to renew (12 §6).
2. Complete real-name verification with your own ID. Until it passes the domain is in serverHold and does not resolve; this usually takes 1–3 days.

### 3.3 Adding the domain to Cloudflare

Console: `https://dash.cloudflare.com`

1. **Add a domain**, enter `duole.vip`, choose the **Free** plan.
2. Leave **Import DNS records** on Automatic (there were no records then).
3. AI crawler settings (changed later under the domain's **Security → Bots**):

   | Option | Setting | Reason |
   |---|---|---|
   | I monetize pages that serve ads | Unticked | No ads |
   | Search (search-engine crawlers) | Allow | A portfolio needs to be indexed |
   | Training (AI training crawlers) | Block | Articles must not be used to train models |
   | Agents / Personal Agents | Allow | Readers or recruiters may browse through an AI assistant |
   | Enable Bot Preference Sync | On | Cloudflare generates `robots.txt` |

   The live `robots.txt` merges two parts: Cloudflare's (`Content-Signal: search=yes,ai-train=no,use=reference` and `Disallow: /` for each training crawler) and the site's own `apps/app/robots.ts` (disallowing `/share/`, `/share-login/` and `/admin/`). After changing either, open `https://duole.vip/robots.txt` and check both parts are there.

### 3.4 Moving the nameservers to Cloudflare

1. On the domain's **manage** page at Tencent Cloud, make sure **DNSSEC is off**. If it is on, resolution fails once Cloudflare takes over.
2. **DNS servers** → modify → **custom DNS**: remove the two `dnspod.net` servers and enter Cloudflare's two.
3. Back in Cloudflare, click **I updated my nameservers** and wait for **Active**.
4. Ignore Cloudflare's suggestion "Only allow Cloudflare IP addresses at your origin": there is no origin server.

After this, the records in Tencent's DNSPod no longer apply; all DNS records are managed in Cloudflare. Binding the apex domain to Pages requires DNS to be hosted at Cloudflare, which is why the nameservers had to move.

### 3.5 Current DNS records

| Type | Name | Target | Proxy | Origin |
|---|---|---|---|---|
| CNAME | `duole.vip` | `duole-ai-blog.pages.dev` | On (orange) | Added when binding Pages (§7.4); do not edit by hand |
| AAAA | `www` | `100::` | On (orange) | Added by hand, only for the redirect rule (§7.5) |
| CNAME | `admin` | The `*.vercel-dns-*.com` address Vercel gives | **Off (DNS only)** | Added by hand (§6.3). Proxying conflicts with Vercel's certificate |
| (managed by R2) | `img` | R2 bucket | Managed by R2 | Added when binding the bucket's custom domain (§9) |

## 4. Database: Neon

1. The Neon project exists, in Singapore; its settings are in the root `neon.ts` (non-default branches expire after 7 days).
2. Run `neon env pull` at the repository root; the connection strings go into the root `.env.local` (not in git):
   - `DATABASE_URL`: pooled address (host name contains `-pooler`), for the back end
   - `DATABASE_URL_UNPOOLED`: direct address, for `pg_dump` and migrations
3. Do not use Render's free database: it expires after 30 days.

There is nothing to create by hand: the back end creates the tables, runs migrations and creates the author account on first start (04 §2.4). When restoring from a backup, import it **before the back end first starts** (12 §4.3).

## 5. Back end: Render

1. Render → **New → Blueprint**, connect the duole-ai-blog repository. Render reads the root `render.yaml`:

   | Item | Value |
   |---|---|
   | Service | `duole-ai-blog-api`, type web, plan free |
   | Root directory | `backend` |
   | Build command | `pip install -r requirements.txt` |
   | Start command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
   | Health check | `/health` |
   | Python | `PYTHON_VERSION=3.12.16` |

2. Fill in the environment variables when asked:

   | Variable | Source |
   |---|---|
   | `SECRET_KEY` | Generated by Render (`generateValue`); nothing to enter |
   | `DATABASE_URL` | The pooled address from §4, pasted as is |
   | `AUTHOR_EMAIL` | The email for signing in to the admin |
   | `AUTHOR_PASSWORD` | Initial password, at least 12 characters |

   Do not set `COOKIE_SECURE=false` or `SEED_DEMO_DATA=true`. The other variables can keep their defaults (10 §4.1).

3. Once deployed, open `https://duole-ai-blog-api.onrender.com/health`; it should return `healthy`.

After that, every push to `main` deploys. After changing an environment variable, redeploy for it to apply.

The free instance sleeps after 15 idle minutes and takes about a minute to wake; its local disk is not persistent, so images are not stored on the back end (03 §3.3).

## 6. Admin: Vercel

### 6.1 Importing the project

1. Vercel → import the duole-ai-blog repository, **Root Directory `apps`**. Next.js is detected; the default build command runs `next build` (the server build).
2. Environment variables:

   | Variable | Environment | Content |
   |---|---|---|
   | `SERVER_API_BASE` | All | `https://duole-ai-blog-api.onrender.com/api/v1` |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE` | Production only | For image uploads; see §9 |

   Without `SERVER_API_BASE` the build fails (`next.config.ts` checks it). **Redeploy after changing environment variables**, because the `/api/v1` forwarding rule is generated at build time.

3. Pushes to `main` deploy automatically.

### 6.2 What this build is like

- Admin pages exist only here (`page.admin.tsx`); the shared-article routes **do not exist** here, so `/share/` returns 404 (`page.static.tsx` is left out).
- This build also has the public pages, but they duplicate `duole.vip`, so its `robots.txt` disallows everything.
- The old address `https://duole-ai-blog.vercel.app` still works but is blocked in mainland China (CON-04); only `admin.duole.vip` is used.

### 6.3 Binding `admin.duole.vip` (2026-12-08)

1. Vercel → project → **Settings → Domains → Add Domain**, enter `admin.duole.vip`, connect it to Production.
2. Cloudflare → `duole.vip` → **DNS → Records**: add the CNAME `admin` that Vercel shows, with **proxy status DNS only (grey cloud)**.
3. Vercel issues the certificate. For a few minutes afterwards some requests may fail the TLS handshake; wait.

The admin reaches the back end through `/api/v1` on its own domain, and the sign-in cookie belongs to that domain only, so moving domains needs no code change and no CORS change on the back end. Sign in once more on the new domain.

## 7. Public site: Cloudflare Pages

### 7.1 Creating the deployment API token

Cloudflare, top-right avatar → **My Profile → API Tokens → Create Token**:

| Item | Setting |
|---|---|
| Name | `duole-ai-blog-token` |
| Method | **Start from scratch** (Custom). Not a template: templates grant too much |
| Permissions | **Account → Cloudflare Pages → Edit**; add **Account → D1 → Read** when enabling favourites (§8.3) |
| Account resources | All accounts (there is only one, so the effect is the same) |
| IP filtering | None: GitHub Actions uses a different IP each run |
| TTL | No expiration |

This token **cannot change DNS**, so binding domains and editing DNS records are done by hand in the dashboard (NFR-SEC-09). It is shown once: copy it straight into GitHub (§7.2) and keep it nowhere else.

### 7.2 GitHub Secrets in duole-ai-blog

Repository **Settings → Secrets and variables → Actions → New repository secret**:

| Name | Content | Where to find it | When to add |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | The token from §7.1 | Shown once at creation | Before the first deployment |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID (32 characters) | The part after `dash.cloudflare.com/` in the dashboard URL, or **Account ID** on the right of the domain's Overview page (not the Zone ID) | Before the first deployment |
| `SERVER_API_BASE` | `https://duole-ai-blog-api.onrender.com/api/v1` | The back-end address | Before the first deployment |
| `SHARE_CONTENT_TOKEN` | GitHub token that reads ai-daily | §8.1 | When 好文共享 goes live |
| `SHARE_FAVORITES_DB_ID` | D1 database ID | §8.3 | When enabling favourites |
| `FEISHU_WEBHOOK_URL`, `FEISHU_WEBHOOK_SECRET` | Feishu group bot, the same group as ai-daily | §10.1 | For deployment failure alerts |

### 7.3 First deployment (automatic)

On its first run (2026-12-08), `.github/workflows/deploy-static.yml` found no Pages project, created `duole-ai-blog` with wrangler (production branch `main`) and uploaded the site. Nothing needs creating by hand in Cloudflare.

Deployment results are in two places:

- GitHub → **Actions → deploy-static**: the log of each run
- Cloudflare → **Workers & Pages → duole-ai-blog → Deployments**: each uploaded version, with **Rollback** on older ones (12 §7)

### 7.4 Binding `duole.vip` to Pages

1. **Workers & Pages → duole-ai-blog → Custom domains → Set up a custom domain**.
2. Enter `duole.vip` → **Continue → Activate domain**.
3. Cloudflare adds the DNS record and issues the HTTPS certificate; it works once the status is **Active**. `https://duole-ai-blog.pages.dev` serves the same content.

### 7.5 www redirect and forced HTTPS

1. **A DNS record for www**: `www` needs a proxied (orange cloud) record for the redirect rule to work. The value does not matter, as Cloudflare redirects before reaching it. Used: `AAAA` / `www` / `100::`.
2. **Redirect rule**: the domain's **Rules → Overview → Templates → Redirect from WWW to Root**:

   | Item | Setting |
   |---|---|
   | Match | Wildcard pattern |
   | Request URL | `https://www.*` |
   | Target URL | `https://${1}` |
   | Status | 301 |
   | Preserve query string | Ticked |

   If saving warns "This rule may not apply to your traffic", Cloudflare has not noticed the www record. With step 1 done, choose **Ignore and deploy rule anyway**.
3. **Always Use HTTPS**: on, under the domain's **SSL/TLS → Edge Certificates**. The redirect rule only matches `https://www.`, so `http://www.duole.vip` is first sent to https by this setting, then to the apex.

### 7.6 What the deployment workflow does

Steps of `deploy-static.yml` (design in 07 §5.2 and share.md §3.3):

1. Check out this repository. A manual run with `test_alert` ticked fails here on purpose, only to test the alert card.
2. With `SHARE_CONTENT_TOKEN` set, sparse-check out ai-daily's `site/share/`, copy it to `apps/content/share/`, print only the file count, and delete the temporary copy. Without the token, build from the fictional samples.
3. Favourites: with `SHARE_FAVORITES_DB_ID` set, run `scripts/fetch-share-favorites.mjs`; **if it is set but cannot be read, stop the deployment**, so favourites are not taken offline (FR-OPS-04).
4. `npm ci`, then `npm run build:static`: wake the back end (up to 3 minutes) → `STATIC_EXPORT=1 next build` → tidy `apps/out/`.
5. Create the Pages project if it is missing (§7.3).
6. Run `wrangler pages deploy out --branch main` in `apps/`. Running it in `apps/` uploads `apps/functions/` (the lock) too; `--branch main` makes every run a production deployment.
7. On failure, cancellation or timeout (30 minutes), `.github/scripts/feishu-alert.mjs` sends a red card to the Feishu group (FR-OPS-05).

`concurrency: deploy-static` keeps deployments from overlapping; a later one waits.

**The public repository's Actions logs are public**: build steps never print shared-article titles or text, shared-article URLs use opaque IDs, and neither `out/` nor `apps/content/` is uploaded as an artifact (NFR-PRV-01).

## 8. Shared articles

### 8.1 GitHub tokens between the two repositories (2026-12-09)

Create two tokens under your GitHub personal settings, **Developer settings → Personal access tokens → Fine-grained tokens**:

| Token | Repository access | Permission | Stored in |
|---|---|---|---|
| `SHARE_CONTENT_TOKEN` | `ai-daily` only | Contents: Read-only | duole-ai-blog's Secrets |
| `BLOG_DISPATCH_TOKEN` | `duole-ai-blog` only | Contents: Read and write (needed for `repository_dispatch`) | ai-daily's Secrets |

Note the expiry date GitHub shows when creating each and write it into the list in 12 §5. Once expired, shared articles cannot be fetched and notices cannot be sent (12 §8).

### 8.2 Lock variables

Cloudflare → **Workers & Pages → duole-ai-blog → Settings → Variables and Secrets → Add**, type **Secret** for each:

| Name | Requirement |
|---|---|
| `SHARE_PASSWORD` | The shared password: at least 12 characters, random, not used anywhere else |
| `SHARE_COOKIE_SECRET` | A long random string |
| `SHARE_OWNER_PASSWORD` | The author's password: at least 12 characters, random, **different from `SHARE_PASSWORD`**, given to no one |

Without the first two, `/share/` stays locked and sign-in returns 503. **Changes apply after a redeployment** (run `deploy-static` once).

### 8.3 Favourites: D1 (2026-12-10)

1. **Create the database**: Cloudflare → **Storage & Databases → D1 → Create**, name `duole-share`; note the **Database ID**. No table to create: the middleware creates it on first use (04 §3).
2. **Bind it to the site**: **Workers & Pages → duole-ai-blog → Settings → Bindings → Add → D1 database**, variable name `SHARE_DB`, database `duole-share`.
3. **Set the author's password**: `SHARE_OWNER_PASSWORD` from §8.2.
4. **Extend the deployment token**: **API Tokens → duole-ai-blog-token → Edit**, add **Account → D1 → Read**. The token value is unchanged, so GitHub needs no update.
5. **Add the secret**: `SHARE_FAVORITES_DB_ID` in duole-ai-blog = the Database ID from step 1. Without it the favourite button works, but favourites still go offline after 6 months.
6. **Redeploy**: Actions → deploy-static → Run workflow. The step "Fetch the 好文共享 favourites" should report the number of favourites.
7. **Sign in again**: open `https://duole.vip/share-login/` and enter the author's password. A browser that signed in with the shared password before must do this once to see the favourite button.

### 8.4 Article images: private R2 (2026-12-29)

掘金 image addresses expire after about 7 days, so ai-daily copies them to a private bucket when it publishes an article, and the site reads them behind the password lock. Without these steps 掘金 articles simply have no images; nothing else changes.

1. **Create the bucket**: Cloudflare → **R2 → Create bucket**, name `duole-share-images`, Standard storage. Do **not** add a custom domain and do **not** turn on the r2.dev address, or the images can be seen without the password.
2. **Bind it to the site**: **Workers & Pages → duole-ai-blog → Settings → Bindings → Add → R2 bucket**, variable name `SHARE_IMAGES`, bucket `duole-share-images`.
3. **Create the keys**: R2 → **Overview → API Tokens**, new token with Object Read & Write on **`duole-share-images` only**. Note the Access Key ID and Secret Access Key; they are shown once.
4. **Add the secrets** to the **ai-daily** repository: `R2_ACCOUNT_ID` (the Cloudflare account ID, see §7.2), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. These are not the keys stored under the same names in Vercel.
5. **Redeploy**: Actions → deploy-static → Run workflow, so that the binding applies.

Check: add a 掘金 article with ai-daily's form "替换或追加好文"; its images show once signed in. Opening an image address in a browser that is not signed in gives 401.

### 8.5 Sign-in rate limit: WAF rule

Add a rate-limiting rule in the domain's WAF settings (the Free plan allows one):

| Item | Setting |
|---|---|
| Match | URI Path equals `/share/__login` |
| Counted by | IP |
| Threshold | More than 4 requests in 10 seconds |
| Action | Block for 10 seconds with 429 |

On the Free plan both the period and the block time can only be 10 seconds, so a stricter rule is impossible; the real defence is the password itself (NFR-SEC-06). The rule matches the path literally, so the middleware only handles sign-in when the raw path is **exactly** `/share/__login`, and other spellings cannot bypass the limit (07 §4.2).

## 9. Image storage: Cloudflare R2 (2026-12-10)

| Item | Setting |
|---|---|
| Bucket | `duole-media`, Standard storage, no jurisdiction |
| Public address | Bucket → **Settings → Custom Domains**: `img.duole.vip` (the DNS record is created automatically). The r2.dev address stays off |
| CORS | `PUT` allowed only from `https://admin.duole.vip` and `http://localhost:3000`, with request headers `Content-Type` and `Cache-Control` |
| Keys | R2 → **Overview → API Tokens**, new token with Object Read & Write on `duole-media` only. Put it in Vercel's environment variables (§6.1) and the local `apps/.env.local` |

Upload flow: the admin asks `/api/uploads` on Vercel for an address valid for 5 minutes, and the browser sends the image straight to R2 (IF-02, IF-04). Type and size are signed into the address, so R2 rejects anything else. Because CORS allows only `admin.duole.vip`, uploads fail from the old `vercel.app` address.

The migration of old images from Vercel Blob to R2 was completed on 2026-12-10; see 12 §9.2.

## 10. ai-daily

ai-daily has no server to deploy: once the repository's secrets are set, Actions run on schedule.

### 10.1 Feishu bot and model

1. **Feishu bot**: create a Feishu group → group settings → group bots → add a "custom bot" → tick "signature verification" → note the webhook address and signing secret. Deployment failure alerts go to this group too.
2. **Model key**: create a key reserved for ai-daily at the provider and **set a monthly spending cap**. Have the OpenAI-compatible endpoint address (usually ending in `/v1`) and the model name ready.

### 10.2 ai-daily's GitHub Secrets

| Name | Content |
|---|---|
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | The Feishu bot from §10.1 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | The model from §10.1 |
| `SITE_LLM_MODEL` | Optional; a separate model for shared-article translation |
| `BLOG_DISPATCH_TOKEN` | §8.1 |

Also choose **Read and write permissions** under **Settings → Actions → General → Workflow permissions**: the digest and the batch commit their archives and state back.

### 10.3 Workflows

| Workflow | Trigger | What it does |
|---|---|---|
| `daily.yml` | Every day 00:17 UTC (08:17 Beijing); by hand with an optional date | The digest: collect, score, summarise, push to Feishu, commit `archive/` and `state/` |
| `site.yml` | Every day 01:17 UTC (09:17 Beijing); by hand with `force` or `retranslate` | When 3 days have passed, produce a batch of shared articles, commit `site/`, `archive/site/` and `state/`, tell the blog to deploy, send the batch card |
| `share-notify.yml` | Push to `master` touching `site/share/`; by hand | Tells the blog to deploy after a hand edit |

`daily` and `site` share `concurrency: ai-daily`, so only one writes `state/` at a time. Scheduled workflows run only on the default branch (`master`); the times are off the hour to reduce queueing.

### 10.4 First run

1. Actions → daily → Run workflow, date empty. Check that the Feishu group gets a card and the repository gets a `daily: ...` commit. If "Commit archive and state" fails, check the write permission in §10.2.
2. `site` produces its first batch once the candidate pool holds 3 days. For a batch right away: Actions → site → Run workflow with `force` ticked.

## 11. Go-live checks

After deploying from scratch, or after changing platform settings, check the following. The matching test cases are in 08.

| # | Check | Expected |
|---|---|---|
| 1 | Open `https://duole-ai-blog-api.onrender.com/health` | `healthy` (may wait for the back end to wake) |
| 2 | Open `https://admin.duole.vip/admin/login` and sign in as the author | The dashboard opens |
| 3 | Change the initial password on 修改密码 | Succeeds; the new password signs in |
| 4 | Upload an image into an article | It shows in the preview, from `img.duole.vip` |
| 5 | Publish an article and run `deploy-static` by hand | It appears on `duole.vip` about 3 minutes later |
| 6 | `curl.exe -s -o NUL -w "%{http_code}`n" https://duole.vip/` | `200` |
| 7 | `curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" https://www.duole.vip/blog/` | `301 https://duole.vip/blog/` |
| 8 | `nslookup duole.vip 223.5.5.5` | Cloudflare IPs (`104.21.x.x`, `172.67.x.x`) |
| 9 | Without signing in, request `/share/`, `/share/<id>/`, `/share/<id>/index.txt`, `/share/search-index.json`, and variants such as `/SHARE/` and `/%73hare/` | Page requests get 302 to `/share-login/`, the rest 401 |
| 10 | Sign in at `/share-login/` with the shared password, then with the author's | Both get in; only the author can favourite |
| 11 | Open `https://duole.vip/robots.txt` | Cloudflare's `Content-Signal` part and the site's own `Disallow: /share/` are both there |
| 12 | Open `https://admin.duole.vip/robots.txt` | `Disallow: /` |
| 13 | Run `deploy-static` by hand with `test_alert` ticked | The Feishu group gets a red alert card |
| 14 | Read one `deploy-static` log | No shared-article title appears |

Real loading speed in mainland China has to be measured from a mainland network or with speed-test sites such as 17ce.com or boce.com (TC-OPS-15, not yet run).

## 12. Deployment items not done yet

| Item | Where | When |
|---|---|---|
| Disconnect and delete Vercel Blob, and remove the code in the static build that copies Blob images (FR-OPS-09) | Vercel project Storage; `apps/scripts/build-static.mjs`, `apps/lib/build-mode.ts` | After 2026-12-24 (two weeks after the migration). Once Blob is deleted, the migration's undo SQL no longer works |
| Measure access from mainland China (main site, `/share/`, admin sign-in, image upload) | — | First week after returning to China; the result decides whether the admin needs the fallback plan (share.md §9) |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition. Merges the deployment parts of the old `docs/DEPLOYMENT.md` and `docs/DOMAIN.md` |
| 1.1 | 2026-12-29 | New §8.4 on article images; the old §8.4 is now §8.5 |
