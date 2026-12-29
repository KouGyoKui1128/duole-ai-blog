import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { MarkdownContent } from "@/components/blog/markdown-content"
import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { FavoriteButton, LeaveWhenRemoved, RemoveButton } from "@/components/share/favorites"
import { LangPane, LangSwitch, ReaderRail, ReaderSheet, ShareReader, ThreadPost, type ReaderHeading } from "@/components/share/share-reader"
import { extractHeadings } from "@/lib/markdown"
import {
  batchNeighbours,
  COPYRIGHT_NOTICE,
  formatCount,
  formatShareDay,
  getShareArticle,
  KIND_LABELS,
  shareStaticIds,
  SOURCE_TYPE_LABELS,
  threadPosts,
  type ShareArticle,
} from "@/lib/share"

interface Props {
  params: Promise<{ id: string }>
}

export function generateStaticParams() {
  return shareStaticIds()
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getShareArticle((await params).id)
  return article ? { title: article.title } : {}
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : Array.from(name)[0] ?? "?").toUpperCase()
}

/** arXiv's abstract, HTML and PDF pages share a path apart from the first segment. */
function paperLinks(url: string) {
  const swap = (to: string) => (url.includes("/abs/") ? url.replace("/abs/", `/${to}/`) : null)
  return [
    { label: "arXiv 摘要页", href: url },
    { label: "HTML 全文", href: swap("html") },
    { label: "PDF", href: swap("pdf") },
  ].filter((link): link is { label: string; href: string } => link.href !== null)
}

function ReadOriginal({ article, className = "btn solid" }: { article: ShareArticle; className?: string }) {
  return (
    <a className={className} href={article.url} target="_blank" rel="noopener noreferrer">
      阅读原文 ↗
    </a>
  )
}

function Body({ article }: { article: ShareArticle }) {
  const md = (content: string, lang: "zh" | "en") => (
    <MarkdownContent content={content} language={lang} id={`prose-${lang}`} externalImages />
  )

  if (article.kind === "summary_only") {
    return (
      <>
        <div className="sh-callout" role="note">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v6M12 7.5v.3" />
          </svg>
          <span>正文没能自动抓取，以下是摘要，请阅读原文了解全部内容。</span>
        </div>
        <div className="prose">
          <p>{article.zh ?? article.summary}</p>
        </div>
        <p style={{ marginTop: 32 }}>
          <ReadOriginal article={article} className="btn solid sh-big" />
        </p>
      </>
    )
  }

  if (article.kind === "abstract") {
    const pane = (lang: "zh" | "en", text: string) => (
      <LangPane lang={lang}>
        {md(`## ${lang === "zh" ? "摘要" : "Abstract"}\n\n${text}\n\n## ${lang === "zh" ? "论文链接" : "Links"}`, lang)}
        <div className="sh-plinks">
          {paperLinks(article.url).map((link) => (
            <a key={link.label} className="btn" href={link.href} target="_blank" rel="noopener noreferrer">
              {link.label} ↗
            </a>
          ))}
        </div>
        {article.arxiv ? (
          <p className="sh-pid sh-mono">
            arXiv:{article.arxiv.id}
            {article.arxiv.category ? ` · ${article.arxiv.category}` : ""}
            {article.arxiv.submitted ? ` · ${formatShareDay(article.arxiv.submitted)}提交` : ""}
          </p>
        ) : null}
      </LangPane>
    )
    return (
      <>
        {article.zh ? pane("zh", article.zh) : null}
        {article.en ? pane("en", article.en) : null}
      </>
    )
  }

  if (article.sourceType === "x") {
    const zh = threadPosts(article.zh)
    const en = threadPosts(article.en)
    const posts = zh.length > 0 ? zh : en
    return (
      <div>
        {posts.map((post, i) => (
          <ThreadPost
            key={i}
            id={`p${i + 1}`}
            index={i + 1}
            total={posts.length}
            zh={md(zh[i] ?? post, "zh")}
            en={en[i] ? md(en[i], "en") : null}
          />
        ))}
      </div>
    )
  }

  return (
    <>
      {article.zh ? <LangPane lang="zh">{md(article.zh, "zh")}</LangPane> : null}
      {article.en ? <LangPane lang="en">{md(article.en, "en")}</LangPane> : null}
    </>
  )
}

function tableOfContents(article: ShareArticle): Record<"zh" | "en", ReaderHeading[]> {
  if (article.kind === "summary_only") return { zh: [], en: [] }
  if (article.kind === "abstract") {
    return {
      zh: [{ id: "摘要", text: "摘要", level: 2 }, { id: "论文链接", text: "论文链接", level: 2 }],
      en: [{ id: "abstract", text: "Abstract", level: 2 }, { id: "links", text: "Links", level: 2 }],
    }
  }
  if (article.sourceType === "x") {
    const posts = threadPosts(article.zh ?? article.en)
    const entries = posts.map((post, i) => ({ id: `p${i + 1}`, text: `${i + 1}. ${post.replace(/[`*_#>]/g, "").slice(0, 18)}…`, level: 2 as const }))
    return { zh: entries, en: entries }
  }
  return { zh: extractHeadings(article.zh ?? ""), en: extractHeadings(article.en ?? "") }
}

export default async function ShareArticlePage({ params }: Props) {
  const article = await getShareArticle((await params).id)
  if (!article) notFound()

  const { previous, next } = await batchNeighbours(article)
  const bilingual = article.zh !== null && article.en !== null
  const batchLabel = formatShareDay(article.batch) ?? article.batch
  const published = formatShareDay(article.publishedAt)
  const source = { sourceName: article.sourceName, author: article.author, published, batch: batchLabel, url: article.url, host: article.host }
  const meta = [article.author, article.sourceName, published ? `原文发布于 ${published}` : null, `收录于 ${batchLabel}批次`].filter(Boolean).join(" · ")

  return (
    <>
      <Header />
      <LeaveWhenRemoved id={article.id} />
      {article.translationFailed ? (
        <div className="sh-fbar" role="status">
          <div className="wrap">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7.5v5.5M12 16.2v.3" />
            </svg>
            <strong>翻译失败，仅显示原文</strong>
            <span>翻译服务这次没有返回结果，下一批收录时会自动重试</span>
          </div>
        </div>
      ) : null}
      <ShareReader bilingual={bilingual} only={article.zh ? "zh" : "en"} toc={tableOfContents(article)} tocTitle={article.sourceType === "x" ? "帖子" : "目录"}>
        <main className="sh-ag">
          <header className="sh-ah" id="share-top">
            <Link className="sh-back" href="/share/">
              ← 好文共享
            </Link>
            <div className="sh-akind">
              <span className="sh-tag">{KIND_LABELS[article.kind]}</span>
              <span>{SOURCE_TYPE_LABELS[article.sourceType]}</span>
            </div>
            <h1 className="serif sh-at" lang={article.zh ? "zh-CN" : "en"}>
              {article.title}
            </h1>
            {article.titleOriginal ? (
              <p className="sh-aen" lang="en">
                {article.titleOriginal}
              </p>
            ) : null}
            {article.x ? (
              <div className="sh-xau">
                <span className="sh-av" aria-hidden="true">
                  {initials(article.x.name)}
                </span>
                <div>
                  <div className="sh-xn">{article.x.name}</div>
                  <div className="sh-xh">@{article.x.handle}</div>
                </div>
                <div className="sh-xs">
                  {formatCount(article.x.likes)} 赞 · {formatCount(article.x.reposts)} 转推
                  {article.x.replies !== null ? ` · ${formatCount(article.x.replies)} 回复` : ""}
                </div>
              </div>
            ) : null}
            <p className="sh-ameta">{meta}</p>
            {article.tags.length > 0 ? (
              <div className="sh-atags">
                {article.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            ) : null}
            <div className="sh-aact">
              <ReadOriginal article={article} />
              <FavoriteButton id={article.id} title={article.title} variant="full" />
              <RemoveButton id={article.id} title={article.title} variant="full" />
              <LangSwitch className="sh-hseg" />
            </div>
          </header>

          <div className="sh-ab">
            <Body article={article} />
          </div>

          <ReaderRail source={source} />

          <div className="sh-af">
            <figure className="sh-notice">
              <figcaption>版权说明</figcaption>
              <blockquote>{COPYRIGHT_NOTICE}</blockquote>
            </figure>
            <div className="sh-ro">
              <ReadOriginal article={article} />
              <span>{article.host}</span>
            </div>
            <nav className="sh-pn2" aria-label="同一批次的其他好文">
              {previous ? (
                <Link href={`/share/${previous.id}/`} rel="prev">
                  <span className="sh-mono">← 上一篇 · {batchLabel}批次</span>
                  <span className="serif">{previous.title}</span>
                </Link>
              ) : (
                <div>
                  <span className="sh-mono">← 上一篇</span>
                  <span className="serif off">这是本批次的第一篇</span>
                </div>
              )}
              {next ? (
                <Link href={`/share/${next.id}/`} rel="next">
                  <span className="sh-mono">下一篇 →</span>
                  <span className="serif">{next.title}</span>
                </Link>
              ) : (
                <div>
                  <span className="sh-mono">下一篇 →</span>
                  <span className="serif off">这是本批次的最后一篇</span>
                </div>
              )}
            </nav>
          </div>
        </main>
        <ReaderSheet source={source} />
      </ShareReader>
      <Footer />
    </>
  )
}
