import type { Metadata } from "next"

import { ArticleIndex } from "@/components/blog/article-index"

export const metadata: Metadata = { title: "博客" }

export default function BlogPage() {
  return <ArticleIndex language="zh" />
}
