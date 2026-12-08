'use client'

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react"

export type ReaderLanguage = "zh" | "en"

export interface ReaderHeading {
  id: string
  text: string
  level: 2 | 3
}

export interface ReaderSource {
  sourceName: string
  author: string | null
  published: string | null
  batch: string
  url: string
  host: string
}

interface ReaderState {
  /** Both 中文 and English exist, so the switch is shown. */
  bilingual: boolean
  lang: ReaderLanguage
  setLang: (lang: ReaderLanguage) => void
  toc: ReaderHeading[]
  tocTitle: string
  activeId: string
}

const ReaderContext = createContext<ReaderState | null>(null)
const LANG_KEY = "duole-share-lang"
const LANG_EVENT = "duole-share-lang"

// The chosen language lives in localStorage so it carries over between articles.
// The build renders 中文 (the server snapshot); a saved English choice applies on load.
function subscribeLang(onChange: () => void) {
  window.addEventListener("storage", onChange)
  window.addEventListener(LANG_EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onChange)
    window.removeEventListener(LANG_EVENT, onChange)
  }
}

function savedLang(): ReaderLanguage {
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh"
  } catch {
    return "zh"
  }
}

function saveLang(lang: ReaderLanguage) {
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {}
  window.dispatchEvent(new Event(LANG_EVENT))
}

function useReader(): ReaderState {
  const state = useContext(ReaderContext)
  if (!state) throw new Error("useReader outside ShareReader")
  return state
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "start" })
}

interface ShareReaderProps {
  bilingual: boolean
  /** The language shown when there is only one. */
  only: ReaderLanguage
  toc: Record<ReaderLanguage, ReaderHeading[]>
  tocTitle: string
  children: React.ReactNode
}

/** Holds the 中文 / English choice for one article page and the heading being read. */
export function ShareReader({ bilingual, only, toc, tocTitle, children }: ShareReaderProps) {
  const chosen = useSyncExternalStore(subscribeLang, savedLang, () => "zh" as const)
  const [activeId, setActiveId] = useState("")
  const lang = bilingual ? chosen : only
  const setLang = saveLang

  const headings = toc[lang]
  useEffect(() => {
    const targets = headings.map((h) => document.getElementById(h.id)).filter((el): el is HTMLElement => el !== null)
    if (targets.length === 0) return
    const onScroll = () => {
      let current = targets[0].id
      for (const el of targets) if (el.getBoundingClientRect().top < 140) current = el.id
      setActiveId(current)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [headings])

  return (
    <ReaderContext.Provider value={{ bilingual, lang, setLang, toc: headings, tocTitle, activeId }}>
      {children}
    </ReaderContext.Provider>
  )
}

export function LangSwitch({ className = "" }: { className?: string }) {
  const { bilingual, lang, setLang } = useReader()
  if (!bilingual) return null
  return (
    <div className={`sh-seg ${className}`} role="group" aria-label="正文语言">
      <button type="button" aria-pressed={lang === "zh"} onClick={() => setLang("zh")}>
        中文
      </button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        English
      </button>
    </div>
  )
}

/** One language's body. Both are in the HTML; switching only shows and hides them. */
export function LangPane({ lang, children }: { lang: ReaderLanguage; children: React.ReactNode }) {
  const reader = useReader()
  return (
    <div lang={lang === "en" ? "en" : "zh-CN"} hidden={reader.lang !== lang}>
      {children}
    </div>
  )
}

/** A post of an X thread, with its own 中 / EN switch that starts from the page's choice. */
export function ThreadPost({ id, index, total, zh, en }: { id: string; index: number; total: number; zh: React.ReactNode; en: React.ReactNode }) {
  const { bilingual, lang } = useReader()
  const [own, setOwn] = useState<ReaderLanguage | null>(null)
  const shown = own ?? lang
  return (
    <article className="sh-post" id={id}>
      <div className="sh-ph2">
        <span className="sh-pn">
          {index} / {total}
        </span>
        {bilingual ? (
          <div className="sh-seg sm" role="group" aria-label={`第 ${index} 条的语言`}>
            <button type="button" aria-pressed={shown === "zh"} onClick={() => setOwn("zh")}>
              中
            </button>
            <button type="button" aria-pressed={shown === "en"} onClick={() => setOwn("en")}>
              EN
            </button>
          </div>
        ) : null}
      </div>
      <div lang="zh-CN" hidden={bilingual && shown !== "zh"}>
        {zh}
      </div>
      {bilingual ? (
        <div lang="en" hidden={shown !== "en"}>
          {en}
        </div>
      ) : null}
    </article>
  )
}

function Toc({ onPick }: { onPick: (id: string) => void }) {
  const { toc, tocTitle, activeId } = useReader()
  if (toc.length === 0) return null
  return (
    <>
      <div className="sh-rl">{tocTitle}</div>
      <nav className="sh-toc" aria-label="目录">
        {toc.map((h) => (
          <button key={h.id} type="button" className={h.level === 3 ? "l3" : ""} aria-current={activeId === h.id} onClick={() => onPick(h.id)}>
            {h.text}
          </button>
        ))}
      </nav>
    </>
  )
}

function SourceInfo({ source, withBatch }: { source: ReaderSource; withBatch: boolean }) {
  return (
    <>
      <dl className="sh-ri">
        <dt>来源</dt>
        <dd>{source.sourceName}</dd>
        {source.author ? (
          <>
            <dt>作者</dt>
            <dd>{source.author}</dd>
          </>
        ) : null}
        {source.published ? (
          <>
            <dt>发布</dt>
            <dd>{source.published}</dd>
          </>
        ) : null}
        {withBatch ? (
          <>
            <dt>收录</dt>
            <dd>{source.batch}批次</dd>
          </>
        ) : null}
      </dl>
      <a className="sh-rlink" href={source.url} target="_blank" rel="noopener noreferrer">
        {source.host} ↗
      </a>
    </>
  )
}

/** The right-hand column on wide screens. */
export function ReaderRail({ source }: { source: ReaderSource }) {
  const { toc, bilingual } = useReader()
  return (
    <aside className="sh-rail" aria-label="文章信息">
      {toc.length > 0 ? (
        <section className="sh-rs">
          <Toc onPick={scrollToId} />
        </section>
      ) : null}
      {bilingual ? (
        <section className="sh-rs">
          <div className="sh-rl">语言</div>
          <LangSwitch />
        </section>
      ) : null}
      <section className="sh-rs">
        <div className="sh-rl">原文</div>
        <SourceInfo source={source} withBatch />
      </section>
      <button className="sh-totop" type="button" onClick={() => window.scrollTo({ top: 0 })}>
        ↑ 回到顶部
      </button>
    </aside>
  )
}

/** On phones the rail becomes a pill that opens a bottom sheet. */
export function ReaderSheet({ source }: { source: ReaderSource }) {
  const { toc, tocTitle, bilingual } = useReader()
  const [open, setOpen] = useState(false)
  const label = toc.length > 0 ? `${tocTitle}与原文` : "原文信息"

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const pick = (id: string) => {
    setOpen(false)
    requestAnimationFrame(() => scrollToId(id))
  }

  return (
    <>
      <div className="sh-pillw">
        <button className="sh-pill" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 7h16M4 12h10M4 17h13" />
          </svg>
          <span>{label}</span>
        </button>
      </div>
      {open ? (
        <div className="sh-ovl">
          <button className="sh-scrim" type="button" aria-label="关闭面板" onClick={() => setOpen(false)} />
          <div className="sh-sheet" role="dialog" aria-modal="true" aria-label={label}>
            <span className="sh-grab" aria-hidden="true" />
            <div className="sh-shh">
              <h2 className="serif">{label}</h2>
              <button className="sh-ib" type="button" aria-label="关闭" onClick={() => setOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {toc.length > 0 ? (
              <div style={{ marginTop: 20 }}>
                <Toc onPick={pick} />
              </div>
            ) : null}
            {bilingual ? (
              <>
                <div className="sh-shl">语言</div>
                <LangSwitch />
              </>
            ) : null}
            <div className="sh-shl">原文</div>
            <SourceInfo source={source} withBatch={false} />
          </div>
        </div>
      ) : null}
    </>
  )
}
