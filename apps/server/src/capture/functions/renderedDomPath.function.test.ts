import crypto from 'node:crypto'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderedDomRelativePath } from './renderedDomPath.function.js'

describe('renderedDomRelativePath', () => {
  it('returns a rendered-dom/<sha1(url)>.html path', () => {
    const pageUrl = 'https://example.com/'
    const expectedHash = crypto.createHash('sha1').update(pageUrl).digest('hex')

    expect(renderedDomRelativePath(pageUrl)).toBe(path.join('rendered-dom', `${expectedHash}.html`))
  })

  it('is deterministic for the same url', () => {
    const pageUrl = 'https://example.com/about'
    expect(renderedDomRelativePath(pageUrl)).toBe(renderedDomRelativePath(pageUrl))
  })

  it('produces different paths for different urls', () => {
    const a = renderedDomRelativePath('https://example.com/a')
    const b = renderedDomRelativePath('https://example.com/b')
    expect(a).not.toBe(b)
  })
})
