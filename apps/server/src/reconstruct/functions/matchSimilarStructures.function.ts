import type { ElementNode, PageElementTree, SharedComponentMatch } from '../models/reconstruct.model.js'

// A bare leaf (e.g. a lone <span>) isn't worth extracting as a shared component.
const MIN_SUBTREE_SIZE = 2

interface Occurrence {
  pageUrl: string
  path: number[]
}

function shapeFingerprint(node: ElementNode): string {
  const childFingerprints = node.children.map(shapeFingerprint).join(',')
  return `${node.tag}[${childFingerprints}]`
}

function subtreeSize(node: ElementNode): number {
  return 1 + node.children.reduce((sum, child) => sum + subtreeSize(child), 0)
}

function collectSubtrees(node: ElementNode, pageUrl: string, path: number[], occurrencesByFingerprint: Map<string, Occurrence[]>): void {
  if (subtreeSize(node) >= MIN_SUBTREE_SIZE) {
    const fingerprint = shapeFingerprint(node)
    const occurrences = occurrencesByFingerprint.get(fingerprint) ?? []
    occurrences.push({ pageUrl, path })
    occurrencesByFingerprint.set(fingerprint, occurrences)
  }
  node.children.forEach((child, index) => collectSubtrees(child, pageUrl, [...path, index], occurrencesByFingerprint))
}

/**
 * Finds subtrees repeated identically — by tag+child-shape only, ignoring
 * class names and text — across more than one page (a shared nav or footer)
 * so they can be extracted once as a shared component instead of duplicated
 * per page. Fingerprints are computed independently at every depth, so a
 * shared wrapper and a shared element nested inside it can both be reported;
 * picking which match to actually extract is left to the caller.
 */
export function matchSimilarStructures(pages: PageElementTree[]): SharedComponentMatch[] {
  const occurrencesByFingerprint = new Map<string, Occurrence[]>()

  for (const { pageUrl, root } of pages) {
    collectSubtrees(root, pageUrl, [], occurrencesByFingerprint)
  }

  const matches: SharedComponentMatch[] = []
  for (const [fingerprint, occurrences] of occurrencesByFingerprint) {
    const distinctPages = new Set(occurrences.map((occurrence) => occurrence.pageUrl))
    if (distinctPages.size > 1) matches.push({ fingerprint, occurrences })
  }
  return matches
}
