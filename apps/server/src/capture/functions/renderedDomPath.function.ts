import crypto from 'node:crypto'
import path from 'node:path'

/** Deterministic `metaDir`-relative path for a page's rendered-DOM snapshot. Single source of truth for the hash scheme — never re-derive it. */
export function renderedDomRelativePath(pageUrl: string): string {
  const fileName = `${crypto.createHash('sha1').update(pageUrl).digest('hex')}.html`
  return path.join('rendered-dom', fileName)
}
