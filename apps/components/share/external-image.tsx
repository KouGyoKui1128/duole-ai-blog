'use client'

import { useState, type ComponentProps } from "react"

/**
 * Images in shared articles stay on the original site (docs/design/share.md §4.3), except
 * those whose address expires, which are copies under /share/img/ (§4.7):
 * lazy, without a referrer, and replaced by a quiet placeholder when they fail.
 * Spans, not figure, because Markdown puts images inside a paragraph.
 */
export function ExternalImage({ src, alt }: ComponentProps<"img">) {
  const [broken, setBroken] = useState(false)
  if (typeof src !== "string" || !/^https?:\/\//.test(src)) return null

  return (
    <span className="sh-fig">
      {broken ? (
        <span className="sh-broken" role="img" aria-label="图片无法加载">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3.5" y="4.5" width="17" height="15" rx="1" />
            <path d="M3.5 15l5-4.5 4 3.5 3-2.5 4.5 4M4 4l16 16" />
          </svg>
          <span>图片无法加载</span>
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- third-party images, no optimisation in a static export
        <img src={src} alt={alt ?? ""} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      )}
      {alt ? <span className="sh-cap">{alt}</span> : null}
    </span>
  )
}
