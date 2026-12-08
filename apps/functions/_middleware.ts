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
// The cookie is signed with both, so changing the password signs everyone out.
// If either is missing the section stays locked: fail closed.

interface Env {
  SHARE_PASSWORD?: string
  SHARE_COOKIE_SECRET?: string
}

interface Context {
  request: Request
  env: Env
  next: () => Promise<Response>
}

const COOKIE = "share_session"
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60
const LOGIN_PATH = "/share/__login"
const LOGIN_PAGE = "/share-login/"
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

function signingKey(env: Required<Env>): Promise<CryptoKey> {
  const material = encoder.encode(`${env.SHARE_COOKIE_SECRET}\n${env.SHARE_PASSWORD}`)
  return crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])
}

async function makeCookie(env: Required<Env>): Promise<string> {
  const expires = String(Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS)
  const signature = await crypto.subtle.sign("HMAC", await signingKey(env), encoder.encode(expires))
  return `${COOKIE}=${expires}.${base64url(signature)}; Path=/share; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=Lax`
}

async function hasValidCookie(request: Request, env: Required<Env>): Promise<boolean> {
  const header = request.headers.get("Cookie") ?? ""
  const value = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)
  if (!value) return false
  const [expires, signature] = value.split(".")
  if (!/^\d+$/.test(expires ?? "") || Number(expires) < Date.now() / 1000) return false
  const bytes = fromBase64url(signature ?? "")
  if (!bytes) return false
  // crypto.subtle.verify compares in constant time.
  return crypto.subtle.verify("HMAC", await signingKey(env), bytes, encoder.encode(expires))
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

async function login(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return plain(405, "Method Not Allowed", { Allow: "POST" })
  if (!env.SHARE_PASSWORD || !env.SHARE_COOKIE_SECRET) return plain(503, "not configured")
  if (Number(request.headers.get("Content-Length") ?? "0") > 2048) return plain(413, "too large")

  let password = ""
  try {
    const body = (await request.json()) as { password?: unknown }
    if (typeof body.password === "string") password = body.password
  } catch {
    return plain(400, "bad request")
  }
  const configured = env as Required<Env>
  if (!password || !(await samePassword(password, configured.SHARE_PASSWORD))) return plain(401, "wrong password")
  return new Response(null, { status: 204, headers: { "Set-Cookie": await makeCookie(configured), "Cache-Control": "no-store" } })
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
  if (!env.SHARE_PASSWORD || !env.SHARE_COOKIE_SECRET) return locked(request, path)
  if (!(await hasValidCookie(request, env as Required<Env>))) return locked(request, path)

  const response = await next()
  const unlocked = new Response(response.body, response)
  // Never cached where someone else could read it, never indexed.
  unlocked.headers.set("Cache-Control", "private, no-store")
  unlocked.headers.set("X-Robots-Tag", "noindex")
  return unlocked
}
