import { getShareLibrary, plainText, threadPosts } from "@/lib/share"

// Built into /share/search-index.json: the text of every shared article, for the
// search box on /share/. It sits under /share/, so the password middleware guards it
// like the pages, and the site-wide search-index.json never includes shared articles.
export const dynamic = "force-static"

export async function GET(): Promise<Response> {
  const { articles } = await getShareLibrary()
  const entries = articles.map((article) => ({
    id: article.id,
    text: [article.zh, article.en]
      .flatMap((body) => (article.sourceType === "x" ? threadPosts(body) : [body]))
      .map(plainText)
      .join(" "),
  }))
  return Response.json(entries)
}
