import { describe, expect, it } from 'vitest'
import { mapWithConcurrency } from './mapWithConcurrency.function.js'

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

describe('mapWithConcurrency', () => {
  it('returns results in input order regardless of completion order', async () => {
    const result = await mapWithConcurrency([30, 5, 15], 3, async (ms) => {
      await delay(ms)
      return ms * 2
    })

    expect(result).toEqual([60, 10, 30])
  })

  it('never runs more than the limit at once', async () => {
    let active = 0
    let peak = 0

    await mapWithConcurrency(Array.from({ length: 12 }, (_, i) => i), 3, async () => {
      active += 1
      peak = Math.max(peak, active)
      await delay(5)
      active -= 1
    })

    expect(peak).toBe(3)
  })

  it('returns an empty array for empty input', async () => {
    expect(await mapWithConcurrency([], 4, async (x: number) => x)).toEqual([])
  })

  it('rejects when a task throws', async () => {
    await expect(
      mapWithConcurrency([1, 2, 3], 2, async (n) => {
        if (n === 2) throw new Error('boom')
        return n
      }),
    ).rejects.toThrow('boom')
  })

  it('rejects a non-positive limit', async () => {
    await expect(mapWithConcurrency([1], 0, async (n) => n)).rejects.toThrow(/limit/i)
  })
})
