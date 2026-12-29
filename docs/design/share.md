# 好文共享：设计

在博客里加一个只有作者（和作者给了密码的朋友）能看的阅读区"好文共享"：每 3 天自动收录一批 AI 技术好文，英文文章附中文全文翻译，中英同页切换。同时把公开博客的静态站搬到 Cloudflare Pages 上，解决 `vercel.app` 在大陆被封的问题。

- 状态：设计已确认（2026-12-07）。第一期的部署和 `/share/` 已于 2026-12-08 上线，第二期（内容流水线）已于 2026-12-09 上线；部署失败告警（§3.3 第 7 步）已于 2026-12-09 加上；图片已于 2026-12-10 迁到 R2（Vercel Blob 观察两周后删除）；第三期 X 爬虫还没做
- 读者：实现这个项目的人或 agent
- 内容从哪里来（抓取、筛选、全文、翻译、X）见 ai-daily 仓库 `docs/design.md` §15。本文件管"内容到了之后怎么上站、怎么锁住"，以及这一期顺带做的部署和图片改造
- 术语见 `docs/zh/16-glossary.md` §1.3（好文共享、好文）

## 1. 目标与非目标

**目标**

- 导航栏多一项"好文共享"（`/share/`）。点进去先看到密码页，页面上写明版权提示；输入作者设置的密码后才能阅读，登录状态记住 30 天
- 锁是**真的锁**：没有密码，任何途径（直接访问页面、页面数据文件、搜索索引、GitHub 仓库、Actions 日志、Vercel 版站点）都拿不到好文的全文
- 每 3 天自动更新一批，每批最多 10 篇，宁缺毋滥（其中论文最多 2 篇、中文社区最多 5 篇）。站上保留最近 6 个月，作者收藏的永久保留（§5.6）
- 英文好文中英同页切换，默认中文；中文好文只显示中文
- 公开博客整体部署到 Cloudflare Pages，主域名国内外都能打开；部署全部自动化，不再手动上传 `out/`
- 后台图片从 Vercel Blob 迁到 Cloudflare R2，回国后在大陆也能上传
- 以上第一期的内容在 **2027 年 3 月底前**完成（作者 2027 年 4–5 月回国，长期在国内）

**非目标（这次不做）**

- 好文的评论、点赞
- 多个账号或按人分配权限。只有一个共享密码，外加作者自己的密码（多两项权限：改收藏、删除好文）
- 好文进公开搜索、sitemap 或被搜索引擎收录
- 后台整体迁到 Cloudflare（只作为预案，见 §9）
- 公众号来源（ai-daily 那边第二版再加）

## 2. 整体架构

```
【ai-daily（私有仓库）· GitHub Actions】
  每天：抓取 → 去重 → 打分 ─┬→ 飞书日报（不变）
                            └→ 网站候选池
  每天 09:17 检查是否到期（每 3 天一批），到期时：
    粗选 30 篇 → 读全文、大模型评审 → 精选最多 10 篇 → 翻译 → 写 site/share/**.md
    → 提交到 ai-daily → repository_dispatch（share-updated）通知 duole-ai-blog 部署
    → 飞书卡片
  作者手改 site/share/ 并推送到 master → share-notify 通知 duole-ai-blog 部署

【作者的电脑 · 每天】X 爬虫 → 候选 JSON 推到 ai-daily（详见 ai-daily §15）

【duole-ai-blog（公开仓库）· GitHub Actions：deploy-static】
  触发：推送到 main / 手动 / 每天凌晨 / ai-daily 的通知
  → 用只读 token 拉取 ai-daily 的 site/share/ → 复制到 apps/content/share/（不进 git）
  → build:static → wrangler pages deploy

【Cloudflare】
  <域名>.vip          → Pages：公开博客 + /share/（Pages Functions 中间件密码锁）
  img.<域名>.vip      → R2：所有图片（后台上传、博客文章）
  admin.<域名>.vip    → Vercel：后台（仅 DNS，不走 CF 代理）
```

**好文的全文只存在于两个地方：私有的 ai-daily 仓库，和 Cloudflare Pages 上受密码保护的 `/share/`。** duole-ai-blog 是公开仓库（求职作品集），好文内容永远不提交进来。

## 3. 域名与部署

### 3.1 域名

| 项目 | 决定 |
|---|---|
| 注册商 | 腾讯云，后缀 `.vip`。必须先完成实名认证（通过前域名是 serverHold，无法解析，一般 1–3 天） |
| DNS | 托管到 Cloudflare 免费版：在 CF 添加站点，拿到两个 NS 地址，到腾讯云把 DNS 服务器改成它们。改之前在腾讯云关掉 DNSSEC |
| 备案 | 不备案。网站不在大陆服务器上，接受国内访问偏慢 |

DNS 记录：

| 主机名 | 指向 | 代理 |
|---|---|---|
| `<域名>.vip`（根域名） | CF Pages 项目（在 Pages 的 Custom domains 里添加，CF 自动建记录） | 由 Pages 管理 |
| `www.<域名>.vip` | 重定向到根域名（CF 重定向规则） | 代理 |
| `img.<域名>.vip` | R2 bucket 的自定义域名（在 R2 设置里添加） | 由 R2 管理 |
| `admin.<域名>.vip` | Vercel 项目（按 Vercel 的 Domains 页面给出的记录添加）。Vercel 文档里可能有面向中国大陆的专用 CNAME，实现时核实 | **仅 DNS（灰色云朵）** |

根域名必须在 Cloudflare 上托管 DNS 才能绑定 Pages，所以 NS 一定要迁，不能把 DNS 留在腾讯云（DNSPod）。

### 3.2 Cloudflare Pages 项目

- 项目类型用 **Direct Upload**（由 GitHub Actions 里的 `wrangler pages deploy` 上传），不用 Pages 自带的 Git 集成。原因：构建要唤醒 Render 后端、要拉取私有仓库的好文，这些在 Actions 里做最简单；Pages 的 Git 集成构建也有 20 分钟上限
- 生产分支名 `main`。只有 `main` 的部署会上主域名
- Pages Functions 只有 `/share/*` 一组（§5），其余页面全是静态文件，不消耗 Functions 次数

### 3.3 部署工作流 `.github/workflows/deploy-static.yml`

**触发**

| 触发 | 用途 |
|---|---|
| `push` 到 `main` | 代码改动上线 |
| `workflow_dispatch` | 手动重新部署 |
| `schedule`：每天 `cron: "23 19 * * *"`（UTC 19:23 = 北京 03:23） | 把作者在后台发布或修改的文章带上（后台改的是数据库，不会触发推送） |
| `repository_dispatch`，类型 `share-updated` | ai-daily 每批好文提交后立即部署（`site` workflow 发出）；作者手改 `site/share/` 推送后也会触发（`share-notify` workflow 发出） |

`concurrency: { group: deploy-static, cancel-in-progress: false }`，防止两次部署重叠。

**步骤**

1. checkout 本仓库
2. checkout `KouGyoKui1128/ai-daily` 到临时目录，只取 `site/share/`（sparse checkout），用 secret `SHARE_CONTENT_TOKEN`。**没设这个 secret 时跳过 2、3 两步**，好文栏目用 `apps/content/share-samples/` 里的虚构示例构建，页面上会提示"现在显示的是示例数据"
3. 复制到 `apps/content/share/`，然后删掉临时目录。`apps/content/share/` 写进 `.gitignore`，确保它永远不会被提交。日志里只打印文件个数
4. `node scripts/fetch-share-favorites.mjs`：从 D1 读出收藏和已删除的好文 ID，写到 `apps/content/share-favorites.json` 和 `share-removed.json`（都不进 git）。没设 `SHARE_FAVORITES_DB_ID` 时跳过并警告；设了但读取失败就**停止部署**，否则超过 6 个月的收藏会全部下线，删除过的好文会重新出现
5. `npm ci`，然后 `npm run build:static`（`SERVER_API_BASE` 用 secret）
6. `npx wrangler pages deploy out --project-name <项目名> --branch main`，在 `apps/` 目录下运行，这样 `apps/functions/` 会被一起部署。需要 secret `CLOUDFLARE_API_TOKEN`（只给 Pages 编辑和 D1 读取权限）和 `CLOUDFLARE_ACCOUNT_ID`
7. `if: failure() || cancelled()`（超时也算）：`.github/scripts/feishu-alert.mjs` 往飞书群发红色告警卡片（复用 ai-daily 那个群的 Webhook，secret 同名），写明触发方式、提交、失败的步骤，附 Actions 运行链接。没设 `FEISHU_WEBHOOK_URL` 时只在日志里警告。手动运行时勾选 `test_alert` 会直接失败，用来测试这张卡片

**公开仓库的 Actions 日志也是公开的**，所以：

- 构建步骤不打印任何好文的标题或正文
- 好文的 URL 用不透明的 ID（§4.1），`next build` 打印的路由列表里只会出现 `/share/3fa9c0e1d2/` 这样的路径，看不出内容
- 不上传 `out/` 或 `apps/content/` 作为 Actions artifact

**这个仓库的 Secrets**

| 名称 | 内容 |
|---|---|
| `SHARE_CONTENT_TOKEN` | fine-grained token，只对 `ai-daily` 有 Contents: Read-only 权限 |
| `SERVER_API_BASE` | `https://duole-ai-blog-api.onrender.com/api/v1` |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token，权限只有 Account → Cloudflare Pages → Edit 和 Account → D1 → Read |
| `SHARE_FAVORITES_DB_ID` | 存收藏的 D1 数据库的 ID（§5.6） |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID |
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | 部署失败告警，与 ai-daily 相同 |

### 3.4 Vercel 版

- 继续承载后台，域名改为 `admin.<域名>.vip`。`*.vercel.app` 不再对外使用
- 好文的路由**在 Vercel 版里不存在**（§4.1 的扩展名机制），访问 `/share/` 返回 404
- 好文内容不在本仓库里，Vercel 构建时本来也拿不到。所以不需要为好文配置 Vercel 的"忽略构建"规则

## 4. `/share/` 页面

### 4.1 路由只在静态构建里存在

沿用现在 `page.admin.tsx` 的做法，反过来再加一种扩展名：

- 好文的页面和路由文件命名为 `page.static.tsx` / `route.static.ts`
- `next.config.ts`：静态构建的 `pageExtensions` 改为 `["static.tsx", "static.ts", "tsx", "ts"]`；服务器构建（Vercel）**不**接受 `static.*`
- 实现时要验证：服务器构建下 `/share/` 是 404，构建产物里没有任何好文相关的页面

| 路径 | 内容 |
|---|---|
| `/share/` | 列表页 |
| `/share/<id>/` | 好文页。`<id>` 是规范化原文 URL 的 SHA-1 前 10 位十六进制，由 ai-daily 生成（见 §6） |
| `/share/search-index.json` | 好文的私有搜索索引 |
| `/share-login/` | 密码页（公开，**不含任何好文内容**），由中间件在未登录时返回（§5） |

好文数据由 `lib/share.ts` 在构建时读 `apps/content/share/**.md`。这个目录不存在或没有好文时，改读 `apps/content/share-samples/` 里的虚构示例（作者、机构、链接都是编的，覆盖了全部几种好文），页面上提示"现在显示的是示例数据"，构建照常通过。本地开发、fork 仓库和没设 `SHARE_CONTENT_TOKEN` 的部署都走这条路。只有示例也没有时，列表页才显示"还没有好文"。

只读取文件名是十六进制 ID 的 `.md`（`<id>.md` / `<id>.en.md`），目录里的 README 等文件会被忽略。头部信息不合格时构建报错，错误信息只写文件路径，不写标题（Actions 日志是公开的）。

### 4.2 列表页

- 按批次分组，最新批次在最上面，组标题是批次日期和篇数（如"12 月 9 日 · 8 篇"）
- 每条：中文标题（英文好文另起一行小字显示原标题）、来源、作者、标签、一句话中文摘要、是否有全文的标记（全文 / 仅摘要 / 论文摘要）
- 筛选（在浏览器里完成）：来源类型（论文 / 实验室博客 / Hacker News / X / 中文社区）和标签
- 收藏：每条右上角有书签按钮，工具栏有"收藏 N"筛选，最近收藏的排在最前（§5.6）
- 删除：作者身份时，书签左边多一个垃圾桶按钮（§5.7）
- 搜索框：读取 `/share/search-index.json`，在浏览器里搜索标题、摘要和正文。**和全站 Ctrl K 搜索是两套**：全站搜索的 `search-index.json` 里永远不包含好文

### 4.3 好文页

沿用博客文章页的居中阅读栏布局和 Markdown 渲染。

- 顶部：标题、原文链接（醒目）、收藏按钮、删除按钮（只有作者看得到）、作者、来源、原文发布时间、收录批次、标签
- 有英文原文时，显示"中文 / English"切换按钮，默认中文。两种语言都直接写在同一个 HTML 里，切换只是显示和隐藏，不发请求。选择记在 `localStorage` 里
- 论文类（`kind: abstract`）：只有标题和摘要的中英文，加上 arXiv 摘要页、HTML 版、PDF 的链接
- 降级类（`kind: summary_only`）：只有中文摘要和原文链接，说明"正文没能自动抓取，请阅读原文"
- 翻译失败（`translation_failed: true`）：只显示英文，顶部提示"翻译失败，仅显示原文"
- 底部固定显示版权提示（§5.4 同一段文字）
- 正文里的图片直接引用原站地址（地址会过期的除外，见 §4.7），加 `loading="lazy"` 和 `referrerpolicy="no-referrer"`，加载失败时显示"图片无法加载"的占位
- X 的 thread：正文按单独一行的 `---` 分成几条帖子，每条帖子有自己的"中 / EN"切换，默认跟随页面的选择；头部显示作者、@账号和互动数（§6 的 `x:`）
- 宽屏右侧是目录、语言切换和原文信息；900px 以下收成底部的一个按钮，点开是底部面板
- 底部有同一批次里的上一篇 / 下一篇
- **不启用 `rehype-raw`**：好文的 Markdown 来自外部网页，原样的 HTML 一律不渲染

### 4.4 导航栏

- `components/layout/header.tsx` 在"简历"之后加一项"好文共享"
- 用普通的 `<a href="/share/">`，不用 `<Link>`：Next.js 的客户端路由会在后台取 `/share/` 的数据文件，未登录时只会拿到 401。整页跳转才能让中间件把未登录的人送到密码页
- **只在静态构建里显示**：`next.config.ts` 的静态配置设置 `env.NEXT_PUBLIC_SHARE = "1"`，导航栏看这个开关。Vercel 版没有这个页面，也就不显示
- 多了一项后手机上一行放不下，600px 以下导航链接收进右上角的菜单按钮（和原型一致）

### 4.5 不让搜索引擎和外人碰到

- 好文页和列表页加 `<meta name="robots" content="noindex, nofollow">`
- `robots.txt` 加 `Disallow: /share/`
- 以后如果加 sitemap，排除 `/share/`
- 好文不出现在首页、博客列表、全站搜索、RSS（如果以后加）里

### 4.6 保留期与文件数

- 构建时只收录批次日期在最近 **6 个月**以内的好文（常量写在 `lib/share.ts`）。更早的 Markdown 仍保留在 ai-daily 仓库里，不上站
- **收藏的好文不受这个限制**，一直留在它原来的批次里。取消收藏后，已经超过 6 个月的好文会在下一次部署时下线。`hidden: true` 和在页面上删除（§5.7）都优先于收藏
- 永久保留的是文字和 §4.7 的图片副本。其他正文图片直接引用原站地址（§14 第 12 条），原站删图后仍会失效
- 估算：每 3 天最多 10 篇，6 个月约 600 篇。每篇导出约 2 个文件（`index.html` + RSC 数据 `.txt`），约 1200 个；加上博客本身，仍远低于 Pages 单次部署 2 万个文件的上限

### 4.7 地址会过期的图片（2026-12-29）

掘金的图片地址带签名，约 7 天后过期，去掉签名就返回 403，所以不能引用原站地址。ai-daily 收录好文时把图片存进私有的 R2 bucket `duole-share-images`，正文里写成 `https://duole.vip/share/img/<好文 ID>/<内容哈希前 20 位>.<扩展名>`（ai-daily `docs/design.md` §15.6.3）。

- 中间件在密码锁之后处理 `/share/img/`，从 Pages 绑定 `SHARE_IMAGES` 读取。没登录返回 401，不会去读 bucket
- bucket 不设公开地址：图片和正文一样是别人的内容，拿到网址也要密码才能看
- 只认 webp、png、jpg、gif、avif，类型由扩展名决定，加 `nosniff`；不收 SVG，因为它能带脚本
- 文件名是内容哈希，所以让浏览器长期缓存，但只用 `private`
- 图片不进 Pages 的部署包，不占文件数
- 用量估算：图多的一篇 30 张约 14 MB（其中 5 张动图约 11 MB）。按每批 5 篇都这么多算，6 个月约 4.3 GB，在 R2 每月 10 GB 免费存储之内（和 `duole-media` 合计）
- **还没做的**：超过 6 个月下线的好文，图片暂时不清理。第一批要到 2027-06 才下线，到那之前补上

## 5. 密码锁（Pages Functions 中间件）

### 5.1 位置与范围

- `apps/functions/_middleware.ts`，**放在根目录，不放在 `functions/share/`**
- 原因（实现时用 wrangler 本地测出来的）：Pages 匹配 Functions 路由时用的是原始路径，但静态文件服务会先解码路径再找文件。中间件放在 `functions/share/` 时，`/%73hare/`、`/share%2F<id>%2F` 这样的请求绕过了中间件，直接拿到了好文
- 所以中间件先把路径规范化：反复解码 ASCII 的 `%XX`（最多 5 次，能处理 `%2573` 这种双重编码）、反斜杠换成 `/`、合并连续的 `/`、处理 `.` 和 `..`、转小写。规范化后是 `/share` 或以 `/share/` 开头的请求都要检查 cookie，其余直接 `next()` 放行
- 代价是每个页面请求都会经过 Functions（免费版每天 10 万次，个人博客够用）。`apps/public/_routes.json` 把带哈希的 `/_next/static/*` 排除在外，减少调用次数

### 5.2 流程

```
请求（路径规范化后）是 /share 或 /share/...
 ├─ /share/__login → 登录接口（见下）
 ├─ 没设 SHARE_PASSWORD 或 SHARE_COOKIE_SECRET → 一律当作未登录（宁可锁死，不放行）
 ├─ cookie 有效，路径是 /share/__favorites 或 /share/__removed/<id> → 收藏和删除接口（§5.6、§5.7）
 ├─ cookie share_session 有效 → 放行（加 Cache-Control: private, no-store 和 X-Robots-Tag: noindex）
 └─ 未登录
      ├─ 浏览器要页面（GET/HEAD，Accept 含 text/html，不带 RSC 头）→ 302 到 /share-login/?next=<规范化后的路径>
      └─ 其他（RSC 数据、search-index.json 等）→ 401，正文只有"需要密码"

POST /share/__login，请求体 JSON {"password": "..."}
 ├─ 不是 POST → 405；请求体超过 2 KB → 413；没配置密码 → 503
 ├─ 等于作者密码或共享密码（两边各做 SHA-256 后常数时间比较）→ 204，带对应身份的 Set-Cookie
 └─ 密码错误 → 401
```

密码页的表单用 `fetch` 调登录接口：204 后 `location.replace(next)`，`next` 只接受 `/share/` 开头、不含 `..` 的路径，否则回 `/share/`；401 显示"密码不对"，429 显示"尝试太多次"（§5.5 的 WAF 规则返回），503 显示"还没有设置密码"。

和最初的设计相比，改成了 302 跳到独立的密码页，而不是在原地址返回密码页的内容：中间件不需要读静态文件，逻辑更简单，也不会因为缓存把密码页当成好文页。

### 5.3 Cookie

- 名称 `share_session`，值 `<过期时间戳>.<签名>`，签名 = HMAC-SHA256(key = `SHARE_COOKIE_SECRET` + `SHARE_PASSWORD`, message = 过期时间戳)
- 用作者密码登录时，值是 `owner.<过期时间戳>.<签名>`，签名的 key 换成 `SHARE_COOKIE_SECRET` + `SHARE_OWNER_PASSWORD`，message 是 `owner.<过期时间戳>`。朋友的 cookie 改不成作者的
- 属性：`HttpOnly; Secure; SameSite=Lax; Path=/share`，读者的 `Max-Age=2592000`（30 天），作者的 `Max-Age=604800`（7 天）。作者的短一些，在别人电脑上解锁过也很快失效；到期后会跳到密码页，再输一次作者密码即可
- **改密码 = 用这个密码的人全部退出**：签名的 key 里包含密码，改了 `SHARE_PASSWORD` 后，用它登录的 cookie 全部失效，用作者密码登录的不受影响。想收回给过朋友的权限，就改 `SHARE_PASSWORD`
- 环境变量（在 Pages 项目的 Settings → Variables and Secrets 里设为加密）：
  - `SHARE_PASSWORD`：作者设置的共享密码，可以给朋友
  - `SHARE_OWNER_PASSWORD`：作者自己的密码，不给任何人。可以不设，不设就没人能改收藏。和 `SHARE_PASSWORD` 相同时当作没设
  - `SHARE_COOKIE_SECRET`：随机 32 字节，只设置一次

### 5.4 密码页 `/share-login/`

静态构建出的普通页面，公开，不经过密码锁，**不含任何好文内容**。视觉和博客一致，只有：标题"好文共享"、版权提示、密码输入框和按钮。版权提示文案（作者可改，在 `lib/share.ts` 的 `COPYRIGHT_NOTICE`）：

> 这里收录的文章转载自外部网站，版权归原作者和原发布平台所有。由于存在版权风险，本栏目仅供博主个人学习使用，不对外公开。每篇文章都附有原文链接，请优先阅读和支持原作者。如果你是作者并希望删除，请联系博主。

### 5.5 防暴力破解

在 Cloudflare 的 WAF 里加一条速率限制规则（免费版有 1 条额度）。免费版的统计周期和拦截时长都只能选 10 秒，做不到最初设想的"每分钟 5 次、拦 10 分钟"，所以规则定为：

- 匹配：URI Path 等于 `/share/__login`
- 按 IP 计数，10 秒内超过 4 次就拦截 10 秒，返回 429（密码页显示"尝试太多次"）

这样每个 IP 每天最多试约 3.5 万次，所以**真正的防线是密码本身**：至少 12 位，随机生成，不和别的网站共用。规则只是让暴力破解慢下来。

规则是按路径原样匹配的，所以中间件只在原始路径**正好是** `/share/__login` 时才处理登录。`/SHARE/__login`、`/%73hare/__login` 这类写法会被当成普通的好文请求拦下（401），不能用来绕过限速。

### 5.6 收藏

只有用作者密码登录才能收藏和取消收藏。用共享密码登录的人能看到哪些是博主收藏的，也能筛选，但不能改。

**解锁**：收藏按钮对所有登录的人都显示（没设 `SHARE_OWNER_PASSWORD` 时除外，那时只显示已收藏的实心标记）。用共享密码登录的人点按钮，会弹出解锁框："收藏仅限博主。为了安全，请输入博主专用密码解锁。"

- 解锁框调用同一个 `POST /share/__login`，请求体多带 `role: "owner"`。这时只接受作者密码，输入共享密码返回 401（"密码不对"），不会出现"显示解锁成功、收藏却 403"。地址不变，§5.5 的限速规则照样生效
- 解锁成功后重新读取收藏状态，然后把刚才那次收藏或取消收藏做完，不需要再点一次
- 保存收藏时返回 401 或 403（作者 cookie 过期或被换掉），也直接弹出解锁框，解锁后自动重试
- 作者身份时，列表页统计行末尾显示"博主身份 · 退出"。点"退出"调用 `POST /share/__owner-exit`，换回一张读者 cookie，不需要再输共享密码。这个接口只接受作者 cookie，跨站发不出来（SameSite=Lax）

- 存储：Cloudflare D1 数据库 `duole-share`，在 Pages 项目里绑定为 `SHARE_DB`。收藏用表 `favorites(id, created_at)`，由中间件自动建
- 接口在 `apps/functions/_middleware.ts` 里，排在密码锁之后：

| 请求 | 结果 |
|---|---|
| `GET /share/__favorites` | `{ canEdit, canUnlock, ids, removed }`，`ids` 里最近收藏的在前，`removed` 是删除的好文（§5.7）。`canUnlock` 表示设了作者密码，读者可以解锁 |
| `PUT /share/__favorites/<id>` | 收藏，204。重复收藏不报错 |
| `DELETE /share/__favorites/<id>` | 取消收藏，204 |
| `POST /share/__owner-exit` | 作者退出作者身份，换成读者 cookie，204。读者调用返回 403 |

- 没登录返回 401，用共享密码改收藏返回 403，没绑定 D1 返回 503
- 页面是静态的，所以收藏状态由浏览器打开页面后读取（`components/share/favorites.tsx`）。读不到时不显示任何收藏相关的内容，不影响阅读。点击后立即变化，保存失败会变回去并提示；没有权限时弹出解锁框
- 点收藏**不触发部署**：好文超过 6 个月之前本来就在站上，每次部署都会重新读收藏列表（§3.3 第 4 步）

本地测试：`npm run build:static` 之后启动 `.claude/launch.json` 里的 `static-out-with-lock-8788`，它带密码锁和一个本地 D1，测试密码写在启动参数里。

### 5.7 删除

自动挑选难免选进质量不好的好文，而且不一定有更好的可以换上，所以作者可以直接把它从页面上删掉。

- 按钮只在作者身份时显示，读者看不到（和收藏按钮不同，那个对所有人显示）。读者身份时，先用作者密码登录，或点任意书签解锁
- 点了先弹出确认框，默认焦点在"取消"。确认后调用 `PUT /share/__removed/<id>`（只接受作者身份，重复删除不报错），保存成功才从页面上消失；返回 401 或 403 时弹出解锁框，解锁后继续删除
- 存储：同一个 D1 数据库的表 `removed(id, created_at)`，由中间件自动建。**ai-daily 里的文件不动**：流水线靠文件是否存在判断收录过没有，文件留着，同一篇就不会再被选进来
- 立即生效的部分在浏览器里：列表、搜索、收藏筛选和篇数都去掉这一篇，直接打开它的地址会跳回列表。页面文件要等下次部署（每天凌晨）才去掉，在那之前仍然受密码保护。原作者要求删除时，用 §6 的 `hidden: true`，几分钟内就换掉文件
- 优先于收藏，但不改收藏记录
- 页面上没有恢复功能。要恢复，在 D1 控制台去掉 `removed` 里的那一行，再重新部署（docs/zh/12-operations-manual.md §3.4）

## 6. 好文的文件格式（与 ai-daily 的约定）

ai-daily 负责生成，本仓库只读取。改格式要两边同步改。

**路径**：ai-daily 仓库 `site/share/YYYY/MM/<id>.md`（YYYY/MM 是批次日期），英文原文另存为同目录的 `<id>.en.md`。构建时整个目录复制到 `apps/content/share/`。

**`<id>.md`**：头部信息 + 中文正文

```yaml
---
id: 3fa9c0e1d2               # 规范化原文 URL 的 SHA-1 前 10 位
title: "中文标题"             # 中文原文就是原标题
title_original: "Original Title"   # 只有英文好文才有
url: https://example.com/post
source_id: simonwillison     # ai-daily 的源 id；X 为 x
source_name: Simon Willison
source_type: lab             # paper | lab | hn | x | zh
author: Simon Willison       # 不确定时省略
published_at: 2026-12-05T10:00:00Z   # 原文发布时间，不确定时省略
batch: 2026-12-07            # 收录批次（北京时间日期）
tags: [Agent, 评测]          # 1–3 个，来自 ai-daily 的受控标签表
summary: "一句话中文摘要"
kind: full                   # full | abstract | summary_only
languages: [zh, en]          # 中文好文为 [zh]
score: 7.8
translation_failed: false
reviewed: false              # true：作者人工改过，ai-daily 永远不再覆盖这篇
hidden: false                # true：不上站（构建时跳过）
x:                           # 只有 source_type: x 才有
  name: Kaito Mori
  handle: kaito_builds       # 不带 @
  likes: 2100
  reposts: 340
  replies: 86                # 可省略
arxiv:                       # 只有 arXiv 论文才有
  id: "2512.04817"           # 加引号，否则会被当成数字
  category: cs.CL
  submitted: 2026-12-04
---
中文正文（Markdown）
```

**`<id>.en.md`**：只有英文正文，没有头部信息。`languages` 含 `en` 时才存在。

**正文约定**

- 论文摘要（`kind: abstract`）：正文就是摘要本身，页面自动加"摘要 / Abstract"标题和 arXiv 摘要页、HTML 版、PDF 的链接（由 `url` 推出来）
- X 的 thread：每条帖子之间用单独一行的 `---` 隔开，中英两个文件的帖子数要一致
- `kind: summary_only`：正文可以为空
- `translation_failed: true`：`<id>.md` 的正文会被忽略，只显示 `<id>.en.md`
- 头部信息用 YAML 的 JSON 兼容模式解析，日期写成 `2026-12-07` 会按字符串读取

**人工修订**：直接在 ai-daily 仓库里改这两个文件，并把 `reviewed` 改成 `true`，推送后几分钟内自动上站（ai-daily 里任何改动 `site/share/` 的推送都会发 `share-updated` 通知，见 ai-daily §15.6）。不想展示某篇，就改 `hidden: true`；原作者要求删除时也这样处理。只是质量不好，在页面上删除更快（§5.7）。

## 7. 图片迁到 R2

这是博客本身的改造，和好文无关，但必须在回国前完成：后台上传图片时浏览器直连 Vercel Blob，在大陆不稳定。

| 项目 | 决定 |
|---|---|
| 存储 | R2 bucket `duole-media`，通过 `img.<域名>.vip` 公开读取。免费额度 10GB 存储、无出口流量费 |
| 上传 | 保持"浏览器直传"：后台向 Next.js 的 `/api/uploads`（`route.admin.ts`，在 Vercel 上）要一个 R2 的预签名 PUT URL，浏览器直接 PUT 到 R2。R2 的 S3 兼容密钥只放在服务器端环境变量里 |
| R2 的 CORS | 只允许来自 `admin.<域名>.vip` 和本地开发地址的 PUT |
| 迁移 | 一次性脚本 `apps/scripts/migrate-images-to-r2.mjs`（用法见 docs/zh/12-operations-manual.md §9.2）：把 Blob 上的所有图片复制到 R2（路径不变），再把数据库里的 Blob 地址替换为 `https://img.<域名>.vip/`（和 docs/zh/12-operations-manual.md §4.3 还原步骤里的 `regexp_replace` 同一个思路）。迁移前先跑一次 `export-production.ps1` 备份 |
| 静态构建 | 图片已经在 Cloudflare 上，`build-static.mjs` 不再需要把图片复制到 `out/media/`，`toStaticMediaUrls` 也可以去掉。迁移完成后再删这部分代码 |
| Vercel Blob | 迁移验证通过、观察两周后，从 Vercel 项目上断开并删除 |

## 8. 告警

| 情况 | 谁发 | 发什么 |
|---|---|---|
| 部署工作流失败 | duole-ai-blog 的 `deploy-static` | 飞书红色卡片 + Actions 链接 |
| 好文批次失败 / 部分失败 | ai-daily（见 ai-daily §15） | 飞书红色卡片 |
| X 爬虫失败（登录失效、要求验证、代理不通） | 作者电脑上的 X 爬虫（见 ai-daily §15） | 飞书红色卡片 |
| 好文批次成功 | ai-daily | 一张简短的"📚 好文共享已更新 · N 篇"卡片，带 `/share/` 链接 |
| 到期但没有文章过精选分数线 | ai-daily | 一张灰色的"本批无新好文"卡片（不发布批次，也不通知部署） |
| 手改 `site/share/` 推送后没能通知部署 | ai-daily 的 `share-notify` | 飞书红色卡片；修好后在 Actions 里重跑 `share-notify` 重发通知 |

## 9. 后台在大陆的访问

1. 回国前：后台绑定 `admin.<域名>.vip`（§3.1），图片迁到 R2（§7）
2. 回国后第一周实测：主站、`/share/`、后台登录、发文章、上传图片
3. 后台打不开或很不稳定：日常用 VPN 兜底
4. **预案（暂不开发）**：如果长期都很痛苦，把后台也改成静态页面部署到 CF Pages（`/admin` 只在浏览器里调接口），接口通过 `api.<域名>.vip` 经 CF 代理到 Render（Render 支持自定义域名）。这样整个博客都走 Cloudflare，大陆不再碰到 Vercel 的域名。这是一个单独的改造，到时候另写设计

## 10. 分期与排期

| 时间 | 内容 |
|---|---|
| 2026 年 12 月 | 腾讯云实名认证 → NS 迁到 Cloudflare；本设计和 ai-daily §15 定稿 |
| 2027 年 1 月 | **第一期 · 基础设施**：建 Pages 项目、`deploy-static` 工作流、公开博客上 CF Pages、绑定 `admin` 子域名；`/share/` 骨架（路由机制、列表页、好文页、密码中间件、私有搜索、防泄露），用几篇手写的 Markdown 测试 |
| 2027 年 2 月 | 第一期收尾：**图片迁 R2**（涉及线上数据，单独留时间）——**已于 2026-12-10 完成**，比原计划提前。**第二期 · 内容流水线**（ai-daily §15）——**已于 2026-12-09 完成上线**，比原计划提前 |
| 2027 年 3 月 | **第三期 · X 爬虫**（ai-daily §15），**还没做**。整体在海外跑稳，观察 2–3 个批次 |
| 2027 年 4 月初 | 缓冲：修问题；配好电脑上的代理（Clash TUN）；回国前最后检查 R2 上传、部署和告警 |
| 回国后第一周 | §9 的实测，决定后台是否需要启用预案 |

原则：**凡是和 Vercel、Blob 有关的改动，3 月底前做完**，回国后只做实测。

## 11. 需要作者本人完成的事

1. 腾讯云购买 `.vip` 域名并完成实名认证
2. 注册 Cloudflare 账号，添加站点，到腾讯云把 NS 改成 CF 给的地址（先关 DNSSEC）
3. 在 Cloudflare 创建 API token（Account → Cloudflare Pages → Edit），记下 Account ID
4. 在 GitHub 创建两个 fine-grained token（**2026-12-09 已建好并实测通过**：ai-daily 的 dispatch 能触发本仓库的 `deploy-static`，`deploy-static` 能拉取私有的 ai-daily）：
   - `SHARE_CONTENT_TOKEN`：仓库 `ai-daily`，Contents: Read-only → 填进 duole-ai-blog 的 Secrets
   - `BLOG_DISPATCH_TOKEN`：仓库 `duole-ai-blog`，Contents: Read and write（`repository_dispatch` 需要）→ 填进 ai-daily 的 Secrets
5. 把 §3.3 的其余 Secrets 填进 duole-ai-blog
6. 在 Pages 项目里设置 `SHARE_PASSWORD` 和 `SHARE_COOKIE_SECRET`；收藏功能还要设 `SHARE_OWNER_PASSWORD` 和 D1，步骤见 docs/zh/11-deployment-guide.md §8.3
7. 创建 R2 bucket 和 S3 兼容密钥，填进 Vercel 的环境变量（上传接口在 Next.js 里，不在 Render 后端）（**2026-12-10 已完成**）
8. 在 Vercel 项目里添加 `admin.<域名>.vip`
9. 在 WAF 里加 §5.5 的速率限制规则
10. 建私有 bucket `duole-share-images`，绑定到 Pages，把只限它的 R2 token 填进 ai-daily 的 Secrets（§4.7，步骤见 docs/zh/11-deployment-guide.md §8.4）

实现时为第 2–10 步各写一份逐步操作说明。

## 12. 测试重点

- 路由机制：服务器构建没有任何 `/share` 页面；静态构建有，且全站 `search-index.json` 里没有好文
- 中间件：无 cookie、过期 cookie、签名错误、改密码后的旧 cookie 都被拦下；正确密码设置 cookie 并跳回；`next` 参数不接受站外地址；`/share/` 下的 `.txt` 数据文件和 `search-index.json` 同样被拦截
- 绕过：`/SHARE/`、`//share/`、`/x/../share/`、`/%73hare/`、`/%2573hare/`、`/share%2F<id>%2F`、`/share%5C<id>`、带错误转义的 `/%73hare/%ZZ` 都必须被拦下（本地 `wrangler pages dev` 已全部通过）
- 收藏：共享密码的 cookie 不能改收藏（403），伪造的 `owner.` cookie 无效（401）；超过 6 个月的好文，收藏的留下，没收藏的下线；读不到 D1 时部署停止
- 删除：共享密码的 cookie 不能删（403）；删除后列表、篇数、搜索里都没有，直接打开跳回列表；重新构建后没有这一页，收藏过的也没有
- 部署后用 `curl` 实测：未登录访问 `/share/`、`/share/<id>/`、`/share/<id>/index.txt`、`/share/search-index.json` 和上面的编码变体，要页面的请求 302 到 `/share-login/`，其余 401
- `lib/share.ts`：目录为空、`hidden`、超过 6 个月、`languages` 只有 `zh`、`kind` 三种情况、`translation_failed`
- 好文页：Markdown 里的原样 HTML（如 `<script>`）不被渲染
- Actions 日志：构建日志里不出现任何好文标题

## 13. 主要风险

| 风险 | 应对 |
|---|---|
| 版权 | 密码锁 + 不公开传播 + 版权提示 + 每篇附原文链接；收到删除要求就设 `hidden: true` |
| 好文内容意外公开（仓库、日志、Vercel、搜索、缓存） | §2 的存放原则 + §3.3 的日志规则 + §4 的路由机制和索引分离 + §5 的 `no-store`；§12 的 curl 实测作为上线检查 |
| 大陆访问慢 | 不备案的代价，自己用可以接受 |
| 后台在大陆打不开 | §9 三级兜底 |
| Render 免费实例唤醒慢，拖慢每次部署 | `build:static` 已有最多 3 分钟的唤醒等待；部署是后台任务，慢一点不影响读者 |
| Pages 文件数上限 | 6 个月保留期 + 中英同页。收藏的好文会一直累积，但每篇只有几个文件，靠手动收藏很难接近上限 |

## 14. 决策记录（2026-12-07）

| # | 决定 | 主要理由 |
|---|---|---|
| 1 | 好文放进 duole-ai-blog 的 `/share/`，不另建站 | 项目好管理、资源集中 |
| 2 | 密码锁用 Pages Functions 中间件，不用前端密码框，不用 Cloudflare Access | 前端密码框锁不住静态文件；Access 的登录页不是作者想要的"输入密码 + 版权提示" |
| 3 | 好文全文只存私有的 ai-daily，部署时用只读 token 拉取 | duole-ai-blog 是公开仓库（求职作品集），内容进仓库等于公开 |
| 4 | 好文只在静态构建里存在 | Vercel 版没有密码锁 |
| 5 | URL 用不透明 ID | 公开仓库的 Actions 日志会列出路由 |
| 6 | 主要自己用，偶尔把密码给朋友；改密码即全员退出 | 收回权限最简单 |
| 7 | 存 Markdown 文件，不进数据库；中英同页切换；站上保留 6 个月 | 后台不受影响；文件数减半；控制在 Pages 上限内 |
| 8 | 每 3 天一批，每批 30 篇 | 作者的阅读节奏（已被第 13 条修订） |
| 9 | 公开博客整体搬到 CF Pages，Direct Upload + Actions 自动部署 | `vercel.app` 在大陆被封；构建需要唤醒 Render 和拉私有内容 |
| 10 | 域名在腾讯云买 `.vip`，DNS 托管到 Cloudflare，不备案 | 根域名绑定 Pages 需要 CF 托管 DNS |
| 11 | 后台用 `admin` 子域名，图片迁到 R2，后台整体迁 CF 只作为预案 | 作者回国后长期在国内；先实测再决定是否投入 |
| 12 | 正文图片直接引用原站地址 | 不占 Pages 文件数和仓库体积，个人使用可接受偶尔失效（地址会过期的图片见第 18 条） |
| 13 | （2026-12-09 修订第 8 条）每批最多 10 篇，读全文按精选标准评审后入选；论文最多 2 篇、中文最多 5 篇 | 作者要质量不要数量；论文需要精读，只收一小部分 |
| 14 | §6 文件格式或 `apps/lib/share.ts` 的规则有改动时，要同步改 ai-daily 的 `site/writer.py` 和 `tests/fixtures/share-samples/` | 两边各自校验同一份格式 |
| 15 | （2026-12-10，修订第 7 条）加收藏，收藏的永久保留；只有作者能收藏，用单独的作者密码区分 | 收藏决定好文是否下线，不能让拿到共享密码的人改 |
| 16 | 收藏存 Cloudflare D1，不写回 ai-daily，不用 KV | 写回仓库要在 Cloudflare 上放能写私有仓库的 token，每点一次就部署一次；KV 写入后最长约一分钟才各处一致，刷新可能看到旧状态 |
| 17 | （2026-12-29）加删除，只有作者能删；记在 D1，不改 ai-daily 的文件 | 和收藏同一套身份、存储和部署步骤，不需要能写私有仓库的 token；文件留着，流水线不会再收录同一篇 |
| 18 | （2026-12-29，修订第 12 条）地址会过期的图片存进单独的私有 R2 bucket，经密码锁读取；不用公开的 `duole-media`，也不放进仓库 | 公开 bucket 等于不要密码就能看转载的图片；放进仓库会让体积和 Pages 文件数一直涨 |
