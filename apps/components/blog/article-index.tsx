import { Suspense } from "react"

import { ArticleIndexFromUrl, ArticleIndexView } from "@/components/blog/article-index-view"
import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { SECTION_COPY, type ArticleLanguage } from "@/lib/article-language"
import { getAllArticles, getTags } from "@/lib/content"
import { renderAtRequestTime } from "@/lib/public-api"

// The list API has no keyword filter, and tag counts need every article, so the
// page ships the whole list and filters it in the browser. A single-author blog is small.
export async function ArticleIndex({ language }: { language: ArticleLanguage }) {
  await renderAtRequestTime()
  const copy = SECTION_COPY[language]
  const [fullArticles, tags] = await Promise.all([getAllArticles(language), getTags()])
  // Cards never show the body, so leave it out of what the browser downloads.
  const articles = fullArticles.map((article) => ({ ...article, content: "" }))
  const view = { language, articles, tags }

  return (
    <>
      <Header />
      <main className="flex-1" lang={language === "en" ? "en" : undefined}>
        <div className="page wrap">
          <header className="head">
            <h1 className="serif">{copy.title}</h1>
            <p>{copy.intro}</p>
          </header>

          {/* The built HTML holds the unfiltered list; the browser then applies the URL's filters. */}
          <Suspense fallback={<ArticleIndexView {...view} params={{}} />}>
            <ArticleIndexFromUrl {...view} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  )
}
