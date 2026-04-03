import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { constants as fsConstants } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'

export type LaunchExtensionBrowserOptions = {
  executablePath: string
  extensionPath: string
  userDataDir: string
  browserLabel: string
  headless: boolean
  initialUrl?: string
  detached?: boolean
  startupTimeoutMs?: number
  windowSize?: {
    width: number
    height: number
  }
}

export type LaunchedExtensionBrowser = {
  browser: Browser
  context: BrowserContext
  child: ChildProcess
  debuggingPort: number
  extensionId: string
  extensionUrl: string
  page: Page
  pageUrl: string
  close: () => Promise<void>
}

type DebugTarget = {
  type?: string
  url?: string
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractExtensionIdFromUrl(url: string): string | null {
  if (!url.startsWith('chrome-extension://')) {
    return null
  }

  return new URL(url).host || null
}

async function ensureExecutable(executablePath: string): Promise<void> {
  await fs.access(executablePath, fsConstants.X_OK)
}

async function waitForFile(filePath: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    try {
      await fs.access(filePath)
      return
    } catch {
      await delay(100)
    }
  }

  await fs.access(filePath)
}

async function readDevToolsPort(userDataDir: string): Promise<number | null> {
  const portFile = path.join(userDataDir, 'DevToolsActivePort')

  try {
    const contents = await fs.readFile(portFile, 'utf8')
    const value = Number.parseInt(contents.split('\n')[0]?.trim() ?? '', 10)
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

async function clearStaleDevToolsPort(userDataDir: string): Promise<void> {
  await fs.rm(path.join(userDataDir, 'DevToolsActivePort'), { force: true }).catch(() => undefined)
}

async function readDebugTargets(debuggingPort: number): Promise<DebugTarget[]> {
  const response = await fetch(`http://127.0.0.1:${debuggingPort}/json/list`)
  if (!response.ok) {
    throw new Error(`Failed to read debugging targets: HTTP ${response.status}`)
  }

  const payload = (await response.json()) as DebugTarget[]
  return Array.isArray(payload) ? payload : []
}

async function waitForDebuggingPort(
  userDataDir: string,
  child: ChildProcess,
  timeoutMs: number,
): Promise<number> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const debuggingPort = await readDevToolsPort(userDataDir)
    if (debuggingPort) {
      return debuggingPort
    }

    if (child.exitCode !== null) {
      throw new Error(`Chromium exited before exposing a DevTools port (exit code ${child.exitCode}).`)
    }

    if (child.signalCode) {
      throw new Error(`Chromium exited before exposing a DevTools port (${child.signalCode}).`)
    }

    await delay(200)
  }

  throw new Error('Timed out waiting for Chromium to expose a DevTools port.')
}

async function waitForPrimaryContext(browser: Browser, timeoutMs: number): Promise<BrowserContext> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const [context] = browser.contexts()
    if (context) {
      return context
    }

    await delay(100)
  }

  throw new Error('Timed out waiting for Chromium to expose the persistent browser context.')
}

async function connectBrowserOverCDP(
  debuggingPort: number,
  child: ChildProcess,
  timeoutMs: number,
): Promise<Browser> {
  const deadline = Date.now() + timeoutMs
  let lastError: unknown = null

  while (Date.now() < deadline) {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${debuggingPort}`)
    } catch (error) {
      lastError = error
    }

    if (child.exitCode !== null) {
      throw new Error(`Chromium exited before accepting CDP connections (exit code ${child.exitCode}).`)
    }

    if (child.signalCode) {
      throw new Error(`Chromium exited before accepting CDP connections (${child.signalCode}).`)
    }

    await delay(200)
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Timed out waiting for Chromium to accept CDP connections.')
}

async function waitForServiceWorkerTarget(
  debuggingPort: number,
  timeoutMs: number,
): Promise<string | null> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    try {
      const targets = await readDebugTargets(debuggingPort)
      const backgroundTarget = targets.find(
        (target) =>
          target.type === 'service_worker' &&
          typeof target.url === 'string' &&
          target.url.endsWith('/background.js'),
      )

      const extensionId = backgroundTarget?.url ? extractExtensionIdFromUrl(backgroundTarget.url) : null
      if (extensionId) {
        return extensionId
      }
    } catch {
      // Chromium may not have opened the debugging endpoint yet.
    }

    await delay(200)
  }

  return null
}

async function findExtensionIdViaTargets(
  extensionContext: BrowserContext,
  probePage: Page,
): Promise<string | null> {
  const session = await extensionContext.newCDPSession(probePage)

  try {
    const result = await session.send('Target.getTargets')
    const targetInfos = (result.targetInfos ?? []) as Array<{ url?: string }>

    for (const targetInfo of targetInfos) {
      const extensionId = extractExtensionIdFromUrl(targetInfo.url ?? '')
      if (extensionId) {
        return extensionId
      }
    }

    return null
  } finally {
    await session.detach().catch(() => undefined)
  }
}

async function resolveExtensionId(
  extensionContext: BrowserContext,
  debuggingPort: number,
  timeoutMs: number,
): Promise<string> {
  const fromServiceWorkerTarget = await waitForServiceWorkerTarget(debuggingPort, timeoutMs)
  if (fromServiceWorkerTarget) {
    return fromServiceWorkerTarget
  }

  const [existingWorker] = extensionContext.serviceWorkers()
  if (existingWorker) {
    return new URL(existingWorker.url()).host
  }

  const fromExistingPage = extensionContext
    .pages()
    .map((page) => extractExtensionIdFromUrl(page.url()))
    .find((value): value is string => Boolean(value))

  if (fromExistingPage) {
    return fromExistingPage
  }

  const existingPage = extensionContext.pages()[0]
  const probePage = existingPage ?? (await extensionContext.newPage())
  const shouldCloseProbePage = !existingPage
  const deadline = Date.now() + timeoutMs
  let lastError: unknown = null

  try {
    while (Date.now() < deadline) {
      const fromTargets = await findExtensionIdViaTargets(extensionContext, probePage)
      if (fromTargets) {
        return fromTargets
      }

      try {
        const [serviceWorker] = extensionContext.serviceWorkers()
        if (serviceWorker) {
          return new URL(serviceWorker.url()).host
        }

        const startedWorker = await extensionContext.waitForEvent('serviceworker', {
          timeout: Math.min(1_000, Math.max(100, deadline - Date.now())),
        })
        return new URL(startedWorker.url()).host
      } catch (error) {
        lastError = error
      }

      await delay(100)
    }
  } finally {
    if (shouldCloseProbePage) {
      await probePage.close().catch(() => undefined)
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Timed out resolving extension id from Chromium targets.')
}

async function navigate(page: Page, primaryUrl: string, fallbackUrl: string): Promise<void> {
  try {
    await page.goto(primaryUrl, { waitUntil: 'domcontentloaded' })
  } catch {
    await page.goto(fallbackUrl, { waitUntil: 'domcontentloaded' })
  }
}

async function terminateChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) {
    return
  }

  child.kill('SIGTERM')

  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      return
    }

    await delay(100)
  }

  if (child.exitCode === null) {
    child.kill('SIGKILL')
  }
}

export async function launchExtensionBrowser(
  options: LaunchExtensionBrowserOptions,
): Promise<LaunchedExtensionBrowser> {
  const startupTimeoutMs = options.startupTimeoutMs ?? 30_000
  const extensionPath = path.resolve(options.extensionPath)
  const userDataDir = path.resolve(options.userDataDir)
  const requestedUrl = options.initialUrl?.trim() || 'about:blank'
  const args = [
    `--user-data-dir=${userDataDir}`,
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--remote-debugging-port=0',
  ]

  if (options.windowSize) {
    args.push(`--window-size=${options.windowSize.width},${options.windowSize.height}`)
  }

  if (options.headless) {
    args.push('--headless=new')
  } else {
    args.push('--new-window')
  }

  if (process.platform === 'linux') {
    args.push('--no-sandbox')
  }

  args.push('about:blank')

  await ensureExecutable(options.executablePath)
  await waitForFile(path.join(extensionPath, 'manifest.json'), startupTimeoutMs)
  await fs.mkdir(userDataDir, { recursive: true })
  await clearStaleDevToolsPort(userDataDir)

  const child = spawn(options.executablePath, args, {
    detached: options.detached ?? false,
    stdio: 'ignore',
  })

  if (options.detached) {
    child.unref()
  }

  try {
    const debuggingPort = await waitForDebuggingPort(userDataDir, child, startupTimeoutMs)
    const browser = await connectBrowserOverCDP(debuggingPort, child, startupTimeoutMs)
    const context = await waitForPrimaryContext(browser, startupTimeoutMs)
    const extensionId = await resolveExtensionId(context, debuggingPort, startupTimeoutMs)
    const extensionUrl = `chrome-extension://${extensionId}/index.html`
    const finalRequestedUrl = requestedUrl.replaceAll('__EXTENSION_ID__', extensionId)
    const page = context.pages()[0] ?? (await context.newPage())

    await navigate(page, finalRequestedUrl, extensionUrl)

    return {
      browser,
      context,
      child,
      debuggingPort,
      extensionId,
      extensionUrl,
      page,
      pageUrl: page.url(),
      close: async () => {
        await browser.close().catch(() => undefined)
        await terminateChild(child)
      },
    }
  } catch (error) {
    await terminateChild(child).catch(() => undefined)
    throw new Error(
      `Failed to launch ${options.browserLabel} with the unpacked extension: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
  }
}
