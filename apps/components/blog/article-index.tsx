import { Suspense } from "react"

import { ArticleIndexFromUrl, ArticleIndexView } from "@/components/blog/article-index-view"
import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { SECTION_COPY, type ArticleLanguage } from "@/lib/article-language"
import { getArticlesInAllLanguages, getTags } from "@/lib/content"
import { renderAtRequestTime } from "@/lib/public-api"

// The list API has no keyword filter, and tag counts need every article, so the
// page ships the whole list and filters it in the browser. A single-author blog is small.
//
// The blog is one section with two pages: /blog lists both languages, and /english
// lists the English articles with its own text in English.
export async function ArticleIndex({ language }: { language: ArticleLanguage }) {
  await renderAtRequestTime()
  const copy = SECTION_COPY[language]
  const [allArticles, tags] = await Promise.all([getArticlesInAllLanguages(), getTags()])
  const englishCount = allArticles.filter((article) => article.language === "en").length
  const languageCounts = { all: allArticles.length, zh: allArticles.length - englishCount, en: englishCount }
  const pageArticles = language === "en" ? allArticles.filter((article) => article.language === "en") : allArticles
  // Cards never show the body, so leave it out of what the browser downloads.
  const articles = pageArticles.map((article) => ({ ...article, content: "" }))
  const view = { language, articles, tags, languageCounts }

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
