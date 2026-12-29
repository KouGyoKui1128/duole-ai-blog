# 05 接口设计说明书

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-05 |
| 版本 | 1.2 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/05-interface-design.md](../en/05-interface-design.md) |

> 本文按现状整理，取代原来的 `docs/API.md`。后端接口的权威定义是运行时自动生成的 OpenAPI（`/docs`、`/redoc`，导出文件 `backend/openapi.json`），本文和它不一致时以代码为准。

## 1. 接口一览

```mermaid
flowchart LR
    ADMUI[后台页面] -->|IF-01 REST| API[后端 API]
    BUILD[静态构建] -->|IF-01 REST| API
    ADMUI -->|IF-02 上传签名| UP["/api/uploads"]
    ADMUI -->|IF-03 缓存失效| RV["/api/revalidate"]
    UP -->|IF-04 预签名 PUT| R2[(R2)]
    SHRUI[好文页面] -->|IF-05 登录与收藏| MW[密码锁中间件]
    MW --> D1[(D1)]
    BUILD -->|IF-06 Cloudflare API| D1
    AID[ai-daily] -->|IF-07 好文文件| BUILD
    AID -->|IF-08 repository_dispatch| CI[deploy-static]
    AID -->|IF-09 飞书 Webhook| FS[飞书]
    CI -->|IF-09| FS
    AID -->|IF-10 大模型| LLM[大模型服务]
    AID -->|IF-11 信息源| SRC[外部信息源]
```

| 编号 | 接口 | 提供方 | 调用方 |
|---|---|---|---|
| IF-01 | 后端 REST API | 后端（Render） | 后台页面、静态构建 |
| IF-02 | 图片上传签名 `/api/uploads` | 后台（Vercel） | 后台页面 |
| IF-03 | 缓存失效 `/api/revalidate` | 后台（Vercel） | 后台页面 |
| IF-04 | R2 预签名上传 | Cloudflare R2 | 浏览器 |
| IF-05 | 好文登录与收藏 | Pages Functions 中间件 | 好文页面 |
| IF-06 | D1 查询 | Cloudflare API | 部署工作流 |
| IF-07 | 好文文件 | ai-daily 仓库 | 静态构建 |
| IF-08 | 部署通知 | GitHub API | ai-daily |
| IF-09 | 飞书机器人 | 飞书 | ai-daily、部署工作流 |
| IF-10 | 大模型 | 大模型服务商 | ai-daily |
| IF-11 | 信息源 | 各网站 | ai-daily |

## 2. IF-01 后端 REST API

### 2.1 通用约定

| 项目 | 约定 |
|---|---|
| 地址 | 生产：`https://duole-ai-blog-api.onrender.com`；后台里通过同域的 `/api/v1/*` 转发 |
| 前缀 | `/api/v1`（健康检查除外） |
| 格式 | JSON，UTF-8 |
| 认证 | cookie `access_token`（JWT，HS256），由登录接口设置；写接口和 `/admin` 读接口要求作者身份 |
| 分页 | `page` 从 1 开始，`page_size` 1–50 |

**成功响应**

```json
{ "code": 200, "message": "success", "data": {} }
```

**分页数据**（位于 `data` 里）

```json
{ "items": [], "page": 1, "page_size": 10, "total": 0, "total_pages": 0 }
```

**错误响应**（FastAPI 默认格式）

```json
{ "detail": "这个 slug 已被占用，请换一个" }
```

| HTTP 状态 | 含义 |
|---|---|
| 400 | 请求不合理（如当前密码错误、新密码太短） |
| 401 | 没登录或 token 无效 |
| 403 | 不是作者 |
| 404 | 管理接口里找不到要改的记录 |
| 409 | slug 重复 |
| 422 | 字段校验失败（slug 格式、日期格式、语言和合集不一致、合集不存在） |

注意：公开的"按 slug 读取"接口（文章、项目、合集详情）和简历接口找不到内容时，HTTP 状态仍是 200，响应体是 `{"code": 404, "message": "not found", "data": null}`。前端按 `data` 是否为空判断。

### 2.2 健康检查

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 返回 `{"data": {"status": "healthy"}}`，部署后检查和构建前唤醒用 |

### 2.3 认证

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/auth/login` | 公开 | 请求 `{email, password}`；成功时设置 cookie（HttpOnly、SameSite=Lax、生产环境 Secure、默认 7 天），返回 `{id, username, email, role}`；失败 401 |
| POST | `/auth/logout` | 公开 | 删除 cookie |
| GET | `/auth/me` | 作者 | 当前用户；后台和 Next.js 服务端用它判断是否登录 |
| POST | `/auth/change-password` | 作者 | 请求 `{current_password, new_password}`；当前密码错误或新密码少于 8 个字符返回 400 |

### 2.4 文章

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/articles?page&page_size&tag&language` | 公开 | 已发布文章，按发布日期从新到旧；`language` 默认 `zh`，一次一种语言；`tag` 是标签 slug |
| GET | `/articles/admin?page&page_size` | 作者 | 全部文章，含草稿和两种语言 |
| GET | `/articles/admin/{id}` | 作者 | 单篇，含草稿 |
| GET | `/articles/{slug}` | 公开 | 单篇已发布文章，另带 `series`：`{title, slug, position, total, previous, next}`，只按已发布文章计数；不在合集里为 `null` |
| GET | `/articles/{slug}/related?limit=2` | 公开 | 同语言、有共同标签的已发布文章，共同标签多的在前 |
| POST | `/articles` | 作者 | 新建 |
| PUT | `/articles/{id}` | 作者 | 修改 |
| POST | `/articles/{id}/publish` | 作者 | 请求 `{"is_public": true / false}`，发布或改回草稿 |
| DELETE | `/articles/{id}` | 作者 | 删除，同时删除标签关联 |

**请求体（新建、修改）**

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| title | string | 是 | |
| slug | string | 否 | 先去首尾空格；非空时必须匹配 `^[a-z0-9]+(?:-[a-z0-9]+)*$`。新建时留空生成 `post-YYYYMMDD-xxxx`（UTC 日期 + 4 位十六进制），修改时留空保留原值 |
| summary | string | 是 | |
| content | string | 是 | Markdown |
| published_at | string | 否 | `YYYY-MM-DD`；留空时在发布那天填上 |
| read_time | int | 是 | 分钟 |
| tag_slugs | string[] | 否 | 标签 slug 列表 |
| is_public | bool | 否 | 新建时不传即为草稿 |
| language | `zh` / `en` | 否 | 新建时不传为 `zh`，修改时不传保持不变 |
| series_id | int / null | 否 | 修改时不传保持原合集，传 `null` 移出合集；语言必须和合集一致 |
| series_order | int ≥ 1 | 否 | 留空排到合集最后 |

**文章对象**：`{id, title, slug, summary, content, published_at, read_time, is_public, language, series_id, series_order, created_by, updated_by, tags: [{name, slug, color}]}`

### 2.5 合集

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/series?language` | 公开 | 至少有一篇已发布文章的合集，按 `sort` 从小到大；不传 `language` 返回全部 |
| GET | `/series/{slug}` | 公开 | 合集信息和 `articles`（已发布，按 `series_order`）；没有已发布文章时 `data` 为 `null` |
| GET | `/series/admin` | 作者 | 全部合集，`article_count` 含草稿 |
| POST | `/series` | 作者 | 请求 `{title, slug, summary, language, sort}` |
| PUT | `/series/{id}` | 作者 | 合集里还有其他语言的文章时不能改语言（422） |
| DELETE | `/series/{id}` | 作者 | 不删文章，只把它们移出合集 |

### 2.6 项目

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/projects?page&page_size` | 公开 | 已发布项目，按 id 倒序 |
| GET | `/projects/admin?page&page_size` | 作者 | 全部项目 |
| GET | `/projects/{slug}` | 公开 | 单个项目 |
| POST | `/projects` | 作者 | 新建；slug 重复返回 409 |
| PUT | `/projects/{id}` | 作者 | 修改 |
| POST | `/projects/{id}/publish` | 作者 | `{"is_public": bool}` |
| DELETE | `/projects/{id}` | 作者 | 删除 |

请求体：`{title, slug, summary, description, tech_stack: string[], repo_url, demo_url?, cover_url?, is_public?}`

### 2.7 标签

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/tags` | 公开 | 全部标签 |
| POST | `/tags` | 作者 | `{name, slug, color}`，各 1–100 / 1–100 / 1–50 个字符 |
| PUT | `/tags/{id}` | 作者 | 修改 |
| DELETE | `/tags/{id}` | 作者 | 同时删除文章关联 |

### 2.8 搜索

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/search?q&scope&page&page_size` | 公开 | `scope` 为 `all`、`articles`、`projects`；对标题、摘要、正文（项目还有技术栈）做不区分大小写的子串匹配；`q` 为空返回空结果 |

返回 `{query, scope, articles, projects, items, page, page_size, total, total_pages}`。文章结果中英文都有，每条带 `language`。`scope=all` 时两类各按同一页参数查询，`items` 是两类当前页的合并。

公开站不调用这个接口，而是在浏览器里搜索构建时生成的 `/search-index.json`（见 07）。

### 2.9 简历

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| GET | `/resume` | 公开 | 简历 |
| PUT | `/resume` | 作者 | `{name, title, bio, email, github, website, skills, experience, education}`，后三项是数组，结构见 04 §2.2 |

### 2.10 缓存

配置了 Redis 时，公开的文章列表、项目列表和搜索结果缓存 300 秒，缓存键以 `duole:v1:` 开头。作者的任何写操作都会删除相关的缓存键。没有配置 Redis 时这一层跳过。

## 3. IF-02 图片上传签名

| 项目 | 内容 |
|---|---|
| 地址 | `POST https://admin.duole.vip/api/uploads`（只在服务器版里存在） |
| 权限 | 作者（检查后台 cookie） |
| 请求 | `{"folder": "articles" 或 "projects", "contentType": "image/jpeg" 等, "size": 字节数}` |
| 限制 | 只接受 JPG、PNG、WebP、GIF；不超过 5 MB |
| 成功 | `{"uploadUrl": "...", "headers": {"Content-Type": "...", "Cache-Control": "..."}, "url": "https://img.duole.vip/<folder>/<uuid>.<ext>"}` |
| 失败 | 401 请先登录；400 路径 / 类型 / 大小不对；500 没有配置 R2 |

文件名是随机 UUID，一个地址只对应一个文件，所以缓存头是 `public, max-age=31536000, immutable`。

## 4. IF-03 缓存失效

| 项目 | 内容 |
|---|---|
| 地址 | `POST https://admin.duole.vip/api/revalidate` |
| 权限 | 作者 |
| 作用 | `revalidatePath("/", "layout")`，后台站点的公开页面缓存立即失效 |
| 调用时机 | 后台每次保存、发布、删除之后自动调用；失败不影响保存 |

静态站不受这个接口影响，要重新部署才更新。

## 5. IF-04 R2 预签名上传

浏览器用 IF-02 返回的 `uploadUrl` 和 `headers` 直接 `PUT` 文件：

- 签名方式：AWS Signature V4（S3 兼容），签在查询参数里，5 分钟有效
- 签进签名的请求头：`Content-Type`、`Cache-Control`、`Content-Length`。浏览器发的大小或类型和申请时不同，R2 会拒绝
- R2 的 CORS：只允许 `https://admin.duole.vip` 和 `http://localhost:3000` 使用 PUT
- 上传成功后，读者通过 `https://img.duole.vip/<key>` 读取

## 6. IF-05 好文登录与收藏

全部由 `apps/functions/_middleware.ts` 处理，路径都在 `/share/` 下。

| 方法 | 路径 | 权限 | 请求 | 响应 |
|---|---|---|---|---|
| POST | `/share/__login` | 公开（受 WAF 限速） | `{"password": "...", "role"?: "owner"}`，不超过 2 KB | 204 + Set-Cookie；401 密码错误；405 不是 POST；413 太大；503 没配置密码 |
| GET | `/share/__favorites` | 已登录 | — | `{"canEdit": bool, "canUnlock": bool, "ids": [...], "removed": [...]}`。`ids` 是收藏，最近的在前；`removed` 是作者删除的好文 |
| PUT | `/share/__favorites/<id>` | 作者身份 | — | 204；重复收藏不报错 |
| DELETE | `/share/__favorites/<id>` | 作者身份 | — | 204 |
| PUT | `/share/__removed/<id>` | 作者身份 | — | 204，从站上删除这篇好文；重复删除不报错 |
| GET、HEAD | `/share/img/<好文 ID>/<20 位哈希>.<扩展名>` | 已登录 | — | 好文图片的副本，扩展名限 webp、png、jpg、gif、avif；404 没有这张图；503 没绑定 R2 |
| POST | `/share/__owner-exit` | 作者身份 | — | 204，换成读者 cookie；读者调用返回 403 |

- `role: "owner"` 时只接受作者密码，用来在读者身份下解锁收藏。
- 收藏和删除接口：没登录 401，读者改收藏或删除 403，没绑定 D1 返回 503。
- 图片的类型由扩展名决定，带 `X-Content-Type-Options: nosniff` 和 `Cache-Control: private, max-age=31536000, immutable`：文件名是内容哈希，不会变，只有读者自己的浏览器缓存。
- 没有恢复接口，恢复在 D1 控制台做（12 §3.4）。
- 只有原样路径 `/share/__login` 能登录，编码或大小写变体会被当作普通请求锁住（配合 WAF 限速）。

**cookie `share_session`**

| 项目 | 读者 | 作者 |
|---|---|---|
| 值 | `<过期时间戳>.<签名>` | `owner.<过期时间戳>.<签名>` |
| 签名 | HMAC-SHA256，key = `SHARE_COOKIE_SECRET` + `SHARE_PASSWORD` | key = `SHARE_COOKIE_SECRET` + `SHARE_OWNER_PASSWORD` |
| Max-Age | 30 天 | 7 天 |
| 属性 | `HttpOnly; Secure; SameSite=Lax; Path=/share` | 同左 |

**受保护内容的响应**

| 情况 | 响应 |
|---|---|
| cookie 有效 | 放行，加 `Cache-Control: private, no-store` 和 `X-Robots-Tag: noindex` |
| 未登录，浏览器要页面（GET/HEAD、Accept 含 text/html、不带 RSC 头） | 302 到 `/share-login/?next=<规范化路径>` |
| 未登录，其他请求 | 401，正文"需要密码" |

## 7. IF-06 Cloudflare API（读取收藏和删除记录）

部署工作流里的 `apps/scripts/fetch-share-favorites.mjs`：

| 项目 | 内容 |
|---|---|
| 调用 | Cloudflare D1 的查询 API，数据库 ID 来自 `SHARE_FAVORITES_DB_ID` |
| 凭据 | `CLOUDFLARE_API_TOKEN`（需要 Account → D1 → Read）、`CLOUDFLARE_ACCOUNT_ID` |
| 输出 | `apps/content/share-favorites.json`、`apps/content/share-removed.json`（都不进 git） |
| 失败 | 配置了却读不到时退出码非 0，部署停止（FR-OPS-04） |

## 8. IF-07 好文文件（两个仓库之间）

| 项目 | 约定 |
|---|---|
| 位置 | ai-daily 仓库 `site/share/YYYY/MM/<id>.md` 和 `<id>.en.md` |
| 传递 | 部署时用只读 token `SHARE_CONTENT_TOKEN` 稀疏检出 `site/share/`，复制到 `apps/content/share/`，不提交、不打印内容 |
| 格式 | YAML 头部信息 + Markdown 正文，字段见 04 §4.5；完整定义以 `docs/design/share.md` §6 为准 |
| 文件名 | 只认十六进制 ID 的 `.md`，其他文件忽略 |
| 校验 | 两边各自校验：ai-daily 的 `site/writer.py` 写文件前按博客规则检查；博客的 `lib/share.ts` 读取时检查，不合格就让构建失败，错误信息只写文件路径 |
| 正文约定 | `kind: abstract` 正文是摘要；X 的 thread 用单独一行 `---` 分隔帖子，中英两个文件帖子数一致；`translation_failed: true` 时忽略中文正文 |
| 改格式 | 两边同步改，并更新两边共用的示例文件（CON-06） |

## 9. IF-08 部署通知

| 项目 | 内容 |
|---|---|
| 请求 | `POST https://api.github.com/repos/KouGyoKui1128/duole-ai-blog/dispatches` |
| 请求体 | `{"event_type": "share-updated", "client_payload": {}}` |
| 凭据 | `BLOG_DISPATCH_TOKEN`：fine-grained token，只对 duole-ai-blog 有 Contents: Read and write |
| 成功 | HTTP 204 |
| 发出方 | ai-daily 的 `site` 工作流（每批之后）、`share-notify` 工作流（作者手改 `site/share/` 推送后） |
| 接收方 | duole-ai-blog 的 `deploy-static`（`repository_dispatch: types: [share-updated]`） |

## 10. IF-09 飞书机器人

| 项目 | 内容 |
|---|---|
| 地址 | `FEISHU_WEBHOOK_URL`（群自定义机器人） |
| 签名 | `timestamp` 为秒级时间戳；以 `"{timestamp}\n{secret}"` 为 HMAC-SHA256 的 key、空字符串为消息，结果 Base64 编码作为 `sign`；`timestamp` 和 `sign` 一起放进请求体 |
| 消息类型 | 交互卡片 |
| 卡片种类 | 日报、今日无高质量更新、好文已更新、本批无新好文（灰）、各类红色告警 |
| 发出方 | ai-daily 的三个工作流；duole-ai-blog 的 `deploy-static`（`.github/scripts/feishu-alert.mjs`） |

## 11. IF-10 大模型

| 项目 | 内容 |
|---|---|
| 协议 | OpenAI 兼容的 Chat Completions，用 openai Python SDK |
| 配置 | `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`；翻译可以用 `SITE_LLM_MODEL` 单独指定模型 |
| 调用方式 | 需要结构化结果时用 JSON 模式（`response_format: json_object`），温度 0；可在配置里附加服务商专用参数（如关闭 DeepSeek 的思考模式） |
| 用途 | 日报打分、中文摘要、好文评审、翻译、标题翻译 + 摘要 + 标签 |
| 超时 | 默认 90 秒；翻译每块 300 秒 |
| 失败 | 返回格式不对时重试；仍失败按各步骤的降级规则处理（见 07） |

## 12. IF-11 信息源

| 类型 | 源 | 获取方式 |
|---|---|---|
| 论文 | HF Daily Papers；arXiv cs.CL、cs.LG | JSON API；arXiv 列表页和 API |
| 官方博客 | OpenAI、Anthropic、Google DeepMind；Meta AI（已停用） | RSS 或网页解析 |
| 工程实践 | Simon Willison、LangChain Blog、Hugging Face Blog | RSS |
| 工程实践（中文） | 掘金"人工智能"分类 | 官网列表页使用的推荐接口，按最新排序翻页 |
| 行业动态（中文） | 机器之心、量子位 | 接口 / RSS；量子位往前翻 4 页，最新一条超过 36 小时视为源失败 |
| 混合 | Hacker News | Algolia HN Search API |

每个抓取器设超时、失败重试，失败时返回"源失败"结果，不抛异常。全文抓取时同一站点的请求间隔 1.5 秒。源清单以 ai-daily 的 `config/sources.toml` 为准。

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版，取代 `docs/API.md` |
| 1.1 | 2026-12-29 | IF-05 加删除接口，IF-06 多读一张表 |
| 1.2 | 2026-12-29 | IF-05 加读取好文图片 |
