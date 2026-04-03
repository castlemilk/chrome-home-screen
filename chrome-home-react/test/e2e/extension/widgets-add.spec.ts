import { test, expect } from './fixtures'
import {
  WIDGET_TYPE_IDS,
  addWidgetFromSettings,
  closeSettings,
  goToWidgetSettingsTab,
  waitForStorageUpdate,
} from './helpers'

test.describe('widgets add', () => {
  test('can add every widget type and persist state', async ({ appPage, readLocalStorage }) => {
    await goToWidgetSettingsTab(appPage)

    for (const widgetType of WIDGET_TYPE_IDS) {
      await addWidgetFromSettings(appPage, widgetType)
    }

    await closeSettings(appPage)
    await waitForStorageUpdate(appPage)

    await expect
      .poll(
        async () => {
          const snapshot = await readLocalStorage<{ widgets?: Array<{ type: string; id: string }> }>('widgets')
          return (snapshot.widgets ?? []).map((widget) => widget.type).sort()
        },
        { timeout: 5000 },
      )
      .toEqual([...WIDGET_TYPE_IDS].sort())

    const snapshot = await readLocalStorage<{ widgets?: Array<{ type: string; id: string }> }>('widgets')
    const widgetTypes = (snapshot.widgets ?? []).map((widget) => widget.type)

    for (const widgetType of WIDGET_TYPE_IDS) {
      expect(widgetTypes).toContain(widgetType)
      await expect(appPage.locator(`[data-widget-type="${widgetType}"]`).first()).toBeVisible()
    }
  })
})
