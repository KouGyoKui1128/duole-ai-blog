// Waits before the 2nd, 3rd and 4th attempts.
const RETRY_DELAYS_MS = [2000, 5000, 10_000]

const NETWORK_ERROR_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EAI_AGAIN",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
])

interface RetryOptions {
  delaysMs?: number[]
  fetchFn?: typeof fetch
  sleep?: (ms: number) => Promise<unknown>
}

/** The error's code or message if the connection failed, otherwise null. */
function networkFailure(error: unknown): string | null {
  const { message, code, cause } = (error ?? {}) as { message?: string; code?: string; cause?: { code?: string } }
  const actualCode = cause?.code ?? code
  if (actualCode) return NETWORK_ERROR_CODES.has(actualCode) ? actualCode : null
  // Node reports a lost connection as "fetch failed", or "terminated" while reading the body.
  return message === "fetch failed" || message === "terminated" ? message : null
}

/**
 * Fetches a URL and returns its body, trying again after network errors and 5xx.
 * Other statuses, such as 404, fail at once because asking again gives the same answer.
 */
export async function fetchTextWithRetry(
  url: string,
  init: RequestInit = {},
  {
    delaysMs = RETRY_DELAYS_MS,
    fetchFn = fetch,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }: RetryOptions = {}
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    let failure: string
    let error: unknown
    try {
      // Next.js answers a repeated GET within one render with the first one's result,
      // even when that was a failure. Passing a signal turns that off, so that each
      // attempt really reaches the backend.
      const res = await fetchFn(url, { ...init, signal: new AbortController().signal })
      if (res.ok) return await res.text()
      error = new Error(`failed to fetch ${url}: ${res.status}`)
      if (res.status < 500) throw error
      failure = String(res.status)
    } catch (caught) {
      const reason = networkFailure(caught)
      if (!reason) throw caught
      error = caught
      failure = reason
    }

    if (attempt >= delaysMs.length) throw error
    console.warn(`${url}: ${failure}，${delaysMs[attempt] / 1000} 秒后重试 (${attempt + 1}/${delaysMs.length})`)
    await sleep(delaysMs[attempt])
  }
}
