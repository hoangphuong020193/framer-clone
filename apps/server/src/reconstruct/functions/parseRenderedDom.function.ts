import * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import { NON_FUNCTIONAL_SCRIPT_HOST_PATTERNS } from '../../repair/models/repair.model.js'
import type { ElementNode } from '../models/reconstruct.model.js'

const NON_FUNCTIONAL_MARKER_ATTRS = ['src', 'href'] as const

function stripNonFunctionalMarkers($: cheerio.CheerioAPI): void {
  $('*').each((_, el) => {
    const $el = $(el)
    const isNonFunctional = NON_FUNCTIONAL_MARKER_ATTRS.some((attr) => {
      const value = $el.attr(attr)
      return value ? NON_FUNCTIONAL_SCRIPT_HOST_PATTERNS.some((pattern) => value.includes(pattern)) : false
    })
    if (isNonFunctional) $el.remove()
  })
}

function stripComments($: cheerio.CheerioAPI): void {
  $('*')
    .contents()
    .each((_, node) => {
      if (node.type === 'comment') $(node).remove()
    })
}

function buildElementNode($: cheerio.CheerioAPI, el: Element): ElementNode {
  const $el = $(el)
  const attrs = { ...($el.attr() ?? {}) }
  delete attrs['class']
  const classList = ($el.attr('class') ?? '').split(/\s+/).filter(Boolean)

  const childElements = $el.contents().toArray().filter((node): node is Element => node.type === 'tag')

  // Framer's generated markup never mixes text and element children in the same
  // node — leaf nodes carry only text, containers carry only element children.
  if (childElements.length === 0) {
    const text = $el.text().trim()
    return { tag: el.tagName.toLowerCase(), attrs, classList, children: [], text: text.length > 0 ? text : null }
  }

  const children = childElements.map((child) => buildElementNode($, child))
  return { tag: el.tagName.toLowerCase(), attrs, classList, children, text: null }
}

/**
 * Parses a captured rendered-DOM snapshot into a simplified, serializable
 * `ElementNode` tree rooted at `<body>`. Strips elements with no
 * reconstructable visual meaning: `<script>`, `<style>` (its CSS is extracted
 * separately by `extractStyleSheet`), `<link rel="modulepreload">`, HTML
 * comments, and known editor/analytics markers.
 */
export function parseRenderedDom(renderedHtml: string): ElementNode {
  const $ = cheerio.load(renderedHtml)
  $('script, style, link[rel="modulepreload"]').remove()
  stripNonFunctionalMarkers($)
  stripComments($)

  const body = $('body').get(0)
  if (!body) {
    throw new Error('parseRenderedDom: rendered HTML has no <body> element')
  }
  return buildElementNode($, body)
}
