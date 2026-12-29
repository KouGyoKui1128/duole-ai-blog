'use client'

import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"

import { BookmarkIcon, FavoriteButton, RemoveButton, useFavorites } from "@/components/share/favorites"
import type { ShareBatch, ShareListItem, ShareSourceType } from "@/lib/share"

// Duplicated from lib/share.ts, which reads files and cannot be bundled for the browser.
const KIND_LABELS = { full: "全文", abstract: "论文摘要", summary_only: "仅摘要" } as const
const TYPE_OPTIONS: { value: ShareSourceType | "all"; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "paper", label: "论文" },
  { value: "lab", label: "实验室博客" },
  { value: "hn", label: "Hacker News" },
  { value: "x", label: "X" },
  { value: "zh", label: "中文社区" },
]
const BATCHES_SHOWN = 3

interface SearchEntry {
  id: string
  text: string
}

interface ShareListProps {
  batches: ShareBatch[]
  tags: string[]
}

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>
  const parts: React.ReactNode[] = []
  const lower = text.toLowerCase()
  let from = 0
  for (let at = lower.indexOf(query, from); at >= 0; at = lower.indexOf(query, from)) {
    if (at > from) parts.push(text.slice(from, at))
    parts.push(<mark key={at} className="sh-hl">{text.slice(at, at + query.length)}</mark>)
    from = at + query.length
  }
  parts.push(text.slice(from))
  return <>{parts}</>
}

function Item({ item, query }: { item: ShareListItem; query: string }) {
  return (
    <article className="sh-it">
      <div className="sh-im">
        <span className="sh-tag">{KIND_LABELS[item.kind]}</span>
        <span>{item.sourceName}</span>
        {item.author ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{item.author}</span>
          </>
        ) : null}
        {item.published ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{item.published}</span>
          </>
        ) : null}
      </div>
      <div className="sh-acts">
        <RemoveButton id={item.id} title={item.title} variant="icon" />
        <FavoriteButton id={item.id} title={item.title} variant="icon" />
      </div>
      <h3 className="serif sh-itt">
        <Link href={`/share/${item.id}/`}>
          <Highlight text={item.title} query={query} />
        </Link>
      </h3>
      {item.titleOriginal ? (
        <p className="sh-ite" lang="en">
          <Highlight text={item.titleOriginal} query={query} />
        </p>
      ) : null}
      {item.summary ? (
        <p className="sh-its">
          <Highlight text={item.summary} query={query} />
        </p>
      ) : null}
      <div className="sh-itf">
        {item.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
        {item.xLine ? <span className="sh-itx">{item.xLine}</span> : null}
      </div>
    </article>
  )
}

function SearchIcon() {
  return (
    <svg className="sh-si" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.6-3.6" />
    </svg>
  )
}

function CloseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function ShareList({ batches: built, tags }: ShareListProps) {
  const [query, setQuery] = useState("")
  const [type, setType] = useState<ShareSourceType | "all">("all")
  const [picked, setPicked] = useState<string[]>([])
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const favorites = useFavorites()
  // Articles deleted since the last deployment are still in the built page.
  const batches = useMemo(
    () =>
      built
        .map((batch) => ({ ...batch, items: batch.items.filter((item) => !favorites.removed.includes(item.id)) }))
        .filter((batch) => batch.items.length > 0),
    [built, favorites.removed],
  )
  const [shown, setShown] = useState(BATCHES_SHOWN)
  const [sheet, setSheet] = useState(false)
  const [bodies, setBodies] = useState<Map<string, string> | null>(null)
  const [loading, setLoading] = useState(false)
  const requested = useRef(false)

  // The body text is only needed once someone searches; fetch it on first use.
  const loadIndex = () => {
    if (requested.current) return
    requested.current = true
    setLoading(true)
    fetch("/share/search-index.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((entries: SearchEntry[]) => setBodies(new Map(entries.map((e) => [e.id, e.text.toLowerCase()]))))
      .catch(() => {
        requested.current = false
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    if (!sheet) return
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setSheet(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [sheet])

  const q = query.trim().toLowerCase()
  const filterCount = (type === "all" ? 0 : 1) + picked.length + (favoritesOnly ? 1 : 0)
  const filtering = q.length > 0 || filterCount > 0

  const results = useMemo(() => {
    if (!filtering) return []
    const score = (item: ShareListItem): number => {
      if (!q) return 1
      let n = 0
      if (item.title.toLowerCase().includes(q)) n += 3
      if (item.titleOriginal?.toLowerCase().includes(q)) n += 2
      if (item.summary.toLowerCase().includes(q)) n += 1
      if ([...item.tags, item.sourceName, item.author ?? ""].join(" ").toLowerCase().includes(q)) n += 1
      if (bodies?.get(item.id)?.includes(q)) n += 1
      return n
    }
    // Without a query every score is 1, so favourites keep the order they are put in here.
    const items = batches.flatMap((batch) => batch.items)
    const byId = new Map(items.map((item) => [item.id, item]))
    const pool = favoritesOnly ? favorites.ids.flatMap((id) => byId.get(id) ?? []) : items
    return pool
      .filter((item) => (type === "all" || item.sourceType === type) && (picked.length === 0 || item.tags.some((t) => picked.includes(t))))
      .map((item) => ({ item, score: score(item) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ item }) => item)
  }, [batches, bodies, favorites.ids, favoritesOnly, filtering, picked, q, type])

  // Hidden and deleted articles may still be in the list of favourites, so count the ones on the page.
  const favoriteCount = useMemo(() => {
    const ids = new Set(favorites.ids)
    return batches.reduce((n, batch) => n + batch.items.filter((item) => ids.has(item.id)).length, 0)
  }, [batches, favorites.ids])

  const clearAll = () => {
    setQuery("")
    setType("all")
    setPicked([])
    setFavoritesOnly(false)
  }
  const toggleTag = (tag: string) => setPicked((now) => (now.includes(tag) ? now.filter((t) => t !== tag) : [...now, tag]))

  if (batches.length === 0) {
    return (
      <div className="wrap sh-lb">
        <div className="sh-empty">
          <h2 className="serif">还没有好文</h2>
          <p>下一批将在 3 天内收录。</p>
        </div>
      </div>
    )
  }

  const typeButtons = (className: string) =>
    TYPE_OPTIONS.map((option) => (
      <button key={option.value} type="button" className={className} aria-pressed={type === option.value} onClick={() => setType(option.value)}>
        {option.label}
      </button>
    ))
  const tagButtons = tags.map((tag) => (
    <button key={tag} type="button" className="sh-chip" aria-pressed={picked.includes(tag)} onClick={() => toggleTag(tag)}>
      {tag}
    </button>
  ))

  const favoritesButton =
    favorites.ready && (favorites.canEdit || favoriteCount > 0 || favoritesOnly) ? (
      <button type="button" className="sh-chip sh-favc" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((on) => !on)}>
        <BookmarkIcon filled={favoritesOnly} size={14} />
        <span>收藏 {favoriteCount}</span>
      </button>
    ) : null
  const noFavorites = favoritesOnly && favoriteCount === 0

  return (
    <>
      <div className="sh-tb">
        <div className="wrap sh-tbi">
          <div className="sh-tr1">
            <div className="sh-sbox">
              <SearchIcon />
              <input
                type="search"
                aria-label="搜索好文共享"
                placeholder="搜索标题、摘要和正文"
                value={query}
                onFocus={loadIndex}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query ? (
                <button className="sh-sx" type="button" aria-label="清空搜索" onClick={() => setQuery("")}>
                  <CloseIcon />
                </button>
              ) : loading ? (
                <span className="sh-spin" aria-hidden="true" />
              ) : null}
            </div>
            <span className="sh-scope">只搜本栏目 · 全站搜索请用 Ctrl K</span>
            <div className="sh-seg sh-tseg" role="group" aria-label="来源类型">
              {typeButtons("")}
            </div>
            <button className="btn sh-fbtn" type="button" onClick={() => setSheet(true)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              <span>{filterCount ? `筛选 · ${filterCount}` : "筛选"}</span>
            </button>
          </div>
          <div className="sh-tr2">
            {favoritesButton}
            <div className="sh-chips" role="group" aria-label="标签">
              {tagButtons}
            </div>
            {filtering ? (
              <div className="sh-fstat" aria-live="polite">
                <span>
                  已筛选 · <b>{results.length}</b> 篇
                </span>
                <button className="sh-lk" type="button" onClick={clearAll}>
                  清除
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="wrap sh-lb">
        {filtering ? (
          <section className="sh-batch">
            <header className="sh-bh">
              <h2 className="serif sh-bd">{q ? "搜索结果" : favoritesOnly ? "收藏" : "筛选结果"}</h2>
              <span className="sh-bc">{q ? `按相关度排列 · ${favoritesOnly ? "只看收藏" : "全部批次"}` : favoritesOnly ? "最近收藏的在前" : "全部批次"}</span>
            </header>
            <div>
              {results.length > 0 ? (
                results.map((item) => <Item key={item.id} item={item} query={q} />)
              ) : (
                <div className="sh-nores">
                  <h3 className="serif">{noFavorites ? "还没有收藏" : "没有找到相关好文"}</h3>
                  <p>{noFavorites ? "收藏的好文会一直留在这里，不受 6 个月的限制。" : "换个关键词试试，或者清除筛选条件，在全部好文里查找。"}</p>
                  <button className="btn" type="button" onClick={clearAll}>
                    清除搜索和筛选
                  </button>
                </div>
              )}
            </div>
          </section>
        ) : (
          <>
            {batches.slice(0, shown).map((batch) => (
              <section className="sh-batch" key={batch.date}>
                <header className="sh-bh">
                  <h2 className="serif sh-bd">{batch.label}</h2>
                  <span className="sh-bc">· {batch.items.length} 篇</span>
                </header>
                <div>
                  {batch.items.map((item) => (
                    <Item key={item.id} item={item} query="" />
                  ))}
                </div>
              </section>
            ))}
            {batches.length > shown ? (
              <div className="sh-more">
                <button className="btn" type="button" onClick={() => setShown((n) => n + BATCHES_SHOWN)}>
                  显示更早的批次
                </button>
                <span>还有 {batches.length - shown} 个批次</span>
              </div>
            ) : null}
          </>
        )}
      </div>

      {sheet ? (
        <div className="sh-ovl">
          <button className="sh-scrim" type="button" aria-label="关闭筛选面板" onClick={() => setSheet(false)} />
          <div className="sh-sheet" role="dialog" aria-modal="true" aria-label="筛选">
            <span className="sh-grab" aria-hidden="true" />
            <div className="sh-shh">
              <h2 className="serif">筛选</h2>
              <button className="sh-ib" type="button" aria-label="关闭" onClick={() => setSheet(false)}>
                <CloseIcon size={18} />
              </button>
            </div>
            {favoritesButton ? (
              <>
                <div className="sh-shl">收藏</div>
                <div className="sh-opts">{favoritesButton}</div>
              </>
            ) : null}
            <div className="sh-shl">来源类型</div>
            <div className="sh-opts">{typeButtons("sh-opt")}</div>
            <div className="sh-shl">标签（可多选）</div>
            <div className="sh-opts">{tagButtons}</div>
            <div className="sh-shf">
              <button className="btn" type="button" onClick={clearAll}>
                清除
              </button>
              <button className="btn solid" type="button" onClick={() => setSheet(false)}>
                {filtering ? `查看 ${results.length} 篇` : "完成"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
