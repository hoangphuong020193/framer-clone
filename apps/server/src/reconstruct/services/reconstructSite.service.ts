import fs from 'node:fs/promises'
import path from 'node:path'
import type { CrawlPageReportEntry, CrawlReport } from '../../crawl/models/crawl.model.js'
import { CAPTURE_REPORT_FILENAME } from '../../crawl/services/crawlReportFile.service.js'
import { renderedDomRelativePath } from '../../capture/functions/renderedDomPath.function.js'
import { collapseBreakpoints } from '../functions/collapseBreakpoints.function.js'
import { emitComponentName } from '../functions/emitComponentName.function.js'
import { emitJsx } from '../functions/emitJsx.function.js'
import { extractStyleSheet } from '../functions/extractStyleSheet.function.js'
import { matchSimilarStructures } from '../functions/matchSimilarStructures.function.js'
import { parseRenderedDom } from '../functions/parseRenderedDom.function.js'
import { resolveElementStyles } from '../functions/resolveElementStyles.function.js'
import type {
  ElementNode,
  PageElementTree,
  ReconstructedFile,
  ReconstructSiteOptions,
  ReconstructSiteResult,
  SharedComponentMatch,
} from '../models/reconstruct.model.js'

const RECONSTRUCT_OUTPUT_DIR = 'reconstruct'
const PROCESSABLE_STATUSES = new Set<CrawlPageReportEntry['status']>(['captured', 'degraded'])

async function readCaptureReport(siteDir: string): Promise<CrawlReport> {
  const raw = await fs.readFile(path.join(siteDir, CAPTURE_REPORT_FILENAME), 'utf-8')
  return JSON.parse(raw) as CrawlReport
}

async function buildOnePageTree(pageUrl: string, metaDir: string, warnings: string[]): Promise<ElementNode | null> {
  const relativePath = renderedDomRelativePath(pageUrl)
  let renderedHtml: string
  try {
    renderedHtml = await fs.readFile(path.join(metaDir, relativePath), 'utf-8')
  } catch (err) {
    warnings.push(`Failed to read rendered-DOM snapshot for ${pageUrl}: ${(err as Error).message}`)
    return null
  }

  const parsed = parseRenderedDom(renderedHtml)
  const styleRules = extractStyleSheet(renderedHtml)
  const resolved = resolveElementStyles(parsed, styleRules)
  return collapseBreakpoints(resolved, styleRules)
}

async function buildPageTrees(pages: CrawlPageReportEntry[], metaDir: string, warnings: string[]): Promise<PageElementTree[]> {
  const pageTrees: PageElementTree[] = []
  for (const page of pages) {
    const root = await buildOnePageTree(page.url, metaDir, warnings)
    if (root) pageTrees.push({ pageUrl: page.url, root })
  }
  return pageTrees
}

function capitalize(word: string): string {
  return word.length > 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word
}

function nodeAtPath(root: ElementNode, nodePath: number[]): ElementNode {
  return nodePath.reduce((node, index) => node.children[index], root)
}

/** Names each shared match after its own tag (`Nav`, `Footer`), disambiguating repeats of the same tag with a numeric suffix. */
function nameSharedComponents(
  matches: SharedComponentMatch[],
  pageTrees: PageElementTree[],
): { name: string; subtree: ElementNode }[] {
  const countByTag = new Map<string, number>()
  return matches.map((match) => {
    const occurrence = match.occurrences[0]
    const page = pageTrees.find((p) => p.pageUrl === occurrence.pageUrl)!
    const subtree = nodeAtPath(page.root, occurrence.path)
    const countSoFar = countByTag.get(subtree.tag) ?? 0
    countByTag.set(subtree.tag, countSoFar + 1)
    const name = countSoFar === 0 ? capitalize(subtree.tag) : `${capitalize(subtree.tag)}${countSoFar + 1}`
    return { name, subtree }
  })
}

function emitComponentFiles(name: string, root: ElementNode, subdir: 'pages' | 'components'): ReconstructedFile[] {
  const { jsx, css } = emitJsx(root)
  const hasCss = css.trim().length > 0
  const jsxFile: ReconstructedFile = {
    relativePath: `${subdir}/${name}.jsx`,
    contents: `${hasCss ? `import './${name}.css'\n\n` : ''}export default function ${name}() {\n  return (\n    ${jsx}\n  )\n}\n`,
  }
  return hasCss ? [jsxFile, { relativePath: `${subdir}/${name}.css`, contents: `${css}\n` }] : [jsxFile]
}

async function writeReconstructedFile(metaDir: string, file: ReconstructedFile): Promise<void> {
  const fullPath = path.join(metaDir, RECONSTRUCT_OUTPUT_DIR, ...file.relativePath.split('/'))
  await fs.mkdir(path.dirname(fullPath), { recursive: true })
  await fs.writeFile(fullPath, file.contents, 'utf-8')
}

/**
 * Mechanically reconstructs a captured workspace's pages as a React shell:
 * reads the crawl report, parses each processable page's rendered-DOM
 * snapshot, resolves styles and collapses breakpoint duplicates, finds
 * structures shared across pages, and emits `.jsx`/`.css` text for both
 * per-page components and shared components under `metaDir/reconstruct/`.
 */
export async function reconstructSite(options: ReconstructSiteOptions): Promise<ReconstructSiteResult> {
  const { siteDir, metaDir } = options
  const warnings: string[] = []

  const report = await readCaptureReport(siteDir)
  const processablePages = report.pages.filter((page) => PROCESSABLE_STATUSES.has(page.status))
  const pageTrees = await buildPageTrees(processablePages, metaDir, warnings)

  const sharedComponents = matchSimilarStructures(pageTrees)
  const namedSharedComponents = nameSharedComponents(sharedComponents, pageTrees)

  const files = [
    ...pageTrees.flatMap(({ pageUrl, root }) => emitComponentFiles(emitComponentName(pageUrl), root, 'pages')),
    ...namedSharedComponents.flatMap(({ name, subtree }) => emitComponentFiles(name, subtree, 'components')),
  ]

  for (const file of files) {
    await writeReconstructedFile(metaDir, file)
  }

  return { files, pagesProcessed: pageTrees.length, sharedComponents, warnings }
}
