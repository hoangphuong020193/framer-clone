/**
 * Structural parse of the optional `hideFramerBadge` field on a capture request
 * body. Strictly opt-in: only the boolean `true` enables it, so a missing,
 * malformed, or stringly-typed value leaves the captured page untouched.
 */
export function parseHideFramerBadge(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false
  return (body as Record<string, unknown>).hideFramerBadge === true
}
