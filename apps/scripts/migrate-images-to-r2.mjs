// One-off: moves the images from Vercel Blob to Cloudflare R2 (docs/design/share.md §7).
//
//   node scripts/migrate-images-to-r2.mjs           look only, changes nothing
//   node scripts/migrate-images-to-r2.mjs --copy    also copy the images to R2
//   node scripts/migrate-images-to-r2.mjs --apply   also point the database at R2
//
// Safe to run again: images already in R2 are skipped, and nothing is deleted from Blob.
// --apply needs a backup made by scripts/export-production.ps1 in the last 24 hours. It
// changes the database in one transaction and first writes a .sql file that undoes it.
//
// Reads R2_* from apps/.env.local and DATABASE_URL_UNPOOLED from the repository's .env.local
// (`neon env pull`); --db-env-file <path> uses another file. Needs psql. Prints no secrets.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs, parseEnv } from "node:util"

import { AwsClient } from "aws4fetch"

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const REPO_DIR = path.resolve(APP_DIR, "..")
const DAY_MS = 24 * 60 * 60 * 1000

const BLOB_HOST = String.raw`https://[a-z0-9]+\.public\.blob\.vercel-storage\.com/`
// Whatever follows the host up to a character that cannot be part of a URL in Markdown or JSON.
const BLOB_REF = String.raw`${BLOB_HOST}[^\s)<>"'\\]*`
// What the admin's uploads look like. Anything else needs a person to look at it.
const IMAGE_URL = new RegExp(String.raw`^${BLOB_HOST}((?:articles|projects)/[\w-]+\.(jpg|jpeg|png|webp|gif))$`)
const CONTENT_TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" }
// Same as lib/r2.ts.
const CACHE_CONTROL = "public, max-age=31536000, immutable"

const { values: args } = parseArgs({
  options: {
    copy: { type: "boolean", default: false },
    apply: { type: "boolean", default: false },
    "db-env-file": { type: "string", default: path.join(REPO_DIR, ".env.local") },
    "backup-dir": { type: "string", default: path.resolve(REPO_DIR, "..", "duole-ai-blog-backups") },
  },
})

class Stop extends Error {}

function fail(message) {
  throw new Stop(message)
}

// Not process.exit(): on Windows that crashes Node while a download is still closing.
process.on("uncaughtException", (error) => {
  console.error(`\n迁移停止: ${error instanceof Stop ? error.message : error.stack}`)
  process.exitCode = 1
})

function readEnv(file, names) {
  if (!existsSync(file)) fail(`找不到 ${file}`)
  const env = parseEnv(readFileSync(file, "utf8"))
  for (const name of names) if (!env[name]?.trim()) fail(`${file} 里没有 ${name}`)
  return env
}

// ---- Database ----

const dbEnv = readEnv(args["db-env-file"], ["DATABASE_URL_UNPOOLED"])
const db = new URL(dbEnv.DATABASE_URL_UNPOOLED)
const psqlEnv = {
  ...process.env,
  // Environment variables keep the password off the command line.
  PGHOST: db.hostname,
  PGPORT: db.port || "5432",
  PGUSER: decodeURIComponent(db.username),
  PGPASSWORD: decodeURIComponent(db.password),
  PGDATABASE: db.pathname.slice(1),
  PGSSLMODE: db.searchParams.get("sslmode") || "prefer",
  PGCLIENTENCODING: "UTF8",
}

/** Runs SQL and returns its rows, each as one JSON value. */
function query(sql) {
  const result = spawnSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-f", "-"], {
    input: sql,
    env: psqlEnv,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
  if (result.error) fail(`运行不了 psql: ${result.error.message}`)
  if (result.status !== 0) fail(`数据库出错，没有改动任何数据:\n${result.stderr.trim()}`)
  return result.stdout.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line))
}

const literal = (text) => `'${text.replaceAll("'", "''")}'`
const identifier = (name) => `"${name.replaceAll('"', '""')}"`

/** Every text column in the database, so no field that holds an image address is missed. */
function textColumns() {
  return query(`
    SELECT json_build_object('table', c.table_name, 'column', c.column_name)
    FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      AND c.data_type IN ('text', 'character varying')
    ORDER BY 1::text;`)
}

/** [{ table, column, url, count }] for every Blob address in the database. */
function findReferences(columns) {
  const selects = columns.map(
    ({ table, column }) => `
    SELECT ${literal(table)} AS "table", ${literal(column)} AS "column", m[1] AS url
    FROM ${identifier(table)}, regexp_matches(${identifier(column)}, ${literal(`(${BLOB_REF})`)}, 'g') AS m`,
  )
  return query(`
    SELECT json_build_object('table', "table", 'column', "column", 'url', url, 'count', count(*))
    FROM (${selects.join(" UNION ALL ")}) AS refs GROUP BY "table", "column", url ORDER BY 1::text;`)
}

function replaceSql(references, from, to) {
  return references
    .map((ref) => {
      const [table, column] = [identifier(ref.table), identifier(ref.column)]
      return `UPDATE ${table} SET ${column} = replace(${column}, ${literal(from(ref))}, ${literal(to(ref))}) WHERE strpos(${column}, ${literal(from(ref))}) > 0;`
    })
    .join("\n")
}

// ---- Images ----

const r2 = readEnv(path.join(APP_DIR, ".env.local"), [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_BASE",
])
const publicBase = r2.R2_PUBLIC_BASE.trim().replace(/\/$/, "")
const client = new AwsClient({
  accessKeyId: r2.R2_ACCESS_KEY_ID.trim(),
  secretAccessKey: r2.R2_SECRET_ACCESS_KEY.trim(),
  service: "s3",
  region: "auto",
})
const objectUrl = (key) => `https://${r2.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com/${r2.R2_BUCKET.trim()}/${key}`
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest("hex")

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return Buffer.from(await res.arrayBuffer())
    } catch (error) {
      if (attempt === 3) fail(`下载失败 ${url}: ${error.message}`)
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
  }
}

/** True when R2 holds these exact bytes, false when the name is free. */
async function isStored(key, bytes) {
  const res = await client.fetch(objectUrl(key), { method: "HEAD" })
  if (res.status === 404) return false
  if (!res.ok) fail(`读不了 R2（HTTP ${res.status}）。检查密钥的权限和 bucket 名称。`)
  // For a file stored in one request, the ETag is its MD5.
  if (res.headers.get("etag")?.replaceAll('"', "") === hash("md5", bytes)) return true
  return fail(`R2 里已有同名但内容不同的文件: ${key}`)
}

async function copyImage({ key, extension }, bytes) {
  const res = await client.fetch(objectUrl(key), {
    method: "PUT",
    headers: { "Content-Type": CONTENT_TYPES[extension], "Cache-Control": CACHE_CONTROL },
    body: bytes,
  })
  if (!res.ok) fail(`写入 R2 失败（HTTP ${res.status}）: ${key}`)
}

function requireRecentBackup() {
  const dir = args["backup-dir"]
  const recent =
    existsSync(dir) &&
    readdirSync(dir).some(
      (name) => /^duole-blog-.*\.zip$/.test(name) && Date.now() - statSync(path.join(dir, name)).mtimeMs < DAY_MS,
    )
  if (!recent) fail(`${dir} 里没有 24 小时内的备份。先运行 scripts\\export-production.ps1。`)
}

// ---- Run ----

const copying = args.copy || args.apply
console.log(`模式: ${args.apply ? "复制图片并修改数据库" : args.copy ? "只复制图片" : "只预演，不做任何改动"}`)
console.log(`数据库: ${db.hostname}${dbEnv.NEON_BRANCH ? `（分支 ${dbEnv.NEON_BRANCH}）` : ""}`)
if (args.apply) requireRecentBackup()

const columns = textColumns()
const references = findReferences(columns)
const images = new Map()
for (const { url } of references) {
  const match = url.match(IMAGE_URL)
  if (!match) fail(`不认识的图片地址，需要人工处理: ${url}`)
  const [, key, extension] = match
  for (const other of images.values()) {
    if (other.key === key && other.url !== url) fail(`两个 Blob 存储里有同名图片: ${key}`)
  }
  images.set(url, { url, key, extension })
}

console.log(`\n数据库里有 ${images.size} 张 Blob 图片:`)
const places = new Map()
for (const ref of references) {
  const place = `${ref.table}.${ref.column}`
  places.set(place, (places.get(place) ?? 0) + ref.count)
}
for (const [place, count] of places) console.log(`  ${place}: ${count} 处`)

let alreadyStored = 0
let totalBytes = 0
for (const image of images.values()) {
  const bytes = await download(image.url)
  totalBytes += bytes.length
  if (await isStored(image.key, bytes)) alreadyStored++
  else if (copying) await copyImage(image, bytes)
  if (copying) {
    // Only now: asking earlier could leave a cached 404 at the public address.
    const published = await download(`${publicBase}/${image.key}`)
    if (hash("sha256", published) !== hash("sha256", bytes)) fail(`${publicBase}/${image.key} 和原图不一致`)
  }
}
console.log(`\n图片共 ${(totalBytes / 1024).toFixed(0)} KB，R2 里原来已有 ${alreadyStored} 张`)
if (copying) console.log(`已复制 ${images.size - alreadyStored} 张，并从 ${publicBase} 逐张核对，内容一致`)

if (!args.apply) {
  console.log(`\n${args.copy ? "数据库没有改动。" : "没有做任何改动。"}`)
} else if (references.length === 0) {
  console.log("\n数据库里没有需要改的地址。")
} else {
  const blobUrl = (ref) => ref.url
  const r2Url = (ref) => `${publicBase}/${images.get(ref.url).key}`

  mkdirSync(args["backup-dir"], { recursive: true })
  const stamp = new Date().toISOString().replace(/[-:]|\..*/g, "")
  const undoFile = path.join(args["backup-dir"], `undo-r2-migration-${stamp}.sql`)
  writeFileSync(undoFile, `BEGIN;\n${replaceSql(references, r2Url, blobUrl)}\nCOMMIT;\n`)

  const leftovers = columns
    .map(({ table, column }) => `EXISTS (SELECT 1 FROM ${identifier(table)} WHERE ${identifier(column)} ~ ${literal(BLOB_HOST)})`)
    .join("\n OR ")
  query(`
    BEGIN;
    ${replaceSql(references, blobUrl, r2Url)}
    DO $check$ BEGIN
      IF ${leftovers} THEN RAISE EXCEPTION 'Blob addresses remain: was something uploaded meanwhile? Run again.'; END IF;
    END $check$;
    COMMIT;`)
  console.log(`\n数据库已改为 ${publicBase}，没有剩下 Blob 地址。`)
  console.log(`撤销用的 SQL: ${undoFile}`)
}
