// Builds the public site as plain files in out/, ready to upload to a CDN.
//
//   SERVER_API_BASE=https://<backend>/api/v1 npm run build:static
//
// 1. Wakes the backend (Render's free plan sleeps) so the build does not time out.
// 2. Runs `next build` with STATIC_EXPORT=1: every public page is fetched once and
//    written as HTML. The admin is left out (see next.config.ts).
// 3. Copies every image the pages point at from Vercel Blob into out/media/, so
//    readers only ever load files from the CDN.

import { spawn } from "node:child_process"
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const OUT_DIR = path.join(APP_DIR, "out")
const API_BASE = (process.env.SERVER_API_BASE || "http://127.0.0.1:8000/api/v1").trim().replace(/\/$/, "")

const WAKE_TIMEOUT_MS = 3 * 60 * 1000
const WAKE_RETRY_MS = 5000
// Must match toStaticMediaUrls in lib/build-mode.ts.
const MEDIA_REF = /\/media\/([a-z0-9]+)\/([A-Za-z0-9_\-./]+?\.(?:jpe?g|png|webp|gif|avif|svg))/g
const TEXT_FILE = /\.(html|txt|json|js|css)$/
// Must match NO_PAGES_SLUG in lib/content.ts.
const NO_PAGES_SLUG = "__no-pages__"

function fail(message) {
  console.error(`\n静态构建失败: ${message}`)
  process.exit(1)
}

async function wakeBackend() {
  const healthUrl = `${new URL(API_BASE).origin}/health`
  console.log(`[1/3] 唤醒后端 ${healthUrl}`)
  const deadline = Date.now() + WAKE_TIMEOUT_MS
  while (Date.now() < deadline) {
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(30_000) })
      if (res.ok) return
    } catch {
      // Still waking up.
    }
    await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_MS))
  }
  fail(`后端在 ${WAKE_TIMEOUT_MS / 60000} 分钟内没有响应。检查 SERVER_API_BASE 是否正确。`)
}

function nextBuild() {
  console.log("[2/3] 生成页面 (next build)")
  return new Promise((resolve) => {
    const child = spawn("npx", ["next", "build"], {
      cwd: APP_DIR,
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, STATIC_EXPORT: "1", SERVER_API_BASE: API_BASE },
    })
    child.on("exit", (code) => (code === 0 ? resolve() : fail(`next build 退出码 ${code}`)))
  })
}

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else yield full
  }
}

/**
 * The router prefetches each page's segments as flat files such as
 * blog/__next.blog.__PAGE__.txt. On Windows, Next.js 16 builds that name from a
 * path with backslashes and writes blog/__next.blog/__PAGE__.txt instead, so
 * every prefetch 404s. Move such files to the flat names the router asks for.
 */
async function flattenSegmentFiles() {
  const nested = []
  for await (const file of walk(OUT_DIR)) {
    const parts = path.relative(OUT_DIR, file).split(path.sep)
    const start = parts.findIndex((part, index) => part.startsWith("__next.") && index < parts.length - 1)
    if (start >= 0) nested.push({ file, parts, start })
  }
  for (const { file, parts, start } of nested) {
    await rename(file, path.join(OUT_DIR, ...parts.slice(0, start), parts.slice(start).join(".")))
  }
  const dirs = new Set(nested.map(({ parts, start }) => path.join(OUT_DIR, ...parts.slice(0, start + 1))))
  for (const dir of dirs) await rm(dir, { recursive: true, force: true })
}

/** Deletes the stand-in pages built for routes that have no pages yet. */
async function removeStandInPages() {
  const standIns = []
  for await (const file of walk(OUT_DIR)) {
    if (file.split(path.sep).includes(NO_PAGES_SLUG)) standIns.push(file)
  }
  const dirs = new Set(standIns.map((file) => file.slice(0, file.indexOf(NO_PAGES_SLUG) + NO_PAGES_SLUG.length)))
  for (const dir of dirs) await rm(dir, { recursive: true, force: true })
}

async function copyMedia() {
  console.log("[3/3] 复制图片")
  const wanted = new Map()
  for await (const file of walk(OUT_DIR)) {
    if (!TEXT_FILE.test(file)) continue
    for (const [, store, imagePath] of (await readFile(file, "utf8")).matchAll(MEDIA_REF)) {
      if (imagePath.split("/").includes("..")) fail(`图片路径不合法: ${imagePath}`)
      wanted.set(`${store}/${imagePath}`, `https://${store}.public.blob.vercel-storage.com/${imagePath}`)
    }
  }

  const failed = []
  for (const [relative, url] of wanted) {
    let saved = false
    for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
        if (!res.ok) throw new Error(String(res.status))
        const target = path.join(OUT_DIR, "media", ...relative.split("/"))
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, Buffer.from(await res.arrayBuffer()))
        saved = true
      } catch {
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 2000))
      }
    }
    if (!saved) failed.push(url)
  }

  if (failed.length > 0) fail(`有 ${failed.length} 张图片下载失败:\n  ${failed.join("\n  ")}`)
  console.log(`      ${wanted.size} 张图片`)
}

await wakeBackend()
await nextBuild()
await flattenSegmentFiles()
await removeStandInPages()
await copyMedia()
console.log(`\n完成: ${OUT_DIR}`)
