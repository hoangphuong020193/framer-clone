import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Browser } from 'playwright'
import { Agent } from 'undici'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SafeFetchTarget } from '../models/ssrf.model.js'
import { startFixtureServer, type FixtureServer } from '../testUtils/fixtureServer.js'
import { ResourceStore } from './resourceStore.service.js'

const { discoverPageMock } = vi.hoisted(() => ({ discoverPageMock: vi.fn() }))
vi.mock('./browserDiscovery.service.js', () => ({ discoverPage: discoverPageMock }))

const { capturePage } = await import('./capturePage.service.js')

const permissiveResolver = async (rawUrl: string): Promise<SafeFetchTarget> => ({
  url: new URL(rawUrl),
  dispatcher: new Agent(),
})

const HOME_HTML = '<!doctype html><html><body>Home</body></html>'

describe('capturePage — discovery-pass timeout isolation', () => {
  let server: FixtureServer
  let workDir: string

  afterEach(async () => {
    if (workDir) await rm(workDir, { recursive: true, force: true })
    if (server) await server.close()
    discoverPageMock.mockReset()
  })

  it(
    'keeps a degraded (not failed) result — with the HTML already on disk — when discovery hangs past its own timeout',
    async () => {
      server = await startFixtureServer({
        '/': (_req, res) => {
          res.writeHead(200, { 'content-type': 'text/html' })
          res.end(HOME_HTML)
        },
      })
      workDir = await mkdtemp(path.join(tmpdir(), 'capture-page-timeout-'))
      const siteDir = path.join(workDir, 'site')
      const metaDir = path.join(workDir, '_meta')
      const store = new ResourceStore(siteDir)

      // Never resolves — simulates a Framer page whose continuous animation/analytics
      // traffic keeps Playwright's networkidle wait from ever settling.
      discoverPageMock.mockImplementation(() => new Promise(() => {}))

      const result = await capturePage({
        pageUrl: `${server.baseUrl}/`,
        siteOrigin: server.baseUrl,
        siteDir,
        metaDir,
        store,
        browser: {} as unknown as Browser,
        fetchDeps: { resolveTarget: permissiveResolver },
      })

      expect(result.status).toBe('degraded')
      expect(result.warnings[0]).toMatch(/Playwright discovery pass failed/)
      expect(result.renderedDomPath).toBeNull()

      const persistedHtml = await readFile(path.join(siteDir, result.localHtmlPath!), 'utf-8')
      expect(persistedHtml).toBe(HOME_HTML)
    },
    25_000,
  )
})
