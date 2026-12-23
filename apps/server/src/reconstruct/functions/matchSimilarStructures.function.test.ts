import { describe, expect, it } from 'vitest'
import type { ElementNode, PageElementTree } from '../models/reconstruct.model.js'
import { matchSimilarStructures } from './matchSimilarStructures.function.js'

function leaf(tag: string, text: string): ElementNode {
  return { tag, attrs: {}, classList: [], text, children: [] }
}

function nav(className: string): ElementNode {
  return { tag: 'nav', attrs: {}, classList: [className], text: null, children: [leaf('a', 'Home')] }
}

function footer(className: string, text: string): ElementNode {
  return { tag: 'footer', attrs: {}, classList: [className], text: null, children: [leaf('p', text)] }
}

const homePage: PageElementTree = {
  pageUrl: 'https://example.com/',
  root: {
    tag: 'body',
    attrs: {},
    classList: [],
    text: null,
    children: [
      nav('framer-nav-home'),
      { tag: 'section', attrs: {}, classList: [], text: null, children: [leaf('li', 'Item'), leaf('li', 'Item')] },
      leaf('h1', 'Welcome'),
      footer('footer-home', '© 2026'),
    ],
  },
}

const aboutPage: PageElementTree = {
  pageUrl: 'https://example.com/about',
  root: {
    tag: 'body',
    attrs: {},
    classList: [],
    text: null,
    children: [
      nav('framer-nav-about'),
      leaf('h1', 'About Us'),
      { tag: 'article', attrs: {}, classList: [], text: null, children: [leaf('p', 'About content')] },
      footer('footer-about', 'All rights reserved'),
    ],
  },
}

describe('matchSimilarStructures', () => {
  it('finds exactly the two subtree shapes shared across both pages (nav, footer)', () => {
    const matches = matchSimilarStructures([homePage, aboutPage])
    expect(matches).toHaveLength(2)
  })

  it('matches a nav with the same shape but different class names across pages', () => {
    const matches = matchSimilarStructures([homePage, aboutPage])
    const navMatch = matches.find((m) => m.occurrences[0].path[0] === 0)!
    expect(navMatch.occurrences).toHaveLength(2)
    expect(new Set(navMatch.occurrences.map((o) => o.pageUrl))).toEqual(
      new Set([homePage.pageUrl, aboutPage.pageUrl]),
    )
  })

  it('matches a footer with the same shape but different class names and text across pages', () => {
    const matches = matchSimilarStructures([homePage, aboutPage])
    const footerMatch = matches.find((m) => m.occurrences[0].path[0] === 3)!
    expect(footerMatch.occurrences).toHaveLength(2)
    expect(new Set(footerMatch.occurrences.map((o) => o.pageUrl))).toEqual(
      new Set([homePage.pageUrl, aboutPage.pageUrl]),
    )
  })

  it('does not flag subtrees unique to a single page (section, article) or repeated only within one page (li)', () => {
    const matches = matchSimilarStructures([homePage, aboutPage])
    for (const match of matches) {
      const distinctPages = new Set(match.occurrences.map((o) => o.pageUrl))
      expect(distinctPages.size).toBeGreaterThan(1)
    }
  })
})
