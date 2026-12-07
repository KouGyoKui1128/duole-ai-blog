import Link from "next/link"

import { STATIC_EXPORT } from "@/lib/build-mode"

export function Footer() {
  return (
    <footer className="foot mt-auto">
      <div className="wrap">
        <span>&copy; {new Date().getFullYear()} DuoLe</span>
        <span>Next.js 与 FastAPI 构建</span>
        {/* The static site has no admin; the Author signs in on the server deployment. */}
        {STATIC_EXPORT ? null : <Link href="/admin/login">管理后台</Link>}
      </div>
    </footer>
  )
}
