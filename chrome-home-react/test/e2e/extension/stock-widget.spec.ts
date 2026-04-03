import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import {
  addWidgetFromSettings,
  closeSettings,
  getLocalStorage,
  goToWidgetSettingsTab,
  openWidgetConfigByType,
  waitForStorageUpdate,
} from './helpers'

function buildChartResponse(symbol: string, prices: number[]) {
  return {
    chart: {
      result: [
        {
          meta: {
            regularMarketPrice: prices[prices.length - 1],
            previousClose: prices[0],
          },
          timestamp: prices.map((_, index) => 1_700_000_000 + index * 86_400),
          indicators: {
            quote: [
              {
                close: prices,
                high: prices,
                low: prices,
                open: prices,
              },
            ],
          },
          symbol,
        },
      ],
    },
  }
}

async function installStockApiStubs(appPage: Page): Promise<void> {
  await appPage
    .context()
    .route('https://query1.finance.yahoo.com/v8/finance/chart/**', async (route) => {
      const requestUrl = new URL(route.request().url())
      const symbol = requestUrl.pathname.split('/').pop() ?? 'AAPL'
      const range = requestUrl.searchParams.get('range') ?? '1d'

      const priceMap =
        range === '1mo'
          ? {
              AAPL: [100, 104, 110],
              GOOGL: [200, 204, 210],
              MSFT: [300, 304, 310],
              TSLA: [250, 252, 255],
            }
          : {
              AAPL: [100, 100.5, 101],
              GOOGL: [200, 200.5, 201],
              MSFT: [300, 300.5, 301],
              TSLA: [250, 250.5, 251],
            }

      if (range === '1mo') {
        await appPage.waitForTimeout(700)
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(
          buildChartResponse(symbol, priceMap[symbol as keyof typeof priceMap] ?? [50, 51, 52])
        ),
        headers: { 'access-control-allow-origin': '*' },
      })
    })

  await appPage
    .context()
    .route('https://query2.finance.yahoo.com/v1/finance/search**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({
          quotes: [
            {
              symbol: 'TSLA',
              shortname: 'Tesla, Inc.',
              longname: 'Tesla, Inc.',
              exchDisp: 'NASDAQ',
              quoteType: 'EQUITY',
            },
          ],
        }),
        headers: { 'access-control-allow-origin': '*' },
      })
    })
}

test.describe('stock widget', () => {
  test('changes the display interval without replacing the widget with the loading state', async ({
    appPage,
  }) => {
    await installStockApiStubs(appPage)

    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'stocks')
    await closeSettings(appPage)

    const widget = appPage.locator('[data-widget-type="stocks"]').first()

    await expect(widget.locator('.stock-price').first()).toHaveText('$101.00')
    await expect(widget.locator('.stock-summary-count')).toHaveText('3 symbols')
    await expect(widget.locator('.stock-summary-bar')).not.toContainText('Watchlist')

    await widget.getByRole('button', { name: '1M' }).click()

    await expect(widget.getByRole('button', { name: '1M' })).toHaveClass(/active/)
    await expect(widget.locator('.stock-loading')).toHaveCount(0)
    await expect(widget.locator('.stock-widget')).toHaveAttribute('aria-busy', 'true')
    await expect(widget.locator('.stock-price').first()).toHaveText('$101.00')
    await expect(widget.locator('.stock-price').first()).toHaveText('$110.00')
    await expect(widget.locator('.stock-widget')).toHaveAttribute('aria-busy', 'false')
  })

  test('creates, persists, and switches between multiple watchlists', async ({ appPage }) => {
    await installStockApiStubs(appPage)

    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'stocks')
    await closeSettings(appPage)

    const stockConfig = await openWidgetConfigByType(appPage, 'stocks')

    await stockConfig.getByRole('button', { name: 'Add Watchlist' }).click()
    await stockConfig.getByLabel('Watchlist Name').fill('Growth')
    await stockConfig.getByPlaceholder('Search stocks...').fill('TSLA')
    await expect(stockConfig.locator('.stock-suggestion').first()).toBeVisible()
    await stockConfig.locator('.stock-suggestion:has-text("TSLA")').first().click()

    await waitForStorageUpdate(appPage)

    const widget = appPage.locator('[data-widget-type="stocks"]').first()
    await widget.hover()
    await widget.locator('button[aria-label="Configure widget"]').click()
    await expect(widget.locator('.widget-config')).toHaveCount(0)

    const snapshot = await getLocalStorage<{
      widgets: Array<{ type: string; config: Record<string, unknown> }>
    }>(appPage, 'widgets')
    const stocksWidget = snapshot.widgets.find((entry) => entry.type === 'stocks')
    const watchlists = (stocksWidget?.config.watchlists as Array<{
      id: string
      name: string
      symbols: string[]
    }>) || []

    expect(watchlists).toHaveLength(2)
    expect(
      watchlists.some(
        (watchlist) => watchlist.name === 'Growth' && watchlist.symbols.includes('TSLA')
      )
    ).toBe(true)

    await widget.getByRole('tab', { name: /Growth/ }).click()
    await expect(widget.locator('.stock-symbol').first()).toHaveText('TSLA')
    await expect(widget.locator('.stock-summary-count')).toHaveText('1 symbol')

    await widget.getByRole('tab', { name: /Main/ }).click()
    await expect(widget.locator('.stock-symbol').first()).toHaveText('AAPL')
    await expect(widget.locator('.stock-summary-count')).toHaveText('3 symbols')
  })

  test('opens stock settings from an empty watchlist state', async ({ appPage }) => {
    await installStockApiStubs(appPage)

    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'stocks')
    await closeSettings(appPage)

    const stockConfig = await openWidgetConfigByType(appPage, 'stocks')

    await stockConfig.getByRole('button', { name: 'Add Watchlist' }).click()
    await stockConfig.getByLabel('Watchlist Name').fill('Empty')
    await waitForStorageUpdate(appPage)

    const widget = appPage.locator('[data-widget-type="stocks"]').first()
    await widget.hover()
    await widget.locator('button[aria-label="Configure widget"]').click()
    await expect(widget.locator('.widget-config')).toHaveCount(0)

    await widget.getByRole('tab', { name: /Empty/ }).click()
    await expect(widget.getByText('This watchlist is empty')).toBeVisible()
    await widget.getByRole('button', { name: 'Open Watchlist Settings' }).click()
    await expect(widget.locator('.widget-config')).toBeVisible()
    await expect(widget.locator('#stock-watchlist-name')).toHaveValue('Empty')
  })
})
