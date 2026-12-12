'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"

// The Author's favourites, kept in Cloudflare D1 behind functions/_middleware.ts
// (docs/design/share.md §5.6). The pages are static, so the list is fetched in the
// browser, once, and shared by every component. Only the Author's own password may change it.
// Everyone sees the bookmark buttons; a reader who presses one is asked for that password,
// and once it is given the change goes through. Where the endpoint does not exist (next dev)
// or is not set up, `ready` stays false and nothing about favourites is shown.

const ENDPOINT = "/share/__favorites"
const LOGIN = "/share/__login"
const OWNER_EXIT = "/share/__owner-exit"

interface FavoritesState {
  ready: boolean
  canEdit: boolean
  /** An owner password is set, so a reader can unlock editing. */
  canUnlock: boolean
  /** Newest first. */
  ids: readonly string[]
  /** Articles whose last change was not saved. */
  failed: Readonly<Record<string, true>>
  /** The article whose button opened the unlock dialog; its change is made once unlocked. */
  unlocking: string | null
}

const INITIAL: FavoritesState = { ready: false, canEdit: false, canUnlock: false, ids: [], failed: {}, unlocking: null }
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

async function fetchState(): Promise<boolean> {
  const res = await fetch(ENDPOINT)
  if (!res.ok) return false
  const body = (await res.json()) as { canEdit: boolean; canUnlock?: boolean; ids: string[] }
  update({ ready: true, canEdit: body.canEdit, canUnlock: Boolean(body.canUnlock), ids: body.ids })
  return true
}

async function load() {
  if (loading || state.ready) return
  loading = true
  try {
    await fetchState()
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

/** Shows the change at once and takes it back if it could not be saved. Without the right, asks for it. */
async function toggle(id: string) {
  if (!state.canEdit) {
    if (state.canUnlock) update({ unlocking: id })
    return
  }
  if (saving.has(id)) return
  saving.add(id)
  const on = !state.ids.includes(id)
  const failed = { ...state.failed }
  delete failed[id]
  update({ ids: withFavorite(id, on), failed })

  try {
    const res = await fetch(`${ENDPOINT}/${id}`, { method: on ? "PUT" : "DELETE" })
    if (res.status === 401 || res.status === 403) {
      // The owner cookie expired or was replaced: unlock again, then the change is retried.
      update({ ids: withFavorite(id, !on), canEdit: false, unlocking: state.canUnlock ? id : null })
    } else if (!res.ok) {
      update({ ids: withFavorite(id, !on), failed: { ...state.failed, [id]: true } })
    }
  } catch {
    update({ ids: withFavorite(id, !on), failed: { ...state.failed, [id]: true } })
  } finally {
    saving.delete(id)
  }
}

type UnlockResult = "ok" | "wrong" | "throttled" | "unconfigured" | "failed"

/** Asks for the owner role only, so the shared password cannot pass for an unlock. */
async function unlock(password: string): Promise<UnlockResult> {
  try {
    const res = await fetch(LOGIN, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, role: "owner" }),
      credentials: "same-origin",
    })
    if (res.status === 401) return "wrong"
    if (res.status === 429) return "throttled"
    if (res.status === 503) return "unconfigured"
    if (!res.ok) return "failed"
    if (!(await fetchState()) || !state.canEdit) return "failed"
  } catch {
    return "failed"
  }
  const id = state.unlocking
  update({ unlocking: null })
  if (id) void toggle(id)
  return "ok"
}

function closeUnlock() {
  update({ unlocking: null })
}

/** Back to the shared password's rights, without typing it. */
async function exitOwner(): Promise<boolean> {
  try {
    const res = await fetch(OWNER_EXIT, { method: "POST", credentials: "same-origin" })
    if (!res.ok) return false
    update({ canEdit: false, failed: {} })
    return true
  } catch {
    return false
  }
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

/** A toggle for the Author and, where an owner password is set, for readers too (it asks to unlock). */
export function FavoriteButton({ id, title, variant }: { id: string; title: string; variant: "icon" | "full" }) {
  const { ready, canEdit, canUnlock, ids, failed, unlocking } = useFavorites()
  if (!ready) return null
  const on = ids.includes(id)

  if (!canEdit && !canUnlock) {
    if (!on) return null
    return (
      <span className={`sh-fav on${variant === "icon" ? " sh-favw-icon sh-favi" : ""}`} title="博主收藏">
        <BookmarkIcon filled size={variant === "icon" ? 18 : 16} />
        <span className={variant === "icon" ? "sr-only" : undefined}>博主收藏</span>
      </span>
    )
  }

  const hint = !canEdit ? (on ? "博主收藏 · 仅博主可修改" : "收藏仅限博主") : on ? "取消收藏" : "收藏后永久保留"
  return (
    <span className={`sh-favw sh-favw-${variant}`}>
      <button
        type="button"
        className={variant === "full" ? `btn sh-favb${on ? " on" : ""}` : `sh-fav sh-favi${on ? " on" : ""}`}
        aria-pressed={on}
        aria-haspopup={canEdit ? undefined : "dialog"}
        aria-label={variant === "icon" ? `收藏《${title}》` : undefined}
        title={hint}
        onClick={() => void toggle(id)}
      >
        <BookmarkIcon filled={on} size={variant === "icon" ? 18 : 16} />
        {variant === "full" ? <span>{on ? (canEdit ? "已收藏" : "博主收藏") : "收藏"}</span> : null}
      </button>
      <span className="sh-fave" role="status">
        {failed[id] ? "没有保存，请重试" : ""}
      </span>
      {unlocking === id ? createPortal(<UnlockDialog />, document.body) : null}
    </span>
  )
}

const UNLOCK_MESSAGES: Record<Exclude<UnlockResult, "ok">, string> = {
  wrong: "密码不对，请再试一次",
  throttled: "尝试次数过多，请稍后再试",
  unconfigured: "密码锁还没有配置好",
  failed: "暂时无法验证，请稍后再试",
}

/** A modal asking for the Author's password; the native <dialog> keeps focus inside and closes on Esc. */
function UnlockDialog() {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Exclude<UnlockResult, "ok"> | null>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const opener = document.activeElement as HTMLElement | null
    element.showModal()
    input.current?.focus()
    return () => {
      if (element.open) element.close()
      opener?.focus()
    }
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password || busy) return
    setBusy(true)
    const result = await unlock(password)
    // On success the dialog is already gone.
    if (result === "ok") return
    setBusy(false)
    setError(result)
    if (result === "wrong") input.current?.select()
  }

  return (
    <dialog
      ref={dialog}
      className="sh-dlg"
      aria-labelledby="sh-dlg-title"
      aria-describedby="sh-dlg-desc"
      onCancel={(event) => {
        event.preventDefault()
        closeUnlock()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeUnlock()
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="sh-dlg-title" className="serif">
          解锁收藏
        </h2>
        <p id="sh-dlg-desc" className="sh-dlgp">
          收藏仅限博主。为了安全，请输入博主专用密码解锁。
        </p>
        {/* Lets a password manager keep this password apart from the shared one. */}
        <input type="text" name="username" autoComplete="username" value="博主" readOnly hidden />
        <label className="sh-flabel" htmlFor="sh-owner-password">
          博主密码
        </label>
        <div className={`sh-pwrow${error === "wrong" ? " err" : ""}`}>
          <input
            ref={input}
            id="sh-owner-password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (error) setError(null)
            }}
            placeholder="输入博主密码"
            disabled={busy}
            aria-invalid={error === "wrong"}
            aria-describedby="sh-owner-password-msg"
          />
          <button type="button" className="sh-eye" onClick={() => setShow((s) => !s)} aria-label={show ? "隐藏密码" : "显示密码"} disabled={busy}>
            <span>{show ? "隐藏" : "显示"}</span>
          </button>
        </div>
        <p id="sh-owner-password-msg" className="sh-fmsg" aria-live="polite">
          {error ? UNLOCK_MESSAGES[error] : ""}
        </p>
        <div className="sh-dlgf">
          <button type="button" className="btn" onClick={closeUnlock}>
            取消
          </button>
          <button type="submit" className="btn solid" disabled={busy || !password}>
            {busy ? (
              <>
                <span className="sh-spin" aria-hidden="true" />
                <span>正在验证…</span>
              </>
            ) : (
              <span>解锁</span>
            )}
          </button>
        </div>
        <p className="sh-fnote">解锁后 7 天内有效，可以随时退出博主身份</p>
      </form>
    </dialog>
  )
}

/** " · 博主身份 · 退出" after the list page's stats, while the Author is unlocked. */
export function OwnerStatus() {
  const { ready, canEdit } = useFavorites()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!ready || !canEdit) return null

  const exit = async () => {
    setBusy(true)
    setFailed(false)
    const ok = await exitOwner()
    setBusy(false)
    setFailed(!ok)
  }

  return (
    <span className="sh-owner">
      {" · 博主身份 · "}
      <button type="button" className="sh-exit" onClick={() => void exit()} disabled={busy} title="变回普通读者，不需要重新输入共享密码">
        {failed ? "退出失败，请重试" : "退出"}
      </button>
    </span>
  )
}
