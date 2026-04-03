import { test, expect } from './fixtures'
import {
  addWidgetFromSettings,
  closeSettings,
  enterEditMode,
  getWidgetIdsByType,
  goToWidgetSettingsTab,
  waitForStorageUpdate,
} from './helpers'

type LayoutItem = {
  i: string
  x: number
  y: number
  w: number
  h: number
}

type LayoutSnapshot = Record<string, LayoutItem[]>

type E2EBridge = {
  moveWidget?: (update: {
    widgetId: string
    breakpoint: string
    position: { x: number; y: number }
  }) => void
  getLayouts?: () => LayoutSnapshot
}

test.describe('layout drag persist', () => {
  test('dragged widget position persists after reload', async ({ appPage }) => {
    test.setTimeout(180_000)

    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'stocks')
    await addWidgetFromSettings(appPage, 'todo')
    await closeSettings(appPage)

    const stocksWidgetId = (await getWidgetIdsByType(appPage, 'stocks'))[0]
    const todoWidgetId = (await getWidgetIdsByType(appPage, 'todo'))[0]
    expect(stocksWidgetId).toBeTruthy()
    expect(todoWidgetId).toBeTruthy()

    const initialLayouts = await appPage.evaluate(() => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.() ?? null
    })
    const initial = initialLayouts?.xl?.find((item) => item.i === stocksWidgetId)
    expect(initial).toBeTruthy()

    await enterEditMode(appPage)

    await expect(appPage.locator(`[data-e2e="widget-instance-${stocksWidgetId}"]`).first()).toBeVisible()
    await expect(appPage.locator(`[data-e2e="widget-instance-${todoWidgetId}"]`).first()).toBeVisible()

    await appPage.evaluate((widgetId) => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      bridge?.moveWidget?.({
        widgetId,
        breakpoint: 'xl',
        position: { x: 6, y: 10 },
      })
    }, stocksWidgetId)

    await waitForStorageUpdate(appPage)

    const afterDrag = await appPage.evaluate(() => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.() ?? null
    })
    const dragged = afterDrag?.xl?.find((item) => item.i === stocksWidgetId)
    expect(dragged).toBeTruthy()

    expect({ x: dragged?.x, y: dragged?.y }).not.toEqual({ x: initial?.x, y: initial?.y })

    await expect
      .poll(
        async () => {
          const snapshot = await appPage.evaluate(() => {
            return new Promise<{ widgets?: Array<{ id: string; type: string }> }>((resolve) => {
              chrome.storage.local.get(['widgets'], (result) =>
                resolve(result as { widgets?: Array<{ id: string; type: string }> }),
              )
            })
          })
          const persistedWidgets = snapshot.widgets ?? []
          const hasStocks = persistedWidgets.some((widget) => widget.type === 'stocks')
          const hasTodo = persistedWidgets.some((widget) => widget.type === 'todo')
          return hasStocks && hasTodo
        },
        { timeout: 8000 },
      )
      .toBe(true)

    await appPage.reload()
    await expect(appPage.locator('[data-e2e="home-app"]')).toBeVisible()
    await expect
      .poll(
        async () => {
          const stocksIds = await getWidgetIdsByType(appPage, 'stocks')
          const todoIds = await getWidgetIdsByType(appPage, 'todo')
          return { hasStocks: stocksIds.length > 0, hasTodo: todoIds.length > 0 }
        },
        { timeout: 8000 },
      )
      .toEqual({ hasStocks: true, hasTodo: true })

    const reloadedStocksIds = await getWidgetIdsByType(appPage, 'stocks')
    const reloadedTodoIds = await getWidgetIdsByType(appPage, 'todo')
    await expect(appPage.locator(`[data-e2e="widget-instance-${reloadedStocksIds[0]}"]`).first()).toBeVisible()
    await expect(appPage.locator(`[data-e2e="widget-instance-${reloadedTodoIds[0]}"]`).first()).toBeVisible()

    const afterReload = await appPage.evaluate(() => {
      const bridge = (window as Window & { __BHS_E2E__?: E2EBridge }).__BHS_E2E__
      return bridge?.getLayouts?.() ?? null
    })
    const persisted = afterReload?.xl?.find(
      (item) => reloadedStocksIds.includes(item.i) && item.x === dragged?.x && item.y === dragged?.y,
    )
    expect(persisted).toBeTruthy()
  })
})
