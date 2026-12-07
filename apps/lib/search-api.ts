import type { ArticleLanguage } from "@/lib/article-language"

export interface SearchArticle {
  id: number
  title: string
  slug: string
  summary: string
  content: string
  published_at: string
  read_time: number
  language: ArticleLanguage
}

export interface SearchProject {
  id: number
  title: string
  slug: string
  summary: string
  description: string
  tech_stack: string[]
}

/** The file app/search-index.json/route.ts builds: every published article and project. */
export interface SearchIndex {
  articles: SearchArticle[]
  projects: SearchProject[]
}

export type SearchScope = "all" | "articles" | "projects"

export interface SearchResults {
  articles: SearchArticle[]
  projects: SearchProject[]
}

let indexRequest: Promise<SearchIndex> | null = null

/** Downloads the index once per visit. A failed download is retried on the next search. */
export function loadSearchIndex(): Promise<SearchIndex> {
  indexRequest ??= fetch("/search-index.json")
    .then((res) => {
      if (!res.ok) throw new Error("search index unavailable")
      return res.json() as Promise<SearchIndex>
    })
    .catch((error: unknown) => {
      indexRequest = null
      throw error
    })
  return indexRequest
}

/** Case-insensitive substring match on the same fields the backend searched. */
export function searchIndex(index: SearchIndex, query: string, scope: SearchScope = "all"): SearchResults {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return { articles: [], projects: [] }
  const has = (...fields: string[]) => fields.some((field) => field.toLowerCase().includes(keyword))

  return {
    articles: scope === "projects" ? [] : index.articles.filter((a) => has(a.title, a.summary, a.content)),
    projects:
      scope === "articles" ? [] : index.projects.filter((p) => has(p.title, p.summary, p.description, p.tech_stack.join(" "))),
  }
}

const PALETTE_LIMIT = 5

/** The command palette's quick search: the first few articles and projects. */
export async function searchSite(query: string, signal: AbortSignal): Promise<SearchResults> {
  const index = await loadSearchIndex()
  if (signal.aborted) throw new DOMException("search aborted", "AbortError")
  const { articles, projects } = searchIndex(index, query)
  return { articles: articles.slice(0, PALETTE_LIMIT), projects: projects.slice(0, PALETTE_LIMIT) }
}
