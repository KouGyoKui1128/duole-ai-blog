import type { MetadataRoute } from "next"

import { STATIC_EXPORT } from "@/lib/build-mode"

export const dynamic = "force-static"

export default function robots(): MetadataRoute.Robots {
  // The server build (Vercel, admin.duole.vip) exists for the admin. Its public pages
  // duplicate duole.vip, so search engines are kept out of all of it.
  if (!STATIC_EXPORT) return { rules: { userAgent: "*", disallow: "/" } }

  // 好文共享 is a password-locked private section (docs/design/share.md §4.5).
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/share/", "/share-login/", "/admin/"] },
  }
}
