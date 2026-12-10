import Link from "next/link"

import { Cover } from "@/components/blog/cover"
import { articlePath, SECTION_COPY, type ArticleLanguage } from "@/lib/article-language"
import type { Article } from "@/lib/content"
import { articleCoverKind } from "@/lib/cover-art"

interface PostProps {
  article: Article
  /** The language of the page around the card, which can differ from the article's. */
  pageLanguage: ArticleLanguage
}

/** "en" for an English article on a Chinese page, where it needs a mark and a lang attribute. */
function foreignLang({ article, pageLanguage }: PostProps): "en" | undefined {
  return article.language === "en" && pageLanguage !== "en" ? "en" : undefined
}

function articleMeta(props: PostProps): string {
  const { article, pageLanguage } = props
  return [article.published_at, foreignLang(props) ? "EN" : "", SECTION_COPY[pageLanguage].readTime(article.read_time)]
    .filter(Boolean)
    .join(" · ")
}

function ArticleCover({ article, pageLanguage }: PostProps) {
  return <Cover kind={articleCoverKind(article.tags)} seed={article.slug} label={article.title} language={pageLanguage} />
}

export function PostCard(props: PostProps) {
  const { article } = props
  const lang = foreignLang(props)
  return (
    <Link className="post" href={articlePath(article)}>
      <ArticleCover {...props} />
      <span className="label">{articleMeta(props)}</span>
      <h3 className="serif" lang={lang}>{article.title}</h3>
      <p lang={lang}>{article.summary}</p>
    </Link>
  )
}

export function LeadPost(props: PostProps) {
  const { article, pageLanguage } = props
  const lang = foreignLang(props)
  return (
    <Link className="lead-post" href={articlePath(article)}>
      <ArticleCover {...props} />
      <div className="txt">
        <span className="label">{SECTION_COPY[pageLanguage].latest} · {articleMeta(props)}</span>
        <h2 className="serif" lang={lang}>{article.title}</h2>
        <p lang={lang}>{article.summary}</p>
      </div>
    </Link>
  )
}
