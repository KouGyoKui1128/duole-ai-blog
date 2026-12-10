# 域名与 Cloudflare 配置记录

公开博客 `duole.vip` 的域名、DNS 和 Cloudflare Pages 是怎么配置的，以后改动或排查问题时照着这份看。2026-12-08 配置完成。

部署流程（GitHub Actions 怎么构建、上传）见 [DEPLOYMENT.md](DEPLOYMENT.md) 的"静态站"一节，设计背景见 [design/share.md](design/share.md) §3。

这个仓库是公开的，**这里不记任何密钥**。API token 只存在 GitHub Secrets 里。

## 总览

| 项目 | 现状 |
|---|---|
| 域名 | `duole.vip`，在腾讯云注册，已实名认证 |
| ICP 备案 | 不备案。网站不在大陆服务器上，国内访问会慢一些 |
| DNS | Cloudflare 免费版。NS：`ace.ns.cloudflare.com`、`arya.ns.cloudflare.com` |
| 公开博客 | Cloudflare Pages 项目 `duole-ai-blog`，Direct Upload（由 GitHub Actions 上传） |
| 访问地址 | `https://duole.vip`；`https://duole-ai-blog.pages.dev` 也能打开 |
| `www.duole.vip` | 301 跳转到 `https://duole.vip`，路径和参数保留 |
| 后台 | Vercel：`https://admin.duole.vip/admin/login`（2026-12-08 绑定）。旧地址 `https://duole-ai-blog.vercel.app` 仍可用，但国内打不开。这个域名的 `robots.txt` 禁止所有抓取 |
| 图片 | Cloudflare R2 bucket `duole-media`，公开地址 `https://img.duole.vip`（2026-12-10，见第十三节） |
| 后端 | Render：`https://duole-ai-blog-api.onrender.com`，没有改动 |

访问链路：

```
读者 → duole.vip（Cloudflare 节点）→ Pages 上的静态文件
                                    （页面、搜索索引、/media/ 下的图片）
www.duole.vip → Cloudflare 跳转规则 → duole.vip
```

公开页面不访问后端。后端只在 GitHub Actions 构建时被调用。

## 一、腾讯云：购买域名、实名认证

控制台：https://console.cloud.tencent.com/domain

1. 购买 `duole.vip`，购买页的选项：
   - **禁止转移锁**：开启。防止域名被恶意转到别的注册商。
   - **禁止更新锁**：购买时不开，因为后面要做实名认证、修改 DNS 服务器。这两步都已完成，现在可以开启。以后要改 DNS 服务器或域名信息时，先关掉它。
   - **自动续费**：可选。`.vip` 的续费价通常比首年贵，开之前先看续费价格。不开的话，到期前要自己手动续费，腾讯云会提前提醒。
   - **特惠包**：不用。
2. 用本人身份证做**域名实名认证**（2026-12-08 通过）。认证通过前，域名处于 serverHold 状态，无法解析。

域名实名认证和 ICP 备案是两回事。实名认证是所有域名都要做的，ICP 备案只有网站放在大陆服务器上时才需要。

## 二、Cloudflare：添加域名

控制台：https://dash.cloudflare.com

1. 注册账号，点 **Add a domain**，填 `duole.vip`。
2. 套餐选 **Free**。
3. **Import DNS records** 保持 Automatic。导入时没有任何记录，一开始是 0 条。
4. AI 爬虫设置（以后可以在域名的 **Security → Bots** 里修改）：

   | 选项 | 设置 | 说明 |
   |---|---|---|
   | I monetize pages that serve ads | 不勾 | 网站没有广告 |
   | Search（搜索引擎爬虫） | Allow | 作品集需要被搜索引擎收录 |
   | Training（AI 训练爬虫） | Block | 不允许拿文章训练模型 |
   | Agents / Personal Agents | Allow | 读者或招聘方可能让 AI 助手代为浏览 |
   | Enable Bot Preference Sync | 开启 | Cloudflare 自动生成 `robots.txt` |

   线上的 `https://duole.vip/robots.txt` 由 Cloudflare 生成，内容包括 `Content-Signal: search=yes,ai-train=no,use=reference`，以及对各个训练爬虫的 `Disallow: /`。以后如果网站自己加 `robots.txt`（比如好文共享要加 `Disallow: /share/`），Cloudflare 会把它的内容合并到网站的文件前面，加完后要打开线上的 `robots.txt` 确认两部分都在。

## 三、腾讯云：把 DNS 服务器改成 Cloudflare

1. 在腾讯云打开 `duole.vip` 的**管理**页面，确认 **DNSSEC 是关闭的**。如果开着，Cloudflare 接管后解析会失败。
2. **DNS 服务器** → 修改 → 选**自定义 DNS**：
   - 删掉原来的 `specify.dnspod.net`、`aldrich.dnspod.net`
   - 填入 `ace.ns.cloudflare.com`、`arya.ns.cloudflare.com`
3. 回到 Cloudflare，点 **I updated my nameservers**，等状态变成 **Active**（2026-12-08 已生效）。
4. Cloudflare 页面上推荐的 "Only allow Cloudflare IP addresses at your origin" 不用管。我们没有自己的服务器，网站直接放在 Pages 上。

DNS 改到 Cloudflare 之后，**腾讯云 DNSPod 里的解析记录不再起作用**，所有 DNS 记录都在 Cloudflare 里管理。

## 四、Cloudflare：创建部署用的 API token

在 Cloudflare 右上角头像 → **My Profile** → **API Tokens** → **Create Token** 创建。

| 项目 | 设置 |
|---|---|
| 名称 | `duole-ai-blog-token` |
| 方式 | **Start from scratch**（Custom），不要用模板，模板给的权限太多 |
| 权限 | **Account → Cloudflare Pages → Edit**。开通好文收藏时再加一项 **Account → D1 → Read**（见第十四节） |
| 账号范围 | All accounts（目前只有一个账号，效果相同） |
| IP 限制 | 不限制。GitHub Actions 每次运行的 IP 都不一样 |
| 有效期 | No expiration |

创建时摘要页只有 "Cloudflare Pages: Edit" 一项。这个 token **不能改 DNS**，所以绑定域名、修改 DNS 记录都要在控制台里手动操作。

token 只显示一次，复制后直接填进 GitHub（见下一节），不要保存在别处，也不要发给别人。

**更换 token**：在 API Tokens 页面 Roll（重新生成）或删掉旧的、新建一个，然后在 GitHub 里更新 `CLOUDFLARE_API_TOKEN`。旧 token 失效后部署会失败，但已经上线的网站不受影响。

## 五、GitHub：添加 Secrets

在仓库的 **Settings** → **Secrets and variables** → **Actions** → **New repository secret** 中添加：

| 名称 | 内容 | 在哪里找 |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | 上一节创建的 token | 只在创建时显示一次 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID（32 位字母和数字） | 后台网址 `dash.cloudflare.com/` 后面那一段；或者域名 Overview 页右侧 **API** 区域的 **Account ID**（不是 Zone ID） |
| `SERVER_API_BASE` | `https://duole-ai-blog-api.onrender.com/api/v1` | 后端地址 |

好文共享上线时还要加的 Secrets（`SHARE_CONTENT_TOKEN`、`FEISHU_WEBHOOK_URL`、`FEISHU_WEBHOOK_SECRET`）见 share.md §3.3，现在不用加。

## 六、第一次部署（自动完成）

工作流 `.github/workflows/deploy-static.yml` 第一次运行（2026-12-08）时，用上面的 token 自动创建了 Pages 项目 `duole-ai-blog`，生产分支为 `main`，然后上传了网站。不需要在 Cloudflare 里手动建项目。

部署结果可以在两个地方查看：

- GitHub 仓库 → **Actions** → **deploy-static**：每次运行的日志
- Cloudflare → **Workers & Pages** → **duole-ai-blog** → **Deployments**：每次上传的版本。点某个旧版本的 **Rollback**，可以立即退回那个版本

## 七、Cloudflare：把 duole.vip 绑到 Pages

1. **Workers & Pages** → **duole-ai-blog** → **Custom domains** → **Set up a custom domain**。
2. 填 `duole.vip` → **Continue** → **Activate domain**。
3. Cloudflare 自动添加 DNS 记录，并签发 HTTPS 证书。状态变成 **Active** 后就能访问。

## 八、Cloudflare：www 跳转和强制 HTTPS

**1. 给 www 加 DNS 记录**（在域名的 **DNS** → **Records** 里）

`www.duole.vip` 必须有一条**开启代理（橙色云朵）**的记录，下面的跳转规则才能生效。记录的值是多少不重要，因为请求会在 Cloudflare 上被跳走，不会真正发到这个地址。常用的写法是 `AAAA` / `www` / `100::`。

**2. 跳转规则**（在域名的 **Rules** → **Overview** → **Templates** 里选 **Redirect from WWW to Root**）

| 项目 | 设置 |
|---|---|
| 匹配方式 | Wildcard pattern |
| Request URL | `https://www.*` |
| Target URL | `https://${1}` |
| 状态码 | 301 |
| Preserve query string | 勾选 |

保存时如果提示 "This rule may not apply to your traffic"，说明 Cloudflare 没识别出 www 记录。已经按上一步加好橙色云朵记录的话，选 **Ignore and deploy rule anyway**。

**3. Always Use HTTPS**（在域名的 **SSL/TLS** → **Edge Certificates** 里）：开启。

跳转规则只匹配 `https://www.`，所以 `http://www.duole.vip` 要先经过这一项跳到 `https://www.duole.vip`，再跳到 `https://duole.vip`。

## 九、当前的 DNS 记录

| 类型 | 名称 | 指向 | 代理 | 来源 |
|---|---|---|---|---|
| CNAME | `duole.vip` | `duole-ai-blog.pages.dev` | 橙色 | 绑定 Pages 时自动添加，不要手动改 |
| AAAA（或你实际填写的类型） | `www` | `100::`（或你实际填写的值） | 橙色 | 手动添加，只给跳转规则用 |
| CNAME | `admin` | Vercel 给的 `<一串字符>.vercel-dns-017.com` | **灰色（DNS only）** | 2026-12-08 手动添加。开代理会和 Vercel 的证书冲突 |

以后计划添加的记录（见 share.md §3.1）：

| 名称 | 指向 | 代理 | 时间 |
|---|---|---|---|
| `img.duole.vip` | R2 bucket 的自定义域名（在 R2 设置里添加，自动建记录） | 由 R2 管理 | 2026-12-10 已添加 |

## 十、后台域名 `admin.duole.vip`（2026-12-08）

1. Vercel → 项目 duole-ai-blog → **Settings** → **Environments** → **Production** → **Domains** → **Add Domain**，填 `admin.duole.vip`，选 **Connect to an environment → Production**
2. Cloudflare → duole.vip → **DNS** → **Records**，按 Vercel 的提示添加 CNAME `admin`，代理状态选 **DNS only**
3. Vercel 自动签发 Let's Encrypt 证书。刚签发的几分钟里，部分请求会出现 TLS 握手失败，等一会儿就好

后台通过自己的 `/api/v1` 转发访问后端，登录 cookie 只属于当前域名，所以换域名不需要改代码或后端的 CORS。换到新域名后要重新登录一次。

## 十一、日常操作

**在后台发了文章，想让静态站马上更新**

GitHub 仓库 → **Actions** → **deploy-static** → **Run workflow**，大约 3 分钟上线。不手动运行的话，每天北京时间 03:23 会自动更新一次，向 `main` 推送代码时也会自动部署。

**部署失败**

GitHub 会发邮件通知。打开 Actions 里失败的那次运行查看日志，常见原因：

- Render 后端 3 分钟内没唤醒：重新运行一次
- token 失效或被删：按第四节重新创建，更新 GitHub Secret

部署失败时，线上网站保持上一次成功的版本，不会出错。

**检查线上状态**

```powershell
curl.exe -s -o NUL -w "%{http_code}`n" https://duole.vip/
curl.exe -s -o NUL -w "%{http_code} %{redirect_url}`n" https://www.duole.vip/blog/
nslookup duole.vip 223.5.5.5
```

第一条应返回 `200`；第二条应返回 `301 https://duole.vip/blog/`；第三条用阿里的公共 DNS 查询，应返回 Cloudflare 的 IP（`104.21.x.x`、`172.67.x.x`）。

国内的实际打开速度，要用国内网络或 17ce.com、boce.com 这类测速网站来测。

**续费**

记得在域名到期前续费：到期日 ______（在腾讯云域名控制台查看后填写）。域名过期后网站会直接打不开。

## 十二、还没做的（按 share.md 的排期）

| 事项 | 在哪里操作 | 时间 |
|---|---|---|
| 断开并删除 Vercel Blob，同时删掉静态构建里复制 Blob 图片的代码 | Vercel 项目的 Storage；`apps/scripts/build-static.mjs` 和 `apps/lib/build-mode.ts` | 2026-12-24 之后（迁移后观察两周） |

## 十三、图片存储 R2（2026-12-10）

| 项目 | 设置 |
|---|---|
| bucket | `duole-media`，Standard 存储，不设 jurisdiction |
| 公开地址 | Settings → Custom Domains：`img.duole.vip`。r2.dev 地址保持关闭 |
| CORS | 只允许 `https://admin.duole.vip` 和 `http://localhost:3000` 用 PUT，允许的请求头是 `Content-Type` 和 `Cache-Control` |
| 密钥 | R2 的 API token，权限 Object Read & Write，只限 `duole-media`。填在 Vercel 的环境变量和本机的 `apps/.env.local` |

上传时，后台先向 Vercel 上的 `/api/uploads` 要一个 5 分钟有效的地址，浏览器再把图片直接传到 `<账号 ID>.r2.cloudflarestorage.com`。图片类型和大小都签在地址里，不符的会被 R2 拒绝。所以要从 `admin.duole.vip` 进后台上传，旧的 `vercel.app` 地址不行。

**更换密钥**：在 R2 → Overview → API Tokens 里新建一个，更新 Vercel 和 `apps/.env.local`，重新部署 Vercel，确认能上传后再删旧的。

**迁移旧图片**：2026-12-10 已完成，9 张图片全部迁到 R2，数据库里没有 Blob 地址了。当时的做法是先备份，再依次运行下面的命令。第二条只查看，不做改动；第三条复制图片并修改数据库。

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-production.ps1
node apps\scripts\migrate-images-to-r2.mjs
node apps\scripts\migrate-images-to-r2.mjs --apply
```

脚本不删除 Blob 里的图片。改数据库之前会在备份目录里生成 `undo-r2-migration-<时间>.sql`，需要撤销时用 `psql` 对线上库运行它。迁移后运行一次 `deploy-static`，静态站才会用上新地址。

## 十四、好文收藏（D1 和作者密码）

收藏的好文永久留在站上，只有用作者密码登录才能收藏（设计见 share.md §5.6）。2026-12-10 已按下面的步骤配置：

1. **建数据库**：Cloudflare → **Storage & Databases** → **D1** → **Create**，名称 `duole-share`。建好后记下 **Database ID**。不用建表，网站会自动建
2. **绑定到网站**：**Workers & Pages** → `duole-ai-blog` → **Settings** → **Bindings** → **Add** → **D1 database**，Variable name 填 `SHARE_DB`，数据库选 `duole-share`
3. **设作者密码**：同一个 Settings 页的 **Variables and Secrets** → **Add**，类型选 **Secret**，名称 `SHARE_OWNER_PASSWORD`。至少 12 位，随机生成，**不能和 `SHARE_PASSWORD` 相同**，不给任何人
4. **给部署 token 加权限**：**My Profile** → **API Tokens** → `duole-ai-blog-token` → **Edit**，加一项 **Account → D1 → Read** 后保存。token 的值不变，GitHub 里不用改
5. **GitHub 加 Secret**：名称 `SHARE_FAVORITES_DB_ID`，内容是第 1 步的 Database ID。漏了这一步，收藏按钮能用，但收藏的好文满 6 个月还是会下线
6. **重新部署**：Actions → **deploy-static** → **Run workflow**。"Fetch the 好文共享 favourites" 这一步应显示"好文收藏: 0 篇"
7. **重新登录**：打开 `https://duole.vip/share-login/`，输入作者密码。之前用共享密码登录过的浏览器也要这样做一次，才会出现收藏按钮

第 2、3 步的设置要重新部署后才生效。
