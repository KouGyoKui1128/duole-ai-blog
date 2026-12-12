import type { Element, Root } from "hast"
import { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize"
import { visit } from "unist-util-visit"

// Raw HTML in the Author's own articles (blog and the admin preview), never in 好文共享:
// those bodies come from other sites (docs/design/share.md §4.3).
//
// rehype-raw turns the HTML into elements, rehype-sanitize keeps GitHub's safe set plus a
// few text tags, and rehypeTextColor turns colours into a class the theme can adjust.

/** GitHub's schema, plus <font color>, <span style>, <u> and <mark>. */
export const articleHtmlSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "font", "u", "mark"],
  attributes: {
    ...defaultSchema.attributes,
    font: ["color"],
    // Only read by rehypeTextColor, which keeps nothing but a checked colour.
    span: [...(defaultSchema.attributes?.span ?? []), "style"],
  },
  // remark-rehype has already prefixed the footnote ids; a second prefix would break their links.
  clobberPrefix: "",
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const BARE_HEX = /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const NAMED = /^[a-z]{3,20}$/i
const FUNCTION = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([\d\s.,%/+-]*(?:deg|turn|rad)?[\d\s.,%/+-]*\)$/i

/** A colour that is safe to put in a style attribute, or null. */
function checkedColor(value: unknown): string | null {
  if (typeof value !== "string") return null
  const color = value.trim()
  if (BARE_HEX.test(color)) return `#${color}` // <font color=0000FF>, as browsers read it
  return HEX.test(color) || NAMED.test(color) || FUNCTION.test(color) ? color : null
}

function colorOf(node: Element): string | null {
  if (node.tagName === "font") return checkedColor(node.properties.color)
  const style = node.properties.style
  if (typeof style !== "string") return null
  return checkedColor(style.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i)?.[1])
}

/**
 * <font color> and <span style="color: …"> become <span class="tc" style="--tc: …">.
 * The CSS mixes --tc with the text colour, so the hue stays but the text can be read
 * on the dark and the light theme. Every other style and attribute is dropped.
 */
export function rehypeTextColor() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "font" && node.tagName !== "span") return
      const color = colorOf(node)
      node.tagName = "span"
      node.properties = color ? { className: ["tc"], style: `--tc: ${color}` } : {}
    })
  }
}
