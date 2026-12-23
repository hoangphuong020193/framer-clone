import fs from 'node:fs/promises'
import path from 'node:path'
import type { Browser } from 'playwright'
import type { CapturedResourceRecord, CapturePageOptions, PageCaptureResult } from '../models/capturePage.model.js'
import type { FetchDeps } from '../models/fetchResource.model.js'
import type { ResourceStorePort } from '../models/resourceStore.model.js'
import { scanHtmlForResources } from '../functions/htmlResourceScan.function.js'
import { renderedDomRelativePath } from '../functions/renderedDomPath.function.js'
import { urlToLocalPath } from '../functions/urlPathMapping.function.js'
import { mapWithConcurrency } from '../../utils/mapWithConcurrency.function.js'
import { discoverPage } from './browserDiscovery.service.js'
import { fetchRaw } from './fetchResource.service.js'

export type { CapturePageOptions } from '../models/capturePage.model.js'

// Bounds the required HTML + static-resource fetch — a failure/timeout here
// means there is nothing to serve for this page, so the whole page fails.
const CORE_FETCH_TIMEOUT_MS = 20000
// Bounds the best-effort Playwright enrichment pass only. Framer pages
// commonly never reach `networkidle` (continuous animation/analytics
// traffic), so this must NEVER discard an already-successful core fetch —
// a timeout here just degrades the page, same as any other discovery error.
const DISCOVERY_TIMEOUT_MS = 20000
// Framer pages declare 100+ static resources; fetching them one at a time blew
// the core-fetch budget on real sites. Bounded so a crawl running several pages
// at once doesn't open an unbounded number of sockets.
const RESOURCE_FETCH_CONCURRENCY = 8

export async function capturePage(opts: CapturePageOptions): Promise<PageCaptureResult> {
  const { pageUrl, siteOrigin, metaDir, store, browser, fetchDeps } = opts
  const warnings: string[] = []

  let core: CoreFetchResult
  try {
    core = await withTimeout(CORE_FETCH_TIMEOUT_MS, pageUrl, () =>
      fetchCore(pageUrl, siteOrigin, store, fetchDeps, warnings),
    )
  } catch (err) {
    // Returned (not thrown), so without this log a failed page leaves no trace
    // in the server output — only in the job report's `warnings`.
    console.error(`Core fetch failed for ${pageUrl}:`, err)
    return {
      pageUrl,
      status: 'failed',
      localHtmlPath: null,
      resources: [],
      sameOriginLinks: [],
      renderedDomPath: null,
      warnings: [...warnings, (err as Error).message],
    }
  }

  const { sameOriginLinks, renderedDomPath } = await runDiscovery(
    { pageUrl, siteOrigin, metaDir, store, browser, fetchDeps, warnings },
    core,
  )

  return {
    pageUrl,
    status: warnings.length > 0 ? 'degraded' : 'captured',
    localHtmlPath: core.htmlLocalPath,
    resources: core.resources,
    sameOriginLinks,
    renderedDomPath,
    warnings,
  }
}

interface CoreFetchResult {
  finalUrl: string
  htmlLocalPath: string
  resources: CapturedResourceRecord[]
}

/** Steps 1-2: raw HTML fetch (persisted verbatim) + its statically-declared resources. */
async function fetchCore(
  pageUrl: string,
  siteOrigin: string,
  store: ResourceStorePort,
  fetchDeps: FetchDeps | undefined,
  warnings: string[],
): Promise<CoreFetchResult> {
  const doc = await fetchRaw(pageUrl, fetchDeps)
  const docUrl = new URL(doc.finalUrl)
  const htmlLocalPath = urlToLocalPath(docUrl, siteOrigin)
  await store.writeIfNew(doc.finalUrl, htmlLocalPath, doc.body)
  const htmlText = doc.body.toString('utf-8')

  const resources: CapturedResourceRecord[] = []
  const scanned = scanHtmlForResources(htmlText, doc.finalUrl)
  await mapWithConcurrency(scanned, RESOURCE_FETCH_CONCURRENCY, ({ absoluteUrl }) =>
    captureOneResource(absoluteUrl, siteOrigin, store, resources, warnings, fetchDeps),
  )

  return { finalUrl: doc.finalUrl, htmlLocalPath, resources }
}

/** Step 3: Playwright discovery pass — lazy/interaction-triggered requests, same-origin links, DOM snapshot. */
async function runDiscovery(
  args: {
    pageUrl: string
    siteOrigin: string
    metaDir: string
    store: ResourceStorePort
    browser: Browser
    fetchDeps: FetchDeps | undefined
    warnings: string[]
  },
  core: CoreFetchResult,
): Promise<{ sameOriginLinks: string[]; renderedDomPath: string | null }> {
  const { pageUrl, siteOrigin, metaDir, store, browser, fetchDeps, warnings } = args

  try {
    const discovery = await withTimeout(DISCOVERY_TIMEOUT_MS, pageUrl, () =>
      discoverPage(browser, pageUrl, siteOrigin, fetchDeps),
    )

    const alreadyKnown = new Set(core.resources.map((r) => r.url))
    alreadyKnown.add(core.finalUrl)

    // Range-requested URLs get a whole re-fetch of our own — the browser's
    // partial body isn't trusted — so both lists are fetched the same way.
    const discoveredUrls = [...discovery.observedResourceUrls, ...discovery.rangeRequestedUrls].filter(
      (url) => !alreadyKnown.has(url),
    )
    await mapWithConcurrency(discoveredUrls, RESOURCE_FETCH_CONCURRENCY, (url) =>
      captureOneResource(url, siteOrigin, store, core.resources, warnings, fetchDeps),
    )

    const renderedDomPath = await saveRenderedDomSnapshot(metaDir, pageUrl, discovery.renderedHtml)
    return { sameOriginLinks: discovery.sameOriginLinks, renderedDomPath }
  } catch (err) {
    warnings.push(`Playwright discovery pass failed: ${(err as Error).message}`)
    return { sameOriginLinks: [], renderedDomPath: null }
  }
}

async function captureOneResource(
  absoluteUrl: string,
  siteOrigin: string,
  store: ResourceStorePort,
  resources: CapturedResourceRecord[],
  warnings: string[],
  fetchDeps: FetchDeps | undefined,
): Promise<void> {
  if (store.has(absoluteUrl)) return
  try {
    const fetched = await fetchRaw(absoluteUrl, fetchDeps)
    const url = new URL(fetched.finalUrl)
    const localPath = urlToLocalPath(url, siteOrigin)
    const { wasNew } = await store.writeIfNew(fetched.finalUrl, localPath, fetched.body)
    if (wasNew) resources.push({ url: fetched.finalUrl, localPath, bytes: fetched.body.length })
  } catch (err) {
    warnings.push(`Failed to fetch resource ${absoluteUrl}: ${(err as Error).message}`)
  }
}

async function saveRenderedDomSnapshot(metaDir: string, pageUrl: string, html: string): Promise<string> {
  const relativePath = renderedDomRelativePath(pageUrl)
  const fullPath = path.join(metaDir, relativePath)
  await fs.mkdir(path.dirname(fullPath), { recursive: true })
  await fs.writeFile(fullPath, html, 'utf-8')
  return relativePath
}

async function withTimeout<T>(ms: number, label: string, fn: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out capturing ${label} after ${ms}ms`)), ms)
  })
  try {
    return await Promise.race([fn(), timeout])
  } finally {
    clearTimeout(timer!)
  }
}
