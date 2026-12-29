# 10 开发与环境搭建手册

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-10 |
| 版本 | 1.2 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/10-development-guide.md](../en/10-development-guide.md) |

> 本文写给接手开发的人：怎么在自己的电脑上把系统跑起来、各配置项是什么意思、代码按什么约定写、提交前要过哪些检查。对应 GB/T 8567 的"计算机编程手册"，配置管理和质量保证的具体做法也写在这里（见 01 第 8 章）。上线部署见 [11 部署手册](11-deployment-guide.md)，日常运维见 [12 运维手册](12-operations-manual.md)。
>
> 原来的 `docs/DEVELOPMENT.md` 和根目录的 `CONFIGURATION.md` 已并入本文。

## 1. 仓库与目录

系统由两个仓库组成：

| 仓库 | 可见性 | 默认分支 | 内容 |
|---|---|---|---|
| `duole-ai-blog` | 公开 | `main` | 前端（`apps/`）、后端（`backend/`）、部署工作流、全套文档 |
| `ai-daily` | 私有 | `master` | AI 日报和好文流水线（`ai_daily/`）、配置（`config/`）、产出的好文文件（`site/share/`） |

duole-ai-blog 的主要目录：

```text
duole-ai-blog/
  apps/                    Next.js 前端：公开站、后台、好文共享
    app/                   路由。page.admin.tsx = 只在后台版，page.static.tsx = 只在静态版
    components/            界面部件。components/ui 是通用部件
    lib/                   数据读取、Markdown、搜索、R2、好文读取
    functions/_middleware.ts   好文共享的密码锁（Cloudflare Pages Functions）
    scripts/               静态构建、读收藏、图片迁移
    content/share-samples/ 好文共享的虚构示例（没有真实好文时用）
  backend/                 FastAPI 后端
    app/                   入口、配置、认证、接口、模型、迁移
    tests/                 pytest
    scripts/export_openapi.py  导出 openapi.json
  scripts/export-production.ps1   导出线上数据
  .github/workflows/deploy-static.yml   静态站部署
  .github/scripts/feishu-alert.mjs      部署失败告警
  docs/                    文档（本套在 docs/zh、docs/en）
  render.yaml              Render 服务描述
  neon.ts                  Neon 项目配置（neon CLI 读取）
  setup.ps1 / start-dev.ps1 / stop-dev.ps1   本地初始化、启动、停止
```

ai-daily 的目录见 07 §1 的模块总表。

## 2. 开发环境

| 软件 | 版本 | 用途 | 说明 |
|---|---|---|---|
| Windows + PowerShell | Windows 11，PowerShell 5.1 | 本地开发 | 脚本都是 `.ps1`。macOS / Linux 也能开发，但要自己换成对应命令 |
| Node.js | 20 以上；CI 用 24，开发机 24.18 | 前端、构建、wrangler | `setup.ps1` 要求 20+ |
| Python | 3.12 | 后端、ai-daily | Render 固定 3.12.16（`render.yaml`），ai-daily 的 Actions 用 3.12。见 §11 |
| PostgreSQL | 开发机用 18 | 本地数据库、测试库 | 测试会自动建一个 `*_test` 库 |
| PostgreSQL 客户端（`pg_dump`、`psql`） | 不低于线上库的版本 | 导出和还原 | 只有运维要用（12 §4） |
| Git | — | 版本管理 | |
| neon CLI | — | 拉取线上库的连接字符串 | 根目录 `package.json` 里的 `@neon/*` 是它的配置依赖 |
| uv | — | ai-daily 的虚拟环境 | 没有 3.12 时会自动下载 |
| wrangler | `apps` 的开发依赖（4.x） | 本地运行静态版和密码锁，部署 Pages | 用 `npx wrangler`，不用全局安装 |

## 3. 第一次搭建

### 3.1 初始化

在仓库根目录运行：

```powershell
.\setup.ps1
```

它做四件事：检查 Node 和 npm；在 `apps/` 里 `npm install`；在 `backend/.venv` 建虚拟环境并安装 `requirements.txt`；把三个 `.env.example` 复制成 `.env`（已有的不覆盖）。

`setup.ps1` 不装测试依赖。要跑后端测试，再运行一次：

```powershell
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
```

### 3.2 准备本地数据库

1. 在本地 PostgreSQL 里建一个空库，例如 `duole_blog`。
2. 在 `backend/.env` 里填好 `DATABASE_URL`、`SECRET_KEY`、`AUTHOR_EMAIL`、`AUTHOR_PASSWORD`（§4.1）。本地开发保留模板里的 `COOKIE_SECURE=false` 和 `SEED_DEMO_DATA=true`。
3. 第一次启动后端时会自动建表、创建作者账号、写入演示内容。

**不要把本地的 `DATABASE_URL` 指向线上库。** 本地的 `SEED_DEMO_DATA=true` 会把演示文章写进线上库，作者账号也会用本地的密码创建，之后 Render 上的 `AUTHOR_PASSWORD` 不再生效。要用线上数据调试时，先用 neon CLI 建一个分支（`neon checkout dev --create`），新分支 7 天后自动过期（`neon.ts`）。

### 3.3 图片上传（可选）

后台上传图片要用 Cloudflare R2。不测上传可以跳过。要测时，把 `R2_*` 五个变量写进 `apps/.env.local`（不进 git，§4.2），R2 的 CORS 已允许 `http://localhost:3000`（11 §9）。

## 4. 配置项

配置只写在环境变量和配置文件里，不改代码（NFR-MNT-01）。仓库里只有 `.env.example` 模板；真正的 `.env`、`.env.local` 都被 `.gitignore` 排除。这里只列变量名和含义，**不写任何值**。

### 4.1 后端：`backend/.env`

模板：`backend/.env.example`。

| 变量 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `DATABASE_URL` | 是 | 无 | PostgreSQL 连接字符串。Neon 这类托管地址可以原样粘贴，后端会转成 asyncpg 格式 |
| `SECRET_KEY` | 是 | 无 | JWT 签名密钥，至少 32 个字符。缺失、太短或是示例值时后端拒绝启动（NFR-SEC-02） |
| `AUTHOR_EMAIL` | 首次启动必填 | 无 | 作者账号的邮箱 |
| `AUTHOR_PASSWORD` | 首次启动必填 | 无 | 作者账号的初始密码，至少 12 个字符 |
| `COOKIE_SECURE` | 否 | `true` | 本地 http 开发时设为 `false` |
| `SEED_DEMO_DATA` | 否 | `false` | 空库时写入演示内容，只用于本地 |
| `CORS_ORIGINS` | 否 | `localhost:3000` 两个地址 | 逗号分隔的来源列表。后台走同域转发（§4.2），线上不依赖它 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 否 | `10080` | 登录有效期（分钟），默认 7 天 |
| `BACKEND_HOST` / `BACKEND_PORT` | 否 | `127.0.0.1` / `8000` | 只有 `start-dev.ps1` 读取 |
| `REDIS_URL` | 否 | 空 | 为空时不用缓存，直接查数据库。线上没有配置 |
| `REDIS_DEFAULT_TTL` | 否 | `300` | 缓存有效期（秒） |

作者账号只在数据库里还没有作者时创建一次。之后再改 `AUTHOR_EMAIL`、`AUTHOR_PASSWORD` 不起作用，密码要在后台"修改密码"（A10）里改，重启不会重置。

测试另读一个变量 `TEST_DATABASE_URL`（§9.1）。

### 4.2 前端：`apps/.env` 和 `apps/.env.local`

模板：`apps/.env.example`。Next.js 会同时读这两个文件，`.env.local` 优先。约定是：`SERVER_API_BASE` 放 `.env`，`R2_*` 的真实值放 `.env.local`。

| 变量 | 必填 | 说明 |
|---|---|---|
| `SERVER_API_BASE` | 是 | 后端 API 地址，以 `/api/v1` 结尾。服务器渲染和 `/api/v1` 转发都用它。在 Vercel 上缺了它构建会直接失败 |
| `R2_ACCOUNT_ID` | 上传图片时 | Cloudflare 账号 ID |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | 上传图片时 | R2 API token 的两段密钥，只在服务器端使用 |
| `R2_BUCKET` | 上传图片时 | 存图片的 bucket（线上是 `duole-media`） |
| `R2_PUBLIC_BASE` | 上传图片时 | 图片的公开地址前缀（线上是 `https://img.duole.vip`） |

浏览器只访问本站的 `/api/v1`，由 `next.config.ts` 转发到 `SERVER_API_BASE`。登录 cookie 因此属于本站，不需要跨域（NFR-SEC-03）。转发规则在构建时生成，改了 `SERVER_API_BASE` 要重新构建或重新部署。

构建模式由 `STATIC_EXPORT` 决定：不设是服务器版（后台），`STATIC_EXPORT=1` 是静态版（公开站）。`npm run build:static` 会自动设置，不用手动填。

### 4.3 密码锁：Cloudflare Pages 的变量

这些变量只存在于 Cloudflare Pages 项目的设置里（线上）或本地 `wrangler pages dev` 的启动参数里（§6），不写进任何文件：

| 名称 | 类型 | 说明 |
|---|---|---|
| `SHARE_PASSWORD` | Secret | 共享密码，给读者 |
| `SHARE_OWNER_PASSWORD` | Secret | 作者密码，能收藏。不能和 `SHARE_PASSWORD` 相同 |
| `SHARE_COOKIE_SECRET` | Secret | cookie 签名密钥的一部分 |
| `SHARE_DB` | D1 绑定 | 收藏数据库 |
| `SHARE_IMAGES` | R2 绑定 | 好文图片副本的私有 bucket。没绑定时这些图片返回 503，其他功能不受影响 |

没设 `SHARE_PASSWORD` 或 `SHARE_COOKIE_SECRET` 时，`/share/` 一律锁住，登录返回 503（NFR-SEC-05）。

### 4.4 ai-daily：`.env`

模板：ai-daily 的 `.env.example`。只在本地使用；Actions 里用的是同名的仓库 Secrets（12 §5）。

| 变量 | 说明 |
|---|---|
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | 飞书群机器人的地址和签名密钥 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | OpenAI 兼容的大模型接口、日报专用的 Key、模型名 |
| `SITE_LLM_MODEL` | 可选。好文翻译单独用的模型 |
| `BLOG_DISPATCH_TOKEN` | 可选。通知博客部署用的 GitHub token |

可调参数在 `config/sources.toml`、`config/scoring.toml`、`config/site.toml`，改完提交即可。各参数的作用见 ai-daily 的 README；分数线等规则见 07 §6、§7。

### 4.5 其他

- 根目录的 `.env.example`（`FRONTEND_URL`、`BACKEND_URL`、`API_PREFIX`）是早期留下的模板，代码里没有读取，`setup.ps1` 仍会复制它。
- 根目录的 `.env.local` 由 `neon env pull` 生成，里面是线上库的连接字符串（`DATABASE_URL` 是连接池地址，`DATABASE_URL_UNPOOLED` 是直连地址），只给导出脚本用（12 §4）。

## 5. 启动与停止

### 5.1 一键启动

```powershell
.\start-dev.ps1
```

它打开两个 PowerShell 窗口，分别运行后端（`uvicorn`，读 `backend/.env` 里的 `BACKEND_HOST` / `BACKEND_PORT`）和前端（`npm run dev`）。也可以双击 `start-dev.bat`。

| 地址 | 内容 |
|---|---|
| `http://localhost:3000` | 前端（服务器版：公开页 + 后台） |
| `http://localhost:3000/admin/login` | 后台登录 |
| `http://127.0.0.1:8000/health` | 后端健康检查，返回 `healthy` |
| `http://127.0.0.1:8000/docs` | 后端 OpenAPI 文档 |

停止：

```powershell
.\stop-dev.ps1
```

注意：`stop-dev.ps1` 按命令行匹配进程，会结束这台电脑上**所有**含 `uvicorn` 或 `next dev` 的进程，包括别的项目的。

### 5.2 `.claude/launch.json` 里的启动配置

这个文件给 Claude 桌面应用的预览面板用，也可以照着它的参数手动运行。

| 名称 | 端口 | 内容 |
|---|---|---|
| `backend` | 8000 | 本地后端 |
| `frontend` | 3000 | `npm run dev` |
| `backend-8001` | 8001 | 第二个后端，给生产构建测试用 |
| `frontend-build-3001` | 3001 | `npm run start`（先 `npm run build`），连 8001 的后端 |
| `frontend-build-live-api-3002` | 3002 | `npm run start`，连线上后端（只读浏览，别在这里登录改内容） |
| `static-out-4000` | 4000 | 用 Python 的静态服务器打开 `apps/out/`，不带密码锁 |
| `static-out-with-lock-8788` | 8788 | `wrangler pages dev`，带密码锁和本地 D1（§6） |

## 6. 本地运行静态版和密码锁

静态版是公开站 `duole.vip` 的样子，好文共享只在这一版里有。

1. 构建（后端要能访问；指向线上后端也可以，构建只读数据）：

   ```powershell
   cd apps
   $env:SERVER_API_BASE = "http://127.0.0.1:8000/api/v1"
   npm run build:static
   ```

   结果在 `apps/out/`。构建先唤醒后端，最多等 3 分钟；然后用 `STATIC_EXPORT=1` 运行 `next build`。没有真实好文时（`apps/content/share/` 不存在），好文共享用 `content/share-samples/` 里的虚构示例，页面上会提示。

2. 用 wrangler 带上中间件运行（在 `apps/` 目录）：

   ```powershell
   npx wrangler pages dev out --port 8788 --d1 SHARE_DB=share-favorites-local --r2 SHARE_IMAGES=share-images-local --binding SHARE_PASSWORD=<本地测试密码> SHARE_OWNER_PASSWORD=<另一个本地测试密码> SHARE_COOKIE_SECRET=<本地随机串>
   ```

   打开 `http://127.0.0.1:8788/share/`，应跳到密码页。本地 D1 由 wrangler 存在 `apps/.wrangler/` 里，第一次收藏时自动建表。

测试密码只用本地值，不要和线上的密码相同。

## 7. ai-daily 本地开发

在 ai-daily 仓库根目录，**用自己的终端**建虚拟环境（在 Claude 桌面应用里建的环境，Python 装在应用的隔离目录，换到自己的终端会找不到）：

```bash
uv venv --python 3.12 .venv
uv pip install --python .venv -r requirements-site.txt
```

`requirements-site.txt` 包含 `requirements.txt`，另加好文批次用的 trafilatura 和 PyYAML。

常用命令（Windows 上是 `.venv/Scripts/python`，macOS / Linux 是 `.venv/bin/python`）：

| 命令 | 作用 |
|---|---|
| `python -m pytest` | 运行全部测试，提交前必须通过 |
| `python -m ai_daily run --dry-run --out out/dry-run` | 试运行日报：不推送飞书、不写 `state/`，归档和卡片 JSON 写到 `--out`。有 `.env` 时会真实调用大模型；没有时跳过打分 |
| `python -m ai_daily run --dry-run --date 2026-11-17` | 预览某一天 |
| `python -m ai_daily site --dry-run --force --pool out/dry-run/site_pool.json --out out/site` | 试出一批好文到临时目录（会真实调用大模型） |

**不加 `--dry-run` 的本地运行会真的推送到飞书群，并写入 `archive/` 和 `state/`。** 一般只在 Actions 里这样跑。

## 8. 编码约定

### 8.1 通用

- 中文是界面和文档的主语言；代码、注释、提交信息用英文。
- 密钥只从环境变量读，不写进代码、日志和文档（NFR-SEC-01）。公开仓库的 Actions 日志也是公开的，构建步骤不打印好文的标题和正文。
- 好文的全文只存在私有的 ai-daily 仓库，不进 duole-ai-blog（`apps/content/share/` 和 `share-favorites.json` 已写进 `.gitignore`）。

### 8.2 前端（`apps/`）

- TypeScript 严格类型。页面组件按路由放在 `app/` 下，通用部件放 `components/ui`。
- 后端调用集中在 `lib/` 的几个文件：公开读取 `public-api.ts` / `content.ts`，后台读写 `admin-api.ts`，服务端判断登录 `server-api.ts`，地址 `api-base.ts`。
- **文件名决定页面出现在哪一版**（`next.config.ts` 的 `pageExtensions`）：
  - `page.tsx` / `route.ts`：两版都有
  - `page.admin.tsx` / `route.admin.ts`：只在服务器版（后台）。新增后台页面必须这样命名，否则会被构建进公开站
  - `page.static.tsx` / `route.static.ts`：只在静态版（好文共享）。服务器版没有密码锁，所以绝不能出现这些路由
- 静态版里不能有需要服务器的功能：筛选、分页、搜索都在浏览器里完成。
- Markdown 渲染只放行白名单 HTML；好文不渲染任何原样 HTML（NFR-SEC-08，07 §3.3）。

### 8.3 后端（`backend/`）

- 路由函数用动宾结构命名；请求体（Pydantic payload）和响应结构分开定义。
- 写接口一律加作者依赖（NFR-SEC-04）。
- 数据库读写都用 async session。
- **改表结构**：新表由启动时的 `create_all` 自动创建；给已有的表加列，要在 `backend/app/migrations.py` 的 `COLUMN_UPGRADES` 里加一条语句。每条语句必须能在每次启动时重复执行（用 `ADD COLUMN IF NOT EXISTS`）。项目没有用 Alembic（04 §2.4）。
- 接口有变化时运行 `backend\.venv\Scripts\python.exe backend\scripts\export_openapi.py` 更新 `backend/openapi.json`，并同步 05。

### 8.4 ai-daily

- `pipeline.py` 是纯流程，不读环境变量、不碰文件和 Git（NFR-MNT-02）；读配置、写文件放在 `__main__.py` 和 `site/command.py`。
- 只有 `llm.py` 导入 openai；`feishu.py` 只用标准库，失败告警在依赖没装好时也能发。
- 新加 RSS 源：在 `config/sources.toml` 照已有的写一段（`fetcher = "rss"`），并在 `scoring.toml` 的 `[source_priority]` 给它一个优先级、在 `site.toml` 的 `[source_types]` 给它一个类型。测试会检查优先级有没有配。
- 好文文件格式改动要两个仓库一起改：格式以 `docs/design/share.md` §6 为准，两边各自校验，用同一组示例测试（NFR-MNT-05）。

## 9. 测试与检查

提交前至少运行和改动相关的那一组。各用例和测试函数的对应关系见 [08 测试用例说明书](08-test-cases.md)。

### 9.1 后端

```powershell
backend\.venv\Scripts\python.exe -m pytest -q
```

- 测试启动真实的应用，连本地 PostgreSQL。库名取 `backend/.env` 里 `DATABASE_URL` 的库名加 `_test`（例如 `duole_blog_test`），没有就自动建；也可以用 `TEST_DATABASE_URL` 直接指定。
- 库名不以 `_test` 结尾时测试拒绝运行，防止误删线上数据。**不要把 `TEST_DATABASE_URL` 指向线上库。**
- 2026-12-19：79 个全部通过。

### 9.2 部署告警脚本

```powershell
node --test .github/scripts/feishu-alert.test.mjs
```

2026-12-19：8 个全部通过。

### 9.3 前端

```powershell
cd apps
npm test
npm run lint
npm run build
```

- `npm test` 覆盖构建时的请求重试（`lib/fetch-retry.ts`，9 个测试）和密码锁后的好文图片（`lib/share-images.test.mjs`，3 个测试，直接调用中间件）。页面、组件和密码锁的其他部分还没有自动化测试（NFR-MNT-04）。
- 不要用 `next/font/google`，它会让构建依赖 Google（12 §9.4）。字体在 `app/fonts/`，由 `node scripts/update-fonts.mjs` 下载并生成代码；加字体或更新字体时改这个脚本再运行，不要手改生成的文件。
- 类型检查靠服务器版构建（`npm run build`）：静态版构建关掉了类型检查，因为它排除了后台路由，会报假错误。
- 2026-12-19 的 lint 结果：0 个错误，14 个警告（`useEffect` 依赖、`<img>` 标签等），都是旧代码里的。
- 改了公开页面或好文共享，还要按 §6 构建静态版看一遍。

### 9.4 ai-daily

```bash
.venv/Scripts/python -m pytest
```

2026-12-19：远端最新版本 292 个全部通过。

### 9.5 没有 CI 测试

两个仓库的 Actions 只做部署和定时任务，**推送时不会自动跑测试**。测试靠开发者提交前在本地运行。这是已知不足，列在 13 的遗留课题里。

## 10. 分支与提交

### 10.1 分支

| 分支 | 用途 |
|---|---|
| `main` | 线上分支。推送后 Vercel、Render 和 Cloudflare Pages 都会自动部署 |
| `feature/*`、`fix/*`、`docs/*` | 功能、修复、设计文档。做完合并回 `main`（这个仓库目前多用快进合并） |
| `vercel` + 标签 `vercel-final` | 迁到 Cloudflare 之前的纯 Vercel 版本（de2371d），留作回退参照，不再开发 |
| `static-cdn` | 静态站改造时的分支，已合并 |

**推送到 `main` 就是上线。** 推送前确认测试通过、构建通过；涉及数据库结构的改动，先导出一次线上数据（12 §4）。

ai-daily 的默认分支是 `master`，定时任务只在默认分支上运行。Actions 每天会往 `master` 提交归档和状态，本地开发前先 `git pull`。

### 10.2 提交信息

按 Conventional Commits，用英文写，说清楚改了什么：

| 前缀 | 用途 |
|---|---|
| `feat:` | 新功能 |
| `fix:` | 修复 |
| `docs:` | 文档 |
| `refactor:` | 重构 |
| `chore:` | 维护 |
| `ci:` | 工作流 |

ai-daily 里由 Actions 自动生成的提交用 `daily:`、`site:` 开头。

### 10.3 共用一个工作目录时

作者有时会在同一个文件夹里同时开几个对话或工具做不同的事。做 commit、切分支、合并、推送之前，先看一眼：

```powershell
git status -sb
git log --oneline -3
```

有不是自己的改动或分支不对时，用 `git worktree` 在另一个目录里操作，不要在共用的文件夹里切换分支。

## 11. 已知问题

| 问题 | 影响 | 处理建议 |
|---|---|---|
| 开发机的 `backend/.venv` 是 Python 3.10，线上是 3.12 | 目前代码在两个版本上都能跑，但可能写出只在一边能用的代码 | 下次重建虚拟环境时用 3.12 |
| `start-dev.ps1` 拼后端命令时，`$env:PYTHONPATH` 在双引号里被提前展开，新窗口里那一句会报错 | 只多一行报错；后端在 `backend/` 目录下启动，照常运行 | 把那一句的 `$` 转义，或者删掉 |
| `setup.ps1` 不装 `requirements-dev.txt` | 第一次跑后端测试会缺 pytest | 按 §3.1 手动装 |
| 根目录 `.env.example` 的变量没有被使用 | 容易误以为要配置 | 以后删掉，同时改 `setup.ps1` |
| `.claude/launch.json` 进了公开仓库，里面有本地测试用的好文密码 | 只要和线上密码不同就没有风险 | 线上密码必须另外随机生成；更好的做法是改成从本地不进 git 的文件读取 |
| 推送时没有自动测试（§9.5） | 测试全靠自觉 | 加一个跑 pytest 和 lint 的工作流 |

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版。并入原 `docs/DEVELOPMENT.md` 和根目录 `CONFIGURATION.md` |
| 1.1 | 2026-12-28 | §9.3 加入 `npm test` 和本地字体的更新方法 |
| 1.2 | 2026-12-29 | 加 `SHARE_IMAGES` 绑定和它的测试 |
