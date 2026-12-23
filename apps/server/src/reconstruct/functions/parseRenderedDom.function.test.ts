import { describe, expect, it } from 'vitest'
import { parseRenderedDom } from './parseRenderedDom.function.js'

const RENDERED_HTML = `<!doctype html>
<html>
<head>
<style data-framer-css-ssr-minified>.framer-1g7xbpb{display:flex}</style>
</head>
<body>
<!-- framer editor comment -->
<script src="https://events.framer.com/script.js"></script>
<script>console.log('inline runtime')</script>
<link rel="modulepreload" href="/assets/chunk-abc.js">
<iframe class="framer-editor-bridge" src="https://framer.com/edit/session"></iframe>
<nav class="framer-nav" data-framer-appear-id="abc123">
  <a class="framer-link" href="/about">About</a>
</nav>
<div class="framer-1g7xbpb" style="opacity:0;transform:translateY(10px)">
  <h1 class="framer-title">Hello World</h1>
</div>
</body>
</html>`

describe('parseRenderedDom', () => {
  it('builds an ElementNode tree rooted at body', () => {
    const root = parseRenderedDom(RENDERED_HTML)
    expect(root.tag).toBe('body')
  })

  it('strips script, style, and modulepreload link elements', () => {
    const root = parseRenderedDom(RENDERED_HTML)
    const tags = root.children.map((child) => child.tag)
    expect(tags).not.toContain('script')
    expect(tags).not.toContain('style')
    expect(tags).not.toContain('link')
  })

  it('strips elements matching known editor/analytics host patterns, even non-script tags', () => {
    const root = parseRenderedDom(RENDERED_HTML)
    const tags = root.children.map((child) => child.tag)
    expect(tags).not.toContain('iframe')
  })

  it('preserves attrs (minus class) and classList separately', () => {
    const root = parseRenderedDom(RENDERED_HTML)
    const nav = root.children.find((child) => child.tag === 'nav')!
    expect(nav.classList).toEqual(['framer-nav'])
    expect(nav.attrs['data-framer-appear-id']).toBe('abc123')
    expect(nav.attrs['class']).toBeUndefined()
  })

  it('collects leaf text content and preserves inline style attrs', () => {
    const root = parseRenderedDom(RENDERED_HTML)
    const nav = root.children.find((child) => child.tag === 'nav')!
    const link = nav.children[0]
    expect(link.tag).toBe('a')
    expect(link.attrs['href']).toBe('/about')
    expect(link.text).toBe('About')

    const div = root.children.find((child) => child.tag === 'div')!
    expect(div.attrs['style']).toBe('opacity:0;transform:translateY(10px)')
    expect(div.children[0].text).toBe('Hello World')
  })
})
