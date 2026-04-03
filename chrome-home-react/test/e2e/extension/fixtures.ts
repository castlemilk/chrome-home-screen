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

async function gotoExtensionPage(page: Page, url: string): Promise<void> {
  let lastError: unknown = null

  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      return
    } catch (error) {
      lastError = error

      if (!String(error).includes('ERR_FILE_NOT_FOUND')) {
        throw error
      }

      await page.waitForTimeout(200 * attempt)
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Failed to open ${url}`)
}

type InternalFixtures = {
  extensionRuntime: LaunchedExtensionBrowser
  extensionContext: BrowserContext
  extensionId: string
}

type TestFixtures = {
  appPage: Page
  extensionUrl: string
  popupUrl: string
  openAppPage: () => Promise<Page>
  openPopupPage: () => Promise<Page>
  resetExtensionStorage: () => Promise<void>
  readSyncStorage: <T = Record<string, unknown>>(keys?: string[] | string) => Promise<T>
  readLocalStorage: <T = Record<string, unknown>>(keys?: string[] | string) => Promise<T>
}

export const test = base.extend<TestFixtures & InternalFixtures>({
  extensionRuntime: async ({}, use) => {
    const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'beautiful-home-e2e-'))
    const browserBinary = await resolvePreferredChromiumBinary()
    const launchedBrowser = await launchExtensionBrowser({
      executablePath: browserBinary.executablePath,
      extensionPath,
      userDataDir,
      browserLabel: browserBinary.label,
      headless: process.env.EXTENSION_E2E_HEADLESS !== '0',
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
          getCurrentPosition: (_success: unknown, error?: (err: { code: number; message: string }) => void) => {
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

  popupUrl: async ({ extensionId }, use) => {
    await use(`chrome-extension://${extensionId}/popup.html`)
  },

  resetExtensionStorage: async ({ extensionContext, extensionUrl }, use) => {
    await use(async () => {
      const page = await extensionContext.newPage()
      await gotoExtensionPage(page, extensionUrl)

      await page.evaluate(async () => {
        await Promise.all([
          new Promise<void>((resolve) => {
            chrome.storage.sync.clear(() => resolve())
          }),
          new Promise<void>((resolve) => {
            chrome.storage.local.clear(() => resolve())
          }),
        ])

        await new Promise<void>((resolve) => {
          chrome.storage.local.set(
            {
              chatE2EStubMode: true,
              widgets: [],
              layouts: {},
            },
            () => resolve(),
          )
        })

        await new Promise<void>((resolve) => {
          chrome.storage.sync.set(
            {
              settings: {
                userName: 'E2E',
                background: 'gradient1',
                backgroundType: 'gradient',
                searchEngine: 'google',
              },
              searchHistory: [],
              widgets: [],
              layouts: {},
            },
            () => resolve(),
          )
        })
      })

      await page.close()
    })
  },

  openAppPage: async ({ extensionContext, extensionUrl }, use) => {
    await use(async () => {
      const page = await extensionContext.newPage()
      await gotoExtensionPage(page, extensionUrl)
      await page.waitForSelector('[data-e2e="home-app"]')
      await page.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')
      await page.addStyleTag({ content: E2E_MOTION_RESET_CSS })
      return page
    })
  },

  openPopupPage: async ({ extensionContext, popupUrl }, use) => {
    await use(async () => {
      const page = await extensionContext.newPage()
      await gotoExtensionPage(page, popupUrl)
      await page.addStyleTag({ content: E2E_MOTION_RESET_CSS })
      return page
    })
  },

  readSyncStorage: async ({ appPage }, use) => {
    await use(async <T>(keys?: string[] | string): Promise<T> => {
      const result = await appPage.evaluate(async (requestedKeys) => {
        return new Promise<Record<string, unknown>>((resolve) => {
          chrome.storage.sync.get(requestedKeys ?? null, (result) => {
            resolve(result)
          })
        })
      }, keys)
      return result as T
    })
  },

  readLocalStorage: async ({ appPage }, use) => {
    await use(async <T>(keys?: string[] | string): Promise<T> => {
      const result = await appPage.evaluate(async (requestedKeys) => {
        return new Promise<Record<string, unknown>>((resolve) => {
          chrome.storage.local.get(requestedKeys ?? null, (result) => {
            resolve(result)
          })
        })
      }, keys)
      return result as T
    })
  },

  appPage: async ({ resetExtensionStorage, openAppPage }, use) => {
    await resetExtensionStorage()
    const page = await openAppPage()
    await use(page)
    await page.close()
  },
})

export { expect }
