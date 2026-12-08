'use client'

import { useEffect, useRef, useState } from "react"

type Status = "idle" | "loading" | "error" | "locked" | "failed" | "unconfigured"

const MESSAGES: Record<Status, string> = {
  idle: "",
  loading: "",
  error: "密码不对，请再试一次",
  locked: "尝试次数过多，请 10 分钟后再试",
  failed: "暂时无法验证，请稍后再试",
  unconfigured: "密码锁还没有配置好，请联系博主",
}

/** Only paths inside the section, so the form can never send anyone off-site. */
function nextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next") ?? ""
  return /^\/share\/[A-Za-z0-9_./-]*$/.test(next) && !next.includes("..") ? next : "/share/"
}

/**
 * Posts the password to functions/share/_middleware.ts, which sets the cookie
 * (docs/design/share.md §5). The form never handles anything but the password.
 */
export function ShareLoginForm() {
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [status, setStatus] = useState<Status>("idle")
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password || status === "loading" || status === "locked") return
    setStatus("loading")
    try {
      const res = await fetch("/share/__login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "same-origin",
      })
      if (res.ok) {
        window.location.replace(nextPath())
        return
      }
      setStatus(res.status === 401 ? "error" : res.status === 429 ? "locked" : res.status === 503 ? "unconfigured" : "failed")
      if (res.status === 401) input.current?.select()
    } catch {
      setStatus("failed")
    }
  }

  const loading = status === "loading"
  const locked = status === "locked"
  const invalid = status === "error"

  return (
    <form onSubmit={submit} noValidate>
      <label className="sh-flabel" htmlFor="share-password">
        访问密码
      </label>
      <div className={`sh-pwrow${invalid ? " err" : ""}${locked ? " dis" : ""}`}>
        <input
          ref={input}
          id="share-password"
          name="password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            if (invalid) setStatus("idle")
          }}
          placeholder="输入密码"
          disabled={loading || locked}
          aria-invalid={invalid}
          aria-describedby="share-password-msg"
        />
        <button type="button" className="sh-eye" onClick={() => setShow((s) => !s)} aria-label={show ? "隐藏密码" : "显示密码"} disabled={loading || locked}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {show ? <path d="M4 4l16 16" /> : null}
          </svg>
          <span>{show ? "隐藏" : "显示"}</span>
        </button>
      </div>
      <p id="share-password-msg" className="sh-fmsg" aria-live="polite">
        {MESSAGES[status]}
      </p>
      <button className="btn solid sh-wide" type="submit" disabled={loading || locked}>
        {loading ? (
          <>
            <span className="sh-spin" aria-hidden="true" />
            <span>正在验证…</span>
          </>
        ) : (
          <span>进入</span>
        )}
      </button>
      <p className="sh-fnote">登录后 30 天内无需再次输入</p>
    </form>
  )
}
