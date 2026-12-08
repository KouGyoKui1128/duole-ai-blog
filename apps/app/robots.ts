import type { MetadataRoute } from "next"

// 好文共享 is a password-locked private section (docs/design/share.md §4.5).
export const dynamic = "force-static"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/share/", "/share-login/", "/admin/"] },
  }
}
