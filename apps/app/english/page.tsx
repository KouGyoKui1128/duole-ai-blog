import type { Metadata } from "next"

import { ArticleIndex } from "@/components/blog/article-index"

export const metadata: Metadata = { title: "English" }

export default function EnglishPage() {
  return <ArticleIndex language="en" />
}
