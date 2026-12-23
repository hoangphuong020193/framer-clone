import { describe, expect, it } from 'vitest'
import { parseHideFramerBadge } from './parseHideFramerBadge.function.js'

describe('parseHideFramerBadge', () => {
  it('returns true only when hideFramerBadge is the boolean true', () => {
    expect(parseHideFramerBadge({ hideFramerBadge: true })).toBe(true)
  })

  it('returns false when the field is absent', () => {
    expect(parseHideFramerBadge({ url: 'https://example.com' })).toBe(false)
  })

  it('returns false for truthy non-boolean values', () => {
    expect(parseHideFramerBadge({ hideFramerBadge: 'true' })).toBe(false)
    expect(parseHideFramerBadge({ hideFramerBadge: 1 })).toBe(false)
  })

  it('returns false for a non-object body', () => {
    expect(parseHideFramerBadge(null)).toBe(false)
    expect(parseHideFramerBadge('x')).toBe(false)
  })
})
