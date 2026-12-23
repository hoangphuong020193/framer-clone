import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ts from 'typescript'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderedDomRelativePath } from '../../capture/functions/renderedDomPath.function.js'
import type { CrawlReport } from '../../crawl/models/crawl.model.js'
import { CAPTURE_REPORT_FILENAME } from '../../crawl/services/crawlReportFile.service.js'
import { reconstructSite } from './reconstructSite.service.js'

const HOME_URL = 'https://example.com/'
const ABOUT_URL = 'https://example.com/about'

const HOME_HTML = `<!doctype html>
<html>
<head>
<style>
.framer-banner-desktop{display:flex}
@media (max-width: 809px){.framer-banner-desktop{display:none}}
.framer-banner-mobile{display:none}
@media (min-width: 810px){.framer-banner-mobile{display:none}}
@media (max-width: 809px){.framer-banner-mobile{display:flex}}
</style>
</head>
<body>
<nav class="framer-nav"><a href="/">Home</a></nav>
<div class="framer-banner-desktop"><span>Promo</span></div>
<div class="framer-banner-mobile"><span>Promo</span></div>
<main><p>Welcome home</p></main>
</body>
</html>`

const ABOUT_HTML = `<!doctype html>
<html>
<body>
<nav class="framer-nav"><a href="/">Home</a></nav>
<main><p>About us</p></main>
</body>
</html>`

function buildReport(): CrawlReport {
  return {
    status: 'complete',
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:00:05.000Z',
    entryUrl: HOME_URL,
    totalPagesDiscovered: 2,
    totalBytesCaptured: 0,
    workspaceCapBytes: 0,
    wallClockTimeoutMs: 0,
    trippedWallClock: false,
    trippedWorkspaceCap: false,
    pagesDroppedByTimeout: 0,
    pages: [
      { url: HOME_URL, status: 'captured', localHtmlPath: 'index.html', resourceCount: 0, bytesCaptured: 0, warnings: [] },
      { url: ABOUT_URL, status: 'captured', localHtmlPath: 'about/index.html', resourceCount: 0, bytesCaptured: 0, warnings: [] },
    ],
  }
}

function assertValidJsx(code: string, label: string): void {
  const { diagnostics } = ts.transpileModule(code, {
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
    reportDiagnostics: true,
    fileName: `${label}.tsx`,
  })
  if (diagnostics && diagnostics.length > 0) {
    const messages = diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
    throw new Error(`Invalid JSX in ${label}:\n${messages.join('\n')}`)
  }
}

describe('reconstructSite', () => {
  let workDir: string
  let siteDir: string
  let metaDir: string

  beforeEach(async () => {
    workDir = await mkdtemp(path.join(tmpdir(), 'reconstruct-site-'))
    siteDir = path.join(workDir, 'site')
    metaDir = path.join(workDir, 'meta')
    await mkdir(siteDir, { recursive: true })
    await mkdir(path.join(metaDir, 'rendered-dom'), { recursive: true })

    await writeFile(path.join(siteDir, CAPTURE_REPORT_FILENAME), JSON.stringify(buildReport(), null, 2), 'utf-8')
    await writeFile(path.join(metaDir, renderedDomRelativePath(HOME_URL)), HOME_HTML, 'utf-8')
    await writeFile(path.join(metaDir, renderedDomRelativePath(ABOUT_URL)), ABOUT_HTML, 'utf-8')
  })

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true })
  })

  it('processes both pages with no warnings', async () => {
    const result = await reconstructSite({ siteDir, metaDir })
    expect(result.pagesProcessed).toBe(2)
    expect(result.warnings).toEqual([])
  })

  it('emits only syntactically valid JSX files', async () => {
    const result = await reconstructSite({ siteDir, metaDir })
    const jsxFiles = result.files.filter((f) => f.relativePath.endsWith('.jsx'))
    expect(jsxFiles.length).toBeGreaterThan(0)
    for (const file of jsxFiles) {
      assertValidJsx(file.contents, file.relativePath)
    }
  })

  it('extracts the nav repeated identically across both pages as one shared component, not duplicated per page', async () => {
    const result = await reconstructSite({ siteDir, metaDir })
    expect(result.files.some((f) => f.relativePath === 'components/Nav.jsx')).toBe(true)

    const homeJsx = result.files.find((f) => f.relativePath === 'pages/Home.jsx')!
    const aboutJsx = result.files.find((f) => f.relativePath === 'pages/About.jsx')!
    expect((homeJsx.contents.match(/<nav/g) ?? []).length).toBe(1)
    expect((aboutJsx.contents.match(/<nav/g) ?? []).length).toBe(1)
  })

  it('collapses the breakpoint-duplicated banner into one node with merged responsive styles, not two siblings', async () => {
    const result = await reconstructSite({ siteDir, metaDir })
    const homeJsx = result.files.find((f) => f.relativePath === 'pages/Home.jsx')!
    expect((homeJsx.contents.match(/<div/g) ?? []).length).toBe(1)

    const homeCss = result.files.find((f) => f.relativePath === 'pages/Home.css')!
    expect(homeCss.contents).toContain('@media (max-width: 809px)')
    expect(homeCss.contents).toContain('@media (min-width: 810px)')
  })
})
