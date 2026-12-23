/** Simplified, serializable DOM tree — the shared shape functions 1-6 read and annotate. */
export interface ElementNode {
  tag: string
  attrs: Record<string, string>
  classList: string[]
  children: ElementNode[]
  text: string | null
  /** Populated by `resolveElementStyles` — declarations from matching, non-media-gated rules. */
  resolvedStyle?: Record<string, string>
  /** Populated by `collapseBreakpoints` — mediaCondition -> declarations, when siblings collapse into one node. */
  responsiveStyles?: Record<string, Record<string, string>>
}

/** One flattened CSS rule extracted from a page's inlined `<style>` blocks. */
export interface StyleRule {
  selectorText: string
  declarations: Record<string, string>
  /** e.g. `"(max-width: 809px)"`, or null for an unconditional rule. */
  mediaCondition: string | null
}

export interface ReconstructedFile {
  relativePath: string
  contents: string
}

/** `emitJsx`'s output — JSX source text plus its companion CSS text (rules built from resolvedStyle/responsiveStyles). */
export interface EmitJsxResult {
  jsx: string
  css: string
}

/** One page's parsed tree, paired with the page it came from — the input `matchSimilarStructures` scans across for shared components. */
export interface PageElementTree {
  pageUrl: string
  root: ElementNode
}

export interface SharedComponentMatch {
  /** Structural fingerprint (tag+child-shape, ignoring class names/text) shared across occurrences. */
  fingerprint: string
  occurrences: {
    pageUrl: string
    /** Child-index path from the page's root to this subtree. */
    path: number[]
  }[]
}

export interface ReconstructSiteOptions {
  /** Same siteDir the Tier 1 zip is built from — read-only for this phase. */
  siteDir: string
  /** Same metaDir the rendered-DOM snapshots live under; reconstruct output is also written here. */
  metaDir: string
}

export interface ReconstructSiteResult {
  files: ReconstructedFile[]
  pagesProcessed: number
  sharedComponents: SharedComponentMatch[]
  warnings: string[]
}
