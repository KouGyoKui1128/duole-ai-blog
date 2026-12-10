import Link from "next/link"

import { articlePath } from "@/lib/article-language"
import type { Article } from "@/lib/content"

export function ArticleRows({ articles }: { articles: Article[] }) {
  return (
    <div className="rows">
      {articles.map((article) => (
        <Link key={article.id} className="prow" href={articlePath(article)}>
          <span className="label">{article.published_at}{article.language === "en" ? " · EN" : ""}</span>
          <span className="t" lang={article.language === "en" ? "en" : undefined}>{article.title}</span>
          <span className="label tagtxt">{article.read_time} 分钟</span>
        </Link>
      ))}
    </div>
  )
}
