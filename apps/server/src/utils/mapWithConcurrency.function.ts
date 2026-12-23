/**
 * Maps `items` through `fn` with at most `limit` calls in flight, returning
 * results in input order. Rejects with the first error a task throws; tasks
 * already started are left to settle but no new ones begin.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`Concurrency limit must be a positive integer, got ${limit}`)
  }

  const results = new Array<R>(items.length)
  let nextIndex = 0
  let failed = false

  const worker = async (): Promise<void> => {
    while (!failed && nextIndex < items.length) {
      const index = nextIndex++
      try {
        results[index] = await fn(items[index], index)
      } catch (error: unknown) {
        failed = true
        throw error
      }
    }
  }

  const workerCount = Math.min(limit, items.length)
  await Promise.all(Array.from({ length: workerCount }, worker))
  return results
}
