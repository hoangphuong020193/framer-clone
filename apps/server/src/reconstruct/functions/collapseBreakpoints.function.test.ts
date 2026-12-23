import { describe, expect, it } from 'vitest'
import type { ElementNode, StyleRule } from '../models/reconstruct.model.js'
import { collapseBreakpoints } from './collapseBreakpoints.function.js'

function homeLink(): ElementNode {
  return { tag: 'a', attrs: {}, classList: [], text: 'Home', children: [] }
}

function buildTree(): ElementNode {
  return {
    tag: 'body',
    attrs: {},
    classList: [],
    text: null,
    children: [
      { tag: 'nav', attrs: {}, classList: ['framer-nav-desktop'], text: null, children: [homeLink()] },
      { tag: 'nav', attrs: {}, classList: ['framer-nav-tablet'], text: null, children: [homeLink()] },
      { tag: 'nav', attrs: {}, classList: ['framer-nav-mobile'], text: null, children: [homeLink()] },
      { tag: 'li', attrs: {}, classList: ['item'], text: 'Item', children: [] },
      { tag: 'li', attrs: {}, classList: ['item'], text: 'Item', children: [] },
    ],
  }
}

const RULES: StyleRule[] = [
  { selectorText: '.framer-nav-desktop', declarations: { display: 'flex' }, mediaCondition: null },
  { selectorText: '.framer-nav-desktop', declarations: { display: 'none' }, mediaCondition: '(max-width: 809px)' },
  { selectorText: '.framer-nav-tablet', declarations: { display: 'none' }, mediaCondition: '(min-width: 810px)' },
  { selectorText: '.framer-nav-tablet', declarations: { display: 'flex' }, mediaCondition: '(max-width: 809px)' },
  { selectorText: '.framer-nav-mobile', declarations: { display: 'none' }, mediaCondition: '(min-width: 810px)' },
]

describe('collapseBreakpoints', () => {
  it('collapses adjacent breakpoint-gated siblings into a single node', () => {
    const collapsed = collapseBreakpoints(buildTree(), RULES)
    const navNodes = collapsed.children.filter((child) => child.tag === 'nav')
    expect(navNodes).toHaveLength(1)
  })

  it('uses the first sibling as the collapsed node base (tag/attrs/children)', () => {
    const collapsed = collapseBreakpoints(buildTree(), RULES)
    const nav = collapsed.children.find((child) => child.tag === 'nav')!
    expect(nav.classList).toEqual(['framer-nav-desktop'])
    expect(nav.children[0].text).toBe('Home')
  })

  it("merges each sibling's media-conditioned declarations into responsiveStyles keyed by condition", () => {
    const collapsed = collapseBreakpoints(buildTree(), RULES)
    const nav = collapsed.children.find((child) => child.tag === 'nav')!
    expect(nav.responsiveStyles).toEqual({
      '(max-width: 809px)': { display: 'flex' },
      '(min-width: 810px)': { display: 'none' },
    })
  })

  it('leaves identical-but-not-breakpoint-gated siblings uncollapsed', () => {
    const collapsed = collapseBreakpoints(buildTree(), RULES)
    const items = collapsed.children.filter((child) => child.tag === 'li')
    expect(items).toHaveLength(2)
    expect(items.every((item) => item.responsiveStyles === undefined)).toBe(true)
  })
})
