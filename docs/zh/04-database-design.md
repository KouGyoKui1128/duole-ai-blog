# 04 数据库设计说明书

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-04 |
| 版本 | 1.2 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/04-database-design.md](../en/04-database-design.md) |

> 本文按现状整理，表结构以 `backend/app/models/article.py` 和 `backend/app/migrations.py` 为准。

## 1. 引言

### 1.1 目的

说明系统的数据存在哪里、是什么结构、有哪些约束和保留规则。包含 GB/T 8567 里"数据需求说明"的内容。

### 1.2 数据存储一览

系统有四种存储，各管一类数据（R2 有两个 bucket）：

| 存储 | 位置 | 存什么 | 谁读写 |
|---|---|---|---|
| PostgreSQL | Neon（新加坡区域） | 作者账号、文章、合集、标签、项目、简历 | 后端读写；静态构建经后端读取 |
| Cloudflare R2 | bucket `duole-media` | 图片 | 后台直传写入；读者经 `img.duole.vip` 读取 |
| Cloudflare R2 | bucket `duole-share-images`（私有） | 好文里地址会过期的图片，键为 `<好文 ID>/<内容哈希>.<扩展名>` | ai-daily 收录好文时写入；好文中间件读取 |
| Cloudflare D1 | 数据库 `duole-share` | 好文收藏 | 好文中间件读写；构建时读取 |
| Git 仓库里的文件 | ai-daily（私有） | 日报状态、候选池、批次状态、归档、好文 Markdown | ai-daily 工作流读写；博客构建时只读 `site/share/` |

另外，后端可以接一个 Redis 做缓存（`REDIS_URL`）。线上目前没有配置，缓存只是加速，不存任何必须保留的数据。

## 2. PostgreSQL

### 2.1 ER 图

```mermaid
erDiagram
    users ||--o{ articles : "created_by / updated_by"
    users ||--o{ projects : "created_by / updated_by"
    users ||--o{ resume : "created_by / updated_by"
    series |o--o{ articles : "series_id"
    articles ||--o{ article_tags : ""
    tags ||--o{ article_tags : ""

    users {
      int id PK
      varchar username UK
      varchar email UK
      varchar password_hash
      varchar role
      bool is_active
      timestamptz created_at
    }
    articles {
      int id PK
      varchar title
      varchar slug UK
      text summary
      text content
      varchar published_at
      int read_time
      bool is_public
      varchar language
      int series_id FK
      int series_order
      int created_by FK
      int updated_by FK
      timestamptz created_at
    }
    series {
      int id PK
      varchar title
      varchar slug UK
      text summary
      varchar language
      int sort
    }
    tags {
      int id PK
      varchar name UK
      varchar slug UK
      varchar color
    }
    article_tags {
      int article_id PK,FK
      int tag_id PK,FK
    }
    projects {
      int id PK
      varchar title
      varchar slug UK
      text summary
      text description
      text tech_stack
      varchar repo_url
      varchar demo_url
      varchar cover_url
      bool is_public
      int created_by FK
      int updated_by FK
    }
    resume {
      int id PK
      varchar name
      varchar title
      text bio
      varchar email
      varchar github
      varchar website
      text skills
      text experience
      text education
      int created_by FK
      int updated_by FK
    }
```

### 2.2 表定义

**users（作者账号）**

| 列 | 类型 | 空 | 默认 | 说明 |
|---|---|---|---|---|
| id | integer | 否 | 自增 | 主键 |
| username | varchar(100) | 否 | | 唯一。创建时取邮箱 `@` 前面的部分 |
| email | varchar(255) | 否 | | 唯一。登录用 |
| password_hash | varchar(255) | 否 | | pbkdf2_sha256 哈希，不存明文 |
| role | varchar(20) | 否 | `admin` | 作者固定为 `admin`。这是早期多用户设计留下的列，现在只有一种值 |
| is_active | boolean | 否 | true | false 时不能登录 |
| created_at | timestamptz | | `now()` | |

单作者站点只有一行。后端启动时找不到 `role = 'admin'` 的用户才会按 `AUTHOR_EMAIL` 和 `AUTHOR_PASSWORD` 创建一个（FR-ADM-02）。

**articles（文章）**

| 列 | 类型 | 空 | 默认 | 说明 |
|---|---|---|---|---|
| id | integer | 否 | 自增 | 主键 |
| title | varchar(255) | 否 | | |
| slug | varchar(255) | 否 | | 唯一。格式 `^[a-z0-9]+(?:-[a-z0-9]+)*$`；留空时生成 `post-YYYYMMDD-xxxx` |
| summary | text | 否 | | 列表和卡片上的摘要 |
| content | text | 否 | | Markdown 正文，图片以 `https://img.duole.vip/...` 引用 |
| published_at | varchar(50) | 否 | `''` | 发布日期，`YYYY-MM-DD` 字符串；发布时为空就取当天 |
| read_time | integer | 否 | 0 | 阅读时长（分钟），作者填写 |
| is_public | boolean | 否 | true | false = 草稿，true = 已发布。新建时不传即为草稿（由接口决定） |
| language | varchar(2) | 否 | `zh` | `zh` 或 `en` |
| series_id | integer | 是 | | 外键 → series.id，合集删除时置空 |
| series_order | integer | 是 | | 在合集里是第几篇，从 1 开始 |
| created_by | integer | 是 | | 外键 → users.id |
| updated_by | integer | 是 | | 外键 → users.id |
| created_at | timestamptz | | `now()` | |

索引：`ix_articles_public_id (is_public, id)`、`ix_articles_created_by_id (created_by, id)`，slug 唯一索引。

**series（合集）**

| 列 | 类型 | 空 | 默认 | 说明 |
|---|---|---|---|---|
| id | integer | 否 | 自增 | 主键 |
| title | varchar(255) | 否 | | |
| slug | varchar(255) | 否 | | 唯一，规则同文章 |
| summary | text | 否 | `''` | |
| language | varchar(2) | 否 | `zh` | 合集里的文章必须是同一种语言 |
| sort | integer | 否 | 0 | 合集列表的排序，从小到大 |

**tags（标签）**

| 列 | 类型 | 空 | 说明 |
|---|---|---|---|
| id | integer | 否 | 主键 |
| name | varchar(100) | 否 | 唯一，显示名 |
| slug | varchar(100) | 否 | 唯一，URL 和筛选用 |
| color | varchar(50) | 否 | 标签颜色 |

**article_tags（文章—标签关联）**

| 列 | 类型 | 说明 |
|---|---|---|
| article_id | integer | 主键之一，外键 → articles.id |
| tag_id | integer | 主键之一，外键 → tags.id |

外键没有设级联删除。删除文章或标签时，接口先删掉对应的关联行，再删主记录。

**projects（项目）**

| 列 | 类型 | 空 | 说明 |
|---|---|---|---|
| id | integer | 否 | 主键 |
| title | varchar(255) | 否 | |
| slug | varchar(255) | 否 | 唯一 |
| summary | text | 否 | |
| description | text | 否 | 详情页正文 |
| tech_stack | text | 否 | 技术栈，以逗号连接存储；接口里是字符串数组 |
| repo_url | varchar(500) | 否 | 代码仓库地址 |
| demo_url | varchar(500) | 是 | 演示地址 |
| cover_url | varchar(500) | 是 | 封面图地址 |
| is_public | boolean | 否 | 草稿 / 已发布 |
| created_by、updated_by | integer | 是 | 外键 → users.id |

索引：`ix_projects_public_id (is_public, id)`、`ix_projects_created_by_id (created_by, id)`。

**resume（简历）**

| 列 | 类型 | 空 | 说明 |
|---|---|---|---|
| id | integer | 否 | 主键。只用第一行 |
| name、title、email、github、website | varchar(255) | 否 | |
| bio | text | 否 | 简介 |
| skills | text | 否 | JSON：`[{category, items: [string]}]` |
| experience | text | 否 | JSON：`[{company, role, period, description}]` |
| education | text | 否 | JSON：`[{school, degree, period}]` |
| created_by、updated_by | integer | 是 | 外键 → users.id |

### 2.3 业务规则

| 规则 | 在哪里保证 |
|---|---|
| 文章和项目只有草稿、已发布两种状态（CON-08） | `is_public` 布尔列 |
| slug 唯一、格式固定 | 唯一索引 + 接口校验（重复返回 409，格式不对返回 422） |
| 文章语言必须和所属合集一致 | 接口校验（422）；合集里还有其他语言的文章时不能改合集语言 |
| 一篇文章最多属于一个合集 | `articles.series_id` 单值外键 |
| 删除合集不删文章 | 外键 `ON DELETE SET NULL` |
| 公开接口只返回已发布内容 | 查询条件 `is_public = true`；合集只按已发布文章计数 |
| 已发布文章按日期从新到旧 | `ORDER BY published_at DESC, id DESC`（日期是 `YYYY-MM-DD` 字符串，字典序即时间序） |

### 2.4 建表与迁移

- 后端每次启动时运行 `Base.metadata.create_all`，只创建缺少的表。
- 给已有的表加列写在 `migrations.py` 的 `COLUMN_UPGRADES` 里，每条语句都用 `IF NOT EXISTS`，可以在每次启动时重复执行。目前有三条：`articles.language`、`articles.series_id`、`articles.series_order`。
- 同一个文件里的 `fill_blank_article_slugs` 给早期没有 slug 的文章补上 slug。
- 没有引入 Alembic 这类迁移工具。原因：表少、改动少，启动时自动执行最省事。代价是不能回退迁移，改表前要先备份（见 12 运维手册）。

### 2.5 演示数据

`SEED_DEMO_DATA=true` 且数据库为空时，启动会写入演示文章、项目和简历，只用于本地开发。线上必须是 false，线上只有作者自己录入的真实内容。

## 3. Cloudflare D1：好文的收藏和删除

数据库 `duole-share`，在 Pages 项目里绑定为 `SHARE_DB`。有两张表，中间件处理请求时用 `CREATE TABLE IF NOT EXISTS` 确保它们存在，不需要手动建表：

```sql
CREATE TABLE IF NOT EXISTS favorites (
  id TEXT PRIMARY KEY,      -- 好文 ID（10 位十六进制）
  created_at TEXT NOT NULL  -- 收藏时间，ISO 8601
);
CREATE TABLE IF NOT EXISTS removed (
  id TEXT PRIMARY KEY,      -- 作者从站上删除的好文 ID
  created_at TEXT NOT NULL  -- 删除时间，ISO 8601
);
```

| 操作 | 语句 |
|---|---|
| 读收藏 | `SELECT id FROM favorites ORDER BY created_at DESC, id`（最近收藏的在前） |
| 收藏 | `INSERT ... ON CONFLICT (id) DO NOTHING`（重复收藏不报错） |
| 取消收藏 | `DELETE FROM favorites WHERE id = ?` |
| 读已删除 | `SELECT id FROM removed ORDER BY id` |
| 删除好文 | `INSERT INTO removed ... ON CONFLICT (id) DO NOTHING`（重复删除不报错） |

删除好文只在 `removed` 里记一行：ai-daily 里的文件不动，流水线看到文件还在，就不会再收录同一篇；`favorites` 里的记录也不动，恢复后（12 §3.4）仍是收藏。

收藏和删除为什么放 D1，不写回 ai-daily 仓库、不用 KV：写回仓库要在 Cloudflare 上放能写私有仓库的 token，而且每点一次都要部署；KV 写入后最长约一分钟才各处一致，刷新可能看到旧状态。

部署时 `apps/scripts/fetch-share-favorites.mjs` 通过 Cloudflare API 读出两张表的 ID，写到 `apps/content/share-favorites.json` 和 `share-removed.json`（都不进 git），构建时用来决定哪些超过 6 个月的好文要保留、哪些好文不生成页面。

## 4. 文件型数据（ai-daily 仓库）

### 4.1 目录

```
ai-daily/
  state/
    seen.json          # 已推送记录（日报去重）
    site_pool.json     # 好文候选池
    site_state.json    # 上一批日期、本月翻译用量
    x/YYYY-MM-DD.json  # X 爬虫的候选（第三期，尚未产生）
  archive/
    YYYY/MM/YYYY-MM-DD.md        # 日报归档
    site/YYYY/MM/YYYY-MM-DD.md   # 好文批次日志
  site/share/
    YYYY/MM/<id>.md     # 好文：头部信息 + 中文正文
    YYYY/MM/<id>.en.md  # 英文原文（英文好文才有）
```

### 4.2 state/seen.json

```json
{
  "pushed": [
    {
      "url": "规范化后的 URL",
      "arxiv_id": "2611.26722 或 null",
      "fingerprint": "规范化后的标题（小写、去标点、合并空白）",
      "title": "原标题",
      "first_pushed": "2026-11-23"
    }
  ]
}
```

- 用于日报跨天去重（FR-DLY-04）。
- 只保留最近 60 天，每次运行时清理过期条目。
- 发布时间缺失的候选的"首次抓到时间"也记录在状态里，同样保留 60 天。

### 4.3 state/site_pool.json

```json
{
  "entries": [
    {
      "id": "好文 ID",
      "added": "2026-12-11",
      "candidate": { "source_id": "...", "title": "...", "url": "...", "published_at": "...", "summary_or_abstract": "...", "group_hint": "...", "extra": {} },
      "score": { "relevance": 8, "depth": 7, "novelty": 7, "group": "论文", "reason": "...", "total": 7.4 }
    }
  ]
}
```

- 日报打过分且总分 ≥ 6.0 的候选进池（FR-PIP-01）。
- 只保留 `added` 在最近 9 天内的记录。
- 因为分组满了或批次满了没入选的留在池里，下一批再评；被否决、低于分数线、抓不到全文的移出。

### 4.4 state/site_state.json

```json
{ "last_batch": "2026-12-19", "month": "2026-12", "tokens": 293443 }
```

| 字段 | 说明 |
|---|---|
| last_batch | 上一次批次的日期。0 篇的批次也算，否则每天都会出灰卡 |
| month | 计数所属的月份（北京时间） |
| tokens | 本月好文流水线用掉的 token（输入 + 输出，含评审、翻译、标签），换月清零 |

### 4.5 好文文件

格式以 `docs/design/share.md` §6 为准（CON-06），这里列出字段含义，接口层面的约定见 05 接口设计说明书。

| 字段 | 必填 | 说明 |
|---|---|---|
| id | 是 | 规范化原文 URL 的 SHA-1 十六进制前 10 位，同时是文件名和站点 URL |
| title | 是 | 中文标题 |
| title_original | 英文好文 | 原标题 |
| url | 是 | 原文地址；论文一律 `https://arxiv.org/abs/<id>` |
| source_id、source_name | 是 | 来源 |
| source_type | 是 | `paper`、`lab`、`hn`、`x`、`zh` |
| author、published_at | 否 | 不确定时省略 |
| batch | 是 | 收录批次（北京时间日期），决定目录和 6 个月保留期 |
| tags | 是 | 1–3 个，来自受控标签表 |
| summary | 是 | 一句话中文摘要 |
| kind | 是 | `full`、`abstract`、`summary_only` |
| languages | 是 | `[zh]` 或 `[zh, en]` |
| score | 是 | 精选总分 |
| translation_failed | 是 | true 时只显示英文 |
| reviewed | 是 | true：作者人工改过，ai-daily 永不覆盖 |
| hidden | 是 | true：不上站 |
| x、arxiv | 对应来源才有 | 互动数据；arXiv ID、分类、提交日期 |

## 5. 数据保留与备份

| 数据 | 保留 | 备份方式 |
|---|---|---|
| PostgreSQL 全部表 | 长期 | `scripts/export-production.ps1` 导出 `database.dump` |
| R2 图片 | 长期 | 同一个导出脚本下载数据库里引用到的图片 |
| D1 收藏和删除记录 | 长期 | 未单独备份；数据量很小，丢失后影响是超过 6 个月的好文下线、删除过的好文重新出现 |
| ai-daily 文件 | 长期（状态文件按各自规则清理） | 本身在 Git 里，有完整历史 |
| 好文在站上 | 批次日期起 6 个月，收藏的永久 | 由每次构建重新计算 |

导出的 zip 含作者邮箱和密码哈希，脚本不允许保存到仓库里（NFR-PRV-03）。还原步骤见 12 运维手册。

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版 |
| 1.1 | 2026-12-29 | §3 加 `removed` 表（删除好文） |
| 1.2 | 2026-12-29 | §1 加私有 bucket `duole-share-images` |
