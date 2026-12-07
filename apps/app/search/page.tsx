import type { Metadata } from "next"
import { Suspense } from "react"

import { Footer } from "@/components/layout/footer"
import { Header } from "@/components/layout/header"
import { SearchFromUrl, SearchView } from "@/components/site/search-view"

export const metadata: Metadata = { title: "搜索" }

export default function SearchPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="page wrap">
          <Suspense fallback={<SearchView params={{ q: "", scope: "all", page: 1 }} />}>
            <SearchFromUrl />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  )
}
