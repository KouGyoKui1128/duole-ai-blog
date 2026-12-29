// Saves the ids of the favourite and the deleted 好文 to content/share-favorites.json and
// content/share-removed.json before a build, so lib/share.ts can keep the first past the
// retention period and leave the second out (docs/design/share.md §4.6, §5.7).
//
// Both live in a Cloudflare D1 database written by functions/_middleware.ts. Any failure here
// must stop the deployment: building without the lists would take every older favourite off
// the site and put the deleted articles back.
//
// Environment: CLOUDFLARE_API_TOKEN (with D1 read access), CLOUDFLARE_ACCOUNT_ID,
// SHARE_FAVORITES_DB_ID.

import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const CONTENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "content")
const ATTEMPTS = 3

function required(name) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`缺少环境变量 ${name}`)
  return value
}

/** @param {"favorites" | "removed"} table */
async function query(table) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${required("CLOUDFLARE_ACCOUNT_ID")}/d1/database/${required("SHARE_FAVORITES_DB_ID")}/query`
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${required("CLOUDFLARE_API_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql: `SELECT id FROM ${table} ORDER BY id` }),
    signal: AbortSignal.timeout(30_000),
  })
  const body = await res.json().catch(() => null)
  if (res.ok && body?.success && Array.isArray(body.result?.[0]?.results)) return body.result[0].results.map((row) => row.id)

  const reason = (body?.errors ?? []).map((e) => `${e.code} ${e.message}`).join("; ")
  // The middleware creates the tables the first time someone opens /share/.
  if (reason.includes(`no such table: ${table}`)) return []
  throw new Error(`D1 返回 ${res.status}${reason ? `: ${reason}` : ""}`)
}

async function queryWithRetry(table) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await query(table)
    } catch (error) {
      if (attempt === ATTEMPTS) throw error
      await new Promise((resolve) => setTimeout(resolve, 3000 * attempt))
    }
  }
}

try {
  const favorites = await queryWithRetry("favorites")
  const removed = await queryWithRetry("removed")
  await mkdir(CONTENT_DIR, { recursive: true })
  await writeFile(path.join(CONTENT_DIR, "share-favorites.json"), JSON.stringify(favorites))
  await writeFile(path.join(CONTENT_DIR, "share-removed.json"), JSON.stringify(removed))
  console.log(`好文收藏: ${favorites.length} 篇`)
  console.log(`已删除的好文: ${removed.length} 篇`)
} catch (error) {
  console.error(`读取好文的收藏和删除记录失败，停止部署，以免收藏的好文下线、删除的好文重新出现: ${error.message}`)
  process.exitCode = 1
}
