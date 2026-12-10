import { NextResponse } from "next/server"

import { presignUpload } from "@/lib/r2"
import { isAuthorSession } from "@/lib/server-api"

const EXTENSIONS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
])
const FOLDERS = ["articles", "projects"]
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function refuse(detail: string, status: number): NextResponse {
  return NextResponse.json({ detail }, { status })
}

/** Gives the Author a short-lived address to upload one image straight to R2. */
export async function POST(request: Request): Promise<NextResponse> {
  if (!(await isAuthorSession(request.headers.get("cookie")))) return refuse("请先登录", 401)

  const { folder, contentType, size } = (await request.json().catch(() => null)) ?? {}
  const extension = EXTENSIONS.get(contentType)
  if (!FOLDERS.includes(folder)) return refuse("不支持的图片路径", 400)
  if (!extension) return refuse("只支持 JPG、PNG、WebP 和 GIF 图片", 400)
  if (!Number.isInteger(size) || size <= 0) return refuse("图片是空的", 400)
  if (size > MAX_IMAGE_BYTES) return refuse("图片不能超过 5 MB", 400)

  try {
    return NextResponse.json(await presignUpload(`${folder}/${crypto.randomUUID()}.${extension}`, contentType, size))
  } catch (error) {
    return refuse(error instanceof Error ? error.message : "图片上传失败", 500)
  }
}
