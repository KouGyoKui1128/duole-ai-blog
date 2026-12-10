import { AwsV4Signer } from "aws4fetch"

// Images live in a Cloudflare R2 bucket that readers load through R2_PUBLIC_BASE.
// Server only: the keys must never reach the browser.

const UPLOAD_EXPIRES_SECONDS = 5 * 60
// Every upload gets a new name, so a file never changes once it is stored.
const CACHE_CONTROL = "public, max-age=31536000, immutable"

export interface PresignedUpload {
  /** Where the browser PUTs the file. */
  uploadUrl: string
  /** Headers the browser must send with it: they are part of the signature. */
  headers: Record<string, string>
  /** The image's public address. */
  url: string
}

function requireEnv(name: string): string {
  const value = (process.env[name] || "").trim()
  if (!value) throw new Error(`没有配置 ${name}，不能上传图片`)
  return value
}

/** Lets the browser store exactly one file of this type and size under `key`. */
export async function presignUpload(key: string, contentType: string, size: number): Promise<PresignedUpload> {
  const accountId = requireEnv("R2_ACCOUNT_ID")
  const bucket = requireEnv("R2_BUCKET")
  const publicBase = requireEnv("R2_PUBLIC_BASE").replace(/\/$/, "")
  const headers = { "Content-Type": contentType, "Cache-Control": CACHE_CONTROL }

  const signed = await new AwsV4Signer({
    method: "PUT",
    url: `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}?X-Amz-Expires=${UPLOAD_EXPIRES_SECONDS}`,
    // The browser sets Content-Length itself. Signing it makes R2 refuse any other size.
    headers: { ...headers, "Content-Length": String(size) },
    accessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
    secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
    service: "s3",
    region: "auto",
    signQuery: true,
    allHeaders: true,
  }).sign()

  return { uploadUrl: signed.url.toString(), headers, url: `${publicBase}/${key}` }
}
