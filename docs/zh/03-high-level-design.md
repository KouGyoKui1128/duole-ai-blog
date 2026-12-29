# 03 概要设计说明书

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-03 |
| 版本 | 1.1 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/03-high-level-design.md](../en/03-high-level-design.md) |

> 本文按现状整理，取代原来的 `docs/ARCHITECTURE.md`。需求编号见 [02 需求规格说明书](02-requirements.md)。

## 1. 引言

### 1.1 目的

说明系统由哪些部分组成、各部分放在哪里、怎么协作，以及主要的技术选型、安全设计和非功能设计。模块内部的细节见 07 详细设计说明书。

### 1.2 设计原则

| 原则 | 体现 |
|---|---|
| 读者不依赖后端 | 公开站在构建时就把内容写成静态文件，后端休眠或故障都不影响阅读（NFR-AVL-01） |
| 一份代码，两种构建 | 前端同一套代码，靠文件扩展名区分出服务器版（后台）和静态版（公开站） |
| 锁要真的锁住 | 好文共享的密码在服务端检查，内容只在受保护的路径下存在 |
| 公开仓库什么都不藏 | 密钥、好文内容都不进 `duole-ai-blog`；日志里也不出现 |
| 核心流程是纯模块 | ai-daily 的抓取、筛选、打分、评审、翻译不读环境变量、不碰 Git，方便测试和迁移 |
| 失败要被看见 | 每个定时任务失败都发飞书告警；日报每天必有一张卡片 |
| 免费档优先 | 每个部件都选能长期免费运行的平台 |

## 2. 系统总体结构

### 2.1 逻辑结构

```mermaid
flowchart TB
    subgraph Readers[读者端：浏览器]
      PUBUI[公开博客页面]
      SHRUI[好文共享页面]
      ADMUI[后台页面]
    end

    subgraph Blog[duole-ai-blog]
      FE[前端 Next.js<br/>apps/]
      MW[密码锁中间件<br/>apps/functions/]
      BE[后端 FastAPI<br/>backend/]
      CI[部署流水线<br/>.github/workflows/deploy-static.yml]
    end

    subgraph Daily[ai-daily]
      DP[日报流程<br/>ai_daily/pipeline.py]
      SP[好文流水线<br/>ai_daily/site/]
      ST[(状态与归档<br/>state/、archive/)]
      SF[(好文文件<br/>site/share/)]
    end

    PUBUI --> FE
    SHRUI --> MW --> FE
    ADMUI --> FE --> BE
    BE --> DB[(PostgreSQL)]
    FE --> R2[(R2 图片)]
    MW --> D1[(D1 收藏)]
    DP --> ST
    DP --> SP --> SF
    SF --> CI
    BE --> CI
    CI --> FE
```

### 2.2 子系统与代码对应

| 子系统 | 主要代码 | 运行位置 |
|---|---|---|
| 公开博客（BLOG） | `apps/app/**/page.tsx`、`apps/components/blog`、`apps/lib/content.ts` | Cloudflare Pages（静态文件） |
| 后台管理（ADM） | `apps/app/admin/**/page.admin.tsx`、`apps/app/api/**/route.admin.ts`、`apps/lib/admin-api.ts` | Vercel |
| 后端 API | `backend/app/` | Render |
| 好文共享（SHR） | `apps/app/share/**/*.static.tsx`、`apps/lib/share.ts`、`apps/components/share`、`apps/functions/_middleware.ts` | Cloudflare Pages（静态文件 + Functions） |
| AI 日报（DLY） | ai-daily `ai_daily/`（除 `site/`）、`.github/workflows/daily.yml` | GitHub Actions |
| 好文流水线（PIP） | ai-daily `ai_daily/site/`、`.github/workflows/site.yml`、`share-notify.yml` | GitHub Actions |
| 部署与运维（OPS） | `.github/workflows/deploy-static.yml`、`apps/scripts/`、`scripts/export-production.ps1`、`render.yaml` | GitHub Actions、作者电脑 |

### 2.3 前端的两种构建

前端用同一套 Next.js 代码，按环境变量 `STATIC_EXPORT` 决定构建哪一种：

| | 服务器版 | 静态版 |
|---|---|---|
| 命令 | `npm run build` | `npm run build:static`（`STATIC_EXPORT=1`） |
| 部署到 | Vercel，`admin.duole.vip` | Cloudflare Pages，`duole.vip` |
| 接受的页面文件 | `*.admin.tsx`、`*.admin.ts`、`*.tsx`、`*.ts` | `*.static.tsx`、`*.static.ts`、`*.tsx`、`*.ts` |
| 包含 | 公开页面 + 后台 + 上传接口 + 缓存失效接口 | 公开页面 + 好文共享 |
| 数据来源 | 运行时请求后端，缓存 60 秒 | 构建时请求后端一次，写成 HTML |
| `/api/v1` | 转发到后端（同域，cookie 属于本站） | 不存在 |
| 搜索引擎 | `robots.txt` 禁止一切抓取 | 允许搜索引擎，禁止 AI 训练爬虫 |

这样做的好处：后台代码根本不会出现在公开站里；好文共享根本不会出现在没有密码锁的 Vercel 版里（FR-SHR-01）。

## 3. 部署结构

### 3.1 部署图

```mermaid
flowchart LR
    U[读者浏览器]
    subgraph CF[Cloudflare]
      DNS[DNS<br/>duole.vip]
      PAGES[Pages 项目 duole-ai-blog<br/>静态文件 + Functions]
      R2[(R2 bucket duole-media<br/>img.duole.vip)]
      R2S[(R2 bucket duole-share-images<br/>私有，经 Functions 读取)]
      D1[(D1 duole-share)]
      WAF[WAF 限速规则]
    end
    subgraph VC[Vercel]
      ADMIN[Next.js 服务器版<br/>admin.duole.vip]
    end
    subgraph RD[Render]
      API[FastAPI<br/>duole-ai-blog-api.onrender.com]
    end
    subgraph NE[Neon]
      PG[(PostgreSQL<br/>新加坡)]
    end
    subgraph GH[GitHub]
      BLOGREPO[duole-ai-blog 公开仓库<br/>Actions: deploy-static]
      DAILYREPO[ai-daily 私有仓库<br/>Actions: daily / site / share-notify]
    end
    FS[飞书群]
    LLM[大模型服务]
    SRC[外部信息源]

    U --> DNS --> WAF --> PAGES
    U -->|图片| R2
    U -->|后台| ADMIN --> API --> PG
    ADMIN -->|预签名上传| R2
    PAGES --> D1
    BLOGREPO -->|wrangler 上传| PAGES
    BLOGREPO -->|构建时读内容| API
    BLOGREPO -->|构建时读收藏| D1
    DAILYREPO -->|repository_dispatch| BLOGREPO
    BLOGREPO -->|只读 token 拉好文| DAILYREPO
    DAILYREPO --> SRC
    DAILYREPO --> LLM
    DAILYREPO --> FS
    BLOGREPO -->|失败告警| FS
```

### 3.2 域名

| 域名 | 指向 | 代理 | 用途 |
|---|---|---|---|
| `duole.vip` | Cloudflare Pages | 由 Pages 管理 | 公开博客、好文共享 |
| `www.duole.vip` | 301 跳转到 `duole.vip` | 开（橙色云朵） | 兼容带 www 的访问 |
| `img.duole.vip` | R2 bucket | 由 R2 管理 | 图片 |
| `admin.duole.vip` | Vercel | 关（仅 DNS） | 后台 |
| `duole-ai-blog-api.onrender.com` | Render | — | 后端，只给后台和构建用 |

域名在腾讯云注册，DNS 托管在 Cloudflare，不做 ICP 备案（CON-04）。具体配置见 11 部署手册。

### 3.3 平台选型

| 部件 | 平台 | 选择理由 | 免费档的限制 |
|---|---|---|---|
| 公开站 | Cloudflare Pages | 能绑自己的域名，国内比 `vercel.app` 可用；Functions 能做服务端密码锁 | 单次部署 2 万个文件；Functions 每天 10 万次 |
| 后台 | Vercel Hobby | Next.js 原生支持，推送即部署 | 个人非商业用途；`vercel.app` 在大陆被封，所以绑了自己的子域名 |
| 后端 | Render Free | 支持 Python，`render.yaml` 描述服务 | 闲置 15 分钟休眠，唤醒约 1 分钟；本地磁盘不持久 |
| 数据库 | Neon Free | 托管 PostgreSQL，支持分支 | 存储和计算有额度 |
| 图片 | Cloudflare R2 | S3 兼容，无出口流量费，和公开站同在 Cloudflare | 10GB 存储 |
| 收藏 | Cloudflare D1 | Pages Functions 直接绑定；写入后立即一致（KV 最长约 1 分钟） | 免费额度对单人足够 |
| 定时任务与 CI | GitHub Actions | 不需要常开机器；两个仓库都在 GitHub | 私有仓库每月 2000 分钟 |
| 消息推送 | 飞书群自定义机器人 | 接入简单，手机阅读方便 | 卡片按钮只能跳转，没有回调 |
| 大模型 | DeepSeek（OpenAI 兼容接口） | 便宜；接口通用，可换服务商 | 按用量付费 |

为什么不选：

- **不用 Render 的免费数据库**：30 天后到期。
- **不用 Pages 自带的 Git 集成构建**：构建要唤醒 Render、拉私有仓库，在 Actions 里做最简单，且 Pages 构建有 20 分钟上限。
- **不用 Cloudflare Access 做好文的锁**：它的登录页不是作者要的"密码 + 版权提示"。
- **不用前端密码框**：锁不住静态文件。

## 4. 技术选型

| 层 | 技术 | 版本 / 说明 |
|---|---|---|
| 前端框架 | Next.js（App Router） | 16 |
| UI | React、TypeScript、Tailwind CSS、Radix UI | React 19、Tailwind 4；组件写法参照 shadcn |
| Markdown | react-markdown、remark-gfm、rehype-highlight、rehype-slug、rehype-raw + rehype-sanitize | 作者文章放行白名单 HTML；好文不启用 rehype-raw |
| 好文密码锁 | Cloudflare Pages Functions（TypeScript） | Web Crypto 做 HMAC 和常数时间比较 |
| 后端框架 | FastAPI | Python 3.12 |
| ORM 与数据库 | SQLAlchemy 2.0（异步）、asyncpg、PostgreSQL | 启动时 `create_all` + 增量迁移 |
| 认证 | python-jose（JWT，HS256）、passlib（pbkdf2_sha256） | token 放在 HttpOnly cookie |
| 缓存（可选） | Redis | 不配置时跳过，直接查数据库 |
| 图片上传 | AWS S3 兼容签名（R2） | 预签名 PUT |
| 内容流水线 | Python 3.12、httpx、feedparser、trafilatura、PyYAML、openai SDK | 配置用 TOML |
| 测试 | pytest | 后端、ai-daily；外部依赖用假实现 |
| 部署工具 | GitHub Actions、wrangler | Node 24 |

## 5. 关键数据流

### 5.1 作者发布文章到公开站

```mermaid
sequenceDiagram
    participant A as 作者浏览器
    participant V as 后台（Vercel）
    participant B as 后端（Render）
    participant DB as PostgreSQL
    participant GH as GitHub Actions
    participant P as Cloudflare Pages

    A->>V: POST /api/v1/articles（带 cookie）
    V->>B: 转发
    B->>DB: 写入文章和标签
    B-->>V: 成功
    V-->>A: 成功
    A->>V: POST /api/revalidate
    V-->>A: 后台缓存失效
    Note over GH: 手动 Run workflow，或每天 03:23
    GH->>B: 唤醒（最多等 3 分钟）
    GH->>B: 读取全部公开内容
    GH->>GH: next build（静态）
    GH->>P: wrangler pages deploy
    P-->>A: 新文章上线
```

### 5.2 访客阅读

访客的请求只到 Cloudflare：页面、搜索索引都是静态文件，图片来自 `img.duole.vip`。不访问 Vercel、Render、Neon（NFR-PERF-01）。

### 5.3 作者登录后台

```mermaid
sequenceDiagram
    participant A as 作者浏览器
    participant V as 后台（Vercel）
    participant B as 后端
    participant DB as PostgreSQL
    A->>V: POST /api/v1/auth/login（邮箱、密码）
    V->>B: 转发
    B->>DB: 查作者、校验密码哈希
    B-->>V: Set-Cookie access_token（HttpOnly，7 天）
    V-->>A: cookie 属于 admin.duole.vip
    A->>V: 后续请求自动带 cookie
```

浏览器只和 `admin.duole.vip` 通信，`/api/v1/*` 由 Next.js 转发到后端，所以 cookie 是第一方的，不需要跨域（NFR-SEC-03）。

### 5.4 上传图片

```mermaid
sequenceDiagram
    participant A as 作者浏览器
    participant V as 后台 /api/uploads
    participant R as R2
    A->>V: 文件类型、大小、用途
    V->>V: 校验作者身份、类型、大小（≤ 5MB）
    V-->>A: 预签名 PUT 地址（5 分钟有效）+ 公开地址
    A->>R: PUT 图片
    R-->>A: 成功
    A->>A: 把 https://img.duole.vip/... 插入正文
```

R2 的密钥只在 Vercel 服务端，浏览器拿到的只是一次性的地址（FR-ADM-09、NFR-SEC-07）。

### 5.5 日报和好文批次

```mermaid
sequenceDiagram
    participant D as daily（08:17）
    participant S as site（09:17）
    participant SRC as 信息源
    participant L as 大模型
    participant F as 飞书
    participant R as ai-daily 仓库
    participant B as duole-ai-blog deploy-static

    D->>SRC: 抓取
    D->>L: 打分、摘要
    D->>F: 日报卡片
    D->>R: 提交归档、状态、候选池
    S->>R: 读状态：满 3 天？
    alt 满 3 天
      S->>SRC: 抓全文
      S->>L: 评审、翻译、打标签
      S->>R: 提交 site/share/ 和状态
      S->>B: repository_dispatch share-updated
      S->>F: 批次卡片
      B->>R: 只读 token 拉 site/share/
      B->>B: 构建并部署
    else 不足 3 天
      S->>S: 直接退出
    end
```

两个工作流共用 `concurrency` 分组 `ai-daily`，不会同时写 `state/`。

### 5.6 访问好文共享

```mermaid
sequenceDiagram
    participant U as 浏览器
    participant M as 中间件
    participant P as 静态文件
    U->>M: GET /share/3fa9c0e1d2/
    M->>M: 规范化路径，检查 share_session cookie
    alt cookie 有效
      M->>P: 放行
      P-->>U: 页面（no-store、noindex）
    else 未登录且要的是页面
      M-->>U: 302 /share-login/?next=...
    else 未登录且是数据请求
      M-->>U: 401
    end
```

## 6. 安全设计

### 6.1 威胁与对策

| 威胁 | 对策 | 需求 |
|---|---|---|
| 密钥泄露到公开仓库或日志 | 密钥只放在 GitHub Secrets、Vercel/Render/Cloudflare 环境变量和本地不进 git 的文件；文档只写名字 | NFR-SEC-01 |
| 伪造后台身份 | JWT 用至少 32 位的私有密钥签名，已知的示例密钥被拒绝；写接口统一依赖"当前作者"检查 | NFR-SEC-02、NFR-SEC-04 |
| 窃取后台 cookie | HttpOnly、生产环境 Secure、SameSite=Lax；同域转发，不开放跨域 | NFR-SEC-03 |
| 绕过好文密码锁 | 中间件放在根目录，对每个请求先反复解码 ASCII 转义、统一斜杠、处理 `.` 和 `..`、转小写，再判断是否属于 `/share`；没配置密码时一律锁住 | NFR-SEC-05 |
| 伪造好文 cookie | `<过期时间>.<签名>`，签名 = HMAC-SHA256（密钥 = cookie 密钥 + 对应的密码）；作者 cookie 带 `owner.` 前缀，签名用作者密码，读者改不成作者 | NFR-SEC-05 |
| 暴力猜好文密码 | WAF 按 IP 限速；只有原样路径 `/share/__login` 能登录，编码写法不能绕过限速；密码至少 12 位随机 | NFR-SEC-06 |
| 暴力猜后台密码 | **目前没有限速**，靠作者密码强度 | NFR-SEC-10（未实现） |
| 滥用上传 | 预签名地址 5 分钟有效，类型和大小签进地址；R2 的 CORS 只允许后台域名和本地 | NFR-SEC-07 |
| 跨站脚本 | Markdown 渲染做清洗：作者文章只放行 `font`、`span style=color`、`u`、`mark`、`sup`、`sub`；好文完全不渲染原样 HTML | NFR-SEC-08 |
| token 被滥用 | 每个 token 只给最小权限 | NFR-SEC-09 |
| 好文内容公开 | 见 6.2 | NFR-PRV-01 |

### 6.2 好文内容的防泄露

好文全文只存在两个地方：私有的 ai-daily 仓库，和 Cloudflare Pages 上受保护的 `/share/`。

| 可能的泄露途径 | 对策 |
|---|---|
| duole-ai-blog 仓库 | `apps/content/share/` 写进 `.gitignore`，只在构建时临时复制 |
| 公开的 Actions 日志 | 只打印文件个数；URL 用规范化 URL 的 SHA-1 前 10 位，路由列表里看不出内容；不上传构建产物 |
| Vercel 版 | 好文页面文件用 `.static.tsx` 扩展名，服务器版不认，`/share/` 是 404 |
| 全站搜索 | 全站 `search-index.json` 不含好文；好文有自己的索引，放在 `/share/` 下受锁保护 |
| 搜索引擎和缓存 | 中间件加 `Cache-Control: private, no-store` 和 `X-Robots-Tag: noindex`；页面加 noindex meta；`robots.txt` 禁止 `/share/` |

### 6.3 权限模型

| 操作 | 访客 | 好文读者 | 作者 |
|---|---|---|---|
| 读公开内容 | ✓ | ✓ | ✓ |
| 读好文 | — | ✓ | ✓ |
| 看收藏标记 | — | ✓ | ✓ |
| 改收藏 | — | — | ✓（作者密码登录） |
| 后台读写 | — | — | ✓（后台登录） |

好文共享的身份（共享密码 / 作者密码）和后台的身份（邮箱 + 密码）是两套，互不相通。

## 7. 非功能设计

| 方面 | 设计 | 需求 |
|---|---|---|
| 性能 | 公开站全部静态文件，经 Cloudflare 边缘节点分发；带哈希的 `/_next/static/*` 不经过 Functions | NFR-PERF-01 |
| 可用性 | 公开站不依赖后端；部署失败保留上一版本；Pages 可回滚 | NFR-AVL-01、02 |
| 容错 | 信息源、全文、翻译都按单项失败处理；Redis 不可用时回退数据库 | NFR-AVL-04 |
| 后端休眠 | 服务器版公开页数据缓存 60 秒，休眠时显示上一次的内容；静态构建前先唤醒 | NFR-PERF-02 |
| 容量 | 好文站上只留 6 个月；每篇约 2 个文件 | NFR-CAP-01 |
| 成本 | 全部免费档；翻译预算在程序里按月计数 | NFR-CST-01、02 |
| 可观测性 | 三个定时工作流和部署工作流都在失败时发飞书红卡 | NFR-OBS-01 |
| 可移植性 | 数据一键导出，能在任何 PostgreSQL 还原 | NFR-PRT-01 |

## 8. 已知不足与演进方向

| 不足 | 方向 |
|---|---|
| 后端路由函数里写了较多业务逻辑 | 内容变多后抽出 service / repository 层 |
| 后台登录没有限速 | 加登录失败计数或接入 WAF 规则 |
| 前端没有自动化测试 | 先给 `lib/` 里的纯函数（Markdown 处理、好文解析、搜索）补单元测试 |
| 后台在大陆可能打不开 | 预案：后台也做成静态页放到 Cloudflare，接口经 `api.duole.vip` 代理到 Render |
| 搜索是子串匹配 | 内容多了以后考虑全文检索 |
| 公开站内容更新要等重新部署 | 现在靠每天 03:23 自动部署或手动触发；可以在后台发布后自动触发部署 |

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版，取代 `docs/ARCHITECTURE.md` |
| 1.1 | 2026-12-29 | 部署图加私有 bucket `duole-share-images` |
