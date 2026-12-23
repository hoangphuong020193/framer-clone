import type { ElementNode, EmitJsxResult } from '../models/reconstruct.model.js'

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr',
])
const ATTR_RENAMES: Record<string, string> = { for: 'htmlFor' }

function escapeJsxText(text: string): string {
  return text.replace(/[{}]/g, (ch) => `{'${ch}'}`)
}

function toCamelCaseCssProp(prop: string): string {
  if (prop.startsWith('--')) return prop
  return prop.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
}

function parseInlineStyle(styleText: string): Record<string, string> {
  const declarations: Record<string, string> = {}
  for (const part of styleText.split(';')) {
    const [prop, ...rest] = part.split(':')
    const value = rest.join(':').trim()
    if (!prop?.trim() || !value) continue
    declarations[toCamelCaseCssProp(prop.trim())] = value
  }
  return declarations
}

function jsxStyleObjectLiteral(declarations: Record<string, string>): string {
  const entries = Object.entries(declarations).map(([key, value]) => `${key}: '${value.replace(/'/g, "\\'")}'`)
  return `{{ ${entries.join(', ')} }}`
}

function jsxAttrs(node: ElementNode): string {
  const parts: string[] = []
  if (node.classList.length > 0) parts.push(`className="${node.classList.join(' ')}"`)

  for (const [rawName, rawValue] of Object.entries(node.attrs)) {
    if (rawName === 'style') {
      const declarations = parseInlineStyle(rawValue)
      if (Object.keys(declarations).length > 0) parts.push(`style=${jsxStyleObjectLiteral(declarations)}`)
      continue
    }
    const name = ATTR_RENAMES[rawName] ?? rawName
    parts.push(`${name}="${rawValue.replace(/"/g, '&quot;')}"`)
  }

  return parts.length > 0 ? ` ${parts.join(' ')}` : ''
}

function emitNode(node: ElementNode): string {
  const attrs = jsxAttrs(node)
  if (VOID_ELEMENTS.has(node.tag)) return `<${node.tag}${attrs} />`

  const inner = node.children.length > 0 ? node.children.map(emitNode).join('') : escapeJsxText(node.text ?? '')
  return `<${node.tag}${attrs}>${inner}</${node.tag}>`
}

function cssRuleFor(node: ElementNode): string | null {
  if (node.classList.length === 0) return null
  const selector = `.${node.classList.join('.')}`

  const baseDeclarations = Object.entries(node.resolvedStyle ?? {}).map(([prop, value]) => `  ${prop}: ${value};`)
  const baseRule = baseDeclarations.length > 0 ? `${selector} {\n${baseDeclarations.join('\n')}\n}` : null

  const mediaRules = Object.entries(node.responsiveStyles ?? {}).map(([condition, declarations]) => {
    const lines = Object.entries(declarations).map(([prop, value]) => `    ${prop}: ${value};`)
    return `@media ${condition} {\n  ${selector} {\n${lines.join('\n')}\n  }\n}`
  })

  const blocks = [baseRule, ...mediaRules].filter((block): block is string => block !== null)
  return blocks.length > 0 ? blocks.join('\n\n') : null
}

function collectCssRules(node: ElementNode, rules: string[]): void {
  const rule = cssRuleFor(node)
  if (rule) rules.push(rule)
  node.children.forEach((child) => collectCssRules(child, rules))
}

/**
 * Emits JSX source text for an `ElementNode` tree (post style-resolution and
 * breakpoint-collapse), plus a companion CSS text built from each node's
 * `resolvedStyle`/`responsiveStyles`, keyed by that node's own (unrenamed)
 * class list. A node's own inline `style` attribute is preserved 1:1 as a
 * JSX style prop — Framer's pre-animation hidden state — kept separate from
 * resolved/responsive styles, which become the CSS text instead.
 */
export function emitJsx(root: ElementNode): EmitJsxResult {
  const cssRules: string[] = []
  collectCssRules(root, cssRules)
  return { jsx: emitNode(root), css: cssRules.join('\n\n') }
}
