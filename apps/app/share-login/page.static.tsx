import type { Metadata } from "next"

import "../share.css"
import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { ShareLoginForm } from "@/components/share/share-login-form"
import { COPYRIGHT_NOTICE } from "@/lib/share"

// The password page. It is public and must not mention any shared article:
// functions/share/_middleware.ts sends everyone without a valid cookie here.
export const metadata: Metadata = {
  title: "好文共享",
  robots: { index: false, follow: false },
}

export default function ShareLoginPage() {
  return (
    <>
      <Header />
      <main className="sh-login">
        <div className="sh-lcol">
          <p className="sh-eyebrow">私人阅读区 · 需要密码</p>
          <h1 className="serif sh-lt">好文共享</h1>
          <p className="sh-lsub">每 3 天收录一批 AI 技术好文</p>
          <figure className="sh-notice sh-lnot">
            <figcaption>版权说明</figcaption>
            <blockquote>{COPYRIGHT_NOTICE}</blockquote>
          </figure>
          <ShareLoginForm />
        </div>
      </main>
      <Footer />
    </>
  )
}
