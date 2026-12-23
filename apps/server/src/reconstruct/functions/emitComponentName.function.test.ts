import { describe, expect, it } from 'vitest'
import { emitComponentName } from './emitComponentName.function.js'

describe('emitComponentName', () => {
  it('converts a multi-segment hyphenated path to PascalCase, per segment', () => {
    expect(emitComponentName('https://example.com/projects/project-airplane')).toBe('ProjectsProjectAirplane')
  })

  it('names the site root Home', () => {
    expect(emitComponentName('https://example.com/')).toBe('Home')
    expect(emitComponentName('https://example.com')).toBe('Home')
  })

  it('capitalizes a single segment', () => {
    expect(emitComponentName('https://example.com/about')).toBe('About')
  })

  it('ignores a trailing slash', () => {
    expect(emitComponentName('https://example.com/about/')).toBe('About')
  })

  it('splits on underscores as well as hyphens', () => {
    expect(emitComponentName('https://example.com/my_page-name')).toBe('MyPageName')
  })

  it('falls back to treating the input as a bare path if it is not a valid absolute URL', () => {
    expect(emitComponentName('/about')).toBe('About')
  })
})
