# 12 运维手册

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-12 |
| 版本 | 1.4 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/12-operations-manual.md](../en/12-operations-manual.md) |

> 本文写给负责系统日常运行的人（目前就是作者本人）：怎么知道系统正常、出了问题怎么办、怎么备份和还原、有哪些密钥要管、哪些事要定期做。对应 GB/T 8567 的"计算机操作手册"。各平台怎么配置见 [11 部署手册](11-deployment-guide.md)；作者在后台写文章等日常使用见 15 用户操作手册。
>
> 原来 `docs/DEPLOYMENT.md` 的"导出数据"和 `docs/DOMAIN.md` 的"日常操作"已并入本文。本文只写密钥的名字，不写值。

## 1. 运维对象

### 1.1 一览

| 对象 | 平台 | 是否需要常驻 | 出问题时谁先受影响 |
|---|---|---|---|
| 公开站 `duole.vip` | Cloudflare Pages | 不需要，静态文件 | 所有读者 |
| 好文共享 `/share/` | Cloudflare Pages Functions + D1 | 按请求运行 | 有密码的读者 |
| 后台 `admin.duole.vip` | Vercel | 按请求运行 | 作者 |
| 后端 API | Render Free | 闲置 15 分钟休眠 | 作者（后台）、静态构建 |
| 数据库 | Neon Free | 托管 | 作者（后台）、静态构建 |
| 图片 `img.duole.vip` | Cloudflare R2 | 托管 | 所有读者（图片） |
| AI 日报、好文流水线 | GitHub Actions（ai-daily） | 定时运行 | 飞书群、好文共享 |
| 静态站部署 | GitHub Actions（duole-ai-blog） | 定时 + 事件触发 | 公开站的更新 |

公开站不依赖后端：后端、数据库、后台都停了，`duole.vip` 照常能读，只是新内容上不去（NFR-AVL-01）。

### 1.2 定时任务

| 时间（北京） | 时间（UTC） | 仓库 | 工作流 | 内容 |
|---|---|---|---|---|
| 每天 03:23 | 19:23 | duole-ai-blog | `deploy-static` | 重新构建公开站，带上后台新发布或修改的文章 |
| 每天 08:17 | 00:17 | ai-daily | `daily` | 日报，推送飞书 |
| 每天 09:17 | 01:17 | ai-daily | `site` | 距上一批满 3 天就出一批好文，然后通知博客部署 |

**定时任务实际开始的时间不准。** GitHub 不保证定时任务准点运行。查了运行记录：

- 2026-11-24 到 12-20，`daily` 共 26 次定时运行，**没有一次在当天 08:30 前推送**。多数在北京时间下午到晚上才开始，最晚的晚了 20 多个小时。
- 有几次拖过了午夜，推送的是第二天的日报。所以 **2026-12-01 和 12-15 这两天完全没有日报**，也没有告警（工作流根本没运行，没有东西可以报错）；12-16 收到了两张。
- `deploy-static` 和 `site` 也一样，03:23 的部署常常在白天才运行。

所以：日报晚到不是故障，当天 23:00 还没到再去查（§8）。根本的解决办法见 13 的遗留课题（改用外部定时器触发 `workflow_dispatch`）。

## 2. 监控与告警

### 2.1 告警来源

系统没有专门的监控服务。异常靠下面这些渠道发现：

| 情况 | 谁发 | 发到哪里 | 内容 |
|---|---|---|---|
| 静态站部署失败、取消或超时 | duole-ai-blog `deploy-static` | 飞书群（红色卡片） | 触发方式、提交、失败的步骤、运行链接 |
| 日报工作流失败 | ai-daily `daily` | 飞书群（红色卡片） | 哪一步失败，运行链接 |
| 全部信息源失败 / 大模型完全不可用 | ai-daily 程序本身 | 飞书群（红色卡片） | 运行仍算成功，归档里有各源的错误 |
| 好文批次失败 | ai-daily `site` | 飞书群（红色卡片） | 哪一步失败；已提交但没通知时提示补发 |
| 手改好文后没能通知部署 | ai-daily `share-notify` | 飞书群（红色卡片） | 提示检查 `BLOG_DISPATCH_TOKEN` |
| 任何工作流失败 | GitHub | 仓库所有者的邮箱 | GitHub 自带的失败通知 |
| 后端启动失败或健康检查不过 | Render | Render 控制台（和账号邮箱的通知设置） | 部署失败时线上保持旧版本 |

### 2.2 每天怎么确认系统正常

**看飞书群就够了。** 日报每天一定会发出下面三种卡片之一（NFR-AVL-03）：

| 卡片 | 含义 |
|---|---|
| 🤖 AI 日报（蓝色） | 正常，有文章入选。底部注明失败的信息源 |
| 🤖 AI 日报 · 今日无高质量更新（灰色） | 正常，只是没有文章过线 |
| ⚠️ 运行失败（红色） | 出了问题，按卡片提示处理（§8） |

一整天都没收到任何卡片，就说明出了问题：要么工作流失败且告警也没发出，要么定时任务被拖过了午夜（§1.2）。

好文批次每 3 天一次，正常时收到"📚 好文共享已更新 · N 篇"或灰色的"本批无新好文"。

### 2.3 没有覆盖的监控

| 缺口 | 影响 | 现在的办法 |
|---|---|---|
| 没有对 `duole.vip`、`admin.duole.vip` 的在线监测 | Cloudflare 或 Vercel 出故障时不会收到通知 | 依赖平台的状态页；需要时手动跑 §3.5 的检查 |
| 没有错误日志汇总 | 后台或后端报错只有在操作时才发现 | 看 Vercel 和 Render 控制台的日志 |
| 没有用量提醒 | 免费额度接近上限时不会提前知道 | 每月看一次各平台的用量（§6） |

## 3. 日常操作

### 3.1 后台发了文章，想马上上线

GitHub → duole-ai-blog → **Actions → deploy-static → Run workflow**，大约 3 分钟上线（NFR-PERF-03）。不手动运行的话，每天 03:23 会自动更新一次；推送代码到 `main` 也会触发部署。

### 3.2 重跑某一天的日报

- **在 Actions 上**（推荐）：ai-daily → **Actions → daily → Run workflow**，`date` 填 `YYYY-MM-DD`。会重新推送一张那天的卡片并覆盖那天的归档。
- **只在本地预览**：`python -m ai_daily run --dry-run --date YYYY-MM-DD`（10 §7）。

同一天可以反复重跑：首次推送日期就是这一天的文章不算"已推送"。重跑很久以前的日期时，有些源已经抓不到那天的文章，结果会比当天少。

### 3.3 好文：立即出一批、重新翻译

| 要做的事 | 操作 |
|---|---|
| 不等 3 天，马上出一批 | ai-daily → Actions → site → Run workflow，勾选 `force` |
| 重新翻译某几篇 | 同上，`retranslate` 填好文 ID（空格分隔）。`reviewed: true` 的会跳过 |

### 3.4 好文：人工修改、下线

直接改 ai-daily 仓库里 `site/share/` 下的文件，推送到 `master`，`share-notify` 会通知博客部署，几分钟后上站。

| 要做的事 | 改什么 |
|---|---|
| 修改译文，以后不再被覆盖 | 改正文，把 `reviewed` 设为 `true` |
| 不再展示某篇（例如原作者要求删除） | 把 `hidden` 设为 `true`（NFR-PRV-02） |

文件格式以 `docs/design/share.md` §6 为准。

质量不好、不想留在站上的，直接在 `/share/` 页面上删除更快（15 §6.4）。原作者要求删除时用 `hidden`：推送后几分钟内页面文件就从 Cloudflare 上换掉；页面上的删除要等下次部署（每天凌晨，或手动运行 `deploy-static`）才去掉文件，在那之前只是不显示。

**恢复在页面上删掉的好文**：Cloudflare 控制台 → D1 → `duole-share` → Console，先查出 ID，再去掉那一行，然后手动运行 `deploy-static`：

```sql
SELECT id, created_at FROM removed ORDER BY created_at DESC;
DELETE FROM removed WHERE id = '<好文 ID>';
```

### 3.5 检查线上状态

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

依次应得到：`200`；`301 https://duole.vip/blog/`；Cloudflare 的 IP（`104.21.x.x`、`172.67.x.x`）；`healthy`（后端休眠时要等约 1 分钟）。完整的上线检查见 11 §11。

### 3.6 修改密码

| 密码 | 在哪里改 | 改完以后 |
|---|---|---|
| 后台作者密码 | 后台"修改密码"（A10）。改 Render 的 `AUTHOR_PASSWORD` 没有用 | 立即生效 |
| 好文共享密码 `SHARE_PASSWORD` | Cloudflare Pages 的 Variables and Secrets | 重新部署后生效。cookie 的签名密钥里含密码，所以**所有用共享密码登录的读者都要重新登录**，要把新密码告诉他们 |
| 好文作者密码 `SHARE_OWNER_PASSWORD` | 同上 | 重新部署后生效，作者要重新登录；读者不受影响。不能设成和共享密码相同，否则作者密码失效 |
| `SHARE_COOKIE_SECRET` | 同上 | 重新部署后，**所有人**都要重新登录。怀疑 cookie 泄露时换它 |

## 4. 备份与还原

### 4.1 备份策略

| 数据 | 备份方式 | 什么时候做 |
|---|---|---|
| PostgreSQL 全部表 + 引用的 R2 图片 | `scripts/export-production.ps1` 导出 zip | 每录入一批内容后；改表结构、迁移数据之前；每月至少一次 |
| D1 收藏和删除记录 | 没有单独备份。数据量很小，丢了的影响是超过 6 个月的好文下线、删除过的好文重新出现 | — |
| ai-daily 的文件（好文、归档、状态） | 本身在 Git 里，有完整历史 | 自动 |
| 代码 | GitHub | 自动 |

Neon 自带的时间点恢复窗口很短（以控制台显示为准），只适合刚出事时补救，长期备份靠导出脚本。

已有的导出（存在仓库旁边的 `duole-ai-blog-backups/`）：

| 文件 | 背景 |
|---|---|
| `duole-blog-20261115-184223.zip` | 首次导出 |
| `duole-blog-20261207-205954.zip` | 迁到 Cloudflare 之前 |
| `duole-blog-20261210-210315.zip` | 图片迁到 R2 之前 |
| `undo-r2-migration-20261210T130606.sql` | 图片迁移的撤销语句（§9.2） |

### 4.2 导出

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-production.ps1
```

- 先在仓库根目录运行过 `neon env pull`。脚本读根目录 `.env.local` 里的 `DATABASE_URL_UNPOOLED`（直连地址，`pg_dump` 不能用连接池地址），不会把它打印出来。
- 本机要装 PostgreSQL 客户端，版本不能低于线上库。
- 脚本只读数据，不改线上库，也不启动后端。
- 生成 `duole-blog-<时间>.zip`，默认存到仓库旁边的 `duole-ai-blog-backups/`。里面有：
  - `database.dump`：整个数据库（`pg_dump` 自定义格式）
  - `images/`：数据库里引用的 R2 和 Vercel Blob 图片，路径和原来一样（`articles/...`、`projects/...`）
  - `manifest.json`：导出时间、各表行数、图片下载结果
- **导出文件含作者邮箱和密码哈希**，脚本不允许存进仓库（NFR-PRV-03），也不要发给别人。
- 退出码 0 表示成功；2 表示有图片没下载成功，失败的地址在 `manifest.json` 的 `images.failed` 里。
- 用本地开发库试运行：加 `-EnvFile backend\.env -Variable DATABASE_URL -OutputDir <仓库外的目录>`。

### 4.3 在新的数据库上还原

1. 新建一个空数据库，**在后端第一次连上它之前**导入。后端启动时会建表、创建作者账号，先启动再导入会冲突。

   ```bash
   unzip duole-blog-<时间>.zip -d export
   pg_restore --no-owner --no-acl --file=- export/database.dump \
     | sed '/^ALTER TABLE ONLY .* SET (pg_attver=[0-9]*);/d' \
     | psql -v ON_ERROR_STOP=1 --single-transaction "$DATABASE_URL"
   ```

   中间的 `sed` 去掉 Neon 特有的 `pg_attver` 设置。普通 PostgreSQL 不认识它，直接用 `pg_restore --dbname` 会失败。整个导入在一个事务里，失败就全部不生效。

   作者账号和密码原样保留，之后 `AUTHOR_EMAIL`、`AUTHOR_PASSWORD` 不再起作用。

2. 对比 `manifest.json` 里的各表行数，确认导入完整。
3. 把 `export/images/` 里的文件放到新的图片存储。
4. 如果图片地址变了，改数据库里的地址。继续用 R2 就跳过这步。下面以 `/uploads/` 为例，按实际地址填写：

   ```sql
   UPDATE articles SET content = regexp_replace(content, 'https://(img\.duole\.vip|[a-z0-9]+\.public\.blob\.vercel-storage\.com)/', '/uploads/', 'g');
   UPDATE projects SET cover_url = regexp_replace(cover_url, 'https://(img\.duole\.vip|[a-z0-9]+\.public\.blob\.vercel-storage\.com)/', '/uploads/', 'g') WHERE cover_url IS NOT NULL;
   ```

5. 把后端的 `DATABASE_URL` 改成新库，重新部署后端，再运行一次 `deploy-static`。

## 5. 密钥与 token 清单

只列名字和存放位置。**值只存在"存放位置"一列写的地方**，不写进任何文件、聊天记录或文档。

### 5.1 清单

| 名称 | 存放位置 | 谁用 | 权限 / 要求 | 到期 |
|---|---|---|---|---|
| `SECRET_KEY` | Render 环境变量（自动生成） | 后端签 JWT | 至少 32 个字符 | 不过期 |
| `DATABASE_URL` | Render 环境变量；根目录 `.env.local`（`neon env pull`） | 后端；导出脚本 | Neon 连接字符串，含数据库密码 | 不过期 |
| `AUTHOR_EMAIL` / `AUTHOR_PASSWORD` | Render 环境变量 | 只在第一次启动时建作者账号 | 密码至少 12 个字符 | 用过即失效 |
| `SERVER_API_BASE` | Vercel 环境变量；duole-ai-blog Secrets | 后台转发；静态构建 | 不是密钥，只是地址 | — |
| `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET`、`R2_PUBLIC_BASE` | Vercel 环境变量（Production）；本机 `apps/.env.local` | 后台签上传地址 | R2 token：Object Read & Write，只限 `duole-media` | 以 R2 控制台为准 |
| `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`（另一套） | ai-daily Secrets | 存好文图片的副本 | R2 token：Object Read & Write，只限 `duole-share-images` | 以 R2 控制台为准 |
| `CLOUDFLARE_API_TOKEN` | duole-ai-blog Secrets | 部署 Pages；读 D1 收藏 | Pages: Edit + D1: Read，不能改 DNS | No expiration |
| `CLOUDFLARE_ACCOUNT_ID` | duole-ai-blog Secrets | 同上 | 不是密钥 | — |
| `SHARE_CONTENT_TOKEN` | duole-ai-blog Secrets | 构建时拉取好文 | fine-grained，只读 ai-daily 一个仓库 | 填写：______ |
| `SHARE_FAVORITES_DB_ID` | duole-ai-blog Secrets | 构建时读收藏 | 不是密钥 | — |
| `FEISHU_WEBHOOK_URL` / `FEISHU_WEBHOOK_SECRET` | 两个仓库的 Secrets；ai-daily 本地 `.env` | 所有飞书卡片 | 群机器人开了签名校验 | 不过期 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` / `SITE_LLM_MODEL` | ai-daily Secrets；本地 `.env` | 打分、摘要、评审、翻译 | ai-daily 专用 Key，设了每月消费上限 | 以服务商为准 |
| `BLOG_DISPATCH_TOKEN` | ai-daily Secrets | 通知博客部署 | fine-grained，只对 duole-ai-blog 有 Contents 读写 | 填写：______ |
| `SHARE_PASSWORD` / `SHARE_OWNER_PASSWORD` / `SHARE_COOKIE_SECRET` | Cloudflare Pages 的 Secrets | 好文密码锁 | 两个密码至少 12 位、随机、互不相同 | 不过期 |

GitHub fine-grained token 有到期日。创建时记下 GitHub 显示的日期，填进上表的空格，并在 §6 的日历里提前一周提醒自己。

### 5.2 更换密钥

| 名称 | 步骤 | 影响 |
|---|---|---|
| `SECRET_KEY` | Render 里改值（或重新生成），重新部署 | 作者要重新登录后台 |
| 数据库密码 | Neon 控制台重置 → 更新 Render 的 `DATABASE_URL` → 重新部署 → 本地重新 `neon env pull` | 更新前后台和构建都连不上库 |
| R2 密钥 | R2 里新建 → 更新 Vercel 和 `apps/.env.local` → 重新部署 Vercel → 确认能上传 → 删旧的 | 无，先建后删 |
| `CLOUDFLARE_API_TOKEN` | API Tokens 页面 Roll（或新建一个、删掉旧的）→ 更新 GitHub Secret | 更新前部署会失败，线上网站不受影响 |
| `SHARE_CONTENT_TOKEN` / `BLOG_DISPATCH_TOKEN` | GitHub 里 Regenerate（或新建）→ 更新对应仓库的 Secret → 运行一次 `deploy-static` / `share-notify` 验证 | 更新前好文上不了站 |
| 飞书 Webhook | 飞书群里重新生成 → 更新两个仓库的 Secrets 和本地 `.env` | 更新前收不到卡片，**也收不到告警** |
| 大模型 Key | 服务商后台新建 → 更新 ai-daily Secret → 删旧的 | 更新前日报发红色卡片 |
| 好文的三个 Secret | 见 §3.6 | 见 §3.6 |

怀疑某个密钥泄露时：先换掉它，再查它能做什么（看上表的权限列），最后检查对应平台的操作记录。

## 6. 定期维护

| 频率 | 事项 |
|---|---|
| 每天 | 看飞书群有没有日报卡片（§2.2） |
| 每批好文后 | 看批次卡片底部的翻译失败、预算用完、没抓到全文的篇数 |
| 每月 | 导出一次数据（§4.2）；看大模型的用量和余额（好文翻译每月不超过 ¥50，NFR-CST-02）；看 Neon、R2、Cloudflare Pages、GitHub Actions 的免费额度用量 |
| 每 60 天内 | duole-ai-blog 至少有一次提交。GitHub 会停用公开仓库里 60 天没有活动的定时任务，停了以后 03:23 的自动部署不再运行（§8） |
| token 到期前一周 | 更换 `SHARE_CONTENT_TOKEN`、`BLOG_DISPATCH_TOKEN`（§5.2） |
| 域名到期前 | 在腾讯云续费。到期日：______（在腾讯云域名控制台查看后填写）。域名过期后网站直接打不开 |
| 2026-12-24 之后 | 删除 Vercel Blob 和构建里复制 Blob 图片的代码（FR-OPS-09，11 §12） |
| 回国后第一周 | 在大陆网络下实测各页面（TC-OPS-15） |

## 7. 回滚

| 对象 | 怎么回滚 | 说明 |
|---|---|---|
| 公开站 | Cloudflare → Workers & Pages → duole-ai-blog → **Deployments**，对旧版本点 **Rollback** | 立即生效（NFR-AVL-02）。下一次 `deploy-static` 会再部署最新代码，所以根本问题要在代码里修 |
| 后台 | Vercel → 项目 → Deployments，把旧的部署设为 Production（Instant Rollback） | 只回滚前端代码，不回滚数据 |
| 后端 | Render → 服务 → Events / Deploys，选旧的部署回滚 | 数据库结构的改动不会回退（没有迁移回退，04 §2.4） |
| 数据库 | 用导出的 zip 还原到新库（§4.3），再切换 `DATABASE_URL` | 会丢掉导出之后的改动。所以改表前要先导出 |
| 代码 | `git revert` 有问题的提交，推送到 `main` | 三个平台会自动重新部署 |
| ai-daily 的好文 | 在 `site/share/` 里改回或设 `hidden: true`，推送 | `share-notify` 触发部署 |

部署失败时线上保持上一个成功的版本，不需要回滚。

## 8. 故障处理

| 现象 | 常见原因 | 处理 |
|---|---|---|
| 收到 `deploy-static` 的红色卡片，失败步骤是 Build static site | Render 后端 3 分钟内没唤醒；或者构建时请求后端，重试 3 次仍然失败 | 先看日志。有"秒后重试"字样，说明后端连续出错，看 Render 的状态，恢复后重新运行 |
| 同上，日志里有 `next/font/google queries have exactly one entry` | 有代码又用了 `next/font/google`，构建时下载字体失败（§9.4） | 改成本地字体（10 §9.3） |
| 失败步骤是 Fetch the 好文共享 articles | `SHARE_CONTENT_TOKEN` 过期或被删 | 按 §5.2 换 token |
| 失败步骤是 Fetch the 好文共享 favourites | 部署 token 没有 D1 读权限，或 `SHARE_FAVORITES_DB_ID` 填错 | 检查 token 权限（11 §8.3 第 4 步）和 ID。这一步失败就停止部署，是故意的 |
| 失败步骤是 Deploy to Cloudflare Pages / Create the Pages project | `CLOUDFLARE_API_TOKEN` 失效或权限不够 | 按 11 §7.1 重新建 token，更新 Secret |
| 批次卡片写"有配图没存下" | 图片下载失败，或 ai-daily 的 R2 密钥失效、权限不对 | 看 `site` 工作流日志里 `not saved` 的原因：`R2 answered HTTP 403` 是密钥问题，按 11 §8.4 重建；修好后用 `retranslate` 重新抓取这篇 |
| 好文里的掘金图片全部显示"图片无法加载" | Pages 没绑定 `SHARE_IMAGES`，或绑定后没重新部署 | 按 11 §8.4 第 2、5 步检查 |
| 后台发了文章，`duole.vip` 上没有 | 公开站还没重新构建 | 手动运行 `deploy-static`（§3.1） |
| 好几天都没有 03:23 的自动部署 | 公开仓库 60 天没有活动，GitHub 停用了定时任务 | 到 Actions → deploy-static 重新启用；推送一个提交 |
| 后台打开很慢、第一次登录超时 | Render 后端在休眠 | 等约 1 分钟再试 |
| 后台刚换域名后偶尔 TLS 握手失败 | Vercel 刚签发证书 | 等几分钟 |
| 上传图片失败 | 从 `vercel.app` 地址进的后台（R2 的 CORS 只允许 `admin.duole.vip`）；R2 密钥换了但 Vercel 没重新部署；图片超过 5 MB 或不是 jpg/png/webp/gif | 用 `admin.duole.vip`；重新部署 Vercel；换一张图 |
| `/share-login/` 登录返回 503 | Pages 上没设 `SHARE_PASSWORD` 或 `SHARE_COOKIE_SECRET`，或者设了没重新部署 | 按 11 §8.2 设置并重新部署 |
| 登录提示"尝试太多次"（429） | 触发了 WAF 限速（10 秒内超过 4 次） | 等 10 秒 |
| 作者登录后看不到收藏按钮 | 用的是共享密码；或没设 `SHARE_OWNER_PASSWORD`；或它和共享密码相同 | 用作者密码重新登录；检查 Pages 的变量 |
| 当天 23:00 还没收到日报卡片 | GitHub 定时任务延迟（常见，§1.2）或跳过；工作流在发卡片之前失败且告警也失败 | 看 ai-daily 的 Actions。还在排队或没运行就手动 Run workflow 并填上当天日期；失败了看日志 |
| 红色卡片：全部信息源抓取失败 | 网络问题或各源同时改版 | 看归档里各源的错误，第二天还这样再改代码 |
| 红色卡片：大模型完全不可用 | Key 过期、余额不足、到了消费上限、模型名停用 | 在服务商后台处理，然后重跑当天（§3.2） |
| 日报已推送，但 Commit archive and state 失败 | Actions 没有写权限，或推送冲突 | **先修好**（11 §10.2 的写权限），再重跑当天。不修的话 `state/seen.json` 没存上，第二天可能重复推送 |
| 卡片底部连续几天显示同一个源失败 | 那个源改版或屏蔽了抓取 | 看归档的"信息源"表；必要时在 `config/sources.toml` 把它设为 `enabled = false` |
| 好文批次已提交，但"通知博客和发卡片"失败 | `BLOG_DISPATCH_TOKEN` 失效 | 换 token 后到 Actions → share-notify → Run workflow 补发 |
| 手改好文推送后几分钟还没上站 | `share-notify` 失败（同上） | 同上 |
| 批次卡片注明"预算用完" | 本月翻译用量到了 `monthly_token_budget` | 英文好文这个月只发摘要，下个月自动恢复；需要时调高 `config/site.toml` 的预算 |
| 网站完全打不开 | 域名过期；Cloudflare 故障 | 先查腾讯云的域名状态，再看 Cloudflare 的状态页 |

处理完以后，在 §9 记一笔：时间、现象、原因、怎么处理的。

## 9. 运维记录

### 9.1 配置变更

| 日期 | 内容 |
|---|---|
| 2026-12-08 | 域名实名认证通过；NS 迁到 Cloudflare；首次部署 Pages；绑定 `duole.vip`、`www` 跳转、`admin.duole.vip` |
| 2026-12-09 | 好文流水线上线；`SHARE_CONTENT_TOKEN`、`BLOG_DISPATCH_TOKEN` 建好并实测；WAF 限速规则；部署失败告警 |
| 2026-12-10 | 飞书告警密钥填好，测试卡片收到；后台上传改为直传 R2；旧图片迁到 R2；D1 收藏和作者密码配置完成 |

### 9.2 图片从 Vercel Blob 迁到 R2（2026-12-10）

9 张图片全部迁到 R2，数据库里已没有 Blob 地址。当时依次运行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-production.ps1
```

```powershell
node apps\scripts\migrate-images-to-r2.mjs
```

```powershell
node apps\scripts\migrate-images-to-r2.mjs --apply
```

第二条只查看不改动，第三条复制图片并改数据库。脚本不删除 Blob 里的图片；改库之前在备份目录生成了 `undo-r2-migration-20261210T130606.sql`，需要撤销时用 `psql` 对线上库运行。迁移后运行了一次 `deploy-static`，静态站才用上新地址。删掉 Blob（§6）以后，这份撤销语句就不能用了。

### 9.3 故障记录

| 日期 | 现象 | 原因 | 处理 |
|---|---|---|---|
| 2026-11-23 | 第一次手动运行 `daily` 失败，告警也没发出 | Secrets 里的地址填得不对：运行时报 InvalidURL，告警请求返回 HTTP 404 | 改好 Secrets 后 35 分钟内重跑成功 |
| 2026-12-01、12-15 | 当天没有日报 | GitHub 定时任务拖过了午夜（§1.2） | 没有补发。改进办法见 13 遗留课题 |
| 2026-12-13、12-21、12-28（两次） | `deploy-static` 在 Build static site 失败，Turbopack 报 202 个解析错误 | 构建时从 Google 下载字体失败（§9.4） | 字体改为放进仓库，[PR 1](https://github.com/KouGyoKui1128/duole-ai-blog/pull/1) |
| 2026-12-28 | `deploy-static` 在 Build static site 失败，报 `fetch failed`、`read ECONNRESET` | 构建时后端断开了一次连接，而请求没有重试（§9.4） | 构建时的请求加上重试，同一个 PR |

### 9.4 静态站构建偶发失败（2026-12-13 至 12-28）

**现象**：代码一直是 `eb6b508`，没有改过，`deploy-static` 却时好时坏，重新运行往往就能成功。失败时线上保持上一个版本，读者没有受影响，只是新内容晚上线。日期是北京时间。

| 运行 | 报错 |
|---|---|
| 12-13、12-21、12-28 06:58 的定时运行；12-28 19:25 那次的第 2 次尝试 | `Turbopack build failed with 202 errors`、`next/font/google queries have exactly one entry` |
| 12-28 19:25 那次的第 1 次尝试 | `Error occurred prerendering page "/"`、`read ECONNRESET` |

**原因**：两个互不相关的网络问题，共同点是构建依赖外部网络，而且一次失败就整个失败。

1. **字体**：`next/font/google` 在每次构建时从 Google 下载字体。中文字体被切成很多小文件，五套字体共 219 个，任何一个失败构建就退出。Turbopack 的报错没有提到网络，容易误以为是代码问题。
2. **后端**：`build-static.mjs` 只在开头唤醒一次后端，之后生成页面时的请求没有重试。

**处理**（[PR 1](https://github.com/KouGyoKui1128/duole-ai-blog/pull/1)）：

1. 五套字体放进仓库的 `apps/app/fonts/`（10.67 MB，其中中文 10.04 MB），用 `next/font/local` 加载。文件和以前从 Google 下载的逐字节相同，切片方式也相同，所以页面外观和读者的下载量都不变。
2. 构建时的请求遇到网络错误或 5xx，隔 2、5、10 秒各重试一次，4xx 不重试（07 §5.1）。

没有给工作流加整体重试，因为两个原因都在源头处理了。

**验证**：在本机拦截对 Google 的访问，旧代码构建失败，新代码构建成功，没有发出请求；让每个接口的第一次请求都断开，旧代码失败，新代码成功。2026-12-28 合并到 `main` 后，[第一次部署](https://github.com/KouGyoKui1128/duole-ai-blog/actions/runs/52289717818)成功，用时约 2 分钟；`duole.vip` 上的 219 个字体文件都能访问，内容和仓库一致。失败本来就是偶发的，是否根治还要看之后几周的定时运行。

**经验**：

- Next.js 会合并同一次渲染里相同的 GET 请求，失败的结果也会复用。在 `fetch` 外面直接套重试没有用，每次要传一个新的 `signal`。
- Turbopack 的 `next/font/local` 用 JS 常量名作为 CSS 变量里的字体名。自己声明的 `font-family` 必须和常量同名，否则构建不报错，但页面用的是错的字体。

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版。并入原 `docs/DEPLOYMENT.md` 的"导出数据"和 `docs/DOMAIN.md` 的日常操作、R2 迁移记录 |
| 1.1 | 2026-12-20 | 按 GitHub 运行记录改写 §1.2 的定时任务说明，补上故障记录 §9.3 |
| 1.2 | 2026-12-28 | 查明并修复静态站构建偶发失败：新增 §9.4，更新 §8 和 §9.3 |
| 1.3 | 2026-12-29 | §3.4 加页面删除的说明和恢复方法 |
| 1.4 | 2026-12-29 | 加好文图片的密钥和故障处理 |
