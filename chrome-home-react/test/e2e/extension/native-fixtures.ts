import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  launchExtensionBrowser,
  type LaunchedExtensionBrowser,
} from '../../../scripts/extensionBrowser.ts'
import { resolvePreferredChromiumBinary } from '../../../scripts/resolveChromiumBinary.ts'
import { installE2EStack } from './e2e-stack'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const extensionPath = path.resolve(__dirname, '../../../dist')
const E2E_MOTION_RESET_CSS = `
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
`

type InternalFixtures = {
  extensionRuntime: LaunchedExtensionBrowser
  extensionContext: BrowserContext
  extensionId: string
}

type TestFixtures = {
  appPage: Page
  extensionUrl: string
  resizeAppWindow: (bounds: { width: number; height: number }) => Promise<{ width: number; height: number }>
}

async function resizeWindowTo(
  page: Page,
  extensionContext: BrowserContext,
  bounds: { width: number; height: number },
): Promise<{ width: number; height: number }> {
  const session = await extensionContext.newCDPSession(page)

  try {
    const { windowId } = await session.send('Browser.getWindowForTarget')
    await session.send('Browser.setWindowBounds', { windowId, bounds })
  } finally {
    await session.detach()
  }

  await expect
    .poll(async () => {
      return page.evaluate(() => ({
        width: window.innerWidth,
        height: window.innerHeight,
      }))
    })
    .not.toEqual({ width: 0, height: 0 })

  return page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }))
}

export const test = base.extend<TestFixtures & InternalFixtures>({
  extensionRuntime: async ({}, use) => {
    const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'beautiful-home-native-e2e-'))
    const browserBinary = await resolvePreferredChromiumBinary()
    const launchedBrowser = await launchExtensionBrowser({
      executablePath: browserBinary.executablePath,
      extensionPath,
      userDataDir,
      browserLabel: browserBinary.label,
      headless: false,
      initialUrl: 'about:blank',
      windowSize: {
        width: 1560,
        height: 980,
      },
    })
    const extensionContext = launchedBrowser.context

    await installE2EStack(extensionContext)
    await extensionContext.addInitScript(() => {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (
            _success: unknown,
            error?: (err: { code: number; message: string }) => void,
          ) => {
            if (typeof error === 'function') {
              error({ code: 1, message: 'Geolocation disabled for extension e2e.' })
            }
          },
          watchPosition: () => 0,
          clearWatch: () => {},
        },
      })
    })

    await use(launchedBrowser)

    await launchedBrowser.close()
    await fs.rm(userDataDir, { recursive: true, force: true })
  },

  extensionContext: async ({ extensionRuntime }, use) => {
    await use(extensionRuntime.context)
  },

  extensionId: async ({ extensionRuntime }, use) => {
    await use(extensionRuntime.extensionId)
  },

  extensionUrl: async ({ extensionId }, use) => {
    await use(`chrome-extension://${extensionId}/index.html`)
  },

  appPage: async ({ extensionContext, extensionUrl }, use) => {
    const page = extensionContext.pages()[0] ?? (await extensionContext.newPage())

    await resizeWindowTo(page, extensionContext, { width: 1560, height: 980 })
    await page.goto(extensionUrl, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[data-e2e="home-app"]')
    await page.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')
    await page.addStyleTag({ content: E2E_MOTION_RESET_CSS })

    await use(page)
    await page.close()
  },

  resizeAppWindow: async ({ appPage, extensionContext }, use) => {
    await use(async (bounds) => resizeWindowTo(appPage, extensionContext, bounds))
  },
})

export { expect }
