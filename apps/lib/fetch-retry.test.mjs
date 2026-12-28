// Run with: npm test
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { test } from "node:test"
import { fetchTextWithRetry } from "./fetch-retry.ts"

const URL_UNDER_TEST = "http://backend.test/api/v1/articles"

function networkError(code) {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(`read ${code}`), { code }) })
}

/** Runs fetchTextWithRetry against a list of outcomes, one per attempt. */
async function run(outcomes) {
  const waits = []
  const signals = []
  const result = fetchTextWithRetry(URL_UNDER_TEST, { cache: "force-cache" }, {
    fetchFn: async (url, init) => {
      assert.equal(url, URL_UNDER_TEST)
      assert.equal(init.cache, "force-cache")
      const outcome = outcomes[signals.length]
      signals.push(init.signal)
      if (outcome instanceof Error) throw outcome
      return outcome
    },
    sleep: async (ms) => waits.push(ms),
  })
  const settled = await result.then((text) => ({ text }), (error) => ({ error }))
  return { ...settled, waits, signals, attempts: signals.length }
}

test.beforeEach((t) => t.mock.method(console, "warn", () => {}))

test("a first success is returned without waiting", async () => {
  const { text, waits, attempts } = await run([new Response("ok")])
  assert.deepEqual({ text, waits, attempts }, { text: "ok", waits: [], attempts: 1 })
})

test("network errors are retried until one attempt succeeds", async () => {
  const outcomes = [networkError("ECONNRESET"), networkError("ETIMEDOUT"), new TypeError("fetch failed"), new Response("ok")]
  const { text, waits } = await run(outcomes)
  assert.equal(text, "ok")
  assert.deepEqual(waits, [2000, 5000, 10_000])
})

test("5xx is retried", async () => {
  const { text, waits } = await run([new Response("", { status: 503 }), new Response("ok")])
  assert.equal(text, "ok")
  assert.deepEqual(waits, [2000])
})

test("the last network error is thrown once the retries run out", async () => {
  const last = networkError("ECONNRESET")
  const { error, attempts } = await run([...Array(3).fill(networkError("ETIMEDOUT")), last])
  assert.equal(error, last)
  assert.equal(attempts, 4)
})

test("the status is reported when 5xx outlasts the retries", async () => {
  const { error, attempts } = await run(Array.from({ length: 4 }, () => new Response("", { status: 502 })))
  assert.match(error.message, /articles: 502$/)
  assert.equal(attempts, 4)
})

test("4xx is not retried", async () => {
  for (const status of [400, 404, 429]) {
    const { error, waits, attempts } = await run([new Response("", { status })])
    assert.match(error.message, new RegExp(`: ${status}$`))
    assert.deepEqual({ waits, attempts }, { waits: [], attempts: 1 })
  }
})

test("an error that is not about the network is not retried", async () => {
  const bug = new TypeError("Failed to parse URL")
  const { error, attempts } = await run([bug])
  assert.equal(error, bug)
  assert.equal(attempts, 1)
})

test("every attempt gets its own signal, so Next.js does not replay the first failure", async () => {
  const { signals } = await run([networkError("ECONNRESET"), new Response("ok")])
  assert.ok(signals.every((signal) => signal instanceof AbortSignal))
  assert.notEqual(signals[0], signals[1])
})

test("a real dropped connection is retried, before and during the body", async () => {
  let requests = 0
  const server = createServer((req, res) => {
    requests++
    if (requests === 1) return req.socket.destroy()
    if (requests === 2) {
      res.writeHead(200, { "Content-Length": "100" })
      res.write("half", () => req.socket.destroy())
      return
    }
    res.end("whole")
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  try {
    const text = await fetchTextWithRetry(`http://127.0.0.1:${server.address().port}/`, {}, { delaysMs: [1, 1, 1] })
    assert.equal(text, "whole")
    assert.equal(requests, 3)
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
