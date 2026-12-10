'use client'

import { useEffect, useSyncExternalStore } from "react"

// The Author's favourites, kept in Cloudflare D1 behind functions/_middleware.ts
// (docs/design/share.md §5.6). The pages are static, so the list is fetched in the
// browser, once, and shared by every component. Only the Author's own password may change it;
// everyone else sees the marks. Where the endpoint does not exist (next dev) or is not
// set up, `ready` stays false and nothing about favourites is shown.

const ENDPOINT = "/share/__favorites"

type Failure = "retry" | "login"

interface FavoritesState {
  ready: boolean
  canEdit: boolean
  /** Newest first. */
  ids: readonly string[]
  /** Articles whose last change was not saved. */
  failed: Readonly<Record<string, Failure>>
}

const INITIAL: FavoritesState = { ready: false, canEdit: false, ids: [], failed: {} }
let state = INITIAL
let loading = false
const saving = new Set<string>()
const listeners = new Set<() => void>()

function update(change: Partial<FavoritesState>) {
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function load() {
  if (loading || state.ready) return
  loading = true
  try {
    const res = await fetch(ENDPOINT)
    if (!res.ok) return
    const body = (await res.json()) as { canEdit: boolean; ids: string[] }
    update({ ready: true, canEdit: body.canEdit, ids: body.ids })
  } catch {
    // Offline, or no endpoint here: the pages work without favourites.
  } finally {
    loading = false
  }
}

function withFavorite(id: string, on: boolean): string[] {
  const others = state.ids.filter((other) => other !== id)
  return on ? [id, ...others] : others
}

/** Shows the change at once and takes it back if it could not be saved. */
async function toggle(id: string) {
  if (saving.has(id)) return
  saving.add(id)
  const on = !state.ids.includes(id)
  const failed = { ...state.failed }
  delete failed[id]
  update({ ids: withFavorite(id, on), failed })

  let failure: Failure | null = null
  try {
    const res = await fetch(`${ENDPOINT}/${id}`, { method: on ? "PUT" : "DELETE" })
    if (!res.ok) failure = res.status === 401 || res.status === 403 ? "login" : "retry"
  } catch {
    failure = "retry"
  }
  if (failure) update({ ids: withFavorite(id, !on), failed: { ...state.failed, [id]: failure } })
  saving.delete(id)
}

export function useFavorites(): FavoritesState {
  useEffect(() => {
    void load()
  }, [])
  return useSyncExternalStore(subscribe, () => state, () => INITIAL)
}

export function BookmarkIcon({ filled, size = 16 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 4h11v16L12 15.8 6.5 20z" />
    </svg>
  )
}

const FAILURE_LABELS: Record<Failure, string> = { retry: "没有保存，请重试", login: "登录已失效，请重新登录" }

/** A toggle for the Author; for everyone else a plain mark on favourites. */
export function FavoriteButton({ id, title, variant }: { id: string; title: string; variant: "icon" | "full" }) {
  const { ready, canEdit, ids, failed } = useFavorites()
  if (!ready) return null
  const on = ids.includes(id)

  if (!canEdit) {
    if (!on) return null
    return (
      <span className={`sh-fav on${variant === "icon" ? " sh-favw-icon sh-favi" : ""}`} title="博主收藏">
        <BookmarkIcon filled size={variant === "icon" ? 18 : 16} />
        <span className={variant === "icon" ? "sr-only" : undefined}>博主收藏</span>
      </span>
    )
  }

  const failure = failed[id]
  return (
    <span className={`sh-favw sh-favw-${variant}`}>
      <button
        type="button"
        className={variant === "full" ? `btn sh-favb${on ? " on" : ""}` : `sh-fav sh-favi${on ? " on" : ""}`}
        aria-pressed={on}
        aria-label={variant === "icon" ? `收藏《${title}》` : undefined}
        title={on ? "取消收藏" : "收藏后永久保留"}
        onClick={() => void toggle(id)}
      >
        <BookmarkIcon filled={on} size={variant === "icon" ? 18 : 16} />
        {variant === "full" ? <span>{on ? "已收藏" : "收藏"}</span> : null}
      </button>
      <span className="sh-fave" role="status">
        {failure ? FAILURE_LABELS[failure] : ""}
      </span>
    </span>
  )
}
