import { describe, expect, it } from 'vitest'
import type { ElementNode } from '../models/reconstruct.model.js'
import { emitJsx } from './emitJsx.function.js'

function buildTree(): ElementNode {
  return {
    tag: 'div',
    attrs: { 'data-framer-appear-id': 'abc', style: 'opacity:0;transform:translateY(10px)' },
    classList: ['framer-1g7xbpb', 'framer-title'],
    text: null,
    resolvedStyle: { display: 'flex', color: 'blue' },
    responsiveStyles: { '(max-width: 809px)': { display: 'none' } },
    children: [
      {
        tag: 'label',
        attrs: { for: 'email' },
        classList: [],
        text: null,
        children: [{ tag: 'span', attrs: {}, classList: [], text: 'Hello {World}', children: [] }],
      },
      { tag: 'img', attrs: { src: '/a.png' }, classList: [], text: null, children: [] },
    ],
  }
}

describe('emitJsx', () => {
  it('emits className from classList and htmlFor instead of for', () => {
    const { jsx } = emitJsx(buildTree())
    expect(jsx).toContain('className="framer-1g7xbpb framer-title"')
    expect(jsx).toContain('htmlFor="email"')
    expect(jsx).not.toContain('for="email"')
  })

  it('converts an inline style attribute into a JSX style object, preserving order', () => {
    const { jsx } = emitJsx(buildTree())
    expect(jsx).toContain("style={{ opacity: '0', transform: 'translateY(10px)' }}")
  })

  it('passes through other attributes like data- markers unchanged', () => {
    const { jsx } = emitJsx(buildTree())
    expect(jsx).toContain('data-framer-appear-id="abc"')
  })

  it('escapes literal curly braces in text nodes', () => {
    const { jsx } = emitJsx(buildTree())
    expect(jsx).toContain("Hello {'{'}World{'}'}")
  })

  it('renders a void element as self-closing', () => {
    const { jsx } = emitJsx(buildTree())
    expect(jsx).toContain('<img src="/a.png" />')
    expect(jsx).not.toContain('</img>')
  })

  it('emits a CSS rule from resolvedStyle keyed by the joined class list', () => {
    const { css } = emitJsx(buildTree())
    expect(css).toContain('.framer-1g7xbpb.framer-title {\n  display: flex;\n  color: blue;\n}')
  })

  it('emits an @media block from responsiveStyles', () => {
    const { css } = emitJsx(buildTree())
    expect(css).toContain('@media (max-width: 809px) {\n  .framer-1g7xbpb.framer-title {\n    display: none;\n  }\n}')
  })
})
