import { ARTICLE_LANGUAGES, type ArticleLanguage } from "@/lib/article-language"
import { STATIC_EXPORT } from "@/lib/build-mode"
import { fetchPublicJson } from "@/lib/public-api"

const MAX_PAGE_SIZE = 50

/** Stands in for a route's pages while it has none; see staticSlugs. Must match build-static.mjs. */
export const NO_PAGES_SLUG = "__no-pages__"

export interface Tag {
  id?: number
  name: string
  slug: string
  color: string
}

export interface Article {
  id: number
  title: string
  slug: string
  summary: string
  content: string
  published_at: string
  read_time: number
  language: ArticleLanguage
  tags: Tag[]
  /** Only the single-article endpoint fills this in. */
  series?: ArticleSeries | null
}

export interface SeriesLink {
  title: string
  slug: string
}

/** Where an article sits in its series, counting published articles only. */
export interface ArticleSeries extends SeriesLink {
  position: number
  total: number
  previous: SeriesLink | null
  next: SeriesLink | null
}

export interface SeriesSummary {
  id: number
  title: string
  slug: string
  summary: string
  language: ArticleLanguage
  sort: number
  article_count: number
}

export interface SeriesArticle {
  id: number
  title: string
  slug: string
  summary: string
  published_at: string
  read_time: number
  language: ArticleLanguage
  series_order: number | null
}

export interface SeriesDetail extends SeriesSummary {
  articles: SeriesArticle[]
}

export interface Project {
  id: number
  title: string
  slug: string
  summary: string
  description: string
  tech_stack: string[]
  repo_url: string
  demo_url: string | null
  cover_url: string | null
}

export interface Resume {
  id: number
  name: string
  title: string
  bio: string
  email: string
  github: string
  website: string
  skills: { category: string; items: string[] }[]
  experience: { company: string; role: string; period: string; description: string }[]
  education: { school: string; degree: string; period: string }[]
}

interface Paginated<T> {
  items: T[]
  page: number
  total_pages: number
}

async function getData<T>(path: string): Promise<T> {
  const json = (await fetchPublicJson(path)) as { data: T }
  return json.data
}

// The list API returns one language at a time, so lists that mix languages are merged
// here, in the API's own order.
function newestFirst(articles: Article[]): Article[] {
  return articles.sort((a, b) => (a.published_at === b.published_at ? b.id - a.id : a.published_at < b.published_at ? 1 : -1))
}

/** The newest articles across both languages. */
export async function getLatestArticles(limit: number): Promise<Article[]> {
  const pages = await Promise.all(
    ARTICLE_LANGUAGES.map((language) =>
      getData<Paginated<Article>>(`/articles?language=${language}&page=1&page_size=${limit}`)
    )
  )
  return newestFirst(pages.flatMap((page) => page.items)).slice(0, limit)
}

// The list API has no keyword filter, and tag counts need every article, so the
// blog page filters this full list on the server. A single-author blog is small.
export async function getAllArticles(language: ArticleLanguage): Promise<Article[]> {
  const pagePath = (page: number) => `/articles?language=${language}&page=${page}&page_size=${MAX_PAGE_SIZE}`
  const first = await getData<Paginated<Article>>(pagePath(1))
  const rest = await Promise.all(
    Array.from({ length: Math.max(first.total_pages - 1, 0) }, (_, index) =>
      getData<Paginated<Article>>(pagePath(index + 2))
    )
  )
  return [first, ...rest].flatMap((page) => page.items)
}

/** Every published article in both languages, newest first. */
export async function getArticlesInAllLanguages(): Promise<Article[]> {
  return newestFirst((await Promise.all(ARTICLE_LANGUAGES.map(getAllArticles))).flat())
}

export async function getArticle(slug: string): Promise<Article | null> {
  if (slug === NO_PAGES_SLUG) return null
  return getData<Article | null>(`/articles/${encodeURIComponent(slug)}`)
}

export async function getRelatedArticles(slug: string): Promise<Article[]> {
  if (slug === NO_PAGES_SLUG) return []
  return getData<Article[]>(`/articles/${encodeURIComponent(slug)}/related?limit=2`)
}

/** Series with at least one published article, in the Author's sort order. */
export async function getSeriesList(): Promise<SeriesSummary[]> {
  return getData<SeriesSummary[]>("/series")
}

export async function getSeries(slug: string): Promise<SeriesDetail | null> {
  if (slug === NO_PAGES_SLUG) return null
  return getData<SeriesDetail | null>(`/series/${encodeURIComponent(slug)}`)
}

export async function getTags(): Promise<Tag[]> {
  return getData<Tag[]>("/tags")
}

export async function getProjects(page = 1, pageSize = 10): Promise<Paginated<Project>> {
  return getData<Paginated<Project>>(`/projects?page=${page}&page_size=${pageSize}`)
}

/** Every published project, for building one page per project. */
export async function getAllProjects(): Promise<Project[]> {
  const first = await getProjects(1, MAX_PAGE_SIZE)
  const rest = await Promise.all(
    Array.from({ length: Math.max(first.total_pages - 1, 0) }, (_, index) => getProjects(index + 2, MAX_PAGE_SIZE))
  )
  return [first, ...rest].flatMap((page) => page.items)
}

export async function getProject(slug: string): Promise<Project | null> {
  if (slug === NO_PAGES_SLUG) return null
  return getData<Project | null>(`/projects/${encodeURIComponent(slug)}`)
}

export async function getResume(): Promise<Resume | null> {
  return getData<Resume | null>("/resume")
}

/**
 * Slugs to build ahead of time. Only the static export needs them: the server
 * build renders every page on request, so its builds never wait on the backend.
 */
export async function staticSlugs(load: () => Promise<{ slug: string }[]>): Promise<{ slug: string }[]> {
  if (!STATIC_EXPORT) return []
  const slugs = (await load()).map(({ slug }) => ({ slug }))
  // The static export refuses a dynamic route with no pages. Build one "not found"
  // page instead; build-static.mjs deletes it afterwards.
  return slugs.length > 0 ? slugs : [{ slug: NO_PAGES_SLUG }]
}
