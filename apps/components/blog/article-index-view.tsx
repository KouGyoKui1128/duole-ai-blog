'use client'

import Link from "next/link"
import { useSearchParams } from "next/navigation"

import { BlogSearchInput } from "@/components/blog/blog-search-input"
import { LeadPost, PostCard } from "@/components/blog/post-card"
import { Pagination } from "@/components/ui/pagination"
import { SECTION_COPY, type ArticleLanguage } from "@/lib/article-language"
import type { Article, Tag } from "@/lib/content"

const PAGE_SIZE = 10

/** Which articles the list holds: both languages together, or one of them. */
type LanguageFilter = ArticleLanguage | "all"

const LANGUAGE_FILTERS: LanguageFilter[] = ["all", "zh", "en"]
const LANGUAGE_NAMES: Record<ArticleLanguage, string> = { zh: "中文", en: "English" }

export interface ArticleIndexParams {
  lang?: string
  page?: string
  tag?: string
  q?: string
}

interface ArticleIndexViewProps {
  /** The language of the page's own text. The English page lists English articles only. */
  language: ArticleLanguage
  /** Every published article the page can list, newest first, without its content. */
  articles: Article[]
  tags: Tag[]
  languageCounts: Record<LanguageFilter, number>
}

function indexHref(filter: LanguageFilter, { tag, q, page }: { tag?: string; q?: string; page?: number } = {}): string {
  const path = SECTION_COPY[filter === "en" ? "en" : "zh"].path
  const params = new URLSearchParams()
  if (filter === "zh") params.set("lang", "zh")
  if (tag) params.set("tag", tag)
  if (q) params.set("q", q)
  if (page && page > 1) params.set("page", String(page))
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

/** Reads ?lang=, ?tag=, ?q= and ?page= in the browser, so the list works as plain files on a CDN. */
export function ArticleIndexFromUrl(props: ArticleIndexViewProps) {
  const searchParams = useSearchParams()
  const params: ArticleIndexParams = {
    lang: searchParams.get("lang") ?? undefined,
    tag: searchParams.get("tag") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    page: searchParams.get("page") ?? undefined,
  }
  return <ArticleIndexView {...props} params={params} />
}

export function ArticleIndexView({
  language,
  articles: pageArticleList,
  tags,
  languageCounts,
  params,
}: ArticleIndexViewProps & { params: ArticleIndexParams }) {
  const copy = SECTION_COPY[language]
  const filter: LanguageFilter = language === "en" ? "en" : params.lang === "zh" ? "zh" : "all"
  const articles = filter === "zh" ? pageArticleList.filter((article) => article.language === "zh") : pageArticleList
  const tag = (params.tag || "").trim()
  const q = (params.q || "").trim()
  const keyword = q.toLowerCase()
  const filtering = Boolean(tag || q)

  const found = articles.filter(
    (article) =>
      (!tag || article.tags.some((item) => item.slug === tag)) &&
      (!keyword || `${article.title}${article.summary}`.toLowerCase().includes(keyword))
  )

  const totalPages = Math.ceil(found.length / PAGE_SIZE)
  const page = Math.min(Math.max(1, Number.parseInt(params.page || "1", 10) || 1), Math.max(totalPages, 1))
  const pageArticles = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const showLead = !filtering && page === 1
  const [lead, ...others] = pageArticles
  const gridArticles = showLead ? others : pageArticles

  const countByTag = new Map<string, number>()
  for (const article of articles) {
    for (const item of article.tags) countByTag.set(item.slug, (countByTag.get(item.slug) ?? 0) + 1)
  }
  const visibleTags = tags.filter((item) => countByTag.has(item.slug) || item.slug === tag)

  return (
    <>
      <nav className="langs" aria-label={copy.filterByLanguage}>
        {LANGUAGE_FILTERS.map((item) => (
          <Link
            key={item}
            href={indexHref(item, { tag, q })}
            aria-current={item === filter ? "page" : undefined}
            lang={item === "all" ? undefined : item === "zh" ? "zh-CN" : "en"}
            scroll={false}
          >
            {item === "all" ? copy.allLanguages : LANGUAGE_NAMES[item]}<small>{languageCounts[item]}</small>
          </Link>
        ))}
      </nav>

      <div className="controls">
        <div className="tags" role="group" aria-label={copy.filterByTag}>
          <Link className="tag" href={indexHref(filter, { q })} aria-current={tag ? undefined : "true"} scroll={false}>
            {copy.allTags}<small>{articles.length}</small>
          </Link>
          {visibleTags.map((item) => (
            <Link
              key={item.slug}
              className="tag"
              href={indexHref(filter, { tag: item.slug, q })}
              aria-current={item.slug === tag ? "true" : undefined}
              scroll={false}
            >
              {item.name}<small>{countByTag.get(item.slug) ?? 0}</small>
            </Link>
          ))}
        </div>
        <BlogSearchInput query={q} placeholder={copy.searchPlaceholder} createHref={(next) => indexHref(filter, { tag, q: next })} />
      </div>

      <p className="status" aria-live="polite">
        {filtering ? (
          <>{copy.found(found.length)} <Link className="link-btn" href={indexHref(filter)} scroll={false}>{copy.clearFilters}</Link></>
        ) : (
          copy.total(articles.length)
        )}
      </p>

      {found.length === 0 ? (
        <div className="empty">
          <h2 className="serif">{filtering ? copy.noMatchTitle : copy.noArticlesTitle}</h2>
          <p>{filtering ? copy.noMatchHint : copy.noArticlesHint}</p>
        </div>
      ) : null}

      {showLead && lead ? <LeadPost article={lead} pageLanguage={language} /> : null}
      {gridArticles.length > 0 ? (
        <div className={filtering ? "posts filtered" : "posts"}>
          {gridArticles.map((article) => (
            <PostCard key={article.id} article={article} pageLanguage={language} />
          ))}
        </div>
      ) : null}

      <div className="list-end">
        <Pagination
          page={page}
          totalPages={totalPages}
          createHref={(nextPage) => indexHref(filter, { tag, q, page: nextPage })}
          labels={copy.pagination}
        />
      </div>
    </>
  )
}
