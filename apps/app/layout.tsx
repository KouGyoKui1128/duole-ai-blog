import type { Metadata } from "next"

import "./globals.css"
import "./site.css"
import { Geist } from "./fonts/geist"
import { Geist_Mono } from "./fonts/geist-mono"
import { Newsreader } from "./fonts/newsreader"
import { Noto_Sans_SC } from "./fonts/noto-sans-sc"
import { Noto_Serif_SC } from "./fonts/noto-serif-sc"
import { Toast } from "@/components/site/toast"
import { ThemeProvider } from "@/components/theme-provider"

// The files are in the repo, cut by unicode-range, so the browser fetches only the ones
// a page uses. To refresh them, run scripts/update-fonts.mjs.
const fontVariables = [Newsreader, Geist, Geist_Mono, Noto_Serif_SC, Noto_Sans_SC].map((font) => font.variable).join(" ")

// Runs before first paint so a saved light theme never flashes dark.
const themeScript = `try{if(localStorage.getItem("duole-theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`

export const metadata: Metadata = {
  title: { default: "DuoLe 个人站", template: "%s · DuoLe" },
  description: "用 AI 做项目的实践记录，以及值得细读的英文文章",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      data-theme="dark"
      data-scroll-behavior="smooth"
      className={`${fontVariables} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh flex flex-col">
        <ThemeProvider>
          {children}
          <Toast />
        </ThemeProvider>
      </body>
    </html>
  )
}
