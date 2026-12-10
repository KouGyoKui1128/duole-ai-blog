'use client'

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

const FILTER_DEBOUNCE_MS = 250

interface BlogSearchInputProps {
  query: string
  placeholder: string
  /** The list's address for a new keyword, keeping its other filters. */
  createHref: (query: string) => string
}

export function BlogSearchInput({ query, placeholder, createHref }: BlogSearchInputProps) {
  const router = useRouter()
  const timerRef = useRef(0)
  const [value, setValue] = useState(query)
  const [urlQuery, setUrlQuery] = useState(query)
  const [typing, setTyping] = useState(false)

  // Follow outside changes such as clearing the filters, without undoing what is being typed.
  if (query !== urlQuery) {
    setUrlQuery(query)
    if (!typing) setValue(query)
  }

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const onChange = (next: string) => {
    setValue(next)
    setTyping(true)
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      setTyping(false)
      router.replace(createHref(next.trim()), { scroll: false })
    }, FILTER_DEBOUNCE_MS)
  }

  return (
    <label className="find">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.6-3.6" />
      </svg>
      <input
        type="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}
