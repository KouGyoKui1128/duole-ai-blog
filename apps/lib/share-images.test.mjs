// Run with: npm test
// The stored images behind the 好文共享 lock (docs/design/share.md §4.7). Not in functions/:
// Pages would publish it as a route.
import assert from "node:assert/strict"
import { test } from "node:test"
import { onRequest } from "../functions/_middleware.ts"

const KEY = "0123456789/0123456789abcdef0123.webp"
const BYTES = new Uint8Array([82, 73, 70, 70])

function environment(overrides = {}) {
  const asked = []
  return {
    asked,
    SHARE_PASSWORD: "reader-password",
    SHARE_COOKIE_SECRET: "secret",
    SHARE_IMAGES: {
      get: async (key) => {
        asked.push(key)
        return key === KEY ? { body: new Blob([BYTES]).stream(), size: BYTES.length, httpEtag: '"etag"' } : null
      },
    },
    ...overrides,
  }
}

function ask(env, path, { cookie, method = "GET" } = {}) {
  const request = new Request(`https://duole.test${path}`, { method, headers: { Accept: "image/webp,*/*", ...(cookie ? { Cookie: cookie } : {}) } })
  return onRequest({ request, env, next: async () => new Response("static file") })
}

async function signIn(env) {
  const request = new Request("https://duole.test/share/__login", { method: "POST", body: JSON.stringify({ password: "reader-password" }) })
  const response = await onRequest({ request, env, next: async () => new Response("static file") })
  assert.equal(response.status, 204)
  return response.headers.get("Set-Cookie").split(";")[0]
}

test("without a valid cookie no image is read, however the path is written", async () => {
  const env = environment()
  for (const path of [`/share/img/${KEY}`, `/%73hare/img/${KEY}`, `/SHARE/img/${KEY}`, `//share//img/${KEY}`, `/x/../share/img/${KEY}`]) {
    for (const cookie of [undefined, "share_session=9999999999.forged"]) {
      assert.equal((await ask(env, path, { cookie })).status, 401, path)
    }
  }
  assert.deepEqual(env.asked, [])
})

test("a reader gets the image, typed by its name and cached only in the browser", async () => {
  const env = environment()
  const cookie = await signIn(env)
  const response = await ask(env, `/share/img/${KEY}`, { cookie })
  assert.equal(response.status, 200)
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), BYTES)
  assert.equal(response.headers.get("Content-Type"), "image/webp")
  assert.equal(response.headers.get("Cache-Control"), "private, max-age=31536000, immutable")
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff")
  const head = await ask(env, `/share/img/${KEY}`, { cookie, method: "HEAD" })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), "")
})

test("anything that is not a stored image is refused", async () => {
  const env = environment()
  const cookie = await signIn(env)
  for (const name of ["", "x.webp", "0123456789/a.svg", "0123456789/0123456789abcdef0123.svg", "0123456789/0123456789abcdef0123.html", `${KEY}/x`]) {
    assert.equal((await ask(env, `/share/img/${name}`, { cookie })).status, 404, name)
  }
  assert.deepEqual(env.asked, [])
  assert.equal((await ask(env, "/share/img/0123456789/ffffffffffffffffffff.webp", { cookie })).status, 404)
  assert.equal((await ask(env, `/share/img/${KEY}`, { cookie, method: "PUT" })).status, 405)
  const unbound = environment({ SHARE_IMAGES: undefined })
  assert.equal((await ask(unbound, `/share/img/${KEY}`, { cookie: await signIn(unbound) })).status, 503)
  // The pages themselves still come from the static files.
  assert.equal(await (await ask(env, "/share/", { cookie })).text(), "static file")
})
