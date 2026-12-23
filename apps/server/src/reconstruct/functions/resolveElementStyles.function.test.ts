import { describe, expect, it } from 'vitest'
import type { ElementNode, StyleRule } from '../models/reconstruct.model.js'
import { resolveElementStyles } from './resolveElementStyles.function.js'

function buildTree(): ElementNode {
  return {
    tag: 'body',
    attrs: {},
    classList: [],
    text: null,
    children: [
      {
        tag: 'nav',
        attrs: {},
        classList: ['framer-nav'],
        text: null,
        children: [{ tag: 'a', attrs: { href: '/about' }, classList: ['framer-link'], text: 'About', children: [] }],
      },
      {
        tag: 'div',
        attrs: {},
        classList: ['framer-1g7xbpb', 'framer-title'],
        text: null,
        children: [{ tag: 'h1', attrs: {}, classList: [], text: 'Hello', children: [] }],
      },
    ],
  }
}

const RULES: StyleRule[] = [
  { selectorText: '.framer-nav', declarations: { display: 'flex' }, mediaCondition: null },
  { selectorText: '.framer-title', declarations: { color: 'red' }, mediaCondition: null },
  { selectorText: '.framer-title', declarations: { color: 'blue' }, mediaCondition: null },
  { selectorText: '.framer-nav', declarations: { display: 'none' }, mediaCondition: '(max-width: 809px)' },
]

describe('resolveElementStyles', () => {
  it('annotates a node with the declarations from a matching unconditional rule', () => {
    const resolved = resolveElementStyles(buildTree(), RULES)
    const nav = resolved.children[0]
    expect(nav.resolvedStyle).toEqual({ display: 'flex' })
  })

  it('lets a later rule win on a conflicting property (simple source-order cascade)', () => {
    const resolved = resolveElementStyles(buildTree(), RULES)
    const div = resolved.children[1]
    expect(div.resolvedStyle).toEqual({ color: 'blue' })
  })

  it('ignores media-conditioned rules — display:none never overrides the unconditional match', () => {
    const resolved = resolveElementStyles(buildTree(), RULES)
    const nav = resolved.children[0]
    expect(nav.resolvedStyle).toEqual({ display: 'flex' })
  })

  it('gives nodes with no matching rule an empty resolvedStyle', () => {
    const resolved = resolveElementStyles(buildTree(), RULES)
    const link = resolved.children[0].children[0]
    const h1 = resolved.children[1].children[0]
    expect(link.resolvedStyle).toEqual({})
    expect(h1.resolvedStyle).toEqual({})
  })

  it('does not mutate the input tree', () => {
    const original = buildTree()
    resolveElementStyles(original, RULES)
    expect(original.children[0].resolvedStyle).toBeUndefined()
  })
})
