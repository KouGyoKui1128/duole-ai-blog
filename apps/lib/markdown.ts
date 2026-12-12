import GithubSlugger from "github-slugger"
import type { Heading as MdastHeading, Root } from "mdast"
import { toString } from "mdast-util-to-string"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"
import { visit } from "unist-util-visit"

export interface Heading {
  id: string
  text: string
  level: 2 | 3
}

/** A heading's text as readers see it: raw HTML tags such as <font> are left out. */
function headingText(node: MdastHeading): string {
  return toString(node, { includeHtml: false })
}

export interface ArticleHeadingsOptions {
  /** The page title. A first # heading that repeats it is dropped. */
  title?: string
}

/**
 * The page title is the only h1, so the body's headings start at h2:
 * - a first `#` heading that only repeats the page title is dropped;
 * - if the body still uses `#`, every heading moves down one level (`#` → h2, `##` → h3 …),
 *   so `#` and `##` keep their difference;
 * - a body that starts at `##` is left as it is.
 * MarkdownContent and extractHeadings both run it, so the outline matches the page.
 */
export function remarkArticleHeadings({ title }: ArticleHeadingsOptions = {}) {
  return (tree: Root) => {
    const wanted = title?.trim()
    if (wanted) {
      const index = tree.children.findIndex((node) => node.type === "heading" && node.depth === 1)
      const first = tree.children[index]
      if (first?.type === "heading" && headingText(first).trim() === wanted) tree.children.splice(index, 1)
    }

    let usesTopLevel = false
    visit(tree, "heading", (node) => {
      if (node.depth === 1) usesTopLevel = true
    })
    if (!usesTopLevel) return
    visit(tree, "heading", (node) => {
      node.depth = Math.min(node.depth + 1, 6) as MdastHeading["depth"]
    })
  }
}

// Ids must match what rehype-slug puts on the rendered headings, so every
// heading goes through the slugger, including the ones the outline leaves out.
export function extractHeadings(markdown: string, options: ArticleHeadingsOptions = {}): Heading[] {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkArticleHeadings, options)
  const tree = processor.runSync(processor.parse(markdown)) as Root
  const slugger = new GithubSlugger()
  const headings: Heading[] = []

  visit(tree, "heading", (node) => {
    const text = headingText(node)
    const id = slugger.slug(text)
    if (node.depth <= 3) headings.push({ id, text, level: node.depth === 3 ? 3 : 2 })
  })

  return headings
}
