# 15 User Manual

| Item | Content |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-15 |
| Version | 1.1 |
| Date | 2026-12-20 |
| Chinese original | [../zh/15-user-manual.md](../zh/15-user-manual.md) |

> For the author: writing articles, managing content, reading and favouriting shared articles, and reading the digest. It corresponds to the "software user manual" in GB/T 8567. Deployment and troubleshooting are in [11 Deployment Guide](11-deployment-guide.md) and [12 Operations Manual](12-operations-manual.md). Screen layouts are in [06 UI Design](06-ui-design.md); IDs such as A01 or S02 in brackets refer to the screens there. The interface is in Chinese, so button and field names are given in Chinese with a translation.

## 1. Three things to know first

1. **The admin is at `https://admin.duole.vip`.** Do not use the old `vercel.app` address: image uploads fail there, and it is blocked in mainland China.
2. **An article published in the admin appears on `duole.vip` only after the public site is rebuilt.** That happens automatically at 03:23 Beijing time each day (in practice often hours later); to publish at once, run the deployment by hand (§4).
3. **Shared reading has two passwords.** The shared password is for friends; the author's password is yours alone, and only it can favourite and delete.

## 2. Signing in to the admin

1. Open `https://admin.duole.vip/admin/login` (A01), enter email and password, click 登录 (sign in).
2. The back end sleeps when idle, so the first sign-in can take nearly a minute. If it times out, click again.
3. A sign-in lasts 7 days; sign in again after that.

After signing in you see the dashboard (A02); the sidebar on the left leads to 文章 (articles), 合集 (series), 项目 (projects), 标签 (tags), 简历 (resume) and 修改密码 (change password). 返回网站 (back to site) at the bottom returns to `duole.vip`.

**Changing the password** (A10): enter the current password and the new one twice. The new password needs at least 8 characters; 12 or more is recommended. Changing `AUTHOR_PASSWORD` on Render does not change it; only this page does.

## 3. Writing an article

### 3.1 Creating

Articles → new (A04), then fill in:

| Field | Notes |
|---|---|
| Title | Required. Shown as the page's main heading |
| Language | Chinese or English. An English article is an independent original, not a translation of a Chinese one |
| slug | The last part of the address, for example `agent-concept` → `duole.vip/blog/agent-concept/`. Lowercase letters, digits and hyphens only. **Leave it empty to generate one** (`post-<date>-<random>`). A duplicate is reported |
| Publish date | `YYYY-MM-DD`. If empty when publishing, today is used |
| Summary | Shown in lists and under the title |
| Tags | Several allowed; create tags on the tags page first |
| Series | Optional. Only series in the same language can be chosen; leave "part number" empty to append to the end |
| Reading time | Minutes, shown in lists and on the article page |

### 3.2 Editing the text

- The text is Markdown. The toolbar has second- and third-level headings, bold, italic, strikethrough, quote, inline code, code block, link, numbered and bulleted lists; `Ctrl+B` for bold, `Ctrl+I` for italic.
- Click 预览 (preview) to see it exactly as it will look live; click 编辑 (edit) to go back.
- **Headings**: the article title is already the page's largest heading, so start the text at `##`. If the text uses `#`, every heading is moved down one level, so the difference between `#` and `##` is kept. A first `#` heading that just repeats the title is removed.
- **Coloured text and a little HTML**: `<span style="color:red">text</span>` or `<font color="red">text</font>` colours text, adjusted to stay readable in both themes; `<u>`, `<mark>`, `<sup>` and `<sub>` also work. Any other HTML is removed.
- **Tables and code blocks** are supported; code blocks get a copy button on the live site.

### 3.3 Inserting images

1. Put the cursor where the image should go.
2. Type a caption into the toolbar's 图片说明 (image caption) box (used as the image's alternative text; the file name is used if empty).
3. Click 上传 (upload) and choose the image: jpg, png, webp or gif, **at most 5 MB**.
4. Once uploaded, the image's Markdown is inserted at the cursor position.

If the upload fails: make sure the admin was opened at `admin.duole.vip`; compress images that are too large.

### 3.4 Saving and publishing

| Button | Result |
|---|---|
| 发布 (publish) | Saves and publishes. Visible at once on the admin's own build of the site; on `duole.vip` after the next build (§4) |
| 保存草稿 (save draft) | Visible only to you |
| 取消 (cancel) | Discards changes and returns to the list |

In the article list (A03), each article can be edited, published / turned back into a draft, or deleted. Deleting asks for confirmation first and **cannot be undone**.

## 4. Getting changes onto duole.vip at once

1. Open the duole-ai-blog repository on GitHub → **Actions** → choose **deploy-static** on the left.
2. Click **Run workflow** on the right, tick nothing, then click the green **Run workflow**.
3. Refresh `duole.vip` about 3 minutes later.

If it fails, the Feishu group gets a red card; see 12 §8. Without a manual run, the change still goes live at the next automatic build.

## 5. Managing other content

| Content | Where | Notes |
|---|---|---|
| Series (A06) | Sidebar 合集 | Title, slug, language, summary and sort order (position in the series list). An article belongs to at most one series, in the same language. An article's position in its series is set in the article editor |
| Projects (A07) | Sidebar 项目 | Title, slug, summary, body, cover (uploaded image), tech stack, repository and demo links, public or not |
| Tags (A08) | Sidebar 标签 | Name, slug, colour. Deleting a tag does not delete articles |
| Resume (A09) | Sidebar 简历 | Name, headline, introduction, email, GitHub, website, plus three lists: work experience, skills, education. The home page headline comes from here too |

Every delete asks for confirmation first. Projects and resume are still empty on the live site and should come first for the portfolio (13 §10).

## 6. Shared reading

### 6.1 Signing in

1. Open `https://duole.vip/share/`; it sends you to the password page (S01).
2. Enter the password and click 进入 (enter). With the shared password you stay signed in for 30 days; with the author's password, for 7 days.
3. If it says 尝试太多次 (too many attempts), wait 10 seconds and retry.

**Giving friends access**: give them only the shared password, never the author's. To withdraw everyone's access, change the shared password (12 §3.6); everyone who signed in with it must enter the new one.

### 6.2 Reading

- **List** (S02): grouped by batch, newest first. Filter by source (papers, lab blogs, Hacker News, Chinese communities) and tag, or search shared articles; the 收藏 (favourites) button shows favourites only.
- **Article page** (S03): a prominent link to the original at the top. English articles show the Chinese translation by default and can switch to the English original; the choice is remembered. Papers have only the abstract and arXiv links. If the full text could not be fetched, the page says so and points to the original.

### 6.3 Favourites

Favourites stay on the site for good; the rest go offline 6 months after they were added.

- Signed in with the **author's password**, click the bookmark at the top right of any article to favourite or unfavourite it; the change is immediate. The list header shows 博主身份 · 退出 (author · sign out); 退出 returns you to an ordinary reader.
- Signed in with the shared password, clicking a bookmark opens an unlock box; enter the author's password to unlock and finish the click.
- Friends signed in with the shared password see your favourites but cannot change them.

### 6.4 Deleting a poor shared article

Signed in with the **author's password**, every article has a bin button to the left of the bookmark, and the article page has a 删除 (delete) button at the top. After you confirm:

- The article disappears at once from the list, search and favourites, for your friends too, and is never picked again. Favourites can be deleted as well.
- No bin button means you are an ordinary reader at the moment: sign in again with the author's password, or click any bookmark to unlock.
- The page cannot bring it back. If you deleted the wrong one, restore it in the Cloudflare dashboard as described in 12 §3.4.

### 6.5 Editing or taking down a shared article

The files are under `site/share/` in the ai-daily repository; the format is in `docs/design/share.md` §6.

| Task | What to change |
|---|---|
| Fix a translation | Edit the text in the file and set `reviewed` to `true` (never overwritten afterwards) |
| Stop showing it (for example at the original author's request) | Set `hidden` to `true` |
| Retranslate some articles | ai-daily → Actions → site → Run workflow, with `retranslate` = article IDs separated by spaces |
| A batch now instead of waiting 3 days | Same, ticking `force` |

Push to `master`; the change is live a few minutes later.

## 7. AI Daily

### 7.1 Reading the cards

The Feishu group gets cards like these:

| Card | Meaning | What to do |
|---|---|---|
| 🤖 AI 日报 (blue) | The day's picks, each with a one-line Chinese summary and a link. Sources that failed are noted at the bottom | Read |
| 🤖 AI 日报 · 今日无高质量更新 (grey) | Nothing passed the threshold | Nothing |
| ⚠️ 运行失败 (red) | Something went wrong | Follow the card, or see 12 §8 |
| 📚 好文共享已更新 · N 篇 | A new batch of shared articles is live, with a link | Read |
| 📚 好文共享 · 本批无新好文 (grey) | Nothing in this batch passed | Nothing |

**Late cards are normal**: GitHub's schedule is often hours late, so the digest usually arrives in the afternoon or evening, and occasionally a day gets none (12 §1.2). If nothing has arrived by 23:00, run it by hand (§7.2).

The full selection record for each day, including rejected candidates and why, is in `archive/YYYY/MM/YYYY-MM-DD.md` in the ai-daily repository.

### 7.2 Sending or re-running a day

ai-daily → **Actions** → **daily** → **Run workflow**, with `date` set (for example `2026-12-15`), or empty for today. A card for that day is posted again. For dates long past, some sources no longer list that day's articles, so the result is smaller.

### 7.3 Tuning the selection

If the digest's picks seem shallow or too few, edit ai-daily's `config/scoring.toml` (threshold, picks per day, focus and so on); the shared-article criteria are in `config/site.toml`. Commit and that is it; no code changes. ai-daily's README explains each setting. Read a few days of "rejected candidates" in the archives before deciding what to change.

## 8. FAQ

| Question | Answer |
|---|---|
| I published an article but it is not on `duole.vip` | The site has not been rebuilt; run it by hand as in §4 |
| The admin is slow / the first sign-in times out | The back end is asleep; wait a minute and retry |
| Image upload fails | Use `admin.duole.vip`; keep images at most 5 MB, jpg/png/webp/gif |
| Saving says the slug is wrong | Lowercase letters, digits and hyphens only, unique among articles; leave it empty if unsure |
| I cannot choose a series for an article | The series and the article must be in the same language |
| No favourite button in shared reading | Sign in with the author's password (§6.3) |
| No delete button in shared reading | Only shown to the author: sign in with the author's password, or click any bookmark to unlock (§6.4) |
| A friend cannot get into shared reading | Check you gave the shared password; if you just changed it, send them the new one |
| No digest today | Most likely GitHub's schedule is late; check in the evening, and run it by hand as in §7.2 if nothing has come by 23:00 |

## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-20 | First edition |
| 1.1 | 2026-12-29 | Added §6.4 on deleting shared articles; the old §6.4 is now §6.5 |
