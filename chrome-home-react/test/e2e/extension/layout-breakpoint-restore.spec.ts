import { test, expect } from './native-fixtures'
import { enterEditMode, getWidgetIdsByType, waitForStorageUpdate } from './helpers'

type LayoutEntry = {
  i: string
  x: number
  y: number
  w: number
  h: number
}

type LayoutSnapshot = Partial<Record<'xl' | 'lg' | 'md' | 'sm' | 'xs' | 'xxs', LayoutEntry[]>>

type E2EBridge = {
  moveWidget?: (update: {
    widgetId: string
    breakpoint: string
    position: { x: number; y: number }
  }) => void
  getLayouts?: () => LayoutSnapshot
}

const TEST_WIDGETS = [
  { id: 'stocks-restore-1', type: 'stocks', config: { symbols: ['AAPL', 'MSFT'], interval: '1d' } },
  { id: 'news-restore-1', type: 'news', config: {} },
  { id: 'todo-restore-1', type: 'todo', config: {} },
]

test.describe('layout breakpoint restore', () => {
  test('restores the saved desktop layout after resizing down and back up', async ({
    appPage,
    resizeAppWindow,
  }) => {
    test.setTimeout(180_000)

    await appPage.evaluate(async (widgets) => {
      await new Promise<void>((resolve) => {
        chrome.storage.local.set({ widgets, layouts: {} }, () => resolve())
      })
      window.location.reload()
    }, TEST_WIDGETS)

    await appPage.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')
    await resizeAppWindow({ width: 1560, height: 980 })
    await enterEditMode(appPage)

    const stocksWidgetId = (await getWidgetIdsByType(appPage, 'stocks'))[0]
    expect(stocksWidgetId).toBeTruthy()

    const originalDesktopLayout = await appPage.evaluate((widgetId) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.().xl?.find((item) => item.i === widgetId) ?? null
    }, stocksWidgetId)
    expect(originalDesktopLayout).toBeTruthy()

    await appPage.evaluate((widgetId) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      bridge?.moveWidget?.({
        widgetId,
        breakpoint: 'xl',
        position: { x: 8, y: 10 },
      })
    }, stocksWidgetId)

    await waitForStorageUpdate(appPage)

    const movedDesktopLayout = await appPage.evaluate((widgetId) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.().xl?.find((item) => item.i === widgetId) ?? null
    }, stocksWidgetId)
    expect(movedDesktopLayout).toMatchObject({ x: 8, y: 10 })
    expect(movedDesktopLayout).not.toMatchObject({
      x: originalDesktopLayout?.x,
      y: originalDesktopLayout?.y,
    })

    await resizeAppWindow({ width: 420, height: 920 })
    await appPage.waitForTimeout(400)

    const mobileLayout = await appPage.evaluate((widgetId) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.().xxs?.find((item) => item.i === widgetId) ?? null
    }, stocksWidgetId)
    expect(mobileLayout).toBeTruthy()

    await resizeAppWindow({ width: 1560, height: 980 })
    await appPage.waitForTimeout(400)

    const restoredDesktopLayout = await appPage.evaluate((widgetId) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.().xl?.find((item) => item.i === widgetId) ?? null
    }, stocksWidgetId)

    expect(restoredDesktopLayout).toMatchObject({ x: 8, y: 10 })
  })
})
