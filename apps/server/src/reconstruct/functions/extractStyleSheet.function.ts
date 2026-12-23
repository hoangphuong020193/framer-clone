import * as cheerio from 'cheerio'
import postcss, { type Root, type Rule } from 'postcss'
import type { StyleRule } from '../models/reconstruct.model.js'

function declarationsOf(rule: Rule): Record<string, string> {
  const declarations: Record<string, string> = {}
  rule.walkDecls((decl) => {
    declarations[decl.prop] = decl.value
  })
  return declarations
}

function rulesFromRule(rule: Rule, mediaCondition: string | null): StyleRule[] {
  const declarations = declarationsOf(rule)
  return rule.selectors.map((selectorText) => ({ selectorText, declarations, mediaCondition }))
}

function collectStyleRules(root: Root): StyleRule[] {
  const rules: StyleRule[] = []
  root.each((node) => {
    if (node.type === 'rule') {
      rules.push(...rulesFromRule(node, null))
    } else if (node.type === 'atrule' && node.name === 'media') {
      const mediaCondition = node.params
      node.each((child) => {
        if (child.type === 'rule') rules.push(...rulesFromRule(child, mediaCondition))
      })
    }
  })
  return rules
}

/**
 * Statically resolves a captured page's inlined `<style>` blocks into a flat
 * list of selector/declaration rules. Framer serves all CSS server-side
 * inlined in `<style>` tags (Phase 0 finding) — there is no external
 * stylesheet to fetch, so this parses the rendered HTML's own markup rather
 * than a separate CSS asset. `@media` rules are unwrapped one level into a
 * `mediaCondition` string per contained rule; other at-rules (`@font-face`,
 * `@keyframes`, etc.) carry no per-element declarations and are skipped.
 */
export function extractStyleSheet(renderedHtml: string): StyleRule[] {
  const $ = cheerio.load(renderedHtml)
  const rules: StyleRule[] = []
  $('style').each((_, el) => {
    const cssText = $(el).html() ?? ''
    if (!cssText.trim()) return
    rules.push(...collectStyleRules(postcss.parse(cssText)))
  })
  return rules
}
