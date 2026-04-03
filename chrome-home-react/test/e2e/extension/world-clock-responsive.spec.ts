import { test, expect } from './fixtures'
import {
  addWidgetFromSettings,
  closeSettings,
  getLocalStorage,
  getWidgetIdsByType,
  goToWidgetSettingsTab,
  setLocalStorage,
} from './helpers'
import type { Page } from '@playwright/test'

type LayoutSnapshot = Record<string, Array<{ i: string; w: number; h: number }>>

type E2EBridge = {
  resizeWidget?: (update: {
    widgetId: string
    breakpoint: string
    size: { w: number; h: number }
  }) => void
  getLayouts?: () => LayoutSnapshot
}

type ClockVisualMetrics = {
  fontSize: number
  tier: string | null
  rowHeight: number
  listClientHeight: number
  listScrollHeight: number
  timeStacked: boolean
}

async function readClockVisualMetrics(
  appPage: Page,
  widgetId: string
): Promise<ClockVisualMetrics> {
  return appPage.evaluate((id) => {
    const widget = document.querySelector(`[data-e2e="widget-instance-${id}"]`)
    const clockRoot = widget?.querySelector('.world-clock-widget') as HTMLElement | null
    const clockList = widget?.querySelector('.clock-list') as HTMLElement | null
    const clockItem = widget?.querySelector('.clock-item') as HTMLElement | null
    const clockInfo = widget?.querySelector('.clock-info') as HTMLElement | null
    const clockTime = widget?.querySelector('.clock-time') as HTMLElement | null

    if (!clockRoot || !clockTime || !clockItem || !clockList || !clockInfo) {
      return {
        fontSize: 0,
        tier: null,
        rowHeight: 0,
        listClientHeight: 0,
        listScrollHeight: 0,
        timeStacked: false,
      }
    }

    const infoRect = clockInfo.getBoundingClientRect()
    const timeRect = clockTime.getBoundingClientRect()

    return {
      fontSize: parseFloat(window.getComputedStyle(clockTime).fontSize),
      tier: clockRoot.getAttribute('data-size-tier'),
      rowHeight: clockItem.getBoundingClientRect().height,
      listClientHeight: clockList.clientHeight,
      listScrollHeight: clockList.scrollHeight,
      timeStacked: timeRect.top - infoRect.top > 24,
    }
  }, widgetId)
}

type StoredWidget = {
  id: string
  type: string
  config: Record<string, unknown>
}

test.describe('world clock responsive sizing', () => {
  test('scales clock text down as widget size decreases', async ({ appPage }) => {
    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'world-clock')
    await closeSettings(appPage)

    const widgetId = (await getWidgetIdsByType(appPage, 'world-clock'))[0]
    expect(widgetId).toBeTruthy()

    await expect(
      appPage.locator(`[data-e2e="widget-instance-${widgetId}"] .clock-time`).first()
    ).toBeVisible()

    await appPage.evaluate((id) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      bridge?.resizeWidget?.({
        widgetId: id,
        breakpoint: 'xl',
        size: { w: 4, h: 6 },
      })
    }, widgetId)

    await appPage.waitForTimeout(250)
    const expanded = await readClockVisualMetrics(appPage, widgetId)

    await appPage.evaluate((id) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      bridge?.resizeWidget?.({
        widgetId: id,
        breakpoint: 'xl',
        size: { w: 2, h: 3 },
      })
    }, widgetId)

    await appPage.waitForTimeout(250)
    const compact = await readClockVisualMetrics(appPage, widgetId)

    expect(expanded.fontSize).toBeGreaterThan(0)
    expect(compact.fontSize).toBeGreaterThan(0)
    expect(compact.fontSize).toBeLessThan(expanded.fontSize)
    expect(compact.tier).not.toBeNull()
  })

  test('keeps multi-city rows compact enough to avoid overflow at the default size', async ({
    appPage,
  }) => {
    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'world-clock')
    await closeSettings(appPage)

    const widgetId = (await getWidgetIdsByType(appPage, 'world-clock'))[0]
    expect(widgetId).toBeTruthy()

    const snapshot = await getLocalStorage<{ widgets: StoredWidget[] }>(appPage, 'widgets')
    const updatedWidgets = snapshot.widgets.map((widget) => {
      if (widget.type !== 'world-clock') {
        return widget
      }

      const displayFormat =
        (widget.config.displayFormat as Record<string, unknown> | undefined) ?? {}

      return {
        ...widget,
        config: {
          ...widget.config,
          clocks: [
            { city: 'New York', timezone: 'America/New_York', offset: '-5' },
            { city: 'London', timezone: 'Europe/London', offset: '0' },
            { city: 'Tokyo', timezone: 'Asia/Tokyo', offset: '+9' },
            { city: 'Sydney', timezone: 'Australia/Sydney', offset: '+10' },
            { city: 'Paris', timezone: 'Europe/Paris', offset: '+1' },
          ],
          displayFormat: {
            ...displayFormat,
            showTimezone: true,
          },
          showTimeTravel: false,
        },
      }
    })

    await setLocalStorage(appPage, { widgets: updatedWidgets })
    await appPage.reload({ waitUntil: 'domcontentloaded' })
    await appPage.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')

    const clockItems = appPage.locator(`[data-e2e="widget-instance-${widgetId}"] .clock-item`)
    await expect(clockItems).toHaveCount(5)

    const metrics = await readClockVisualMetrics(appPage, widgetId)

    expect(metrics.rowHeight).toBeGreaterThan(0)
    expect(metrics.rowHeight).toBeLessThan(74)
    expect(metrics.timeStacked).toBe(false)
    expect(metrics.listScrollHeight).toBeLessThanOrEqual(metrics.listClientHeight + 2)
  })
})
