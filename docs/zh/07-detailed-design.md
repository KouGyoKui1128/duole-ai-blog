# 07 详细设计说明书

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-07 |
| 版本 | 1.3 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/07-detailed-design.md](../en/07-detailed-design.md) |

> 本文按现状整理，描述各模块的职责、处理流程和关键逻辑。系统结构见 [03 概要设计说明书](03-high-level-design.md)，接口格式见 [05 接口设计说明书](05-interface-design.md)。文件路径以仓库根目录为起点；ai-daily 的路径前面标 `ai-daily:`。

## 1. 模块总表

| 子系统 | 模块 | 文件 | 职责 |
|---|---|---|---|
| 后端 | 配置 | `backend/app/config.py` | 读环境变量，校验密钥强度，转换数据库地址 |
| | 认证 | `backend/app/auth.py`、`api/v1/auth.py` | 密码哈希、签发和校验 JWT、作者依赖、登录接口 |
| | 内容接口 | `backend/app/api/v1/{articles,series,projects,tags,resume,search}.py` | 各资源的增删改查 |
| | slug | `backend/app/slugs.py` | slug 规则、自动生成 |
| | 启动 | `backend/app/main.py`、`migrations.py`、`seed_data.py` | 建表、迁移、创建作者、演示数据 |
| | 缓存 | `backend/app/cache.py` | 可选的 Redis 读写和失效 |
| 前端 | 构建模式 | `apps/next.config.ts`、`apps/lib/build-mode.ts` | 区分服务器版和静态版 |
| | 数据访问 | `apps/lib/content.ts`、`public-api.ts`、`admin-api.ts`、`server-api.ts`、`api-base.ts` | 公开读取、后台读写、服务端判断登录 |
| | Markdown | `apps/lib/markdown.ts`、`markdown-html.ts`、`markdown-format.ts`、`components/blog/markdown-content.tsx` | 标题层级、HTML 白名单、编辑器工具栏 |
| | 搜索 | `apps/app/search-index.json/route.ts`、`apps/lib/search-api.ts`、`components/site/command-palette.tsx`、`search-view.tsx` | 生成索引、浏览器内搜索 |
| | 上传 | `apps/app/api/uploads/route.admin.ts`、`apps/lib/r2.ts` | 预签名上传 |
| | 阅读体验 | `components/blog/article-detail.tsx`、`article-rail.tsx`、`reading-panel.tsx`、`reading-progress.tsx`、`reader-sheet.tsx`、`apps/lib/cover-art.ts` | 文章页布局、目录、进度、点阵面板、生成封面 |
| 好文共享 | 内容读取 | `apps/lib/share.ts` | 读好文文件、校验、保留期、收藏 |
| | 密码锁 | `apps/functions/_middleware.ts` | 路径规范化、cookie、登录、收藏接口 |
| | 页面 | `apps/app/share/**/*.static.tsx`、`apps/components/share/*` | 列表、阅读、收藏按钮、登录表单 |
| 部署 | 静态构建 | `apps/scripts/build-static.mjs` | 唤醒后端、构建、整理产物 |
| | 收藏读取 | `apps/scripts/fetch-share-favorites.mjs` | 从 D1 读收藏 |
| | 告警 | `.github/scripts/feishu-alert.mjs` | 部署失败卡片 |
| | 导出与迁移 | `scripts/export-production.ps1`、`apps/scripts/migrate-images-to-r2.mjs` | 备份、图片迁移 |
| AI 日报 | 入口 | `ai-daily:ai_daily/__main__.py` | 命令行，读配置和密钥，调流程，写文件 |
| | 流程 | `ai-daily:ai_daily/pipeline.py` | 纯流程：抓取 → 去重 → 粗筛 → 打分 → 摘要 |
| | 各步骤 | `window.py`、`sources/*`、`dedup.py`、`prefilter.py`、`scoring.py`、`summarize.py`、`render.py`、`feishu.py`、`llm.py` | 见 §6 |
| 好文流水线 | 各步骤 | `ai-daily:ai_daily/site/{pool,batch,fulltext,review,translate,writer,notify,command,config}.py` | 见 §7 |

## 2. 后端

### 2.1 启动流程

```mermaid
flowchart TB
    A[读取环境变量] --> B{SECRET_KEY 至少 32 位<br/>且不是示例值?}
    B -- 否 --> X[ConfigError，拒绝启动]
    B -- 是 --> C[转换 DATABASE_URL<br/>postgres:// → postgresql+asyncpg://<br/>sslmode → ssl，去掉 channel_binding]
    C --> D[create_all 建缺少的表]
    D --> E[执行 COLUMN_UPGRADES]
    E --> F[给空 slug 的文章补 slug]
    F --> G{已有 role=admin 的用户?}
    G -- 是 --> I
    G -- 否 --> H{AUTHOR_EMAIL 有值且<br/>AUTHOR_PASSWORD ≥ 12 位?}
    H -- 是 --> H1[创建作者] --> I
    H -- 否 --> X2[报错，启动失败]
    I{SEED_DEMO_DATA 且库为空?} -- 是 --> J[写演示数据] --> K[开始服务]
    I -- 否 --> K
```

### 2.2 认证

| 项目 | 实现 |
|---|---|
| 密码哈希 | passlib `pbkdf2_sha256` |
| token | JWT，HS256，`sub` = 用户 id，`exp` = 现在 + `ACCESS_TOKEN_EXPIRE_MINUTES`（默认 10080 分钟） |
| cookie | `access_token`，HttpOnly、SameSite=Lax、Secure 由 `COOKIE_SECURE` 决定、Path=/ |
| `get_current_user` | 读 cookie → 解码 → 查 `is_active` 的用户，任何一步失败返回 401 |
| `get_current_admin` | 在上面基础上要求 `role == "admin"`，否则 403。所有写接口都依赖它 |
| `get_optional_user` | 不抛错的版本，失败返回 None |

### 2.3 文章接口的处理

**新建文章**

```mermaid
flowchart TB
    A[收到请求体] --> B[Pydantic 校验<br/>slug 去空格并检查格式<br/>published_at 必须是 YYYY-MM-DD]
    B -- 不通过 --> E422[422]
    B --> C{slug 为空?}
    C -- 是 --> C1[生成 post-YYYYMMDD-xxxx<br/>重复就再生成，最多 5 次]
    C -- 否 --> C2{slug 已存在?}
    C2 -- 是 --> E409[409]
    C2 -- 否 --> D
    C1 --> D{指定了合集?}
    D -- 是 --> D1{合集存在且语言一致?}
    D1 -- 否 --> E422b[422]
    D1 -- 是 --> D2[series_order 为空时取合集最后 + 1]
    D -- 否 --> F
    D2 --> F[已发布且没有日期 → 取今天]
    F --> G[写 articles，按 tag_slugs 写 article_tags]
    G --> H[删除缓存键 articles:public:* 和 search:*]
    H --> I[返回文章对象]
```

**修改**：slug 为空时保留原值；`series_id` 没传保持不变，传 `null` 移出合集；其余同新建。

**相关文章**：取同语言、已发布、和当前文章至少有一个共同标签的文章，按共同标签数降序、发布日期降序、id 降序，取前 `limit` 篇。

**合集上下文**（`series_context`）：只数合集里已发布的文章，按 `series_order` 排序（没有编号的排在最后），编号相同或没有编号的再按发布日期、id 排序，算出当前文章的位置、总数、上一篇和下一篇。

### 2.4 搜索

对标题、摘要、正文（项目还有描述和技术栈）做 `ILIKE '%关键词%'`，文章和项目分别分页、按 id 倒序，`scope=all` 时两类结果合并到 `items`。

### 2.5 缓存

`cache.py` 只在设置了 `REDIS_URL` 时工作。每次取连接先 `ping`，失败就记一条警告、返回 None，调用方当作没有缓存，直接查库。读写失败同样只记日志。写操作用 `SCAN` 找到匹配的键再删除。

## 3. 前端

### 3.1 两种构建

`next.config.ts` 根据 `STATIC_EXPORT` 返回两份配置（03 §2.3）。补充几点：

- 服务器版在 Vercel 上没有 `SERVER_API_BASE` 时直接构建失败，避免上线一个连不上后端的站。
- 静态版 `output: "export"`、`trailingSlash: true`，每个页面变成 `<路径>/index.html`，任何 CDN 不用改写规则就能提供。
- 静态版关闭了构建时的类型检查：`next dev` 和服务器版生成的类型里有后台路由，静态版不含这些路由，检查会误报。同样的代码在服务器版里照常检查。
- 服务器版把 `/welcome` 永久跳转到 `/`。

### 3.2 公开数据读取

| 函数 | 说明 |
|---|---|
| `fetchPublicJson(path)` | 请求后端公开接口。服务器版带 60 秒数据缓存：后端休眠时，读者拿到上一次的内容 |
| `renderAtRequestTime()` | 只在服务器版调用：让页面在请求时渲染，避免服务器版构建依赖后端是否醒着 |
| `getLatestArticles(limit)` | 分别取中英文，按日期合并，供首页使用 |
| `getAllArticles(language)` | 取某种语言的全部已发布文章。列表 API 没有关键词筛选，标签计数也要全部文章，单作者博客数据量小，所以一次取完再在服务端或浏览器里筛 |
| `staticSlugs` 和 `NO_PAGES_SLUG` | 静态导出要求动态路由至少有一个页面。某类内容还一篇都没有时，用占位 slug `__no-pages__` 生成一个页面，构建后由 `build-static.mjs` 删掉 |

### 3.3 Markdown 渲染

```mermaid
flowchart LR
    MD[Markdown] --> P[remark-parse + remark-gfm]
    P --> H[remarkArticleHeadings<br/>标题层级规则]
    H --> R{来源}
    R -- 作者文章 --> RAW[rehype-raw] --> SAN[rehype-sanitize<br/>GitHub 规则 + 白名单] --> TC[rehypeTextColor<br/>颜色转成类名]
    R -- 好文 --> NORAW[不解析原样 HTML]
    TC --> SL[rehype-slug] --> HL[rehype-highlight] --> OUT[页面]
    NORAW --> SL
```

**标题层级规则**（`remarkArticleHeadings`，目录 `extractHeadings` 用同一规则）：

1. 页面标题是唯一的 h1，正文标题从 h2 开始。
2. 正文第一个 `#` 标题如果只是重复页面标题，删掉。
3. 正文里还有 `#` 时，所有标题降一级（`#` → h2，`##` → h3……），保持 `#` 和 `##` 的区别。
4. 正文从 `##` 开始的不动。

**HTML 白名单**（`markdown-html.ts`）：在 GitHub 的清洗规则上，加上 `<font color>`、`<span style="color">`、`<u>`、`<mark>`、`<sup>`、`<sub>`。颜色被转成一个类名和 CSS 变量，样式里用 `color-mix` 和正文颜色混合，在深浅两种主题下都看得清。其余一切 HTML 被清除。

**代码块**：rehype-highlight 高亮，`copy-button.tsx` 提供一键复制。

### 3.4 搜索

- 构建时 `app/search-index.json/route.ts` 生成 `/search-index.json`：全部已发布文章（两种语言）和项目的标题、摘要、正文等字段，正文里的白名单 HTML 标签被去掉。
- 浏览器第一次搜索时下载一次（失败下次重试），在相同字段上做不区分大小写的子串匹配，规则和后端一致。
- 命令面板最多显示 5 条，搜索页显示全部。
- 好文的索引是另一个文件 `/share/search-index.json`，在锁里面。

### 3.5 后台数据读写

- `admin-api.ts` 统一用 `/api/v1`（同域），`credentials: "include"` 带上 cookie。
- 每次保存、发布、删除后调用 `/api/revalidate` 让后台站点缓存失效，失败忽略。
- `server-api.ts` 的 `isAuthorSession(cookie)` 把 cookie 转给后端 `/auth/me`，上传和缓存失效接口用它判断作者身份。

### 3.6 编辑器工具栏

`markdown-format.ts` 把每个按钮写成纯文本变换：输入"文本 + 选区"，输出新的"文本 + 选区"，编辑器只负责应用结果。行首标记（标题、引用、列表）先去掉已有的再加新的，不会叠加。纯函数便于以后补单元测试。

### 3.7 生成封面和点阵面板

- `cover-art.ts`：按文章标签（或项目 slug）选 6 种图形之一，用标题算出种子，伪随机数生成器保证同一篇文章永远画出同一张图；监听主题变化重新上色。
- `reading-panel.tsx`：文章页左侧的点阵面板，从 `docs/design/article-detail.html` 移植。上半部分显示阅读进度，下半部分的像素机器人在阅读每过一个阈值时收集一个道具。

## 4. 好文共享

### 4.1 内容读取 `lib/share.ts`

```mermaid
flowchart TB
    A[getShareLibrary] --> B{content/share/ 有合格的好文?}
    B -- 有 --> C[读 share-favorites.json<br/>和 share-removed.json]
    C --> D[去掉已删除的；其余的保留：<br/>批次日期在最近 6 个月内或在收藏里]
    D --> E[按批次降序、分数降序、id 排序]
    B -- 没有 --> S[读 content/share-samples/<br/>isSample = true，示例不过期]
    S --> E
```

逐个文件的规则：

- 只读文件名是 6–40 位十六进制的 `<id>.md`，`<id>.en.md` 跟着它一起读，README 等忽略。
- `hidden: true` 的直接跳过，作者在页面上删除的也不生成（都优先于收藏）。
- 头部信息逐项校验类型和取值（`source_type`、`kind` 必须在允许的值里），不合格就抛错让构建失败，错误信息只写文件路径，不写标题。
- 结果在一次构建里只计算一次（缓存在模块变量里）。

其他函数：`groupByBatch` 按批次分组；`batchNeighbours` 找同批次的上一篇和下一篇；`plainText` 去掉 Markdown 符号，供私有搜索索引使用。

### 4.2 密码锁中间件 `functions/_middleware.ts`

**路径规范化**（`resolvedPath`）：

1. 只解码 ASCII 的 `%XX`，一次一个字节，最多重复 5 次（能处理 `%2573` 这种双重编码）。只解码 ASCII，所以别处的非法转义不会让解码整体失败、从而藏住编码过的 "share"。
2. 反斜杠换成 `/`，合并连续的 `/`。
3. 处理 `.` 和 `..`。
4. 转小写。
5. 结果是 `/share` 或以 `/share/` 开头的，进入检查（`isLocked`）。

**处理流程**（`onRequest`）：

```mermaid
flowchart TB
    A[请求] --> C[规范化路径]
    C --> D{属于 /share?}
    D -- 否 --> N[next 放行]
    D -- 是 --> B{原始路径正好是<br/>/share/__login?}
    B -- 是 --> L[登录处理]
    B -- 否 --> E{SHARE_PASSWORD 和<br/>SHARE_COOKIE_SECRET 都配置了?}
    E -- 否 --> LK[按未登录处理]
    E -- 是 --> F{cookie 签名有效且未过期?}
    F -- 否 --> LK
    F -- 是 --> G{路径}
    G -- /share/__favorites...<br/>/share/__removed/... --> FV[收藏和删除接口]
    G -- /share/__owner-exit --> OX[作者退出]
    G -- /share/img/... --> IM[从私有 R2 读图片]
    G -- 其他 --> OK[放行 + no-store + noindex]
    LK --> H{浏览器要页面?<br/>GET/HEAD、Accept 含 text/html、无 RSC 头}
    H -- 是 --> R302[302 /share-login/?next=规范化路径]
    H -- 否 --> R401[401 需要密码]
```

只有原样写的 `/share/__login` 才进入登录。Cloudflare 的限速规则按原样路径匹配，所以 `/SHARE/__login`、`/%73hare/__login` 这类写法不能用来登录，只会和其他路径一样被锁住，限速因此绕不过去。

**登录处理**：不是 POST → 405；没配置 → 503；请求体超过 2 KB → 413；JSON 格式不对 → 400；没有密码 → 401；把输入和作者密码、共享密码分别做 SHA-256，再用 `crypto.subtle.verify`（常数时间）比较；`role: "owner"` 时只比作者密码；作者密码和共享密码相同时当作没设作者密码。成功返回 204 和对应身份的 cookie。

**cookie 校验**（`roleOf`）：拆出 `owner.` 前缀、过期时间和签名；过期就无效；用对应密码重新计算签名比较。改了某个密码，用它签出的 cookie 全部失效。

**收藏和删除接口**（`marks`）：先确保要用的表存在；GET 返回 `{canEdit, canUnlock, ids, removed}`；收藏的 PUT / DELETE 和删除好文的 PUT 要作者身份，id 必须是十六进制。中间件不拦截已删除好文的页面：在下次部署之前，页面文件还在（仍然受密码保护），由浏览器隐藏。

### 4.3 页面端

| 组件 | 职责 |
|---|---|
| `share-login-form.tsx` | `fetch` 登录接口；204 后 `location.replace(next)`，`next` 只接受 `/share/` 开头、不含 `..` 的路径；按状态码显示提示 |
| `share-list.tsx` | 批次分组、来源和标签筛选、收藏筛选、私有搜索 |
| `share-reader.tsx` | 好文页：中英切换（只是显示和隐藏，选择记在 localStorage）、X 帖子分条切换、论文链接、降级提示 |
| `favorites.tsx` | 页面打开后读收藏状态；点击后立即变化，失败回滚并提示；没有权限时弹出解锁框，解锁成功后自动重做刚才的操作；读不到状态时不显示任何收藏相关内容。删除也在这里：确认后等保存成功才从页面上消失（不像收藏那样先变化再回滚）；作者 cookie 失效时弹出解锁框，解锁后继续删除；下次部署前直接打开已删除的好文会跳回列表 |
| `external-image.tsx` | 正文图片（原站地址，或 `/share/img/` 下的副本）：懒加载、`referrerpolicy="no-referrer"`、失败占位 |

导航里"好文共享"用普通 `<a href="/share/">` 而不是 Next.js 的 `<Link>`：客户端路由会在后台取页面数据，未登录时只拿到 401；整页跳转才能让中间件把人带到密码页。

## 5. 部署脚本

### 5.1 `apps/scripts/build-static.mjs`

1. **唤醒后端**：请求后端的 `/health`（单次最多等 30 秒），不成功就隔 5 秒再试，总共最多 3 分钟，超时则构建失败并提示检查 `SERVER_API_BASE`。
2. **构建**：`STATIC_EXPORT=1 next build`，产物在 `apps/out/`。生成页面时对后端的请求由 `apps/lib/fetch-retry.ts` 发出：网络错误或 5xx 隔 2、5、10 秒各重试一次，4xx 立即失败。单页超时设为 180 秒，给重试留时间。字体从仓库的 `apps/app/fonts/` 读取，不访问 Google。
3. **展平分段文件**：Next.js 导出的 `__next.*` 目录下的分段数据文件改名为点号连接的单个文件，再删掉这些目录。
4. **删除占位页面**：删掉所有 `__no-pages__` 目录（见 §3.2）。
5. **复制旧图片**：页面里引用的 Vercel Blob 图片已在构建时改写为 `/media/<store>/<path>`，这一步把它们下载到 `out/media/`。图片迁到 R2 后已经没有这类引用，计划在 2026-12-24 之后删除这一步和 `toStaticMediaUrls`（FR-OPS-09）。

### 5.2 `deploy-static.yml` 步骤

| 步骤 | 说明 | 失败时 |
|---|---|---|
| checkout | 本仓库 | 告警 |
| 测试告警（可选） | 手动勾选 `test_alert` 时故意失败 | 告警 |
| 拉取好文 | 有 `SHARE_CONTENT_TOKEN` 时稀疏检出 ai-daily 的 `site/share/`，不保留凭据 | 告警 |
| 放置好文 | 复制到 `apps/content/share/`，只打印文件数，删除临时目录 | 告警 |
| 读收藏 | 有 `SHARE_FAVORITES_DB_ID` 时运行 `fetch-share-favorites.mjs`，否则警告 | 停止部署并告警 |
| 安装依赖 | `npm ci` | 告警 |
| 构建 | `npm run build:static` | 告警 |
| 建 Pages 项目 | 第一次运行时创建，生产分支 `main` | 告警 |
| 部署 | `wrangler pages deploy out --branch main`，在 `apps/` 下运行以便带上 `functions/` | 告警 |
| 告警 | `failure() || cancelled()` 时运行 `feishu-alert.mjs`，卡片写明触发方式、提交、失败的步骤和运行链接 | — |

### 5.3 `scripts/export-production.ps1`

读 `.env.local` 里的直连地址 `DATABASE_URL_UNPOOLED`，用 `pg_dump` 导出整库；从数据库里找出所有引用的 R2 和 Vercel Blob 图片并下载；写 `manifest.json`（时间、各表行数、图片下载结果）；打成 `duole-blog-<时间>.zip`，默认放在仓库旁边的备份目录。拒绝把结果写进仓库。退出码 0 成功，2 表示有图片没下载成功。

## 6. AI 日报（ai-daily）

### 6.1 数据结构（`models.py`）

| 结构 | 字段 |
|---|---|
| `Candidate` | `source_id`、`title`、`url`、`published_at`（可空）、`summary_or_abstract`、`group_hint`、`extra`（如 HN 分数、arXiv ID、作者） |
| `SourceResult` | `source_id`、`name`、`ok`、`candidates`、`error`。失败的源 `ok=False`，从不抛异常 |
| `Score` | `relevance`、`depth`、`novelty`、`group`、`reason`、`total` |
| `ScoredItem` | 候选 + 分数 + 中文摘要 |
| `Rejection` | 被筛掉的候选、阶段（merged / prefilter / truncated / unscored / scored）、理由 |
| `Report` | 一次运行的全部结果：状态（daily / empty / alert / preview）、各源结果、入选、筛掉、计数 |

### 6.2 主流程

```mermaid
flowchart TB
    A[推送日期 D] --> B[window：区间 D-2 22:00 至 D-1 22:00]
    B --> C[sources：逐个抓取，失败记为源失败]
    C --> C1{全部源失败?}
    C1 -- 是 --> AL[告警卡片]
    C1 -- 否 --> D[按区间过滤<br/>发布时间缺失或异常 → 用首次抓到时间]
    D --> E[dedup：去掉推过的，合并同一事件]
    E --> F[prefilter：规则粗筛，限 150 篇]
    F --> G[scoring：分批打分，每批 20 篇]
    G --> G1{大模型完全不可用?}
    G1 -- 是 --> AL
    G1 -- 否 --> H[选取：≥ 6.5，最多 10 篇，分组上限]
    H --> I{入选 0 篇?}
    I -- 是 --> EM[无更新卡片]
    I -- 否 --> J[summarize：抓正文前 3000 字，生成 ≤ 60 字摘要]
    J --> K[render：飞书卡片 + Markdown 归档]
    K --> L[发卡片，写归档和 seen.json]
    EM --> L
    L --> M[写候选池（出错只记日志）]
```

`pipeline.run` 是纯流程：配置、当前状态和依赖（抓取、大模型、时钟）从参数传入，返回结果；不读环境变量、不碰 Git。入口 `__main__.py` 负责读配置和密钥、调用流程、发 Webhook、写文件；提交由工作流完成。

### 6.3 关键逻辑

| 步骤 | 逻辑 |
|---|---|
| 时间窗口 | 时区 Asia/Shanghai；窗口只由 D 决定，和实际运行时刻无关；发布时间晚于现在或比首次抓到晚超过 1 天视为异常 |
| URL 规范化 | host 小写，去掉 `utm_*` 等跟踪参数、fragment 和末尾 `/`；arXiv 的 abs / pdf / 版本号统一成同一个 ID |
| 标题指纹 | 小写、去标点、合并空白；同一窗口内相似度 ≥ 0.9 视为同一事件，按来源优先级保留（官方原文和论文优先） |
| 重跑 | 首次推送日期就是 D 的记录不算已推送，所以同一天可以重跑 |
| 粗筛 | arXiv：在 HF Daily Papers 上或命中关键词表；HN：分数 ≥ 100 且标题或域名与 AI 相关；其他源全部保留。超过 150 篇按来源优先级、再按时间截断，截断数写进归档 |
| 打分 | 大模型只看标题和摘要，按关注方向打三项分并给分组和理由；总分按权重计算；JSON 解析失败该批重试一次，仍失败记为"未打分" |
| 选取 | 总分 ≥ 6.5，按分数取前 10，每组不超过上限（论文、工程实践、行业动态各有上限） |
| 摘要 | 抓正文前约 3000 字（抓不到用原摘要），生成不超过 60 字的中文摘要；太长时先请模型改短一次，还长再截断 |
| 签名 | 见 05 §10 |

### 6.4 命令行

| 命令 | 说明 |
|---|---|
| `python -m ai_daily run [--date D] [--dry-run] [--out DIR]` | 日报；`--dry-run` 不推送、不写状态，结果写到输出目录 |
| `python -m ai_daily alert --message ... [--title ...]` | 发红色告警（工作流失败步骤用） |
| `python -m ai_daily site [--force] [--retranslate ID...] [--dry-run] [--pool FILE] [--date D]` | 好文批次 |
| `python -m ai_daily share-notify [--summary FILE]` | 通知博客部署；带 `--summary` 时同时发批次卡片 |

## 7. 好文流水线（ai-daily）

### 7.1 批次主流程（`site/batch.py` 的 `run_batch`）

```mermaid
flowchart TB
    A[今天] --> B{距 last_batch 满 3 天?<br/>首批：池里最早记录满 3 天}
    B -- 否且没 force --> SK[跳过]
    B -- 是 --> C[shortlist：按日报总分取 30 篇<br/>论文最多 6 篇]
    C --> D[fulltext：并行抓全文<br/>同站间隔 1.5 秒，空页 8 秒后重抓]
    D --> D1[抓不到的移出池，不参加评审]
    D1 --> E[review：大模型读前 6000 字打分]
    E --> F[pick：否决 → 分数线 7.5 / 论文 8.0<br/>→ 分组上限 → 最多 10 篇]
    F --> G{入选 0 篇?}
    G -- 是 --> GR[记为一次批次，发灰卡]
    G -- 否 --> H[逐篇 build_article]
    H --> H1[判断语言：中文过半不翻译]
    H1 --> H2[标题翻译 + 一句话摘要 + 标签<br/>一次调用]
    H2 --> H3[英文正文翻译<br/>预算用完 → summary_only]
    H3 --> I[writer：检查格式，写 md 和 en.md<br/>reviewed: true 的不覆盖]
    I --> J[写批次日志 archive/site/...]
    J --> K[更新池和 site_state]
    K --> L[返回 summary：published / empty / retranslated]
```

工作流根据返回的状态提交 `site/`、`archive/`、`state/`，然后运行 `share-notify --summary` 通知博客部署并发卡片。

### 7.2 评审（`site/review.py`）

- 提示词说明读者（做大模型应用的工程师）、五个维度和权重（前沿性 0.25、可读性 0.25、深度 0.20、见解 0.15、相关度 0.15）、一票否决条件。
- 模型返回 JSON：`scores`（各维度 1–10 分）、`veto`（否决原因，没有则为空）、`reason`。总分按权重在程序里计算，不用模型给的。连续两次拿不到合法结果的篇目不入选。
- `pick` 的顺序：去掉否决的 → 去掉低于分数线的 → 按总分从高到低，跳过分组已满的（论文 2、中文社区 5、X 3）→ 取满 10 篇为止。
- 只因分组满或批次满没入选的留在池里，下次再评；其余移出。

### 7.3 翻译（`site/translate.py`）

1. **保护**（`protect`）：把代码块、行内代码、数学公式、链接地址、图片地址替换成占位符，记下原文。
2. **分块**（`chunks`）：按段落和标题切成约 3000 token 的块，块之间带上前一块的最后一段作为上下文。
3. **逐块翻译**：一块开头或结尾只有占位符（图片、代码块、分隔线）的段落不发给模型，原样保留。
4. **校验**：译文里的占位符必须和原文一一对应。不一致就重试一次；还不行就对半拆开分别翻译，直到单个段落；单个段落仍失败，整篇标记 `translation_failed: true`。
5. **还原**（`restore`）：把占位符换回原文。
6. 术语表附在提示词里，专有名词保留英文。

### 7.4 预算

`_Budget` 按服务商返回的 token 数（输入 + 输出）累计，评审和标签调用也计入，记在 `site_state.json`，按北京时间自然月清零。超过 `monthly_token_budget`（当前 200 万）后，剩下的篇目不再翻译全文，改为 150 字以内的中文摘要（`kind: summary_only`），卡片注明。

### 7.5 写文件（`site/writer.py`）

- `check_article` 按博客 `lib/share.ts` 的规则检查每篇，不合格就不写。
- 输出 `site/share/YYYY/MM/<id>.md`（头部 + 中文正文）和有英文时的 `<id>.en.md`。
- 目标文件已存在且 `reviewed: true` 时跳过。
- 测试用博客仓库的 13 篇示例逐篇读入再写出，确认博客读到的内容不变。

### 7.6 只重新翻译（`retranslate`）

不跑新批次：英文取已有的 `.en.md`，没有的（`summary_only`）重新抓全文；文件留在原来的批次目录；`reviewed: true` 的跳过。

## 8. 错误处理汇总

| 位置 | 错误 | 处理 |
|---|---|---|
| 后端启动 | 密钥太弱、缺数据库地址 | 拒绝启动 |
| 后端接口 | 校验失败 / 重复 / 未登录 | 422 / 409 / 401、403 |
| Redis | 不可用 | 记警告，直接查库 |
| 上传 | 类型、大小不对，没配置 R2 | 400 / 500，中文提示 |
| 后台保存后缓存失效 | 失败 | 忽略，不影响保存 |
| 好文中间件 | 没配置密码 | 一律锁住；登录返回 503 |
| 好文文件 | 头部不合格 | 构建失败，只报文件路径 |
| 收藏读取（构建） | 配置了却读不到 | 停止部署 |
| 静态构建 | 后端 3 分钟没醒 | 构建失败，告警；线上保留上一版本 |
| 日报 | 单个源失败 | 照常推送，卡片注明 |
| 日报 | 全部源失败、大模型不可用、程序崩溃 | 红色告警 |
| 候选池写入 | 任何错误 | 只记日志，不影响日报 |
| 好文批次 | 单篇抓全文失败 | 不参加评审 |
| 好文批次 | 单篇翻译失败 | 只发英文并标记 |
| 好文批次 | 预算用完 | 改发中文摘要 |
| 好文批次 | 0 篇过线 | 灰卡，记为一次批次 |
| 部署通知 | dispatch 失败 | 红色告警；修好后重跑 `share-notify` |

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版 |
| 1.1 | 2026-12-28 | §5.1 补上构建时的请求重试和本地字体 |
| 1.2 | 2026-12-29 | §4 加删除好文 |
| 1.3 | 2026-12-29 | §4.2 加读取好文图片 |
