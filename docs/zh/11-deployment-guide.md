# 11 部署手册

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-11 |
| 版本 | 1.1 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/11-deployment-guide.md](../en/11-deployment-guide.md) |

> 本文记录系统在各平台上是怎么部署和配置的，以后从零重建、换平台或排查配置问题时照着做。对应 GB/T 8567 的"软件安装计划"。部署结构和平台选型的理由见 [03 概要设计说明书](03-high-level-design.md) §3，部署以后的日常操作、备份和故障处理见 [12 运维手册](12-operations-manual.md)。
>
> 原来的 `docs/DEPLOYMENT.md`（部署指南）和 `docs/DOMAIN.md`（域名与 Cloudflare 配置记录）已并入本文和 12。各平台的界面会改版，菜单名以 2026-12 配置时为准。
>
> **本文不记任何密钥的值。** 密钥只出现名字，值只存在 GitHub Secrets 和各平台的环境变量里。全部密钥的清单见 12 §5。

## 1. 部署总览

### 1.1 组成

| 部件 | 平台 | 地址 | 部署方式 |
|---|---|---|---|
| 公开博客 + 好文共享 | Cloudflare Pages（项目 `duole-ai-blog`） | `https://duole.vip` | GitHub Actions `deploy-static` 构建并上传（Direct Upload） |
| 后台 | Vercel Hobby | `https://admin.duole.vip` | Vercel 的 Git 集成，推送到 `main` 自动部署 |
| 后端 API | Render Free（服务 `duole-ai-blog-api`） | `https://duole-ai-blog-api.onrender.com` | Render Blueprint（`render.yaml`），推送到 `main` 自动部署 |
| 数据库 | Neon Free，新加坡 | — | 托管，后端启动时自动建表和迁移 |
| 图片 | Cloudflare R2（bucket `duole-media`） | `https://img.duole.vip` | 后台直传 |
| 好文收藏 | Cloudflare D1（`duole-share`） | — | 绑定到 Pages 项目 |
| AI 日报、好文流水线 | GitHub Actions（ai-daily 仓库） | — | 定时运行，不需要部署 |
| 域名 | 腾讯云注册，DNS 在 Cloudflare | `duole.vip` | 手动配置 |

部署图见 03 §3.1。

### 1.2 从零部署的顺序

```mermaid
flowchart TD
    A[2 准备账号] --> B[3 域名与 DNS]
    A --> C[4 数据库 Neon]
    C --> D[5 后端 Render]
    D --> E[6 后台 Vercel]
    B --> E
    B --> F[7 公开站 Cloudflare Pages]
    D --> F
    E --> G[9 图片 R2]
    B --> G
    F --> H[8 好文共享]
    I[10 ai-daily] --> H
    G --> J[11 上线检查]
    H --> J
```

后端要先于后台和公开站：后台要知道后端地址，公开站构建时要从后端读内容。

### 1.3 日常部署（配置好以后）

| 触发 | 后台 Vercel | 后端 Render | 公开站 Pages |
|---|---|---|---|
| 推送到 `main` | 自动 | 自动 | 自动（`deploy-static`） |
| 每天北京时间 03:23 | — | — | 自动，带上后台新发布或修改的文章 |
| ai-daily 出了一批好文 / 作者手改好文后推送 | — | — | 自动（`repository_dispatch`，类型 `share-updated`） |
| 手动 | Vercel 控制台 Redeploy | Render 控制台 Manual Deploy | GitHub → Actions → deploy-static → Run workflow |

公开站是静态的：作者在后台发了文章，要等下一次构建才出现在 `duole.vip`。想马上上线就手动运行一次 `deploy-static`（12 §3.1）。

## 2. 准备账号

| 账号 | 用途 | 套餐 |
|---|---|---|
| GitHub | 两个仓库、Actions、Secrets | 免费 |
| 腾讯云 | 注册域名、实名认证 | 按域名付费 |
| Cloudflare | DNS、Pages、R2、D1、WAF | Free |
| Vercel | 后台 | Hobby（仅限个人非商业用途） |
| Render | 后端 | Free |
| Neon | 数据库 | Free |
| 飞书 | 群机器人，收日报和告警 | 免费 |
| 大模型服务商 | 日报打分和摘要、好文评审和翻译 | 按用量付费，设置每月消费上限 |

## 3. 域名与 DNS

### 3.1 现状

| 项目 | 现状 |
|---|---|
| 域名 | `duole.vip`，腾讯云注册，已实名认证（2026-12-08 通过） |
| ICP 备案 | 不备案（CON-04）。网站不在大陆服务器上，国内访问会慢一些 |
| DNS | Cloudflare 免费版，NS 为 `ace.ns.cloudflare.com`、`arya.ns.cloudflare.com`（2026-12-08 生效） |
| `www.duole.vip` | 301 跳到 `https://duole.vip`，路径和参数保留 |

域名实名认证和 ICP 备案是两回事：实名认证所有域名都要做，ICP 备案只有网站放在大陆服务器上时才需要。

### 3.2 在腾讯云购买和实名认证

控制台：`https://console.cloud.tencent.com/domain`

1. 购买域名，选项：
   - **禁止转移锁**：开启，防止域名被恶意转走。
   - **禁止更新锁**：购买时不开，因为后面要实名认证和改 DNS 服务器。这两步完成后可以开启；以后要改 DNS 服务器或域名信息时先关掉。
   - **自动续费**：可选。`.vip` 的续费价通常比首年贵，开之前先看续费价格。不开就要自己记得续费（12 §6）。
2. 用本人身份证做域名实名认证。通过之前域名处于 serverHold 状态，无法解析，一般要 1–3 天。

### 3.3 在 Cloudflare 添加域名

控制台：`https://dash.cloudflare.com`

1. **Add a domain**，填 `duole.vip`，套餐选 **Free**。
2. **Import DNS records** 保持 Automatic（当时没有任何记录）。
3. AI 爬虫设置（以后在域名的 **Security → Bots** 里改）：

   | 选项 | 设置 | 理由 |
   |---|---|---|
   | I monetize pages that serve ads | 不勾 | 没有广告 |
   | Search（搜索引擎爬虫） | Allow | 作品集需要被搜索引擎收录 |
   | Training（AI 训练爬虫） | Block | 不允许拿文章训练模型 |
   | Agents / Personal Agents | Allow | 读者或招聘方可能让 AI 助手代为浏览 |
   | Enable Bot Preference Sync | 开启 | 由 Cloudflare 生成 `robots.txt` |

   线上的 `robots.txt` 由两部分合并：Cloudflare 生成的部分（`Content-Signal: search=yes,ai-train=no,use=reference` 和对各训练爬虫的 `Disallow: /`），加上网站自己的 `apps/app/robots.ts`（禁止 `/share/`、`/share-login/`、`/admin/`）。改过任何一边后，打开线上的 `https://duole.vip/robots.txt` 确认两部分都在。

### 3.4 把 DNS 服务器改到 Cloudflare

1. 在腾讯云打开域名的**管理**页面，确认 **DNSSEC 是关闭的**。开着的话 Cloudflare 接管后解析会失败。
2. **DNS 服务器** → 修改 → **自定义 DNS**：删掉原来的两个 `dnspod.net` 地址，填入 Cloudflare 给的两个 NS。
3. 回到 Cloudflare 点 **I updated my nameservers**，等状态变成 **Active**。
4. Cloudflare 推荐的 "Only allow Cloudflare IP addresses at your origin" 不用管：没有自己的服务器。

改完以后，腾讯云 DNSPod 里的解析记录不再起作用，所有 DNS 记录都在 Cloudflare 里管理。根域名要绑定 Pages，DNS 就必须托管在 Cloudflare，所以 NS 一定要迁。

### 3.5 当前的 DNS 记录

| 类型 | 名称 | 指向 | 代理 | 来源 |
|---|---|---|---|---|
| CNAME | `duole.vip` | `duole-ai-blog.pages.dev` | 开（橙色） | 绑定 Pages 时自动添加（§7.4），不要手动改 |
| AAAA | `www` | `100::` | 开（橙色） | 手动添加，只给跳转规则用（§7.5） |
| CNAME | `admin` | Vercel 给的 `*.vercel-dns-*.com` 地址 | **关（DNS only）** | 手动添加（§6.3）。开代理会和 Vercel 的证书冲突 |
| （R2 管理） | `img` | R2 bucket | 由 R2 管理 | 在 R2 里绑定自定义域名时自动添加（§9） |

## 4. 数据库：Neon

1. Neon 项目已建好，区域新加坡，项目配置在根目录 `neon.ts`（非默认分支 7 天后自动过期）。
2. 在仓库根目录运行 `neon env pull`，连接字符串写进根目录的 `.env.local`（不进 git）：
   - `DATABASE_URL`：连接池地址（主机名带 `-pooler`），给后端用
   - `DATABASE_URL_UNPOOLED`：直连地址，给 `pg_dump` 和迁移用
3. 不用 Render 的免费数据库：它 30 天后到期。

不需要手动建表：后端第一次启动时建表、执行迁移、创建作者账号（04 §2.4）。要从备份还原时，**在后端第一次启动之前**导入（12 §4.3）。

## 5. 后端：Render

1. Render → **New → Blueprint**，连接 duole-ai-blog 仓库。Render 读取根目录的 `render.yaml`：

   | 项目 | 值 |
   |---|---|
   | 服务名 | `duole-ai-blog-api`，类型 web，套餐 free |
   | 根目录 | `backend` |
   | 构建命令 | `pip install -r requirements.txt` |
   | 启动命令 | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
   | 健康检查 | `/health` |
   | Python | `PYTHON_VERSION=3.12.16` |

2. 按提示填写环境变量：

   | 变量 | 来源 |
   |---|---|
   | `SECRET_KEY` | Render 自动生成（`generateValue`），不用填 |
   | `DATABASE_URL` | §4 的连接池地址，原样粘贴 |
   | `AUTHOR_EMAIL` | 登录后台用的邮箱 |
   | `AUTHOR_PASSWORD` | 初始密码，至少 12 个字符 |

   不要设 `COOKIE_SECURE=false` 和 `SEED_DEMO_DATA=true`。其余变量用默认值即可（10 §4.1）。

3. 部署完成后打开 `https://duole-ai-blog-api.onrender.com/health`，应返回 `healthy`。

之后每次推送到 `main` 自动部署。改了环境变量要重新部署才生效。

免费实例闲置 15 分钟后休眠，唤醒约 1 分钟；本地磁盘不持久，所以图片不存在后端（03 §3.3）。

## 6. 后台：Vercel

### 6.1 导入项目

1. Vercel → 导入 duole-ai-blog 仓库，**Root Directory 选 `apps`**。框架自动识别为 Next.js，构建命令用默认的 `next build`（服务器版）。
2. 环境变量：

   | 变量 | 环境 | 内容 |
   |---|---|---|
   | `SERVER_API_BASE` | 全部 | `https://duole-ai-blog-api.onrender.com/api/v1` |
   | `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET`、`R2_PUBLIC_BASE` | 只勾 Production | 图片上传用，见 §9 |

   缺了 `SERVER_API_BASE` 时构建直接失败（`next.config.ts` 检查）。**改了环境变量要重新部署才生效**，因为 `/api/v1` 的转发规则在构建时生成。

3. 推送到 `main` 后自动部署。

### 6.2 这一版的特点

- 后台页面只在这一版（`page.admin.tsx`）；好文共享的路由在这一版里**不存在**，访问 `/share/` 返回 404（`page.static.tsx` 被排除）。
- 这一版也有公开页面，但和 `duole.vip` 重复，所以 `robots.txt` 禁止所有抓取。
- 旧地址 `https://duole-ai-blog.vercel.app` 仍可用，但在大陆打不开（CON-04），对外只用 `admin.duole.vip`。

### 6.3 绑定 `admin.duole.vip`（2026-12-08）

1. Vercel → 项目 → **Settings → Domains → Add Domain**，填 `admin.duole.vip`，连接到 Production。
2. Cloudflare → `duole.vip` → **DNS → Records**，按 Vercel 的提示加一条 CNAME `admin`，**代理状态选 DNS only（灰色云朵）**。
3. Vercel 自动签发证书。刚签发的几分钟里，部分请求可能 TLS 握手失败，等一会儿就好。

后台通过自己域名下的 `/api/v1` 转发访问后端，登录 cookie 只属于当前域名，所以换域名不用改代码，也不用改后端的 CORS。换到新域名后要重新登录一次。

## 7. 公开站：Cloudflare Pages

### 7.1 创建部署用的 API token

Cloudflare 右上角头像 → **My Profile → API Tokens → Create Token**：

| 项目 | 设置 |
|---|---|
| 名称 | `duole-ai-blog-token` |
| 方式 | **Start from scratch**（Custom）。不用模板，模板给的权限太多 |
| 权限 | **Account → Cloudflare Pages → Edit**；开通收藏后再加 **Account → D1 → Read**（§8.3） |
| 账号范围 | All accounts（只有一个账号，效果相同） |
| IP 限制 | 不限制：GitHub Actions 每次的 IP 都不一样 |
| 有效期 | No expiration |

这个 token **不能改 DNS**，所以绑定域名、改 DNS 记录都在控制台手动做（NFR-SEC-09）。token 只显示一次，复制后直接填进 GitHub（§7.2），不保存在别处。

### 7.2 在 duole-ai-blog 添加 GitHub Secrets

仓库 **Settings → Secrets and variables → Actions → New repository secret**：

| 名称 | 内容 | 在哪里找 | 什么时候加 |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | §7.1 的 token | 只在创建时显示一次 | 第一次部署前 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID（32 位） | 控制台网址 `dash.cloudflare.com/` 后面那一段，或域名 Overview 页右侧的 **Account ID**（不是 Zone ID） | 第一次部署前 |
| `SERVER_API_BASE` | `https://duole-ai-blog-api.onrender.com/api/v1` | 后端地址 | 第一次部署前 |
| `SHARE_CONTENT_TOKEN` | 只读 ai-daily 的 GitHub token | §8.1 | 好文共享上线时 |
| `SHARE_FAVORITES_DB_ID` | D1 数据库 ID | §8.3 | 开通收藏时 |
| `FEISHU_WEBHOOK_URL`、`FEISHU_WEBHOOK_SECRET` | 飞书群机器人，和 ai-daily 用同一个群 | §10.1 | 要部署失败告警时 |

### 7.3 第一次部署（自动完成）

工作流 `.github/workflows/deploy-static.yml` 第一次运行（2026-12-08）时，发现 Pages 项目不存在，就用 wrangler 自动创建了 `duole-ai-blog`，生产分支 `main`，然后上传网站。不需要在 Cloudflare 里手动建项目。

部署结果在两个地方看：

- GitHub → **Actions → deploy-static**：每次运行的日志
- Cloudflare → **Workers & Pages → duole-ai-blog → Deployments**：每次上传的版本，可以对旧版本 **Rollback**（12 §7）

### 7.4 把 `duole.vip` 绑到 Pages

1. **Workers & Pages → duole-ai-blog → Custom domains → Set up a custom domain**。
2. 填 `duole.vip` → **Continue → Activate domain**。
3. Cloudflare 自动加 DNS 记录并签发 HTTPS 证书，状态变成 **Active** 后就能访问。`https://duole-ai-blog.pages.dev` 也能打开同样的内容。

### 7.5 www 跳转和强制 HTTPS

1. **给 www 加 DNS 记录**：`www` 必须有一条开启代理（橙色云朵）的记录，跳转规则才会生效。值不重要，请求在 Cloudflare 上就被跳走了。写法：`AAAA` / `www` / `100::`。
2. **跳转规则**：域名的 **Rules → Overview → Templates → Redirect from WWW to Root**：

   | 项目 | 设置 |
   |---|---|
   | 匹配方式 | Wildcard pattern |
   | Request URL | `https://www.*` |
   | Target URL | `https://${1}` |
   | 状态码 | 301 |
   | Preserve query string | 勾选 |

   保存时如果提示 "This rule may not apply to your traffic"，说明 Cloudflare 没识别出 www 记录。已经加好第 1 步的记录就选 **Ignore and deploy rule anyway**。
3. **Always Use HTTPS**：域名的 **SSL/TLS → Edge Certificates** 里开启。跳转规则只匹配 `https://www.`，所以 `http://www.duole.vip` 先经这一项跳到 https，再跳到根域名。

### 7.6 部署工作流做了什么

`deploy-static.yml` 的步骤（设计见 07 §5.2，share.md §3.3）：

1. 检出本仓库。手动运行时勾了 `test_alert` 就直接失败，只用来测试告警卡片。
2. 有 `SHARE_CONTENT_TOKEN` 时，用它稀疏检出 ai-daily 的 `site/share/`，复制到 `apps/content/share/`，日志只打印文件个数，然后删掉临时目录。没有 token 时用虚构示例构建。
3. 读收藏：有 `SHARE_FAVORITES_DB_ID` 时运行 `scripts/fetch-share-favorites.mjs`；**设了但读不到就停止部署**，避免收藏的好文被下线（FR-OPS-04）。
4. `npm ci`，然后 `npm run build:static`：唤醒后端（最多 3 分钟）→ `STATIC_EXPORT=1 next build` → 整理 `apps/out/`。
5. Pages 项目不存在就创建（§7.3）。
6. 在 `apps/` 目录运行 `wrangler pages deploy out --branch main`。在 `apps/` 下运行，`apps/functions/`（密码锁）才会一起上传；`--branch main` 让每次都是生产部署。
7. 失败、取消或超时（30 分钟）时，`.github/scripts/feishu-alert.mjs` 往飞书群发红色卡片（FR-OPS-05）。

`concurrency: deploy-static` 保证两次部署不重叠，后来的排队。

**公开仓库的 Actions 日志也是公开的**：构建步骤不打印好文标题和正文，好文 URL 用不透明 ID，不把 `out/` 或 `apps/content/` 上传成 artifact（NFR-PRV-01）。

## 8. 好文共享

### 8.1 两个仓库之间的 GitHub token（2026-12-09）

在 GitHub 个人设置的 **Developer settings → Personal access tokens → Fine-grained tokens** 创建两个 token：

| token | 仓库范围 | 权限 | 填到 |
|---|---|---|---|
| `SHARE_CONTENT_TOKEN` | 只有 `ai-daily` | Contents: Read-only | duole-ai-blog 的 Secrets |
| `BLOG_DISPATCH_TOKEN` | 只有 `duole-ai-blog` | Contents: Read and write（`repository_dispatch` 需要） | ai-daily 的 Secrets |

创建时记下 GitHub 显示的到期日，填进 12 §5 的清单。到期后好文就拉不到、通知也发不出（12 §8）。

### 8.2 密码锁的变量

Cloudflare → **Workers & Pages → duole-ai-blog → Settings → Variables and Secrets → Add**，类型都选 **Secret**：

| 名称 | 要求 |
|---|---|
| `SHARE_PASSWORD` | 共享密码，至少 12 位，随机生成，不和别的网站共用 |
| `SHARE_COOKIE_SECRET` | 随机长串 |
| `SHARE_OWNER_PASSWORD` | 作者密码，至少 12 位，随机生成，**不能和 `SHARE_PASSWORD` 相同**，不给任何人 |

没设前两个时 `/share/` 一律锁住，登录返回 503。**改了变量要重新部署才生效**（运行一次 `deploy-static`）。

### 8.3 好文收藏：D1（2026-12-10）

1. **建数据库**：Cloudflare → **Storage & Databases → D1 → Create**，名称 `duole-share`，记下 **Database ID**。不用建表，中间件第一次用时自动建（04 §3）。
2. **绑定到网站**：**Workers & Pages → duole-ai-blog → Settings → Bindings → Add → D1 database**，Variable name 填 `SHARE_DB`，选 `duole-share`。
3. **设作者密码**：§8.2 的 `SHARE_OWNER_PASSWORD`。
4. **给部署 token 加权限**：**API Tokens → duole-ai-blog-token → Edit**，加 **Account → D1 → Read**。token 的值不变，GitHub 里不用改。
5. **加 Secret**：duole-ai-blog 的 `SHARE_FAVORITES_DB_ID` = 第 1 步的 Database ID。漏了这一步，收藏按钮能用，但收藏的好文满 6 个月照样下线。
6. **重新部署**：Actions → deploy-static → Run workflow。"Fetch the 好文共享 favourites" 这一步应显示"好文收藏: N 篇"。
7. **重新登录**：打开 `https://duole.vip/share-login/` 输入作者密码。之前用共享密码登录过的浏览器也要这样做一次，才会出现收藏按钮。

### 8.4 好文图片：私有 R2（2026-12-29）

掘金的图片地址约 7 天后过期，所以 ai-daily 收录好文时把图片另存到一个私有 bucket，网站在密码锁后面读取。没做这几步时，掘金好文只是没有配图，其他不受影响。

1. **建 bucket**：Cloudflare → **R2 → Create bucket**，名称 `duole-share-images`，Standard 存储。**不要**加 Custom Domain，也**不要**打开 r2.dev 地址，否则图片不用密码就能看。
2. **绑定到网站**：**Workers & Pages → duole-ai-blog → Settings → Bindings → Add → R2 bucket**，Variable name 填 `SHARE_IMAGES`，选 `duole-share-images`。
3. **建密钥**：R2 → **Overview → API Tokens** 新建，权限 Object Read & Write，**只限 `duole-share-images`**。记下 Access Key ID 和 Secret Access Key，只显示一次。
4. **加 Secret**：在 **ai-daily** 仓库加 `R2_ACCOUNT_ID`（Cloudflare 账号 ID，见 §7.2）、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`。和 Vercel 里的同名变量不是同一套密钥。
5. **重新部署**：Actions → deploy-static → Run workflow，绑定才生效。

验证：用 ai-daily 的"替换或追加好文"表单加一篇掘金文章，登录后能看到配图；换一个没登录的浏览器打开图片地址，应返回 401。

### 8.5 登录限速：WAF 规则

在域名的 WAF 设置里加一条速率限制规则（Rate limiting rule，免费版只有 1 条额度）：

| 项目 | 设置 |
|---|---|
| 匹配 | URI Path 等于 `/share/__login` |
| 计数 | 按 IP |
| 阈值 | 10 秒内超过 4 次 |
| 动作 | 拦截 10 秒，返回 429 |

免费版的统计周期和拦截时长只能选 10 秒，做不到更严的规则，所以真正的防线是密码本身（NFR-SEC-06）。规则按路径原样匹配，所以中间件只在原始路径**正好是** `/share/__login` 时才处理登录，其他写法不能用来绕过限速（07 §4.2）。

## 9. 图片存储：Cloudflare R2（2026-12-10）

| 项目 | 设置 |
|---|---|
| bucket | `duole-media`，Standard 存储，不设 jurisdiction |
| 公开地址 | bucket → **Settings → Custom Domains**：`img.duole.vip`（自动建 DNS 记录）。r2.dev 地址保持关闭 |
| CORS | 只允许 `https://admin.duole.vip` 和 `http://localhost:3000` 用 `PUT`，允许的请求头 `Content-Type` 和 `Cache-Control` |
| 密钥 | R2 → **Overview → API Tokens** 新建，权限 Object Read & Write，只限 `duole-media`。填进 Vercel 的环境变量（§6.1）和本机的 `apps/.env.local` |

上传流程：后台向 Vercel 上的 `/api/uploads` 要一个 5 分钟有效的地址，浏览器把图片直接传到 R2（IF-02、IF-04）。类型和大小签在地址里，不符的会被 R2 拒绝。因为 CORS 只允许 `admin.duole.vip`，从旧的 `vercel.app` 地址进后台不能上传。

旧图片的迁移（从 Vercel Blob 到 R2）已于 2026-12-10 完成，见 12 §9.2。

## 10. ai-daily

ai-daily 不需要部署服务器，只要配好仓库的 Secrets，Actions 就会按时运行。

### 10.1 飞书机器人和大模型

1. **飞书机器人**：在飞书建群 → 群设置 → 群机器人 → 添加"自定义机器人" → 勾选"签名校验" → 记下 Webhook 地址和签名密钥。部署失败告警也发到这个群。
2. **大模型 Key**：在服务商后台为 ai-daily 单独建一个 Key，**设每月消费上限**。准备好 OpenAI 兼容接口的地址（通常以 `/v1` 结尾）和模型名。

### 10.2 ai-daily 的 GitHub Secrets

| 名称 | 内容 |
|---|---|
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | §10.1 的飞书机器人 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | §10.1 的大模型 |
| `SITE_LLM_MODEL` | 可选，好文翻译单独用的模型 |
| `BLOG_DISPATCH_TOKEN` | §8.1 |

另外在 **Settings → Actions → General → Workflow permissions** 选 **Read and write permissions**：日报和批次要把归档和状态提交回仓库。

### 10.3 工作流

| 工作流 | 触发 | 做什么 |
|---|---|---|
| `daily.yml` | 每天 UTC 00:17（北京 08:17）；手动可填日期 | 日报：抓取、打分、摘要，推送飞书，提交 `archive/` 和 `state/` |
| `site.yml` | 每天 UTC 01:17（北京 09:17）；手动可勾 `force` 或填 `retranslate` | 满 3 天就出一批好文，提交 `site/`、`archive/site/`、`state/`，通知博客部署，发批次卡片 |
| `share-notify.yml` | 推送到 `master` 且改了 `site/share/`；手动 | 作者手改好文后通知博客部署 |

`daily` 和 `site` 共用 `concurrency: ai-daily`，同一时间只有一个在写 `state/`。定时任务只在默认分支（`master`）上运行；时间故意避开整点，减少排队。

### 10.4 第一次运行

1. Actions → daily → Run workflow，日期留空。确认飞书群收到卡片，仓库多了一条 `daily: ...` 提交。如果在 "Commit archive and state" 失败，检查 §10.2 的写权限。
2. 候选池攒满 3 天后 `site` 才出第一批。要马上出一批：Actions → site → Run workflow，勾选 `force`。

## 11. 上线检查

从零部署完，或者改了平台配置以后，按下表检查。对应的测试用例见 08。

| # | 检查 | 预期 |
|---|---|---|
| 1 | 打开 `https://duole-ai-blog-api.onrender.com/health` | 返回 `healthy`（可能要等后端唤醒） |
| 2 | 打开 `https://admin.duole.vip/admin/login`，用作者账号登录 | 进入仪表盘 |
| 3 | 在后台"修改密码"改掉初始密码 | 成功，用新密码能重新登录 |
| 4 | 上传一张图片，插进文章 | 预览里能显示，地址是 `img.duole.vip` |
| 5 | 发布一篇文章，手动运行 `deploy-static` | 约 3 分钟后 `duole.vip` 上能看到 |
| 6 | `curl.exe -s -o NUL -w "%{http_code}`n" https://duole.vip/` | `200` |
| 7 | `curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" https://www.duole.vip/blog/` | `301 https://duole.vip/blog/` |
| 8 | `nslookup duole.vip 223.5.5.5` | 返回 Cloudflare 的 IP（`104.21.x.x`、`172.67.x.x`） |
| 9 | 未登录访问 `/share/`、`/share/<id>/`、`/share/<id>/index.txt`、`/share/search-index.json`，以及 `/SHARE/`、`/%73hare/` 这类变体 | 要页面的 302 到 `/share-login/`，其余 401 |
| 10 | 用共享密码登录 `/share-login/`；再用作者密码登录 | 都能进入；只有作者能收藏 |
| 11 | 打开 `https://duole.vip/robots.txt` | 有 Cloudflare 的 `Content-Signal` 部分，也有网站自己的 `Disallow: /share/` |
| 12 | 打开 `https://admin.duole.vip/robots.txt` | `Disallow: /` |
| 13 | 手动运行 `deploy-static` 并勾选 `test_alert` | 飞书群收到红色告警卡片 |
| 14 | 查看一次 `deploy-static` 的日志 | 不出现任何好文标题 |

国内的实际打开速度要用国内网络，或 17ce.com、boce.com 这类测速网站测（TC-OPS-15，待执行）。

## 12. 还没做的部署事项

| 事项 | 在哪里操作 | 时间 |
|---|---|---|
| 断开并删除 Vercel Blob，同时删掉静态构建里复制 Blob 图片的代码（FR-OPS-09） | Vercel 项目的 Storage；`apps/scripts/build-static.mjs`、`apps/lib/build-mode.ts` | 2026-12-24 之后（迁移后观察两周）。删了 Blob 就不能再用迁移的撤销 SQL |
| 回国后实测大陆访问（主站、`/share/`、后台登录、上传图片） | — | 回国后第一周，结果决定后台要不要启用预案（share.md §9） |

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版。并入原 `docs/DEPLOYMENT.md` 的部署部分和 `docs/DOMAIN.md` |
| 1.1 | 2026-12-29 | 新增 §8.4 好文图片，原 §8.4 改为 §8.5 |
