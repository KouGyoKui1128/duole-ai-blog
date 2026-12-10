// Saves the ids of the favourite 好文 to content/share-favorites.json before a build, so
// lib/share.ts can keep those articles past the retention period (docs/design/share.md §4.6).
//
// The Author's favourites live in a Cloudflare D1 database written by functions/_middleware.ts.
// Any failure here must stop the deployment: building without the list would take every
// older favourite off the site.
//
// Environment: CLOUDFLARE_API_TOKEN (with D1 read access), CLOUDFLARE_ACCOUNT_ID,
// SHARE_FAVORITES_DB_ID.

import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const OUTPUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "content", "share-favorites.json")
const ATTEMPTS = 3

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`缺少环境变量 ${name}`)
  return value
}

async function query() {
  const url = `https://api.cloudflare.com/client/v4/accounts/${required("CLOUDFLARE_ACCOUNT_ID")}/d1/database/${required("SHARE_FAVORITES_DB_ID")}/query`
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${required("CLOUDFLARE_API_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql: "SELECT id FROM favorites ORDER BY id" }),
    signal: AbortSignal.timeout(30_000),
  })
  const body = await res.json().catch(() => null)
  if (res.ok && body?.success && Array.isArray(body.result?.[0]?.results)) return body.result[0].results.map((row) => row.id)

  const reason = (body?.errors ?? []).map((e) => `${e.code} ${e.message}`).join("; ")
  // The middleware creates the table the first time someone opens /share/.
  if (/no such table: favorites/.test(reason)) return []
  throw new Error(`D1 返回 ${res.status}${reason ? `: ${reason}` : ""}`)
}

async function queryWithRetry() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await query()
    } catch (error) {
      if (attempt === ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, 3000 * attempt))
    }
  }
}

try {
  const ids = await queryWithRetry()
  await mkdir(path.dirname(OUTPUT), { recursive: true })
  await writeFile(OUTPUT, JSON.stringify(ids))
  console.log(`好文收藏: ${ids.length} 篇`)
} catch (error) {
  console.error(`读取好文收藏失败，停止部署，以免收藏的好文下线: ${error.message}`)
  process.exitCode = 1
}
