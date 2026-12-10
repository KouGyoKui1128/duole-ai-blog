'use client'

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

import { CommandPalette } from "@/components/site/command-palette"
import { useTheme } from "@/components/theme-provider"

// The blog's English articles live under /english, so both paths mark 博客 as current.
const navLinks: { href: string; label: string; alsoUnder?: string }[] = [
  { href: "/blog", label: "博客", alsoUnder: "/english" },
  { href: "/series", label: "合集" },
  { href: "/projects", label: "项目" },
  { href: "/resume", label: "简历" },
]

// 好文共享 exists only in the static export (next.config.ts sets this flag there).
const SHOW_SHARE = process.env.NEXT_PUBLIC_SHARE === "1"

/** children render along the header's bottom edge; the article page puts its read bar there. */
export function Header({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const [stuck, setStuck] = useState(false)
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    if (!menu) return
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenu(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [menu])

  const isCurrent = ({ href, alsoUnder }: (typeof navLinks)[number]) =>
    pathname.startsWith(href) || (alsoUnder !== undefined && pathname.startsWith(alsoUnder))

  const links = (onPick?: () => void) => (
    <>
      {navLinks.map((link) => (
        <Link key={link.href} href={link.href} onClick={onPick} aria-current={isCurrent(link) ? "page" : undefined}>
          {link.label}
        </Link>
      ))}
      {SHOW_SHARE ? (
        // A plain link, not <Link>: the router would fetch the locked section's data
        // in the background and get a 401. A full page load lets the middleware send
        // visitors without the cookie to the password page.
        <a href="/share/" onClick={onPick} aria-current={pathname.startsWith("/share") ? "page" : undefined}>
          好文共享
        </a>
      ) : null}
    </>
  )

  return (
    <header className={stuck ? "top stuck" : "top"}>
      <div className="wrap">
        <Link className="brand" href="/">Duo<i>Le</i></Link>
        <nav className="nav" aria-label="主导航">
          <div className="links">{links()}</div>
          <div className="tools">
            <CommandPalette />
            <button
              className="tool"
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor" />
              </svg>
            </button>
            <button className="tool menub" type="button" aria-label={menu ? "关闭菜单" : "打开菜单"} aria-expanded={menu} aria-controls="mmenu" onClick={() => setMenu((open) => !open)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                {menu ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </nav>
      </div>
      {menu ? (
        <nav className="mmenu" id="mmenu" aria-label="菜单">
          {links(() => setMenu(false))}
        </nav>
      ) : null}
      {children}
    </header>
  )
}
