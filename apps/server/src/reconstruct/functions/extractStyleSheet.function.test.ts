import { describe, expect, it } from 'vitest'
import { extractStyleSheet } from './extractStyleSheet.function.js'

const RENDERED_HTML = `<!doctype html>
<html>
<head>
<style data-framer-css-ssr-minified>
.framer-title{color:red}
.a, .b{display:flex}
@media (max-width: 809px){
  .framer-nav{display:none}
}
@font-face{font-family:"Inter";src:url(font.woff)}
</style>
</head>
<body>
<style>.framer-footer{background:blue}</style>
</body>
</html>`

describe('extractStyleSheet', () => {
  it('extracts a plain rule with no media condition', () => {
    const rules = extractStyleSheet(RENDERED_HTML)
    const rule = rules.find((r) => r.selectorText === '.framer-title')
    expect(rule).toEqual({ selectorText: '.framer-title', declarations: { color: 'red' }, mediaCondition: null })
  })

  it('splits a comma-separated selector into one rule per selector', () => {
    const rules = extractStyleSheet(RENDERED_HTML)
    const a = rules.find((r) => r.selectorText === '.a')
    const b = rules.find((r) => r.selectorText === '.b')
    expect(a).toEqual({ selectorText: '.a', declarations: { display: 'flex' }, mediaCondition: null })
    expect(b).toEqual({ selectorText: '.b', declarations: { display: 'flex' }, mediaCondition: null })
  })

  it('unwraps an @media rule into a mediaCondition string', () => {
    const rules = extractStyleSheet(RENDERED_HTML)
    const rule = rules.find((r) => r.selectorText === '.framer-nav')
    expect(rule).toEqual({
      selectorText: '.framer-nav',
      declarations: { display: 'none' },
      mediaCondition: '(max-width: 809px)',
    })
  })

  it('skips at-rules with no per-element declarations, like @font-face', () => {
    const rules = extractStyleSheet(RENDERED_HTML)
    expect(rules.some((r) => r.selectorText.includes('font-face'))).toBe(false)
  })

  it('processes multiple <style> tags across the document', () => {
    const rules = extractStyleSheet(RENDERED_HTML)
    const rule = rules.find((r) => r.selectorText === '.framer-footer')
    expect(rule).toEqual({ selectorText: '.framer-footer', declarations: { background: 'blue' }, mediaCondition: null })
  })
})
