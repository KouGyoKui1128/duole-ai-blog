import type { Metadata } from "next"

import "../share.css"

// 好文共享 is locked behind a password (functions/share/_middleware.ts) and must never be
// indexed; robots.txt says the same (docs/design/share.md §4.5).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children
}
