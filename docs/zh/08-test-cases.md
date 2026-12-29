# 08 测试用例说明书

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-08 |
| 版本 | 1.3 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/08-test-cases.md](../en/08-test-cases.md) |

> 按约定，本文只写测试用例，不写测试计划和测试报告。手工用例只给出步骤和预期结果，不代表已经执行过；只有 §2.3 的自动化测试运行结果是实际记录。需求编号见 [02 需求规格说明书](02-requirements.md)，需求和用例的对应关系见 [09 需求追踪矩阵](09-traceability-matrix.md)。

## 1. 测试范围

### 1.1 范围内

| 子系统 | 内容 |
|---|---|
| 公开博客 | 页面内容、筛选、搜索、渲染规则、主题、搜索引擎规则 |
| 后台与后端 | 登录、内容管理、slug 和日期规则、图片上传、权限、启动与迁移 |
| 好文共享 | 密码锁（含绕过写法）、两种身份、列表和阅读、收藏、保留期、防泄露 |
| AI 日报 | 时间窗口、信息源、去重、粗筛、打分、摘要、卡片、归档、故障处理 |
| 好文流水线 | 候选池、出批节奏、抓全文、评审、翻译、预算、写文件、通知部署 |
| 部署与运维 | 静态站部署工作流、告警、数据导出与还原 |

### 1.2 范围外

- 未实现的需求（FR-BLOG-17、FR-BLOG-18、FR-PIP-15、FR-OPS-09）没有用例。
- 第三方平台本身的功能（Cloudflare、Vercel、Render、Neon、飞书）。
- 性能压测。单作者个人站访问量很小，性能只验证"公开页面不访问后端"这类结构性要求。
- 前端自动化测试暂时没有（NFR-MNT-04，已知不足），前端相关的用例都是手工用例。

## 2. 测试方式与环境

### 2.1 测试级别

| 级别 | 方式 | 说明 |
|---|---|---|
| 单元 / 集成（自动） | pytest | 后端：用真实应用和本地 PostgreSQL 的 `*_test` 库，经 HTTP 调用接口。ai-daily：信息源用录下来的真实页面（`tests/fixtures/`），大模型、飞书、GitHub 用假实现（`tests/fakes.py`），不访问网络 |
| 系统（手工） | 浏览器、curl | 在本地环境或线上执行，见下表 |
| 检查 | 读配置和日志 | 工作流文件、平台设置、Actions 日志 |

### 2.2 环境

| 编号 | 环境 | 组成 | 用途 |
|---|---|---|---|
| E1 | 本地开发 | 本地 PostgreSQL 18；`.claude/launch.json` 里的 `backend`（8000）和 `frontend`（3000） | 后台、公开页（服务器版） |
| E2 | 本地静态版 | `npm run build:static` 后启动 `static-out-with-lock-8788`：`wrangler pages dev` 带密码锁中间件和本地 D1，测试密码写在启动参数里 | 好文共享、静态搜索、密码锁 |
| E3 | 线上 | `duole.vip`（Cloudflare Pages）、`admin.duole.vip`（Vercel）、Render 后端 | 部署、限速、搜索引擎规则、上线检查 |
| E4 | ai-daily 本地 | Python 3.12 虚拟环境；`--dry-run` 和 `--out` 只写临时目录 | 日报和批次试运行 |
| E5 | GitHub Actions | 两个仓库的工作流 | 定时、并发、告警 |

测试密码、测试账号只用本地环境的测试值，不写进本文。

### 2.3 自动化测试概况

2026-12-19 运行结果（ai-daily 取远端最新版本）：

| 仓库 | 测试文件 | 用例数 | 结果 |
|---|---|---|---|
| duole-ai-blog `backend/tests/` | 6 | 79 | 全部通过 |
| ai-daily `tests/` | 26 | 292 | 全部通过 |
| duole-ai-blog `.github/scripts/` | 1 | 8 | 全部通过 |
| duole-ai-blog `apps/` | 0 | 0 | 没有前端测试 |

后端测试文件：`test_config`（配置校验）、`test_content`（文章和项目、权限、日期）、`test_language`（中英文）、`test_series`（合集）、`test_slugs`（slug）、`test_startup`（启动、作者账号、迁移）。

运行命令：

```powershell
backend\.venv\Scripts\python.exe -m pytest -q
```

部署告警脚本的测试用 Node 自带的测试工具，在仓库根目录运行：

```powershell
node --test .github/scripts/feishu-alert.test.mjs
```

ai-daily 在仓库根目录运行 `python -m pytest -q`。

### 2.4 用例格式

- 编号 `TC-<子系统>-nn`，子系统与需求编号一致：BLOG、ADM、SHR、DLY、PIP、OPS。
- **方式**：自动 / 手工 / 检查；**环境**：§2.2 的编号。
- **自动化测试**列写测试函数名，省略 `test_` 前缀。`B` 开头是后端，`D` 开头是 ai-daily，格式为 `文件 › 函数`，例如 `B content › visitor_cannot_write_content` 表示 `backend/tests/test_content.py::test_visitor_cannot_write_content`。`N` 开头是部署告警脚本的 Node 测试，写测试名，例如 `N feishu-alert › card for a cancelled run`。

## 3. 公开博客（TC-BLOG）

| 编号 | 需求 | 测试内容 | 预期结果 | 方式 / 环境 | 自动化测试 |
|---|---|---|---|---|---|
| TC-BLOG-01 | FR-BLOG-01 | 打开首页 | 显示简历里的头衔和主标语、Agent 流程动画、已发布项目、最新文章（中英文按日期混排，英文标 EN）、联系入口；草稿不出现 | 手工 / E1、E3 | — |
| TC-BLOG-02 | FR-BLOG-02 | 准备已发布和草稿文章各若干，日期不同，打开博客列表 | 只列已发布文章，按发布日期从新到旧 | 自动 + 手工 / E1 | B content › articles_are_listed_newest_first_by_published_date；B content › new_article_without_a_status_is_a_draft |
| TC-BLOG-03 | FR-BLOG-02 | 按标签筛选 | 只显示带该标签的文章；筛选不跨语言 | 自动 | B content › tag_filter_returns_only_matching_articles；B language › tag_filter_stays_within_a_language |
| TC-BLOG-04 | FR-BLOG-02、08 | 语言筛选切到"中文""English"；打开 `/english` | 各自只显示对应语言，篇数正确；`/english` 与 English 筛选结果一致，界面文字是英文 | 自动 + 手工 / E1 | B language › the_default_list_leaves_out_english_articles；B language › english_articles_are_listed_on_their_own |
| TC-BLOG-05 | FR-BLOG-02 | 静态站文章数超过一页，翻页；地址里写 `?page=99` | 翻页正常；超出范围的页码显示最后一页，不报错 | 手工 / E2 | — |
| TC-BLOG-06 | FR-BLOG-03 | 文章里写表格、任务列表、删除线、代码块，点代码块的复制按钮 | 都正确渲染；代码有高亮；复制得到原始代码 | 手工 / E1 | — |
| TC-BLOG-07 | FR-BLOG-03 | 三篇文章：①正文第一行是和标题相同的 `# 标题`，后面有 `##`；②正文用 `#` 和 `##`；③正文从 `##` 开始 | 页面只有一个 h1（页面标题）；①重复的标题被删掉；②`#` 变 h2、`##` 变 h3，两级区别保留；③不变；目录和正文层级一致 | 手工 / E1 | — |
| TC-BLOG-08 | FR-BLOG-04 | 宽屏打开长文章并滚动；把窗口缩到 900px 以下 | 宽屏右侧有目录和阅读进度，当前小节高亮，点击目录跳转；窄屏目录收进底部按钮，点开是底部面板 | 手工 / E1 | — |
| TC-BLOG-09 | FR-BLOG-05 | 合集里有 3 篇已发布、1 篇草稿，一篇没有编号 | 显示"第 N 篇 / 共 M 篇"，草稿不计数；没有编号的排在最后；第一篇没有上一篇，最后一篇没有下一篇；不在合集的文章不显示合集信息 | 自动 + 手工 | B series › article_shows_its_place_in_the_series；B series › drafts_do_not_count_in_the_series_position；B series › article_without_a_number_goes_to_the_end；B series › article_outside_a_series_has_no_series |
| TC-BLOG-10 | FR-BLOG-06 | 准备与当前文章共同标签数不同的文章，以及另一种语言、无共同标签的文章 | 最多 2 篇；共同标签多的在前；另一种语言和没有共同标签的不出现 | 自动 | B content › related_articles_prefer_shared_tags；B content › articles_without_a_shared_tag_are_not_related；B language › related_articles_stay_within_a_language |
| TC-BLOG-11 | FR-BLOG-07、NFR-SEC-08 | 文章里写 `<font color>`、`<span style="color:…">`、`<u>`、`<mark>`、`<sup>`、`<sub>`，以及 `<script>`、`<iframe>`、`<img onerror=…>`、`<a href="javascript:…">` | 白名单标签正常显示，彩色文字在深浅主题下都看得清；脚本不执行，`iframe` 和事件属性被去掉，`javascript:` 链接不可点 | 手工 / E1 | — |
| TC-BLOG-12 | FR-BLOG-09 | 合集 A 有已发布文章，合集 B 只有草稿，合集 C 是空的 | 公开合集列表只有 A；A 的页面按作者定的顺序列出已发布文章；打开 B、C 或不存在的合集得到"未找到"；可按语言筛选 | 自动 | B series › visitors_see_only_series_with_a_published_article；B series › series_page_lists_published_articles_in_reading_order；B series › unknown_or_unpublished_series_is_not_found；B series › public_list_can_be_filtered_by_language |
| TC-BLOG-13 | FR-BLOG-10 | 打开项目列表和项目详情 | 只显示已发布项目，从新到旧；详情有正文、技术栈、仓库和演示链接 | 自动 + 手工 | B content › projects_follow_the_same_draft_and_publish_rules；B content › projects_are_listed_newest_first |
| TC-BLOG-14 | FR-BLOG-11 | 打开简历页；再在空库上打开 | 显示各部分内容；没有简历时显示"简历还在整理中" | 手工 / E1 | — |
| TC-BLOG-15 | FR-BLOG-12 | 调用搜索接口，关键词同时出现在中英文文章和项目里 | 两种语言都能搜到，结果标明语言 | 自动 | B language › search_finds_both_languages_and_says_which |
| TC-BLOG-16 | FR-BLOG-12、FR-SHR-15 | 静态站按 Ctrl K（Mac 上 ⌘K）输入关键词，回车；点"查看全部结果"；检查 `out/search-index.json` | 命令面板最多 5 条，方向键可选；搜索页可切换范围；索引里没有任何好文的 id 或标题 | 手工 / E2 | — |
| TC-BLOG-17 | FR-BLOG-13 | 第一次打开；切换到浅色；刷新 | 默认深色；切换立即生效；刷新后保持浅色 | 手工 / E1 | — |
| TC-BLOG-18 | FR-BLOG-14 | 没有封面图的文章，刷新几次，切换主题 | 每次生成同一张线条图；切换主题后变色 | 手工 / E1 | — |
| TC-BLOG-19 | FR-BLOG-15 | 打开不存在的路径和不存在的文章 slug | 显示 404 页；接口对不存在的 slug 返回 `{"code":404,"data":null}`（HTTP 状态码是 200） | 手工 / E1、E3 | — |
| TC-BLOG-20 | FR-BLOG-16 | 用 curl 取 `https://duole.vip/robots.txt` 和 `https://admin.duole.vip/robots.txt` | 前者允许收录，含 `Content-Signal` 的 `ai-train=no` 和对 AI 训练爬虫的禁止，且有 `Disallow: /share/`；后者是 `Disallow: /` | 手工 / E3 | — |

## 4. 后台与后端（TC-ADM）

| 编号 | 需求 | 测试内容 | 预期结果 | 方式 / 环境 | 自动化测试 |
|---|---|---|---|---|---|
| TC-ADM-01 | FR-ADM-01、NFR-SEC-03 | 用正确的邮箱和密码登录；查看 cookie | 进入仪表盘；`access_token` 是 HttpOnly、Path=/、7 天有效，生产环境带 Secure | 自动 + 手工 / E1、E3 | B content › session_cookie_is_secure_when_configured；B config › cookies_are_secure_unless_explicitly_disabled |
| TC-ADM-02 | FR-ADM-01 | 密码错误登录 | 401，页面显示错误，不设置 cookie | 手工 / E1 | — |
| TC-ADM-03 | FR-ADM-01 | 退出后打开任意后台页 | cookie 被清除，跳到登录页 | 手工 / E1 | — |
| TC-ADM-04 | FR-ADM-02、NFR-SEC-02 | ①空库带作者邮箱和 12 位以上密码启动；②空库不带作者配置启动；③已有作者时换一组配置重启 | ①作者被创建，空库不写演示内容；②拒绝启动；③原作者不变 | 自动 | B startup › author_is_created_from_the_environment；B startup › empty_database_without_author_credentials_refuses_to_start；B startup › empty_database_starts_with_no_demo_content |
| TC-ADM-05 | FR-ADM-03 | 改密码：当前密码错误；新密码 7 位；两次输入不一致；正确修改后重启后端 | 前两种返回 400 并提示；不一致时页面不提交；正确修改后用新密码能登录，重启后仍然是新密码 | 自动 + 手工 / E1 | B startup › restart_keeps_a_changed_password |
| TC-ADM-06 | FR-ADM-04 | 打开仪表盘 | 文章数、项目数、累计阅读时长与数据库一致 | 手工 / E1 | — |
| TC-ADM-07 | FR-ADM-05 | 打开文章列表；发布一篇草稿，再改回草稿 | 列表含草稿和两种语言；状态切换后公开页随之出现或消失 | 自动 + 手工 | B content › author_list_includes_drafts；B content › author_can_publish_and_unpublish_an_article；B language › author_list_shows_both_languages |
| TC-ADM-08 | FR-ADM-05 | 删除一篇文章，先在确认框点取消，再点确认 | 取消时不删；确认后删除，右下角提示成功 | 手工 / E1 | — |
| TC-ADM-09 | FR-ADM-06 | 编辑器里选中文字依次点工具栏按钮；对同一行先点"二级标题"再点"三级标题"；对列表行点"引用"；切到预览 | 每个按钮插入对应标记；标题、列表、引用互相替换而不叠加；Ctrl+B / Ctrl+I 有效；预览和公开页渲染一致 | 手工 / E1 | — |
| TC-ADM-10 | FR-ADM-06 | 新建时不填语言；填一个不支持的语言；编辑时不传语言；改成英文 | 默认中文；不支持的语言被拒绝；不传时保持原语言；可以改语言 | 自动 | B language › an_article_is_chinese_unless_stated；B language › unknown_language_is_rejected；B language › editing_without_a_language_keeps_the_current_one；B language › author_can_change_the_language |
| TC-ADM-11 | FR-ADM-07 | 新建时 slug 留空（两次）；slug 前后带空格；slug 含大写或下划线 | 生成 `post-YYYYMMDD-xxxx`，两篇不同、避开已有的；空格被去掉；格式错误返回 422，提示规则（中文） | 自动 | B slugs › blank_slug_is_generated_from_today；B slugs › generated_slug_skips_one_already_in_use；B slugs › two_articles_with_blank_slugs_get_different_slugs；B slugs › slug_is_trimmed；B slugs › malformed_slug_is_rejected_with_the_rule |
| TC-ADM-12 | FR-ADM-07 | 编辑时 slug 留空；改成另一篇的 slug；保持自己的 slug | 留空保持原值；和别人重复返回 409；保持自己的不报错 | 自动 | B slugs › blank_slug_on_update_keeps_the_current_one；B slugs › update_to_another_articles_slug_is_a_conflict；B slugs › update_can_keep_its_own_slug |
| TC-ADM-13 | FR-ADM-08 | 发布时日期留空；草稿没有日期后来发布；发布时填了日期；日期写成 `2026/12/01` | 前两种取发布当天；填了的保持不变；格式错误返回 422 | 自动 | B content › published_article_with_a_blank_date_is_dated_today；B content › draft_without_a_date_is_dated_when_it_is_published；B content › publishing_keeps_a_date_the_author_chose；B content › malformed_published_date_is_rejected |
| TC-ADM-14 | FR-ADM-09 | 在编辑器填图片说明，上传一张 1 MB 的 PNG；上传前把光标放在正文中间，上传过程中点到别处 | 浏览器直接 PUT 到 R2（后端没有收到图片）；图片在 `img.duole.vip` 可访问；Markdown 图片语法插入到上传前的光标位置，说明文字是填的内容 | 手工 / E1 | — |
| TC-ADM-15 | FR-ADM-09、NFR-SEC-07 | 调用 `/api/uploads`：未登录；`image/bmp`；大小 6 MB；大小 0；目录不是 articles / projects；拿到地址 5 分钟后再上传；上传时的类型或大小和申请时不同 | 401；400"只支持 JPG、PNG、WebP 和 GIF 图片"；400"图片不能超过 5 MB"；400"图片是空的"；400"不支持的图片路径"；R2 拒绝过期地址；R2 拒绝签名不符的上传 | 手工 / E1 | — |
| TC-ADM-16 | FR-ADM-10 | 新建项目、上传封面、编辑、发布和取消发布、删除 | 每步成功；未发布的项目公开页看不到；删除先确认 | 自动 + 手工 / E1 | B content › projects_follow_the_same_draft_and_publish_rules |
| TC-ADM-17 | FR-ADM-11 | 新建标签、改名、删除 | 成功；文章上显示新名称；删除后文章不再带这个标签 | 手工 / E1 | — |
| TC-ADM-18 | FR-ADM-12 | 把中文文章加进英文合集；编辑文章不传合集字段；删除合集；合集里有文章时改语言；slug 重复或格式错误 | 语言不一致返回 422；不传时留在原合集；删除合集后文章还在、移出合集；有文章时不能改语言；slug 重复 409、格式错误 422；后台列表包含空合集并按排序显示 | 自动 | B series › article_cannot_join_a_series_in_another_language；B series › update_without_series_fields_keeps_the_article_in_its_series；B series › deleting_a_series_keeps_its_articles；B series › series_language_cannot_change_while_it_has_articles；B series › series_slug_must_be_unique_and_well_formed；B series › author_list_includes_empty_series_in_sort_order |
| TC-ADM-19 | FR-ADM-13 | 修改简历的基本信息，增删一条经历、技能、教育 | 保存后简历页和首页头衔同步变化 | 手工 / E1 | — |
| TC-ADM-20 | FR-ADM-14 | 在后台改一篇已发布文章的标题，立刻打开 `admin.duole.vip` 上的文章页；未登录调用 `/api/revalidate` | 文章页立刻显示新标题；未登录返回 401 | 手工 / E1、E3 | — |
| TC-ADM-21 | NFR-SEC-04 | 不带 cookie 调用所有写接口；按 id 读草稿；调用已删除的多作者接口 | 写接口返回 401；访客按 id 读不到文章，作者可以；多作者接口不存在 | 自动 | B content › visitor_cannot_write_content；B content › only_the_author_can_write_content；B series › visitor_cannot_write_series；B slugs › visitor_cannot_open_an_article_by_id；B slugs › author_can_open_a_draft_by_id；B content › multi_author_endpoints_are_gone |

## 5. 好文共享（TC-SHR）

| 编号 | 需求 | 测试内容 | 预期结果 | 方式 / 环境 | 自动化测试 |
|---|---|---|---|---|---|
| TC-SHR-01 | FR-SHR-01 | 分别查看静态站和 `admin.duole.vip` 的导航；在服务器版打开 `/share/`；检查服务器版构建产物 | 只有静态站有"好文共享"；服务器版 `/share/` 是 404，构建产物里没有好文页面 | 手工 / E1、E2 | — |
| TC-SHR-02 | FR-SHR-02 | 打开 `/share-login/`，分别输入错误密码、连续快速尝试、在没配置密码的环境登录 | 页面只有版权提示和输入框，没有好文内容；分别提示密码不对（401）、尝试太多次（429）、还没有设置密码（503） | 手工 / E2、E3 | — |
| TC-SHR-03 | FR-SHR-03 | 未登录时：浏览器打开 `/share/` 和 `/share/<id>/`；curl 取 `/share/<id>/index.txt`、`/share/search-index.json`、带 RSC 头的请求 | 浏览器请求 302 到 `/share-login/?next=<原路径>`；其余返回 401 | 手工 / E2、E3 | — |
| TC-SHR-04 | FR-SHR-03、NFR-SEC-05 | 未登录时请求：`/SHARE/`、`//share/`、`/x/../share/`、`/%73hare/`、`/%2573hare/`、`/share%2F<id>%2F`、`/share%5C<id>`、`/%73hare/%ZZ` | 全部被锁住（302 或 401），没有一个返回好文内容 | 手工 / E2、E3 | — |
| TC-SHR-05 | FR-SHR-03、NFR-SEC-06 | 用 `/SHARE/__login`、`/%73hare/__login` 发送正确密码 | 不能登录，按普通路径被锁住；只有原样的 `/share/__login` 能登录（所以限速规则绕不过去） | 手工 / E2 | — |
| TC-SHR-06 | FR-SHR-02 | 登录时 `next` 分别是 `/share/<id>/`、`https://example.com/`、`//example.com/`、`/share/../admin/` | 第一种登录后回到该页；其余都回到 `/share/` | 手工 / E2 | — |
| TC-SHR-07 | FR-SHR-04 | 用共享密码登录、用作者密码以作者身份登录，查看 cookie；作者点退出 | 读者 cookie 30 天、作者 7 天，都是 HttpOnly、Secure、Path=/share；作者退出后变回读者身份 | 手工 / E2 | — |
| TC-SHR-08 | FR-SHR-04、NFR-SEC-05 | 用以下 cookie 访问：过期的；签名被改过一个字符的；改共享密码前签发的；伪造的 `owner.` 前缀 | 全部视为未登录 | 手工 / E2 | — |
| TC-SHR-09 | FR-SHR-04 | 把作者密码设成和共享密码相同，以作者身份登录 | 不能获得作者身份（视为没设作者密码） | 手工 / E2 | — |
| TC-SHR-10 | NFR-SEC-05 | 两个密码都没配置时访问 `/share/` | 一律锁住，登录接口返回 503 | 手工 / E2 | — |
| TC-SHR-11 | NFR-SEC-06 | 线上 10 秒内向 `/share/__login` 发 5 次错误密码 | 第 5 次起返回 429，约 10 秒后恢复 | 手工 / E3 | — |
| TC-SHR-12 | FR-SHR-02 | 对 `/share/__login` 发 GET；发 3 KB 的请求体；发不是 JSON 的请求体 | 405；413；400 | 手工 / E2 | — |
| TC-SHR-13 | FR-SHR-05 | 登录后打开列表 | 按批次分组，最新在上；每条有中文标题、英文好文的原标题、来源、作者、标签、一句话摘要、全文 / 仅摘要 / 论文摘要标记 | 手工 / E2 | — |
| TC-SHR-14 | FR-SHR-06 | 依次按每种来源类型和某个标签筛选，再组合 | 结果只含符合条件的好文，批次分组保持 | 手工 / E2 | — |
| TC-SHR-15 | FR-SHR-07 | 用只在好文正文里出现的词搜索；在全站搜索里搜同一个词 | 好文搜索能找到；全站搜索找不到 | 手工 / E2 | — |
| TC-SHR-16 | FR-SHR-08 | 打开英文好文，切换语言，刷新；打开论文、`summary_only`、`translation_failed` 的示例 | 默认中文，切换时网络面板没有新请求，刷新后保持选择；论文只有标题和摘要，有 arXiv 摘要页、HTML、PDF 三个链接；另外两种显示对应提示 | 手工 / E2 | — |
| TC-SHR-17 | FR-SHR-09 | 打开 X thread 示例 | 按帖子分开显示，每条可单独切换语言，头部有作者、@账号、互动数 | 手工 / E2 | — |
| TC-SHR-18 | FR-SHR-10 | 打开好文，点原文链接和目录；看底部；把一张图片地址改成不存在的再构建 | 原文链接新窗口打开；目录可跳转；底部有同批次上一篇 / 下一篇和版权提示；图片懒加载，失败的显示"图片无法加载" | 手工 / E2 | — |
| TC-SHR-19 | FR-SHR-11、NFR-SEC-08 | 在一份好文的正文里写 `<script>alert(1)</script>` 和 `<img src=x onerror=alert(1)>`，构建后打开 | 不弹窗，原样 HTML 没有被渲染成元素 | 手工 / E2 | — |
| TC-SHR-20 | FR-SHR-12 | 作者身份：收藏、取消收藏、刷新；读者身份：查看标记、按收藏筛选、点收藏按钮并输入作者密码 | 作者操作立即生效，刷新后保持；读者看得到标记和筛选；点按钮弹出解锁框，解锁成功后刚才的操作自动完成 | 手工 / E2 | — |
| TC-SHR-21 | FR-SHR-12 | 用读者 cookie 发 PUT / DELETE；对不是十六进制的 id 发请求；对收藏列表发 POST | 403；404；405 | 手工 / E2 | — |
| TC-SHR-22 | FR-SHR-12 | 收藏操作时让接口返回错误（停掉本地 D1）；没设作者密码时打开列表 | 按钮先变化再回滚并提示；没设作者密码时只显示已收藏的标记，没有可点的按钮 | 手工 / E2 | — |
| TC-SHR-23 | FR-SHR-13 | 准备：批次日期超过 6 个月的好文 A（未收藏）、B（已收藏）；标了 `hidden: true` 的 C（已收藏）；构建 | A 不上站；B 上站；C 不上站 | 手工 / E2 | — |
| TC-SHR-24 | FR-SHR-14 | 没有拉取好文时构建 | 用虚构示例构建，页面提示"现在显示的是示例数据" | 手工 / E2 | — |
| TC-SHR-25 | FR-SHR-15、NFR-PRV-01 | 登录后查看好文页的响应头；查看首页、博客列表、全站搜索 | 有 `Cache-Control: private, no-store` 和 `X-Robots-Tag: noindex`；公开页面里没有好文；好文 URL 只有不透明的 id | 手工 / E2、E3 | — |
| TC-SHR-26 | NFR-PRV-01 | 查看一次 `deploy-static` 的 Actions 日志 | 只有好文文件数，没有任何好文标题或正文 | 检查 / E5 | — |
| TC-SHR-27 | NFR-MNT-05、CON-06 | 博客侧：放一份头部缺字段或 `source_type` 取值错误的好文再构建；ai-daily 侧：运行写文件测试 | 博客构建失败，错误只写文件路径；ai-daily 的 13 篇示例全部合格，写回后博客读到的内容不变，博客会拒绝的文件 ai-daily 也拒绝写 | 自动 + 手工 / E2 | D site_writer › all_thirteen_samples_are_there_and_valid；D site_writer › writing_a_sample_back_gives_what_the_blog_reads_from_the_original；D site_writer › what_the_blog_would_refuse_is_refused |
| TC-SHR-28 | FR-SHR-16 | 作者身份：在列表和好文页各删除一篇（先取消一次再确认）、刷新、直接打开已删除的地址；读者身份：查看列表和好文页；用读者 cookie 发 PUT `/share/__removed/<id>`，对它发 DELETE，id 用非十六进制 | 取消时不变；确认后立即消失，篇数减少，刷新后不再出现，好文页回到列表；读者看不到删除按钮，也看不到已删除的好文；403；405；404 | 手工 / E2 | — |
| TC-SHR-29 | FR-SHR-16、FR-SHR-13 | 准备：`share-removed.json` 里有好文 A（未收藏）和 B（已收藏）；构建 | A、B 都没有页面，列表和私有搜索索引里也没有 | 手工 / E2 | — |
| TC-SHR-30 | FR-SHR-10、FR-SHR-03 | 没登录和带伪造 cookie 时，用各种路径写法（编码、大小写、双斜杠、`..`）请求 `/share/img/` 下的图片；登录后请求存在、不存在、扩展名不允许的图片；不绑定 R2 | 没登录一律 401，且不去读 bucket；登录后图片内容一致，类型由扩展名决定，只允许浏览器私有缓存；不存在或不合法 404；没绑定 503 | 自动 + 手工 / E2 | N share-images › without a valid cookie no image is read, however the path is written；N share-images › a reader gets the image, typed by its name and cached only in the browser；N share-images › anything that is not a stored image is refused |

## 6. AI 日报（TC-DLY）

| 编号 | 需求 | 测试内容 | 预期结果 | 方式 / 环境 | 自动化测试 |
|---|---|---|---|---|---|
| TC-DLY-01 | FR-DLY-01 | 检查 `daily.yml`；不带日期运行；`--dry-run` 分别在没有和有模型密钥时运行 | 定时 08:17（北京时间）、可手动、权限最小；默认日期是北京时间今天；试运行不推送、不写状态，有模型时把卡片 JSON 写到输出目录 | 自动 | D workflow › schedule_manual_trigger_and_permissions；D cli › default_push_date_is_today_in_beijing；D cli › dry_run_without_a_model_key_previews_and_touches_nothing；D cli › dry_run_with_a_model_writes_the_card_json |
| TC-DLY-02 | FR-DLY-02 | 推送日期 D 的窗口，包括跨月、跨年；发布时间缺失、在未来、比首次抓到晚一天以上 | 窗口为 [D-2 22:00, D-1 22:00)，左闭右开，按时刻比较；异常时间改用首次抓到的时间，从没抓到过的用现在 | 自动 | D window › 全部 10 个用例 |
| TC-DLY-03 | FR-DLY-03 | 每个信息源用录下来的真实页面解析；服务器错误、客户端错误、解析崩溃、未知抓取器、停用的源 | 每个源解析出正确的标题、链接、时间、摘要；5xx 重试最多 3 次，4xx 不重试；任何失败都变成失败结果而不是异常，其余源照常；停用的源不抓 | 自动 | D sources_base › 全部；D source_papers › 全部；D source_rss › 全部；D source_web › 全部 |
| TC-DLY-04 | FR-DLY-04 | URL 规范化；arXiv 各种链接；相似标题、相同 URL、相同 arXiv ID；已推送记录；重跑同一天；60 天清理 | 同一篇被合并，官方原文或论文优先；推过的被跳过；同一天重跑可以再推；超过 60 天的记录被清掉 | 自动 | D dedup › 全部；D pipeline › the_same_event_keeps_the_official_source；D pipeline › rerunning_the_same_day_can_push_the_same_articles_again |
| TC-DLY-05 | FR-DLY-05 | arXiv：在 / 不在 HF Daily Papers、命中 / 不命中关键词；HN：分数不够、与 AI 相关 / 无关；超过 150 篇 | 按规则保留或筛掉并写明理由；按来源优先级再按时间截断到 150 篇 | 自动 | D prefilter › 全部 |
| TC-DLY-06 | FR-DLY-06 | 打分：权重、分批、返回格式错误、模型报错；选取：分数线、分组上限、总数上限；好文章不足 8 篇 | 总分按权重计算；格式错误重试一次，仍失败的记为未打分；分数正好 6.5 入选；不用低分凑数；不超过分组和总数上限 | 自动 | D scoring › 全部；D pipeline › fewer_than_eight_good_articles_are_not_padded_with_low_scores |
| TC-DLY-07 | FR-DLY-07 | 摘要：正文可抓、不可抓、太长、失败 | 用正文前若干字生成；抓不到用原摘要；太长先改写一次，仍长就截断到 60 字；失败重试一次后用原摘要 | 自动 | D summarize › 全部 |
| TC-DLY-08 | FR-DLY-08 | 签名；日报、无更新、告警三种卡片；10 篇长标题 | 签名符合飞书文档算法；三种卡片格式正确，告警是红色；10 篇也不超过 20 KB；飞书返回错误码时报错，网络错误重试一次 | 自动 | D feishu › 全部；D render › daily_card_layout；D render › empty_day_card；D render › alert_cards_are_red；D render › ten_long_picks_fit_feishus_20kb_limit |
| TC-DLY-09 | FR-DLY-09 | 正常运行；推送失败 | 正常时先推送再写归档、状态和输出；归档含入选、全部被筛掉的候选和各源结果；推送失败时什么都不写，运行失败 | 自动 | D cli › run_pushes_then_writes_archive_state_and_github_outputs；D cli › a_failed_push_writes_nothing_and_fails_the_run；D render › archive_lists_every_dropped_candidate_in_collapsed_sections；D render › archive_source_table；D workflow › archive_and_state_are_committed_and_failures_alert |
| TC-DLY-10 | FR-DLY-10、NFR-AVL-03 | 部分源失败；全部源失败；模型完全不可用；部分批次没打上分；没有任何候选；运行失败 | 部分失败照常推送并在底部注明；全部失败和模型不可用发红色告警（全部失败时不调用模型）；没打上分的只归档不推送；没有候选发无更新卡片；运行失败时告警卡片带运行链接 | 自动 | D pipeline › partial_source_failure_still_pushes_and_names_the_failed_sources；D pipeline › all_sources_failing_sends_a_red_alert_and_never_calls_the_model；D pipeline › model_completely_unavailable_sends_a_red_alert；D pipeline › partly_unscored_batches_are_archived_not_pushed；D pipeline › no_candidates_at_all_is_an_empty_day_not_an_alert；D cli › alert_command_sends_a_red_card_with_the_run_link |
| TC-DLY-11 | FR-DLY-11、NFR-MNT-01 | 读取仓库里的配置文件；字段非法、权重对应未知维度 | 全部字段读出；非法配置被拒绝并说明原因 | 自动 | D config › 全部 |
| TC-DLY-12 | NFR-MNT-02 | 检查模块依赖 | 只有 `llm` 引用 OpenAI SDK；核心模块不读环境变量；告警命令只用标准库 | 自动 | D layering › 全部 |
| TC-DLY-13 | NFR-SEC-01 | 检查工作流 | 密钥和外部输入经环境变量传给脚本，不直接拼进命令；排队的运行取分支最新提交 | 自动 | D workflow › secrets_and_untrusted_input_go_through_the_environment；D workflow › checkout_takes_the_branch_tip_so_a_queued_run_sees_the_latest_state |

## 7. 好文流水线（TC-PIP）

| 编号 | 需求 | 测试内容 | 预期结果 | 方式 / 环境 | 自动化测试 |
|---|---|---|---|---|---|
| TC-PIP-01 | FR-PIP-01 | 日报运行后检查候选池；候选池配置损坏时运行日报 | 总分 ≥ 6.0 的进池且只进一次，已上站的不进；超过 9 天和已发布的被清掉；配置损坏时日报照常完成 | 自动 | D site_pool › pool_takes_scores_at_or_above_the_line_once_and_skips_articles_on_the_site；D site_pool › prune_keeps_pool_days_including_today_and_drops_published；D cli › run_adds_what_it_scored_to_the_site_pool；D cli › a_broken_site_config_never_fails_the_digest |
| TC-PIP-02 | FR-PIP-02 | 距上一批不足 3 天、满 3 天、强制；第一批时候选池不满 3 天；检查工作流 | 不足 3 天跳过且不写任何文件，强制时照常出批；第一批要等池满 3 天；`site.yml` 在日报之后运行，和日报同一并发组 | 自动 | D site_batch › not_due_is_skipped_and_force_runs；D site_batch › the_first_batch_waits_for_three_days_of_pool；D site_command › not_due_writes_nothing；D site_workflows › site_runs_daily_after_the_digest_and_shares_its_concurrency_group |
| TC-PIP-03 | FR-PIP-03 | 候选池里论文很多时粗选 | 按日报总分取前 30 篇，论文不超过 6 篇 | 自动 | D site_review › shortlist_takes_the_best_daily_scores_with_few_papers |
| TC-PIP-04 | FR-PIP-04 | 用录下来的真实页面抓全文；JS 空壳页、付费墙、请求失败、限流站点返回的空页；同一站点连续请求 | 转成保留代码、图片、链接（改为绝对地址）的 Markdown，去掉标题重复和"更多文章"；空壳页、付费墙、失败都算没抓到；空页 8 秒后重抓一次；同站请求有间隔；没抓到的不参加评审 | 自动 | D site_fulltext › 全部；D site_batch › articles_without_full_text_are_not_reviewed |
| TC-PIP-05 | FR-PIP-05 | 评审提示词；加权总分；返回格式错误；精选规则 | 提示词含评分标准和否决条件；总分在程序里按权重算；格式错误重试一次后放弃；否决、两条分数线、分组上限、批次上限依次生效；都不过线时选 0 篇 | 自动 | D site_review › 全部；D site_batch › veto_and_full_groups |
| TC-PIP-06 | FR-PIP-06、CON-07 | 一批里有英文文章、中文文章、论文 | 英文全文翻译；中文不翻译；论文只翻译标题和摘要 | 自动 | D site_batch › a_full_batch_english_chinese_and_paper；D site_fulltext › language |
| TC-PIP-07 | FR-PIP-07 | 含代码、链接、公式、图片的正文；模型丢了占位符；一块连续失败；单段连续失败 | 保护的内容原样保留；丢占位符时重试一次；整块失败就对半拆开；单段仍失败时整篇只发英文并标记 `translation_failed` | 自动 | D site_translate › 全部；D site_batch › translation_failure_publishes_english_only |
| TC-PIP-08 | FR-PIP-08、NFR-CST-02 | 本月用量已超预算时出批 | 剩下的篇目改为中文摘要（`summary_only`），卡片注明；用量按模型返回的 token 数累计，按月清零 | 自动 | D site_batch › budget_used_up_publishes_summary_only；D llm › reported_token_usage_is_added_up；D site_pool › state_due_and_monthly_tokens |
| TC-PIP-09 | FR-PIP-09 | 检查标签表；为英文文章生成标题和标签 | ai-daily 的标签表和博客一致；每篇 1–3 个标签；回答不完整时重试一次 | 自动 | D site_config › tags_match_the_blog_list；D site_translate › meta_for_an_english_article；D site_translate › meta_retries_an_incomplete_answer_then_raises |
| TC-PIP-10 | FR-PIP-10 | 写文件：中英两份、只有中文、`summary_only`、已标 `reviewed: true`、格式不合格 | 生成对应的 `.md` 和 `.en.md`；`reviewed: true` 的不覆盖；重写时保留 `hidden` 和原批次目录；不合格的拒绝写 | 自动 | D site_writer › 全部 |
| TC-PIP-11 | FR-PIP-11 | 出批后通知部署；dispatch 被拒绝；作者手改好文后推送 | 发出 `share-updated`；被拒绝时运行失败；手改推送触发 `share-notify.yml`，它不安装依赖；博客的 `deploy-static` 随后运行 | 自动 + 检查 / E5 | D site_command › notify_without_summary_only_dispatches；D site_command › a_refused_dispatch_fails；D site_workflows › share_notify_fires_on_edits_to_shared_articles_and_needs_no_install |
| TC-PIP-12 | FR-PIP-12 | 正常出批；0 篇过线；所有评审都失败 | 正常时写文件后通知部署并发卡片列出新好文；0 篇时发灰卡且不部署；评审全失败时发红卡、状态不变 | 自动 | D site_command › site_writes_articles_log_state_and_a_summary_then_notify_dispatches_and_sends_the_card；D site_command › empty_batch_sends_a_grey_card_and_does_not_deploy；D site_command › alert_summary_sends_a_red_card；D site_batch › model_failing_every_review_alerts_and_keeps_the_state |
| TC-PIP-13 | FR-PIP-13、NFR-OBS-02 | 出批后查看批次日志 | 有入选、否决、低于分数线的篇目和理由 | 自动 + 手工 / E4 | D site_command › site_writes_articles_log_state_and_a_summary_then_notify_dispatches_and_sends_the_card |
| TC-PIP-14 | FR-PIP-14 | 用 `--retranslate` 指定几篇，其中一篇 `reviewed: true` | 只重译指定篇目，英文取已有的 `.en.md`；`reviewed: true` 的跳过；不出新批次 | 自动 | D site_batch › retranslate_uses_the_english_file；D site_command › retranslate_skips_reviewed_articles |
| TC-PIP-15 | FR-PIP-02 | `--dry-run --pool <文件>` 运行 | 读指定的候选池，只写到输出目录，仓库不变 | 自动 | D site_command › dry_run_reads_another_pool_and_writes_only_to_out |

## 8. 部署与运维（TC-OPS）

| 编号 | 需求 | 测试内容 | 预期结果 | 方式 / 环境 | 自动化测试 |
|---|---|---|---|---|---|
| TC-OPS-01 | FR-OPS-01 | 检查 `deploy-static.yml`；推送到 main、手动运行、ai-daily 发 dispatch；两次几乎同时触发 | 四种触发方式都在（含每天 03:23 北京时间）；都能完成部署；第二次排队等第一次结束 | 检查 + 手工 / E5 | — |
| TC-OPS-02 | FR-OPS-02 | 把 `SERVER_API_BASE` 设成不存在的地址运行构建 | 每 5 秒重试，3 分钟后构建失败，提示检查 `SERVER_API_BASE` | 手工 / E5 | — |
| TC-OPS-03 | FR-OPS-03 | 有 `SHARE_CONTENT_TOKEN` 和没有时各运行一次 | 有 token 时拉取好文，日志只打印文件数，仓库没有新提交；没有时用示例构建 | 手工 / E5 | — |
| TC-OPS-04 | FR-OPS-04 | 配置了 `SHARE_FAVORITES_DB_ID` 但 token 没有 D1 读权限 | 读收藏步骤失败，部署停止，发告警；线上仍是上一版本 | 手工 / E5 | — |
| TC-OPS-05 | FR-OPS-05、NFR-OBS-01 | 手动运行并勾选 `test_alert` | 运行失败，飞书收到红色卡片，写明触发方式、提交、失败步骤和运行链接 | 手工 / E5；卡片内容和签名另有自动测试 | N feishu-alert › sign matches ai-daily's feishu.sign；N feishu-alert › failedStep names the first failed step and ignores skipped ones；N feishu-alert › card for a failed dispatch deploy；N feishu-alert › card for a cancelled run；N feishu-alert › send throws when Feishu refuses |
| TC-OPS-06 | FR-OPS-06 | 推送一个改动到 main | Vercel 和 Render 自动部署新版本 | 手工 / E3 | — |
| TC-OPS-07 | FR-OPS-07 | 在旧结构的数据库上启动；有空 slug 的文章时启动 | 自动加上语言、合集等新列；空 slug 按发布日期补上 | 自动 | B language › startup_upgrades_a_database_from_before_languages；B series › restart_adds_series_columns_to_an_existing_database；B slugs › restart_fills_in_blank_slugs_from_the_published_date |
| TC-OPS-08 | FR-OPS-08、NFR-PRT-01、NFR-PRV-03 | 运行 `export-production.ps1`；把导出还原到一个空的本地 PostgreSQL；让一张图片下载失败；把输出目录设在仓库里 | 生成 zip，内含数据库、图片和清单；还原后各表行数和清单一致；有图片失败时退出码 2；拒绝写进仓库 | 手工 / E1 | — |
| TC-OPS-09 | NFR-SEC-02 | 不设、设太短、设成示例值的 `SECRET_KEY`；不设 `DATABASE_URL`；用托管 PostgreSQL 的地址 | 前三种和没有数据库地址都拒绝启动；托管地址被转换成 asyncpg 格式；演示数据默认关闭；CORS 来源取自环境变量 | 自动 | B config › 全部 |
| TC-OPS-10 | NFR-PERF-01、NFR-AVL-01 | 在浏览器网络面板里浏览 `duole.vip` 各页面；后端休眠时再访问 | 没有任何请求发往后端；后端休眠不影响公开站 | 手工 / E3 | — |
| TC-OPS-11 | NFR-AVL-02 | 让一次部署失败；在 Cloudflare 回滚到上一次部署 | 失败时线上保持上一版本；回滚后立即生效 | 手工 / E3 | — |
| TC-OPS-12 | NFR-PERF-03 | 手动触发部署并计时 | 约 3 分钟上线 | 手工 / E5 | — |
| TC-OPS-13 | NFR-CAP-01 | 构建后统计 `apps/out/` 的文件数 | 低于 2 万 | 手工 / E2 | — |
| TC-OPS-14 | NFR-SEC-01、NFR-SEC-09、CON-03 | 在两个仓库的全部历史里搜索密钥特征；查看各 token 的权限 | 没有密钥值；部署 token 只有 Pages 编辑和 D1 读取，拉好文的 token 只读 ai-daily 一个仓库 | 检查 | — |
| TC-OPS-15 | NFR-ACC-01 | 在中国大陆网络下打开 `duole.vip` 的各页面 | 能打开（速度待实测） | 手工 / E3（待执行：开发机出口不在大陆，本地测试不算数） | — |

## 9. 用例统计

| 子系统 | 用例数 | 含自动化测试 | 仅手工 / 检查 |
|---|---|---|---|
| BLOG | 20 | 8 | 12 |
| ADM | 21 | 11 | 10 |
| SHR | 30 | 2 | 28 |
| DLY | 13 | 13 | 0 |
| PIP | 15 | 15 | 0 |
| OPS | 15 | 3 | 12 |
| 合计 | 114 | 52 | 62 |

好文共享的密码锁基本靠手工用例：中间件跑在 Cloudflare 的运行时里，自动化测试只覆盖图片接口（TC-SHR-30）。它是防泄露的关键，以后补前端测试时应该优先给它写（见 13 遗留课题）。

## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版 |
| 1.1 | 2026-12-19 | 补上部署告警脚本的 8 个 Node 测试（§2.3、TC-OPS-05） |
| 1.2 | 2026-12-29 | 新增 TC-SHR-28、29（删除好文） |
| 1.3 | 2026-12-29 | 新增 TC-SHR-30（好文图片） |
