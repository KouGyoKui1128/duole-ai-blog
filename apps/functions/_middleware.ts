// Cloudflare Pages Functions middleware that locks /share/ (docs/design/share.md §5).
//
// It sits at the root, not in functions/share/, on purpose: Pages matches Functions
// routes against the raw path, but its asset server decodes the path before looking up
// a file, so /%73hare/ skipped a /share/ middleware and was served the locked files.
// Here every request is decoded and normalised first, and anything that resolves to
// /share (in any case or encoding) is checked. public/_routes.json keeps the hashed
// /_next/static/ files out of Functions, so ordinary page loads stay cheap.
//
// Without a valid cookie, page requests are sent to /share-login/ and everything else
// gets a bare 401, so no shared article leaves Cloudflare unlocked.
//
// Environment (Pages → Settings → Variables and Secrets, encrypted):
//   SHARE_PASSWORD       the password the Author hands out
//   SHARE_COOKIE_SECRET  random, set once
//   SHARE_OWNER_PASSWORD optional, the Author's own password: also unlocks the section,
//                        and is the only one that may change the favourites or delete articles
// A cookie is signed with the secret and the password it was given for, so changing a
// password signs out everyone who used it. A reader's cookie lasts 30 days, the owner's 7,
// so an owner cookie left on someone else's computer does not last long.
// If SHARE_PASSWORD or SHARE_COOKIE_SECRET is missing the section stays locked: fail closed.
//
// Binding (Pages → Settings → Bindings):
//   SHARE_DB             D1 database holding the favourites (docs/design/share.md §5.6) and
//                        the deleted articles (§5.7). Without it the pages show neither.
//   SHARE_IMAGES         private R2 bucket with copies of article images whose original address
//                        expires (§4.7). ai-daily fills it. Without it those images do not load.

interface D1Statement {
  bind: (...values: unknown[]) => D1Statement
}

interface D1Database {
  prepare: (sql: string) => D1Statement
  batch: (statements: D1Statement[]) => Promise<{ results: Record<string, unknown>[] }[]>
}

interface R2ObjectBody {
  body: ReadableStream
  size: number
  httpEtag: string
}

interface R2Bucket {
  get: (key: string) => Promise<R2ObjectBody | null>
}

interface Env {
  SHARE_PASSWORD?: string
  SHARE_COOKIE_SECRET?: string
  SHARE_OWNER_PASSWORD?: string
  SHARE_DB?: D1Database
  SHARE_IMAGES?: R2Bucket
}

/** An Env in which the lock itself is configured. */
type LockEnv = Env & { SHARE_PASSWORD: string; SHARE_COOKIE_SECRET: string }

/** owner: the Author. reader: anyone with the shared password. */
type Role = "owner" | "reader"

interface Context {
  request: Request
  env: Env
  next: () => Promise<Response>
}

const COOKIE = "share_session"
const MAX_AGE_SECONDS: Record<Role, number> = { reader: 30 * 24 * 60 * 60, owner: 7 * 24 * 60 * 60 }
const LOGIN_PATH = "/share/__login"
const OWNER_EXIT_PATH = "/share/__owner-exit"
const LOGIN_PAGE = "/share-login/"
const FAVORITES_PATH = "/share/__favorites"
const REMOVED_PATH = "/share/__removed"
const IMAGE_PREFIX = "/share/img/"
// <article id>/<hash of the image>.<ext>, as ai-daily writes them (ai_daily/site/images.py).
const IMAGE_KEY = /^[0-9a-f]{6,40}\/[0-9a-f]{20}\.(webp|png|jpg|gif|avif)$/
const IMAGE_TYPES: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", gif: "image/gif", avif: "image/avif" }
const ARTICLE_ID = /^[0-9a-f]{6,40}$/
const encoder = new TextEncoder()

function base64url(bytes: ArrayBuffer): string {
  let text = ""
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64url(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const text = atob(value.replace(/-/g, "+").replace(/_/g, "/"))
    return Uint8Array.from(text, (c) => c.charCodeAt(0))
  } catch {
    return null
  }
}

function isConfigured(env: Env): env is LockEnv {
  return Boolean(env.SHARE_PASSWORD && env.SHARE_COOKIE_SECRET)
}

/** The password of a role. Two equal passwords would make every reader an owner, so then there is no owner. */
function passwordOf(role: Role, env: LockEnv): string | null {
  if (role === "reader") return env.SHARE_PASSWORD
  return env.SHARE_OWNER_PASSWORD && env.SHARE_OWNER_PASSWORD !== env.SHARE_PASSWORD ? env.SHARE_OWNER_PASSWORD : null
}

function signingKey(env: LockEnv, password: string): Promise<CryptoKey> {
  const material = encoder.encode(`${env.SHARE_COOKIE_SECRET}\n${password}`)
  return crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])
}

// What a cookie says before its signature: "<expires>" for a reader, "owner.<expires>" for the owner.
const OWNER_PREFIX = "owner."

async function makeCookie(env: LockEnv, role: Role, password: string): Promise<string> {
  const maxAge = MAX_AGE_SECONDS[role]
  const expires = String(Math.floor(Date.now() / 1000) + maxAge)
  const claim = role === "owner" ? OWNER_PREFIX + expires : expires
  const signature = await crypto.subtle.sign("HMAC", await signingKey(env, password), encoder.encode(claim))
  return `${COOKIE}=${claim}.${base64url(signature)}; Path=/share; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`
}

/** Who the request's cookie belongs to, or null when it is missing, expired or not genuine. */
async function roleOf(request: Request, env: LockEnv): Promise<Role | null> {
  const header = request.headers.get("Cookie") ?? ""
  const value = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)
  if (!value) return null
  const role: Role = value.startsWith(OWNER_PREFIX) ? "owner" : "reader"
  const password = passwordOf(role, env)
  if (!password) return null
  const [expires, signature] = (role === "owner" ? value.slice(OWNER_PREFIX.length) : value).split(".")
  if (!/^\d+$/.test(expires ?? "") || Number(expires) < Date.now() / 1000) return null
  const bytes = fromBase64url(signature ?? "")
  if (!bytes) return null
  const claim = role === "owner" ? OWNER_PREFIX + expires : expires
  // crypto.subtle.verify compares in constant time.
  return (await crypto.subtle.verify("HMAC", await signingKey(env, password), bytes, encoder.encode(claim))) ? role : null
}

/** Compares SHA-256 digests byte by byte, so the time taken says nothing about the password. */
async function samePassword(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([given, expected].map((s) => crypto.subtle.digest("SHA-256", encoder.encode(s))))
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

function plain(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...headers },
  })
}

/**
 * POST /share/__login  { password, role? }
 *
 * With role "owner" (the favourites' unlock dialog) only the Author's password is
 * accepted: the shared one is answered like a wrong password, so the dialog never
 * reports an unlock that did not give the right to change favourites.
 */
async function login(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return plain(405, "Method Not Allowed", { Allow: "POST" })
  if (!isConfigured(env)) return plain(503, "not configured")
  if (Number(request.headers.get("Content-Length") ?? "0") > 2048) return plain(413, "too large")

  let password = ""
  let ownerOnly = false
  try {
    const body = (await request.json()) as { password?: unknown; role?: unknown }
    if (typeof body.password === "string") password = body.password
    ownerOnly = body.role === "owner"
  } catch {
    return plain(400, "bad request")
  }
  if (!password) return plain(401, "wrong password")
  const roles: readonly Role[] = ownerOnly ? ["owner"] : ["owner", "reader"]
  for (const role of roles) {
    const expected = passwordOf(role, env)
    if (expected && (await samePassword(password, expected))) {
      return new Response(null, { status: 204, headers: { "Set-Cookie": await makeCookie(env, role, expected), "Cache-Control": "no-store" } })
    }
  }
  return plain(401, "wrong password")
}

/**
 * POST /share/__owner-exit: the owner goes back to being a reader, without typing the
 * shared password. Like the favourites' PUT and DELETE it cannot be sent from another
 * site, because the cookie is SameSite=Lax.
 */
async function ownerExit(request: Request, env: LockEnv, role: Role): Promise<Response> {
  if (request.method !== "POST") return plain(405, "Method Not Allowed", { Allow: "POST" })
  if (role !== "owner") return plain(403, "owner only")
  return new Response(null, { status: 204, headers: { "Set-Cookie": await makeCookie(env, "reader", env.SHARE_PASSWORD), "Cache-Control": "no-store" } })
}

/**
 * GET /share/__favorites            { canEdit, canUnlock, ids, removed }, ids newest first
 *                                   canUnlock: an owner password is set, so a reader may unlock
 *                                   removed: articles the Author deleted from the site
 * PUT, DELETE /share/__favorites/<id>   add or remove one; owner only, safe to repeat
 * PUT /share/__removed/<id>             delete an article from the site; owner only, safe to repeat
 *
 * The deploy workflow reads the same tables: it keeps the favourites past the retention
 * period and leaves the deleted articles out (scripts/fetch-share-favorites.mjs). Deleting
 * does not touch the favourites, so an article brought back is still one. Another site
 * cannot make the owner's browser send a PUT or DELETE: the cookie is SameSite=Lax and no
 * CORS headers are ever returned.
 */
async function marks(request: Request, env: LockEnv, path: string, role: Role): Promise<Response> {
  const db = env.SHARE_DB
  if (!db) return plain(503, "not configured")
  const createFavorites = db.prepare("CREATE TABLE IF NOT EXISTS favorites (id TEXT PRIMARY KEY, created_at TEXT NOT NULL)")
  const createRemoved = db.prepare("CREATE TABLE IF NOT EXISTS removed (id TEXT PRIMARY KEY, created_at TEXT NOT NULL)")

  try {
    if (path === FAVORITES_PATH) {
      if (request.method !== "GET") return plain(405, "Method Not Allowed", { Allow: "GET" })
      const [, , favorites, removed] = await db.batch([
        createFavorites,
        createRemoved,
        db.prepare("SELECT id FROM favorites ORDER BY created_at DESC, id"),
        db.prepare("SELECT id FROM removed ORDER BY id"),
      ])
      return Response.json(
        {
          canEdit: role === "owner",
          canUnlock: passwordOf("owner", env) !== null,
          ids: favorites.results.map((row) => row.id),
          removed: removed.results.map((row) => row.id),
        },
        { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } },
      )
    }

    const removing = path.startsWith(`${REMOVED_PATH}/`)
    const id = path.slice((removing ? REMOVED_PATH : FAVORITES_PATH).length + 1)
    if (!ARTICLE_ID.test(id)) return plain(404, "not found")
    const methods = removing ? ["PUT"] : ["PUT", "DELETE"]
    if (!methods.includes(request.method)) return plain(405, "Method Not Allowed", { Allow: methods.join(", ") })
    if (role !== "owner") return plain(403, "owner only")
    const now = new Date().toISOString()
    if (removing) {
      await db.batch([createRemoved, db.prepare("INSERT INTO removed (id, created_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING").bind(id, now)])
    } else {
      const change =
        request.method === "PUT"
          ? db.prepare("INSERT INTO favorites (id, created_at) VALUES (?, ?) ON CONFLICT (id) DO NOTHING").bind(id, now)
          : db.prepare("DELETE FROM favorites WHERE id = ?").bind(id)
      await db.batch([createFavorites, change])
    }
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("marks", error)
    return plain(500, "storage error")
  }
}

/**
 * GET /share/img/<article id>/<hash>.<ext>: a stored image, for anyone past the lock. The type
 * comes from the extension, never from the stored file, so nothing in the bucket can run as a page.
 */
async function image(request: Request, env: LockEnv, path: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return plain(405, "Method Not Allowed", { Allow: "GET, HEAD" })
  const key = path.slice(IMAGE_PREFIX.length)
  const extension = IMAGE_KEY.exec(key)?.[1]
  if (!extension) return plain(404, "not found")
  if (!env.SHARE_IMAGES) return plain(503, "not configured")
  try {
    const object = await env.SHARE_IMAGES.get(key)
    if (!object) return plain(404, "not found")
    return new Response(request.method === "HEAD" ? null : object.body, {
      headers: {
        "Content-Type": IMAGE_TYPES[extension],
        "Content-Length": String(object.size),
        ETag: object.httpEtag,
        // The name is a hash of the content. Private: only the reader's own browser keeps it.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    })
  } catch (error) {
    console.error("image", error)
    return plain(500, "storage error")
  }
}

function locked(request: Request, path: string): Response {
  const wantsPage = (request.method === "GET" || request.method === "HEAD") && (request.headers.get("Accept") ?? "").includes("text/html") && !request.headers.has("RSC")
  if (!wantsPage) return plain(401, "需要密码")
  const target = new URL(LOGIN_PAGE, request.url)
  target.searchParams.set("next", path)
  return new Response(null, { status: 302, headers: { Location: target.pathname + target.search, "Cache-Control": "no-store" } })
}

/** The path the asset server will look up: fully decoded, dot segments resolved, lower case. */
function resolvedPath(rawPath: string): string {
  // Only ASCII escapes are decoded, one byte at a time, so a malformed escape elsewhere in
  // the path (which makes decodeURIComponent throw) cannot hide an encoded "share".
  let path = rawPath
  for (let i = 0; i < 5; i++) {
    const decoded = path.replace(/%([0-7][0-9a-fA-F])/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    if (decoded === path) break
    path = decoded
  }
  path = path.replace(/\\/g, "/").replace(/\/{2,}/g, "/")
  return new URL(path, "https://x").pathname.toLowerCase()
}

function isLocked(path: string): boolean {
  return path === "/share" || path.startsWith("/share/")
}

export async function onRequest({ request, env, next }: Context): Promise<Response> {
  const rawPath = new URL(request.url).pathname
  const path = resolvedPath(rawPath)
  if (!isLocked(path)) return next()
  // Only the exact path logs in. The Cloudflare rate limiting rule (docs/design/share.md
  // §5.5) matches this path literally, so /SHARE/__login or /%73hare/__login must not
  // be a way around it; those fall through to the lock below like any other path.
  if (rawPath === LOGIN_PATH) return login(request, env)
  if (!isConfigured(env)) return locked(request, path)
  const role = await roleOf(request, env)
  if (!role) return locked(request, path)
  if (path === OWNER_EXIT_PATH) return ownerExit(request, env, role)
  if (path === FAVORITES_PATH || path.startsWith(`${FAVORITES_PATH}/`) || path.startsWith(`${REMOVED_PATH}/`)) return marks(request, env, path, role)
  if (path.startsWith(IMAGE_PREFIX)) return image(request, env, path)

  const response = await next()
  const unlocked = new Response(response.body, response)
  // Never cached where someone else could read it, never indexed.
  unlocked.headers.set("Cache-Control", "private, no-store")
  unlocked.headers.set("X-Robots-Tag", "noindex")
  return unlocked
}
