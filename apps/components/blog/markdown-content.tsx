import { isValidElement, type ComponentProps } from "react"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import rehypeRaw from "rehype-raw"
import rehypeSanitize from "rehype-sanitize"
import rehypeSlug from "rehype-slug"
import remarkGfm from "remark-gfm"
import type { PluggableList } from "unified"

import { ExternalImage } from "@/components/share/external-image"
import { CopyCodeButton } from "@/components/site/copy-button"
import type { ArticleLanguage } from "@/lib/article-language"
import { remarkArticleHeadings } from "@/lib/markdown"
import { articleHtmlSchema, rehypeTextColor } from "@/lib/markdown-html"

function codeLanguage(children: React.ReactNode): string {
  if (!isValidElement<{ className?: string }>(children)) return "text"
  return children.props.className?.match(/language-([\w-]+)/)?.[1] ?? "text"
}

function ScrollableTable(props: ComponentProps<"table">) {
  return (
    <div className="tablebox">
      <table {...props} />
    </div>
  )
}

// remarkArticleHeadings leaves no # heading in the body; this only keeps the page title the sole h1.
function SectionHeading(props: ComponentProps<"h1">) {
  return <h2 {...props} />
}

interface MarkdownContentProps {
  content: string
  language?: ArticleLanguage
  /** Defaults to "prose"; a page showing two bodies (好文共享's 中文 / English) needs two ids. */
  id?: string
  /** Images on other sites (好文共享): lazy, no referrer, placeholder when they fail. */
  externalImages?: boolean
  /** The page title: a first # heading that repeats it is not shown again. Pass the same to extractHeadings. */
  title?: string
  /**
   * The Author's own articles: whitelisted HTML such as <font color> is rendered (lib/markdown-html.ts).
   * Off for 好文共享, whose bodies come from other sites.
   */
  allowHtml?: boolean
}

export function MarkdownContent({ content, language = "zh", id = "prose", externalImages = false, title, allowHtml = false }: MarkdownContentProps) {
  const CodeBlock = ({ children }: ComponentProps<"pre">) => (
    <figure className="codebox">
      <figcaption className="codebar">
        <span>{codeLanguage(children)}</span>
        <CopyCodeButton language={language} />
      </figcaption>
      <pre tabIndex={0}>{children}</pre>
    </figure>
  )

  // Sanitize before the plugins that add ids and classes, so it never strips theirs.
  const rehypePlugins: PluggableList = allowHtml
    ? [rehypeRaw, [rehypeSanitize, articleHtmlSchema], rehypeTextColor, rehypeSlug, rehypeHighlight]
    : [rehypeSlug, rehypeHighlight]

  return (
    <article className="prose" id={id}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkArticleHeadings, { title }]]}
        rehypePlugins={rehypePlugins}
        components={{
          h1: SectionHeading,
          pre: CodeBlock,
          table: ScrollableTable,
          ...(externalImages ? { img: ExternalImage } : {}),
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  )
}
