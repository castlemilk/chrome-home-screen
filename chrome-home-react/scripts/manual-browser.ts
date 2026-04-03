import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { launchExtensionBrowser, type LaunchedExtensionBrowser } from './extensionBrowser.ts'
import { resolvePreferredChromiumBinary } from './resolveChromiumBinary.ts'

function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`${name} is required`)
  }

  return value
}

function logValue(key: string, value: string | number): void {
  process.stdout.write(`${key}=${value}\n`)
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`
  }

  return String(error)
}

function shouldRetryWithFreshProfile(error: unknown): boolean {
  const message = toErrorMessage(error)

  return (
    message.includes('connect ECONNREFUSED') ||
    message.includes('Target page, context or browser has been closed') ||
    message.includes('Timed out waiting for Chromium to expose a DevTools port') ||
    message.includes('Timed out waiting for Chromium to accept CDP connections')
  )
}

async function main(): Promise<void> {
  const extensionDir = path.resolve(readRequiredEnv('MANUAL_BROWSER_EXTENSION_DIR'))
  const profileDir = path.resolve(readRequiredEnv('MANUAL_BROWSER_PROFILE_DIR'))
  const browserBinary = await resolvePreferredChromiumBinary({
    envVarNames: ['BROWSER_BINARY', 'PW_BROWSER_PATH'],
  })

  await fs.access(path.join(extensionDir, 'manifest.json'))
  await fs.mkdir(profileDir, { recursive: true })

  let launchedBrowser: LaunchedExtensionBrowser | null = null
  let shuttingDown = false

  const cleanup = async (): Promise<void> => {
    if (shuttingDown || !launchedBrowser) {
      return
    }

    shuttingDown = true
    await launchedBrowser.close().catch(() => undefined)
  }

  process.on('SIGINT', () => {
    void cleanup().finally(() => process.exit(1))
  })

  process.on('SIGTERM', () => {
    void cleanup().finally(() => process.exit(1))
  })

  const launchBrowser = async (): Promise<LaunchedExtensionBrowser> =>
    launchExtensionBrowser({
      executablePath: browserBinary.executablePath,
      extensionPath: extensionDir,
      userDataDir: profileDir,
      browserLabel: browserBinary.label,
      headless: false,
      initialUrl:
        process.env.MANUAL_BROWSER_URL?.trim() || 'chrome-extension://__EXTENSION_ID__/index.html',
      detached: true,
      windowSize: {
        width: 1560,
        height: 980,
      },
    })

  try {
    launchedBrowser = await launchBrowser()
  } catch (error) {
    if (!shouldRetryWithFreshProfile(error)) {
      throw error
    }

    await fs.rm(profileDir, { recursive: true, force: true })
    await fs.mkdir(profileDir, { recursive: true })
    launchedBrowser = await launchBrowser()
  }

  logValue('MANUAL_BROWSER_BROWSER', browserBinary.label)
  logValue('MANUAL_BROWSER_EXTENSION_ID', launchedBrowser.extensionId)
  logValue('MANUAL_BROWSER_EXTENSION_URL', launchedBrowser.extensionUrl)
  logValue('MANUAL_BROWSER_PAGE_URL', launchedBrowser.pageUrl)
  logValue('MANUAL_BROWSER_READY', 1)

  await launchedBrowser.browser.close()
}

main().catch((error) => {
  logValue('MANUAL_BROWSER_FAILED', 1)
  console.error(toErrorMessage(error))
  console.error('Ensure Playwright Chromium is installed with: npx playwright install chromium')
  process.exit(1)
})
