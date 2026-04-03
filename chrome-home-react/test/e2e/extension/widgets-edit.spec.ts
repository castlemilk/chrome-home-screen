import { test, expect } from './fixtures'
import {
  addWidgetFromSettings,
  closeSettings,
  getLocalStorage,
  goToWidgetSettingsTab,
  openWidgetConfigByType,
  setSyncStorage,
  waitForStorageUpdate,
} from './helpers'

async function addWidgets(
  appPage: Parameters<typeof goToWidgetSettingsTab>[0],
  widgetTypes: string[]
): Promise<void> {
  await goToWidgetSettingsTab(appPage)
  for (const widgetType of widgetTypes) {
    await addWidgetFromSettings(appPage, widgetType)
  }
  await closeSettings(appPage)
}

test.describe('widgets edit', () => {
  test('supports weather, stock, and world clock config edits', async ({ appPage }) => {
    await addWidgets(appPage, ['weather', 'stocks', 'world-clock'])

    const weatherConfig = await openWidgetConfigByType(appPage, 'weather')
    await weatherConfig.getByLabel('Show Hourly Forecast').evaluate((node) => {
      ;(node as HTMLElement).click()
    })
    await weatherConfig.getByLabel('Show Daily Forecast').evaluate((node) => {
      ;(node as HTMLElement).click()
    })

    const stockConfig = await openWidgetConfigByType(appPage, 'stocks')
    await stockConfig.getByPlaceholder('Search stocks...').evaluate((node, value) => {
      const input = node as HTMLInputElement
      const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
      descriptor?.set?.call(input, String(value))
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }, 'TSLA')
    await expect(stockConfig.locator('.stock-suggestion').first()).toBeVisible()
    await stockConfig
      .locator('.stock-suggestion:has-text("TSLA")')
      .first()
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })
    await stockConfig
      .getByRole('button', { name: '1M' })
      .first()
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })

    const appleRow = stockConfig
      .locator('.stock-symbol-item:has-text("AAPL") .stock-remove-btn')
      .first()
    if (await appleRow.count()) {
      await appleRow.evaluate((node) => {
        ;(node as HTMLElement).click()
      })
    }

    const worldClockConfig = await openWidgetConfigByType(appPage, 'world-clock')
    await worldClockConfig
      .getByPlaceholder('Search cities, timezones, or GMT offset...')
      .evaluate((node, value) => {
        const input = node as HTMLInputElement
        const descriptor = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )
        descriptor?.set?.call(input, String(value))
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }, 'Sydney')
    await expect(
      worldClockConfig.locator('.clock-suggestion:has-text("Sydney")').first()
    ).toBeVisible()
    await worldClockConfig
      .locator('.clock-suggestion:has-text("Sydney")')
      .first()
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })
    await worldClockConfig.getByLabel('Show timezone code').evaluate((node) => {
      ;(node as HTMLElement).click()
    })

    await waitForStorageUpdate(appPage)

    const snapshot = await getLocalStorage<{
      widgets: Array<{ type: string; config: Record<string, unknown> }>
    }>(appPage, 'widgets')

    const weatherWidget = snapshot.widgets.find((widget) => widget.type === 'weather')
    const stocksWidget = snapshot.widgets.find((widget) => widget.type === 'stocks')
    const clockWidget = snapshot.widgets.find((widget) => widget.type === 'world-clock')

    expect(weatherWidget?.config.showHourly).toBe(false)
    expect(weatherWidget?.config.showDaily).toBe(false)
    expect(stocksWidget?.config.interval).toBe('1mo')
    expect(stocksWidget?.config.symbols as string[]).toContain('TSLA')
    expect(clockWidget?.config.displayFormat).toMatchObject({ showTimezone: true })

    const clocks = (clockWidget?.config.clocks as Array<{ city?: string }>) || []
    expect(clocks.some((clock) => clock.city?.toLowerCase().includes('sydney'))).toBeTruthy()
  })

  test('lets weather locations be cleared and uses the Open-Meteo fallback when the backend is unavailable', async ({
    appPage,
  }) => {
    await appPage
      .context()
      .route('https://beautiful-home-screen.web.app/api/geocode**', async (route) => {
        await route.fulfill({
          status: 404,
          contentType: 'text/plain; charset=utf-8',
          body: 'missing',
          headers: { 'access-control-allow-origin': '*' },
        })
      })
    await appPage
      .context()
      .route('https://beautiful-home-screen.web.app/api/weather**', async (route) => {
        await route.fulfill({
          status: 404,
          contentType: 'text/plain; charset=utf-8',
          body: 'missing',
          headers: { 'access-control-allow-origin': '*' },
        })
      })

    await addWidgets(appPage, ['weather'])

    const weatherConfig = await openWidgetConfigByType(appPage, 'weather')
    const locationInput = weatherConfig.getByPlaceholder('Search for a city...')

    await expect(locationInput).toHaveValue('New York')

    const initialValue = await locationInput.inputValue()
    await locationInput.focus()
    await locationInput.press('End')
    for (let index = 0; index < initialValue.length; index += 1) {
      await locationInput.press('Backspace')
    }

    await expect(locationInput).toHaveValue('')

    await locationInput.type('Adelaide')
    await expect(
      weatherConfig.locator('.location-suggestion:has-text("Adelaide, South Australia, Australia")')
    ).toBeVisible()

    await weatherConfig
      .locator('.location-suggestion:has-text("Adelaide, South Australia, Australia")')
      .first()
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })

    await waitForStorageUpdate(appPage)

    const snapshot = await getLocalStorage<{
      widgets: Array<{ type: string; config: Record<string, unknown> }>
    }>(appPage, 'widgets')
    const weatherWidget = snapshot.widgets.find((widget) => widget.type === 'weather')

    expect(weatherWidget?.config.location).toBe('Adelaide')
    expect(weatherWidget?.config.lat as number).toBeCloseTo(-34.92866, 4)
    expect(weatherWidget?.config.lon as number).toBeCloseTo(138.59863, 4)

    const weatherWidgetShell = appPage.locator('[data-widget-type="weather"]').first()
    await weatherWidgetShell.hover()
    await weatherWidgetShell.locator('button[aria-label="Configure widget"]').evaluate((node) => {
      ;(node as HTMLElement).click()
    })
    await expect(appPage.locator('[data-widget-type="weather"] .widget-config')).toHaveCount(0)

    await expect(
      appPage.locator('[data-widget-type="weather"] .weather-location').first()
    ).toContainText('Adelaide')
    await expect(
      appPage.locator('[data-widget-type="weather"] .weather-description').first()
    ).toHaveText(/\S+/)

    const currentWeatherIcon = appPage
      .locator('[data-widget-type="weather"] .weather-current .weather-icon-svg')
      .first()
    await expect(currentWeatherIcon).toBeVisible()
    await expect
      .poll(() => currentWeatherIcon.evaluate((node) => window.getComputedStyle(node).color))
      .toBe('rgb(255, 198, 86)')
  })

  test('renders the weather widget without an extra shell surface and keeps the card inside the widget', async ({
    appPage,
  }) => {
    await addWidgets(appPage, ['weather'])

    const weatherWidget = appPage.locator('[data-widget-type="weather"]').first()
    const weatherShell = weatherWidget.locator('.weather-widget-advanced').first()
    const weatherCurrent = weatherWidget.locator('.weather-current').first()
    const forecastStack = weatherWidget.locator('.weather-forecast-stack').first()

    await expect(weatherShell).toBeVisible()
    await expect(weatherCurrent).toBeVisible()
    await expect(forecastStack).toBeVisible()

    const shellStyles = await weatherShell.evaluate((node) => {
      const styles = window.getComputedStyle(node)
      return {
        backgroundImage: styles.backgroundImage,
        backgroundColor: styles.backgroundColor,
        borderTopWidth: styles.borderTopWidth,
        boxShadow: styles.boxShadow,
      }
    })

    expect(shellStyles.backgroundImage).toBe('none')
    expect(shellStyles.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(shellStyles.borderTopWidth).toBe('0px')
    expect(shellStyles.boxShadow).toBe('none')

    const bounds = await weatherWidget.evaluate((node) => {
      const widgetRect = node.getBoundingClientRect()
      const currentRect = node.querySelector('.weather-current')?.getBoundingClientRect()
      const forecastRect = node.querySelector('.weather-forecast-stack')?.getBoundingClientRect()

      return {
        widget: {
          left: widgetRect.left,
          right: widgetRect.right,
        },
        current: currentRect
          ? {
              left: currentRect.left,
              right: currentRect.right,
            }
          : null,
        forecast: forecastRect
          ? {
              left: forecastRect.left,
              right: forecastRect.right,
            }
          : null,
      }
    })

    expect(bounds.current).not.toBeNull()
    expect(bounds.forecast).not.toBeNull()
    expect((bounds.current?.left ?? 0) >= bounds.widget.left - 1).toBe(true)
    expect((bounds.current?.right ?? 0) <= bounds.widget.right + 1).toBe(true)
    expect((bounds.forecast?.left ?? 0) >= bounds.widget.left - 1).toBe(true)
    expect((bounds.forecast?.right ?? 0) <= bounds.widget.right + 1).toBe(true)
  })

  test('covers todo behavior plus config-mode flows for remaining widgets', async ({ appPage }) => {
    await addWidgets(appPage, ['todo', 'search-history', 'google-apps', 'news', 'calendar', 'chat'])

    await appPage
      .locator('[data-widget-type="todo"] input[placeholder="Add new task..."]')
      .fill('Ship e2e coverage')
    await appPage.locator('[data-widget-type="todo"] .add-todo-btn').click()
    await expect(
      appPage.locator('[data-widget-type="todo"] .todo-text:has-text("Ship e2e coverage")')
    ).toBeVisible()

    await setSyncStorage(appPage, {
      searchHistory: [
        {
          id: 'history-1',
          type: 'chat',
          title: 'Chat session alpha',
          query: 'Summarize the roadmap',
          url: '#',
          favicon: 'https://www.google.com/favicon.ico',
          timestamp: new Date().toISOString(),
          chatId: 'chat-history-alpha',
        },
      ],
    })

    await appPage.reload()
    await expect(appPage.locator('[data-e2e="home-app"]')).toBeVisible()

    const historyConfig = await openWidgetConfigByType(appPage, 'search-history')
    await historyConfig.locator('input[type="number"]').fill('5')
    await historyConfig
      .locator('label:has-text("Show timestamps") input[type="checkbox"]')
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })

    const appsConfig = await openWidgetConfigByType(appPage, 'google-apps')
    await expect(appsConfig.getByText('Google Apps')).toBeVisible()
    await appsConfig.locator('#google-app-columns').fill('3')
    await appsConfig
      .locator('.google-app-picker-item:has-text("Contacts")')
      .first()
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })

    const newsConfig = await openWidgetConfigByType(appPage, 'news')
    await expect(newsConfig.getByText('News Settings')).toBeVisible()
    await newsConfig.locator('#news-topic-select').selectOption('technology')
    await newsConfig.locator('#news-limit-input').fill('5')

    const calendarConfig = await openWidgetConfigByType(appPage, 'calendar')
    await expect(calendarConfig.getByText('Calendar')).toBeVisible()
    await calendarConfig
      .locator('label:has-text("Show week numbers") input[type="checkbox"]')
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })

    const chatConfig = await openWidgetConfigByType(appPage, 'chat')
    await chatConfig.locator('#chat-widget-button-label').fill('Open AI Assistant')
    await chatConfig
      .locator('label:has-text("Show last active time") input[type="checkbox"]')
      .evaluate((node) => {
        ;(node as HTMLElement).click()
      })

    await waitForStorageUpdate(appPage)

    const snapshot = await getLocalStorage<{
      widgets: Array<{ type: string; config: Record<string, unknown> }>
    }>(appPage, 'widgets')

    const searchHistoryWidget = snapshot.widgets.find((widget) => widget.type === 'search-history')
    const appsWidget = snapshot.widgets.find((widget) => widget.type === 'google-apps')
    const newsWidget = snapshot.widgets.find((widget) => widget.type === 'news')
    const calendarWidget = snapshot.widgets.find((widget) => widget.type === 'calendar')
    const chatWidget = snapshot.widgets.find((widget) => widget.type === 'chat')

    expect(searchHistoryWidget?.config.displayLimit).toBe(5)
    expect(searchHistoryWidget?.config.showTimestamps).toBe(false)
    expect(appsWidget?.config.columns).toBe(3)
    expect(appsWidget?.config.appIds as string[]).toContain('contacts')
    expect(newsWidget?.config.topic).toBe('technology')
    expect(newsWidget?.config.limit).toBe(5)
    expect(calendarWidget?.config.showWeekNumbers).toBe(true)
    expect(chatWidget?.config.ctaLabel).toBe('Open AI Assistant')
    expect(chatWidget?.config.showLastActive).toBe(false)
  })
})
