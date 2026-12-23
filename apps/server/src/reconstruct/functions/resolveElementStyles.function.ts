import * as cheerio from 'cheerio'
import type { ElementNode, StyleRule } from '../models/reconstruct.model.js'

const ID_ATTR = 'data-reconstruct-id'

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Re-serializes the tree to HTML, tagging every node with a stable id so cheerio's selector engine can be reused for matching, then walked back off by that same id. */
function serialize(node: ElementNode, counter: { next: number }, idByNode: Map<ElementNode, number>): string {
  const id = counter.next++
  idByNode.set(node, id)

  const classAttr = node.classList.length > 0 ? ` class="${escapeAttr(node.classList.join(' '))}"` : ''
  const otherAttrs = Object.entries(node.attrs)
    .map(([key, value]) => ` ${key}="${escapeAttr(value)}"`)
    .join('')
  const inner =
    node.children.length > 0
      ? node.children.map((child) => serialize(child, counter, idByNode)).join('')
      : escapeText(node.text ?? '')

  return `<${node.tag}${classAttr}${otherAttrs} ${ID_ATTR}="${id}">${inner}</${node.tag}>`
}

function annotate(
  node: ElementNode,
  idByNode: Map<ElementNode, number>,
  styleByNodeId: Map<number, Record<string, string>>,
): ElementNode {
  const id = idByNode.get(node)!
  return {
    ...node,
    resolvedStyle: styleByNodeId.get(id) ?? {},
    children: node.children.map((child) => annotate(child, idByNode, styleByNodeId)),
  }
}

/**
 * Resolves which unconditional (non-`@media`) style rules apply to each node
 * via cheerio's selector engine, and annotates a new tree with the result.
 * Conflicting properties are resolved by simple source order — later rules
 * win — not a full CSS specificity engine; documented simplification, not a
 * silently-wrong approximation. Media-conditioned rules are left for
 * `collapseBreakpoints` to resolve per breakpoint.
 */
export function resolveElementStyles(root: ElementNode, rules: StyleRule[]): ElementNode {
  const unconditionalRules = rules.filter((rule) => rule.mediaCondition === null)

  const idByNode = new Map<ElementNode, number>()
  const html = serialize(root, { next: 0 }, idByNode)
  const $ = cheerio.load(html)

  const styleByNodeId = new Map<number, Record<string, string>>()
  for (const rule of unconditionalRules) {
    let matched: ReturnType<typeof $>
    try {
      matched = $(rule.selectorText)
    } catch {
      continue
    }
    matched.each((_, el) => {
      const id = Number($(el).attr(ID_ATTR))
      const existing = styleByNodeId.get(id) ?? {}
      styleByNodeId.set(id, { ...existing, ...rule.declarations })
    })
  }

  return annotate(root, idByNode, styleByNodeId)
}
