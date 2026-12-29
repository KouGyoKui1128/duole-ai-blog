// Reads the 好文共享 articles at build time (docs/design/share.md §4 and §6).
//
// ai-daily writes them as Markdown in its private repository; the deploy workflow
// copies them into content/share/, which git ignores. When that folder is missing or
// empty (local builds, and until ai-daily produces its first batch) the sample
// articles in content/share-samples/ stand in, and the list page says so.
//
// Build logs of this public repository are public, so errors name an article by its
// file path (an opaque id), never by its title.

import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"

import yaml from "js-yaml"

import { NO_PAGES_SLUG } from "@/lib/content"
import { STATIC_EXPORT } from "@/lib/build-mode"

const CONTENT_DIR = path.join(process.cwd(), "content", "share")
const SAMPLES_DIR = path.join(process.cwd(), "content", "share-samples")
// Written by scripts/fetch-share-favorites.mjs before a deployment; git ignores them.
const FAVORITES_FILE = path.join(process.cwd(), "content", "share-favorites.json")
const REMOVED_FILE = path.join(process.cwd(), "content", "share-removed.json")
const RETENTION_MONTHS = 6
const ARTICLE_FILE = /^[0-9a-f]{6,40}\.md$/
// Batches are dated in Beijing time.
const TIME_ZONE = "Asia/Shanghai"

export type ShareSourceType = "paper" | "lab" | "hn" | "x" | "zh"
export type ShareKind = "full" | "abstract" | "summary_only"
export type ShareLanguage = "zh" | "en"

export const SOURCE_TYPE_LABELS: Record<ShareSourceType, string> = {
  paper: "论文",
  lab: "实验室博客",
  hn: "Hacker News",
  x: "X",
  zh: "中文社区",
}

export const KIND_LABELS: Record<ShareKind, string> = {
  full: "全文",
  abstract: "论文摘要",
  summary_only: "仅摘要",
}

/** The controlled tag list ai-daily picks from (ai-daily docs/design.md §15.6). */
export const SHARE_TAGS = ["Agent", "RAG", "推理优化", "训练", "对齐与安全", "多模态", "评测", "开发者工具", "模型发布", "行业动态"]

export const COPYRIGHT_NOTICE =
  "这里收录的文章转载自外部网站，版权归原作者和原发布平台所有。由于存在版权风险，本栏目仅供博主个人学习使用，不对外公开。每篇文章都附有原文链接，请优先阅读和支持原作者。如果你是作者并希望删除，请联系博主。"

export interface ShareXInfo {
  name: string
  handle: string
  likes: number
  reposts: number
  replies: number | null
}

export interface ShareArxivInfo {
  id: string
  category: string | null
  submitted: string | null
}

export interface ShareArticleMeta {
  id: string
  title: string
  titleOriginal: string | null
  url: string
  host: string
  sourceName: string
  sourceType: ShareSourceType
  author: string | null
  /** ISO date-time of the original, if known. */
  publishedAt: string | null
  /** YYYY-MM-DD, Beijing time. */
  batch: string
  tags: string[]
  summary: string
  kind: ShareKind
  languages: ShareLanguage[]
  score: number
  translationFailed: boolean
  x: ShareXInfo | null
  arxiv: ShareArxivInfo | null
}

export interface ShareArticle extends ShareArticleMeta {
  /** Chinese body; null when only the English original exists. */
  zh: string | null
  /** English original; null for Chinese articles. */
  en: string | null
}

export interface ShareLibrary {
  articles: ShareArticle[]
  /** True when the articles are the samples, not real ones from ai-daily. */
  isSample: boolean
}

// ---------- reading the files ----------

async function exists(dir: string): Promise<boolean> {
  try {
    return (await stat(dir)).isDirectory()
  } catch {
    return false
  }
}

async function* markdownFiles(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* markdownFiles(full)
    // <id>.md only: <id>.en.md is read alongside it, and other files (a README) are not articles.
    else if (ARTICLE_FILE.test(entry.name)) yield full
  }
}

function splitFrontMatter(source: string, file: string): { data: Record<string, unknown>; body: string } {
  const match = source.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) throw new Error(`好文缺少头部信息: ${file}`)
  const data = yaml.load(match[1], { schema: yaml.JSON_SCHEMA })
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error(`好文的头部信息不是对象: ${file}`)
  return { data: data as Record<string, unknown>, body: match[2].trim() }
}

function text(data: Record<string, unknown>, key: string, file: string): string {
  const value = data[key]
  if (typeof value !== "string" || !value.trim()) throw new Error(`好文缺少字段 ${key}: ${file}`)
  return value.trim()
}

function optionalText(data: Record<string, unknown>, key: string): string | null {
  const value = data[key]
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function oneOf<T extends string>(data: Record<string, unknown>, key: string, allowed: readonly T[], file: string): T {
  const value = text(data, key, file)
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`好文字段 ${key} 的值不合法: ${file}`)
  return value as T
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

function parseX(value: unknown): ShareXInfo | null {
  if (!value || typeof value !== "object") return null
  const x = value as Record<string, unknown>
  if (typeof x.handle !== "string") return null
  return {
    name: typeof x.name === "string" ? x.name : x.handle,
    handle: x.handle.replace(/^@/, ""),
    likes: count(x.likes),
    reposts: count(x.reposts),
    replies: typeof x.replies === "number" ? x.replies : null,
  }
}

function parseArxiv(value: unknown): ShareArxivInfo | null {
  if (!value || typeof value !== "object") return null
  const a = value as Record<string, unknown>
  if (typeof a.id !== "string") return null
  return {
    id: a.id,
    category: typeof a.category === "string" ? a.category : null,
    submitted: typeof a.submitted === "string" ? a.submitted : null,
  }
}

function hostOf(url: string, file: string): string {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error()
    return parsed.host.replace(/^www\./, "")
  } catch {
    throw new Error(`好文的原文链接不合法: ${file}`)
  }
}

async function readArticle(file: string): Promise<ShareArticle | null> {
  const { data, body } = splitFrontMatter(await readFile(file, "utf8"), file)
  if (data.hidden === true) return null

  const id = text(data, "id", file)
  if (!/^[0-9a-f]{6,40}$/.test(id) || path.basename(file, ".md") !== id) throw new Error(`好文的 id 和文件名不一致: ${file}`)

  const languages = Array.isArray(data.languages) ? data.languages.filter((l): l is ShareLanguage => l === "zh" || l === "en") : ["zh" as const]
  const translationFailed = data.translation_failed === true
  const kind = oneOf(data, "kind", ["full", "abstract", "summary_only"] as const, file)

  let en: string | null = null
  if (languages.includes("en")) {
    const enFile = file.replace(/\.md$/, ".en.md")
    try {
      en = (await readFile(enFile, "utf8")).replace(/^﻿/, "").trim() || null
    } catch {
      throw new Error(`好文声明了英文原文，但找不到文件: ${enFile}`)
    }
  }
  const zh = translationFailed ? null : body || null
  if (kind !== "summary_only" && !zh && !en) throw new Error(`好文没有正文: ${file}`)

  const batch = text(data, "batch", file)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(batch)) throw new Error(`好文的 batch 不是 YYYY-MM-DD: ${file}`)
  const url = text(data, "url", file)

  return {
    id,
    title: text(data, "title", file),
    titleOriginal: optionalText(data, "title_original"),
    url,
    host: hostOf(url, file),
    sourceName: text(data, "source_name", file),
    sourceType: oneOf(data, "source_type", ["paper", "lab", "hn", "x", "zh"] as const, file),
    author: optionalText(data, "author"),
    publishedAt: optionalText(data, "published_at"),
    batch,
    tags: Array.isArray(data.tags) ? data.tags.filter((t): t is string => typeof t === "string") : [],
    summary: optionalText(data, "summary") ?? "",
    kind,
    languages: translationFailed ? ["en"] : languages,
    score: count(data.score),
    translationFailed,
    x: parseX(data.x),
    arxiv: parseArxiv(data.arxiv),
    zh,
    en,
  }
}

async function readDir(dir: string): Promise<ShareArticle[]> {
  if (!(await exists(dir))) return []
  const articles: ShareArticle[] = []
  for await (const file of markdownFiles(dir)) {
    const article = await readArticle(file)
    if (article) articles.push(article)
  }
  return articles
}

function retentionStart(): string {
  const start = new Date()
  start.setMonth(start.getMonth() - RETENTION_MONTHS)
  return start.toISOString().slice(0, 10)
}

/** The ids in a file written before the build. Empty when it was not fetched (local builds). */
async function readIds(file: string): Promise<Set<string>> {
  let source: string
  try {
    source = await readFile(file, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Set()
    throw error
  }
  const ids: unknown = JSON.parse(source)
  if (!Array.isArray(ids)) throw new Error(`好文 id 列表的格式不对: ${file}`)
  return new Set(ids.filter((id): id is string => typeof id === "string"))
}

/** Newest batch first; inside a batch, highest score first. */
function byBatchThenScore(a: ShareArticle, b: ShareArticle): number {
  return b.batch.localeCompare(a.batch) || b.score - a.score || a.id.localeCompare(b.id)
}

let libraryRequest: Promise<ShareLibrary> | null = null

export function getShareLibrary(): Promise<ShareLibrary> {
  libraryRequest ??= (async () => {
    const real = await readDir(CONTENT_DIR)
    if (real.length > 0) {
      const since = retentionStart()
      // Favourites never expire; what the Author deleted stays off the site, favourite or not.
      const favorites = await readIds(FAVORITES_FILE)
      const removed = await readIds(REMOVED_FILE)
      const kept = real.filter((a) => !removed.has(a.id) && (a.batch >= since || favorites.has(a.id)))
      return { articles: kept.sort(byBatchThenScore), isSample: false }
    }
    // The samples never expire, so the section can be checked before real batches arrive.
    return { articles: (await readDir(SAMPLES_DIR)).sort(byBatchThenScore), isSample: true }
  })()
  return libraryRequest
}

export async function getShareArticle(id: string): Promise<ShareArticle | null> {
  return (await getShareLibrary()).articles.find((article) => article.id === id) ?? null
}

/** Ids for generateStaticParams; see staticSlugs in lib/content.ts for the stand-in. */
export async function shareStaticIds(): Promise<{ id: string }[]> {
  if (!STATIC_EXPORT) return []
  const ids = (await getShareLibrary()).articles.map(({ id }) => ({ id }))
  return ids.length > 0 ? ids : [{ id: NO_PAGES_SLUG }]
}

// ---------- shaping for pages ----------

const dayFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: TIME_ZONE, year: "numeric", month: "numeric", day: "numeric" })

function dayParts(date: Date): { year: number; month: number; day: number } {
  const parts = Object.fromEntries(dayFormat.formatToParts(date).map((p) => [p.type, p.value]))
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) }
}

/** "12 月 7 日", with the year in front when it is not this year. */
export function formatShareDay(value: string | null): string | null {
  if (!value) return null
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+08:00`) : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const { year, month, day } = dayParts(date)
  const prefix = year === dayParts(new Date()).year ? "" : `${year} 年 `
  return `${prefix}${month} 月 ${day} 日`
}

export function formatCount(n: number): string {
  if (n >= 10_000) return `${(n / 1000).toFixed(0)}k`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(n)
}

export function xLine(x: ShareXInfo): string {
  return `@${x.handle} · ${formatCount(x.likes)} 赞 · ${formatCount(x.reposts)} 转推`
}

/** What the list page and the search index need: everything but the bodies. */
export interface ShareListItem {
  id: string
  title: string
  titleOriginal: string | null
  sourceName: string
  sourceType: ShareSourceType
  author: string | null
  published: string | null
  batch: string
  kind: ShareKind
  summary: string
  tags: string[]
  xLine: string | null
}

export function toListItem(article: ShareArticleMeta): ShareListItem {
  return {
    id: article.id,
    title: article.title,
    titleOriginal: article.titleOriginal,
    sourceName: article.sourceName,
    sourceType: article.sourceType,
    author: article.author,
    published: formatShareDay(article.publishedAt),
    batch: article.batch,
    kind: article.kind,
    summary: article.summary,
    tags: article.tags,
    xLine: article.x ? xLine(article.x) : null,
  }
}

export interface ShareBatch {
  date: string
  label: string
  items: ShareListItem[]
}

export function groupByBatch(articles: ShareArticleMeta[]): ShareBatch[] {
  const batches = new Map<string, ShareListItem[]>()
  for (const article of articles) {
    const items = batches.get(article.batch) ?? []
    items.push(toListItem(article))
    batches.set(article.batch, items)
  }
  return [...batches].map(([date, items]) => ({ date, label: formatShareDay(date) ?? date, items }))
}

/** The other articles of the same batch, in list order. */
export async function batchNeighbours(article: ShareArticle): Promise<{ previous: ShareArticleMeta | null; next: ShareArticleMeta | null }> {
  const batch = (await getShareLibrary()).articles.filter((a) => a.batch === article.batch)
  const index = batch.findIndex((a) => a.id === article.id)
  return { previous: batch[index - 1] ?? null, next: batch[index + 1] ?? null }
}

/** Plain text of a Markdown body, for the private search index. */
export function plainText(markdown: string | null): string {
  if (!markdown) return ""
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** Thread posts are separated by a line holding only --- (ai-daily docs/design.md §15.5). */
export function threadPosts(markdown: string | null): string[] {
  if (!markdown) return []
  return markdown.split(/\r?\n-{3,}\r?\n/).map((post) => post.trim()).filter(Boolean)
}
