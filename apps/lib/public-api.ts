import { connection } from "next/server"

import { getServerApiBase } from "@/lib/api-base"
import { STATIC_EXPORT, toStaticMediaUrls } from "@/lib/build-mode"
import { fetchTextWithRetry } from "@/lib/fetch-retry"

// The free backend sleeps when idle. Serving public pages from the data cache
// means a visitor gets the last good copy while the backend wakes up.
const PUBLIC_REVALIDATE_SECONDS = 60

/**
 * Server build only: render this page at request time, so that builds never
 * depend on the backend being awake. Pages with generateStaticParams must not
 * call it; the server build renders them on first request and caches them instead.
 */
export async function renderAtRequestTime(): Promise<void> {
  if (!STATIC_EXPORT) await connection()
}

/** Reads a public API path and returns the parsed JSON body. */
export async function fetchPublicJson(path: string): Promise<unknown> {
  const url = `${getServerApiBase()}${path}`

  if (STATIC_EXPORT) {
    // Runs once per path during the build. build-static.mjs has already woken the backend,
    // but the free plan still drops a connection now and then, and one failure ends the build.
    return JSON.parse(toStaticMediaUrls(await fetchTextWithRetry(url, { cache: "force-cache" })))
  }

  const res = await fetch(url, { next: { revalidate: PUBLIC_REVALIDATE_SECONDS } })
  if (!res.ok) throw new Error(`failed to fetch ${path}: ${res.status}`)
  return res.json()
}
