'use client'

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"

import { Pagination } from "@/components/ui/pagination"
import { articlePath } from "@/lib/article-language"
import { loadSearchIndex, searchIndex, type SearchIndex, type SearchScope } from "@/lib/search-api"

const PAGE_SIZE = 12
const SCOPES: { value: SearchScope; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "articles", label: "文章" },
  { value: "projects", label: "项目" },
]

interface SearchParams {
  q: string
  scope: SearchScope
  page: number
}

function searchHref(q: string, scope: SearchScope, page = 1): string {
  return `/search?${new URLSearchParams({ q, scope, page: String(page) }).toString()}`
}

/** Reads ?q=, ?scope= and ?page= in the browser, so search works as plain files on a CDN. */
export function SearchFromUrl() {
  const searchParams = useSearchParams()
  const scope = searchParams.get("scope")
  return (
    <SearchView
      params={{
        q: (searchParams.get("q") || "").trim(),
        scope: scope === "articles" || scope === "projects" ? scope : "all",
        page: Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1),
      }}
    />
  )
}

export function SearchView({ params: { q, scope, page: requestedPage } }: { params: SearchParams }) {
  const router = useRouter()
  const [index, setIndex] = useState<SearchIndex | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!q) return
    let current = true
    loadSearchIndex()
      .then((loaded) => current && setIndex(loaded))
      .catch(() => current && setFailed(true))
    return () => {
      current = false
    }
  }, [q])

  // Articles first, then projects, paged together as the backend's search did.
  const results = index && q ? searchIndex(index, q, scope) : { articles: [], projects: [] }
  const hits = [
    ...results.articles.map((article) => ({ kind: "article" as const, article })),
    ...results.projects.map((project) => ({ kind: "project" as const, project })),
  ]
  const total = hits.length
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const page = Math.min(requestedPage, Math.max(totalPages, 1))
  const pageHits = hits.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const pageArticles = pageHits.flatMap((hit) => (hit.kind === "article" ? [hit.article] : []))
  const pageProjects = pageHits.flatMap((hit) => (hit.kind === "project" ? [hit.project] : []))
  const loading = Boolean(q) && !index && !failed

  let summary = "输入关键词搜索文章与项目"
  if (q && failed) summary = "搜索暂时不可用，请检查网络后再试。"
  else if (q && loading) summary = `正在搜索“${q}”…`
  else if (q) summary = `“${q}”共 ${total} 条结果`

  return (
    <>
      <header className="head">
        <h1 className="serif">搜索</h1>
        <p aria-live="polite">{summary}</p>
      </header>

      <div className="controls">
        <div className="tags" role="group" aria-label="搜索范围">
          {SCOPES.map((item) => (
            <Link key={item.value} className="tag" href={searchHref(q, item.value)} aria-current={scope === item.value ? "true" : undefined}>
              {item.label}
            </Link>
          ))}
        </div>
        <form
          className="find"
          onSubmit={(event) => {
            event.preventDefault()
            const next = String(new FormData(event.currentTarget).get("q") || "").trim()
            router.push(searchHref(next, scope))
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.6-3.6" />
          </svg>
          <input key={q} type="search" name="q" defaultValue={q} placeholder="搜索文章和项目" aria-label="搜索文章和项目" />
        </form>
      </div>

      {q && index && total === 0 ? (
        <div className="empty">
          <h2 className="serif">没有找到相关内容</h2>
          <p>换个关键词试试，比如 LangGraph、RAG 或 Agent。</p>
        </div>
      ) : null}

      {pageArticles.length > 0 ? (
        <section className="sec-results">
          <h2 className="label">文章</h2>
          <div className="rows">
            {pageArticles.map((article) => (
              <Link key={article.id} className="prow" href={articlePath(article)}>
                <span className="label">{article.published_at}{article.language === "en" ? " · EN" : ""}</span>
                <span className="t">{article.title}</span>
                <span className="label tagtxt">{article.read_time} 分钟</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {pageProjects.length > 0 ? (
        <section className="sec-results">
          <h2 className="label">项目</h2>
          <div className="rows">
            {pageProjects.map((project) => (
              <Link key={project.id} className="prow" href={`/projects/${project.slug}`}>
                <span className="label">项目</span>
                <span className="t">{project.title}</span>
                <span className="label tagtxt">{project.tech_stack.slice(0, 2).join(" · ")}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="list-end">
        {q ? <Pagination page={page} totalPages={totalPages} createHref={(nextPage) => searchHref(q, scope, nextPage)} /> : null}
      </div>
    </>
  )
}
