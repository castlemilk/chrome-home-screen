import { test, expect } from './fixtures'
import {
  addWidgetFromSettings,
  closeSettings,
  getLocalStorage,
  getWidgetIdsByType,
  openSettings,
  setLocalStorage,
  setSyncStorage,
  waitForStorageUpdate,
} from './helpers'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'

const curatedDir = path.resolve(process.cwd(), 'output/playwright/screenshots')
const runRegressionSnapshots = process.env.PW_VISUAL_REGRESSION === '1'

type CaptureOptions = {
  fullPage?: boolean
}

type StoredWidget = {
  id: string
  type: string
  config: Record<string, unknown>
}

type LocalStorageSnapshot = {
  widgets?: StoredWidget[]
  layouts?: Record<string, unknown>
}

type WidgetLayout = {
  x: number
  y: number
  w: number
  h: number
}

const STORE_VIEWPORT = { width: 1280, height: 800 } as const

const MARKETING_TODOS = [
  { id: 101, text: 'Review sprint priorities', completed: false },
  { id: 102, text: 'Prep launch assets', completed: false },
  { id: 103, text: 'Share release notes draft', completed: true },
  { id: 104, text: 'Confirm weather service deploy', completed: false },
  { id: 105, text: 'Reload extension and smoke test', completed: false },
]

function createFaviconDataUrl(background: string, label: string): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="8" fill="${background}" />
      <text
        x="16"
        y="21"
        text-anchor="middle"
        font-size="14"
        font-family="Arial, sans-serif"
        font-weight="700"
        fill="#ffffff"
      >
        ${label}
      </text>
    </svg>
  `

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const MARKETING_SEARCH_HISTORY = [
  {
    id: 'history-1',
    query: 'chrome extension performance budget',
    type: 'sites',
    url: 'https://developer.chrome.com/docs/extensions/',
    title: 'Chrome Extensions Performance',
    favicon: createFaviconDataUrl('#4f46e5', 'CE'),
    timestamp: '2026-01-14T09:34:00.000Z',
  },
  {
    id: 'history-2',
    query: 'openrouter streaming api examples',
    type: 'direct',
    url: 'https://openrouter.ai/docs',
    title: 'OpenRouter Streaming Docs',
    favicon: createFaviconDataUrl('#0f766e', 'OR'),
    timestamp: '2026-01-14T09:22:00.000Z',
  },
  {
    id: 'history-3',
    query: 'new tab inspiration gallery',
    type: 'images',
    url: '#',
    title: 'New Tab Inspiration Gallery',
    favicon: createFaviconDataUrl('#d97706', 'IM'),
    timestamp: '2026-01-14T08:47:00.000Z',
  },
  {
    id: 'history-4',
    query: 'release checklist',
    type: 'chat',
    chatId: 'session-release-checklist',
    url: '#',
    title: 'Release checklist discussion',
    favicon: createFaviconDataUrl('#9333ea', 'AI'),
    timestamp: '2026-01-13T23:18:00.000Z',
  },
  {
    id: 'history-5',
    query: 'adelaide radar forecast',
    type: 'news',
    url: 'https://www.abc.net.au/news',
    title: 'Forecast outlook for Adelaide',
    favicon: createFaviconDataUrl('#2563eb', 'WX'),
    timestamp: '2026-01-13T18:05:00.000Z',
  },
]

const HERO_LAYOUT: Record<string, WidgetLayout> = {
  weather: { x: 0, y: 4, w: 4, h: 5 },
  stocks: { x: 4, y: 4, w: 4, h: 5 },
  todo: { x: 8, y: 4, w: 4, h: 5 },
  calendar: { x: 0, y: 9, w: 5, h: 5 },
  'world-clock': { x: 5, y: 9, w: 4, h: 5 },
  'search-history': { x: 9, y: 9, w: 3, h: 5 },
}

const SHOWCASE_LAYOUT: Record<string, WidgetLayout> = {
  weather: { x: 0, y: 4, w: 5, h: 6 },
  stocks: { x: 5, y: 4, w: 4, h: 6 },
  todo: { x: 9, y: 4, w: 3, h: 6 },
  'world-clock': { x: 0, y: 10, w: 4, h: 4 },
  'search-history': { x: 4, y: 10, w: 4, h: 4 },
  calendar: { x: 8, y: 10, w: 4, h: 4 },
}

async function captureView(
  page: Page,
  fileName: string,
  options: CaptureOptions = {}
): Promise<void> {
  const snapshotName = `${fileName}.png`
  const fullPage = options.fullPage ?? true

  if (runRegressionSnapshots) {
    await expect(page).toHaveScreenshot(snapshotName, {
      fullPage,
      animations: 'disabled',
    })
  }

  await page.screenshot({
    path: path.join(curatedDir, snapshotName),
    fullPage,
    animations: 'disabled',
  })
}

async function setStoreViewport(page: Page): Promise<void> {
  await page.setViewportSize(STORE_VIEWPORT)
  await page.waitForTimeout(300)
}

async function setWidgetLayout(
  page: Page,
  widgetType: string,
  layout: WidgetLayout,
  breakpoint: 'lg' = 'lg'
): Promise<void> {
  const widgetIds = await getWidgetIdsByType(page, widgetType)
  const widgetId = widgetIds[0]

  if (!widgetId) {
    throw new Error(`Missing widget instance for ${widgetType}`)
  }

  await page.evaluate(
    ({ widgetId: targetId, breakpoint: targetBreakpoint, x, y }) => {
      ;(window as Window & {
        __BHS_E2E__?: {
          moveWidget: (update: {
            widgetId: string
            breakpoint: string
            position: { x: number; y: number }
          }) => void
        }
      }).__BHS_E2E__?.moveWidget({
        widgetId: targetId,
        breakpoint: targetBreakpoint,
        position: { x, y },
      })
    },
    { widgetId, breakpoint, x: layout.x, y: layout.y }
  )

  await page.evaluate(
    ({ widgetId: targetId, breakpoint: targetBreakpoint, w, h }) => {
      ;(window as Window & {
        __BHS_E2E__?: {
          resizeWidget: (update: {
            widgetId: string
            breakpoint: string
            size: { w: number; h: number }
          }) => void
        }
      }).__BHS_E2E__?.resizeWidget({
        widgetId: targetId,
        breakpoint: targetBreakpoint,
        size: { w, h },
      })
    },
    { widgetId, breakpoint, w: layout.w, h: layout.h }
  )
}

async function applyLayoutSet(
  page: Page,
  layouts: Record<string, WidgetLayout>
): Promise<void> {
  for (const [widgetType, layout] of Object.entries(layouts)) {
    await setWidgetLayout(page, widgetType, layout)
  }

  await waitForStorageUpdate(page)
}

async function applyMarketingDashboardState(page: Page): Promise<void> {
  const snapshot = await getLocalStorage<LocalStorageSnapshot>(page, ['widgets', 'layouts'])
  const widgets = snapshot.widgets ?? []

  const nextWidgets = widgets.map((widget) => {
    switch (widget.type) {
      case 'weather':
        return {
          ...widget,
          config: {
            ...widget.config,
            location: 'Adelaide',
            lat: -34.92866,
            lon: 138.59863,
            placeId: 'stub-adelaide',
            showHourly: true,
            showDaily: true,
          },
        }
      case 'stocks':
        return {
          ...widget,
          config: {
            ...widget.config,
            watchlists: [
              {
                id: 'main',
                name: 'Main',
                symbols: ['AAPL', 'NVDA', 'MSFT'],
              },
            ],
            activeWatchlistId: 'main',
            symbols: ['AAPL', 'NVDA', 'MSFT'],
            interval: '1d',
            showSummary: true,
            showChart: true,
          },
        }
      case 'world-clock':
        return {
          ...widget,
          config: {
            ...widget.config,
            clocks: [
              { city: 'Adelaide', timezone: 'Australia/Adelaide', offset: '+10:30' },
              { city: 'London', timezone: 'Europe/London', offset: '0' },
              { city: 'New York', timezone: 'America/New_York', offset: '-5' },
              { city: 'Tokyo', timezone: 'Asia/Tokyo', offset: '+9' },
            ],
            displayFormat: {
              showSeconds: false,
              use24Hour: false,
              showDate: true,
              showDayOfWeek: true,
              showTimezone: true,
            },
            showTimeTravel: true,
          },
        }
      case 'todo':
        return {
          ...widget,
          config: {
            ...widget.config,
            todos: MARKETING_TODOS,
            showCompleted: true,
            showRemainingCount: true,
          },
        }
      case 'calendar':
        return {
          ...widget,
          config: {
            ...widget.config,
            startWeekOnMonday: true,
            showAdjacentDays: true,
          },
        }
      case 'search-history':
        return {
          ...widget,
          config: {
            ...widget.config,
            displayLimit: 6,
            showTypeBadges: true,
            showTimestamps: true,
            allowDelete: true,
          },
        }
      default:
        return widget
    }
  })

  await setSyncStorage(page, {
    settings: {
      userName: 'Ben',
      background: 'tarantula-nebula.jpg',
      backgroundType: 'image',
      backgroundSource: 'local',
      backgroundUrl: 'images/jwst-optimized/tarantula-nebula.jpg',
      searchEngine: 'google',
    },
    searchHistory: MARKETING_SEARCH_HISTORY,
  })

  await setLocalStorage(page, {
    widgets: nextWidgets,
    layouts: snapshot.layouts ?? {},
  })

  await page.reload()
  await expect(page.locator('[data-e2e="home-app"][data-e2e-ready="true"]')).toBeVisible()
  await expect(page.locator('[data-widget-type="weather"] .weather-current')).toBeVisible()
  await expect(page.locator('[data-widget-type="stocks"] .stock-item').first()).toBeVisible()
  await expect(page.locator('[data-widget-type="search-history"] .history-item').first()).toBeVisible()
}

test.describe('screenshots', () => {
  test('captures baseline dashboard and chat workspace views', async ({
    appPage,
    openPopupPage,
  }) => {
    test.setTimeout(180_000)

    await fs.mkdir(curatedDir, { recursive: true })

    await appPage.addInitScript(() => {
      const fixedNow = new Date('2026-01-14T09:41:00.000Z').valueOf()
      const NativeDate = Date

      class MockDate extends NativeDate {
        constructor(...args: unknown[]) {
          if (args.length === 0) {
            super(fixedNow)
            return
          }
          // @ts-expect-error runtime constructor overloads are intentionally forwarded.
          super(...args)
        }

        static now() {
          return fixedNow
        }
      }

      // @ts-expect-error assigning Date in init script for deterministic screenshots.
      window.Date = MockDate
    })

    await appPage.reload()
    await expect(appPage.locator('[data-e2e="home-app"]')).toBeVisible()

    await captureView(appPage, 'default-dashboard')

    await openSettings(appPage)
    await appPage.locator('[data-e2e="settings-tab-widgets"]').click()
    await addWidgetFromSettings(appPage, 'weather')
    await addWidgetFromSettings(appPage, 'stocks')
    await addWidgetFromSettings(appPage, 'world-clock')
    await addWidgetFromSettings(appPage, 'todo')
    await addWidgetFromSettings(appPage, 'calendar')
    await addWidgetFromSettings(appPage, 'search-history')
    await addWidgetFromSettings(appPage, 'chat')
    await closeSettings(appPage)

    await applyMarketingDashboardState(appPage)
    await setStoreViewport(appPage)
    await applyLayoutSet(appPage, HERO_LAYOUT)
    await captureView(appPage, 'store-01-hero-dashboard', { fullPage: false })

    await applyLayoutSet(appPage, SHOWCASE_LAYOUT)
    await captureView(appPage, 'store-02-widget-showcase', { fullPage: false })

    await appPage.locator('[data-e2e="toggle-edit-mode"]').click()
    await captureView(appPage, 'edit-mode-drag-handles')
    await captureView(appPage, 'store-03-edit-mode', { fullPage: false })
    await appPage.locator('[data-e2e="toggle-edit-mode"]').click()

    await openSettings(appPage)
    await appPage.locator('[data-e2e="background-view-jwst"]').click()
    await appPage.locator('[data-e2e="background-search"]').fill('nebula')
    await captureView(appPage, 'appearance-background-browser')
    await captureView(appPage, 'store-04-background-gallery', { fullPage: false })
    await appPage.locator('[data-e2e="background-search"]').fill('')
    await appPage.locator('[data-e2e="settings-tab-widgets"]').click()
    await captureView(appPage, 'widget-settings-grid')
    await closeSettings(appPage)

    await appPage.setViewportSize({ width: 390, height: 860 })
    await appPage.waitForTimeout(200)
    await captureView(appPage, 'responsive-small-screen-reflow')
    await appPage.setViewportSize({ width: 1560, height: 980 })
    await appPage.waitForTimeout(200)

    await appPage
      .locator('[data-e2e="chat-widget-open"]')
      .first()
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })
    await expect(appPage.locator('[data-e2e="chat-workspace-shell"]')).toBeVisible()
    await captureView(appPage, 'chat-workspace-empty')

    await appPage.locator('[data-e2e="chat-input"]').evaluate((node, value) => {
      const input = node as HTMLInputElement
      const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
      descriptor?.set?.call(input, String(value))
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }, 'Draft a short layout QA checklist.')
    await appPage.locator('[data-e2e="chat-send"]').evaluate((node) => {
      ;(node as HTMLElement).click()
    })
    await expect(appPage.locator('[data-e2e="chat-message-assistant"]')).toContainText(
      'Stubbed assistant'
    )
    await captureView(appPage, 'chat-workspace-active')
    await setStoreViewport(appPage)
    await captureView(appPage, 'store-05-chat-workspace', { fullPage: false })

    const popupPage = await openPopupPage()
    await expect(popupPage.locator('.popup-title span').first()).toHaveText('Chrome Home')
    await popupPage.setViewportSize({ width: 420, height: 640 })
    await captureView(popupPage, 'popup-command-menu', { fullPage: false })
    await popupPage.close()
  })
})
