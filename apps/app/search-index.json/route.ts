import { getAllArticles, getAllProjects } from "@/lib/content"
import { renderAtRequestTime } from "@/lib/public-api"
import type { SearchIndex } from "@/lib/search-api"

// Built into /search-index.json. The site's search runs in the browser against
// this file, so readers never need the backend.

// The static export requires a revalidate setting on route handlers; the server
// build refreshes the index as often as the pages' data.
export const revalidate = 60

// The text tags an article may use (lib/markdown-html.ts) say nothing a reader would search for.
const TEXT_TAGS = /<\/?(?:font|span|u|mark|sup|sub|br)\b[^>]*>/gi

export async function GET(): Promise<Response> {
  await renderAtRequestTime()
  const [zh, en, projects] = await Promise.all([getAllArticles("zh"), getAllArticles("en"), getAllProjects()])
  const index: SearchIndex = {
    // Newest first, as the backend's search ordered them.
    articles: [...zh, ...en]
      .sort((a, b) => b.id - a.id)
      .map(({ id, title, slug, summary, content, published_at, read_time, language }) => ({
        id, title, slug, summary, content: content.replace(TEXT_TAGS, ""), published_at, read_time, language,
      })),
    projects: projects
      .sort((a, b) => b.id - a.id)
      .map(({ id, title, slug, summary, description, tech_stack }) => ({ id, title, slug, summary, description, tech_stack })),
  }
  return Response.json(index)
}
