import { test, expect } from './fixtures'
import {
  addWidgetFromSettings,
  closeSettings,
  getSyncStorage,
  goToWidgetSettingsTab,
  setSyncStorage,
  waitForStorageUpdate,
} from './helpers'

type LocalChatSnapshot = {
  chatSessionsV1?: Array<{
    id: string
    title: string
    messages: Array<{ role: string; parts: Array<{ type: string; text?: string }> }>
  }>
  chatPreferencesV1?: {
    activeSessionId?: string
  }
}

test.describe('chat workspace', () => {
  test('supports streaming, stop, regenerate, and session persistence', async ({
    appPage,
    readLocalStorage,
  }) => {
    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'chat')
    await closeSettings(appPage)

    await appPage.locator('[data-e2e="chat-widget-open"]').click()
    await expect(appPage.locator('[data-e2e="chat-workspace-shell"]')).toBeVisible()

    await appPage.locator('[data-e2e="chat-input"]').fill('Explain the e2e strategy in two bullets.')
    await appPage.locator('[data-e2e="chat-send"]').click()

    await expect(appPage.locator('[data-e2e="chat-message-user"]')).toHaveCount(1)
    await expect(appPage.locator('[data-e2e="chat-message-assistant"]')).toContainText(
      'Stubbed assistant response for',
    )

    await appPage.locator('[data-e2e="chat-input"]').fill('Stream a longer response so I can stop it midway.')
    await appPage.locator('[data-e2e="chat-send"]').click()
    await expect(appPage.locator('[data-e2e="chat-stop"]')).toBeEnabled()
    await appPage.locator('[data-e2e="chat-stop"]').click()

    await appPage.locator('[data-e2e="chat-regenerate"]').click()
    await expect(appPage.locator('[data-e2e="chat-message-assistant"]').last()).toContainText(
      'Stubbed assistant response',
    )

    const initialRows = appPage.locator('[data-e2e="chat-session-row"]')
    const rowCountBefore = await initialRows.count()

    await appPage.locator('[data-e2e="chat-new-session"]').click()
    await expect(appPage.locator('[data-e2e="chat-session-row"]')).toHaveCount(rowCountBefore + 1)

    await appPage.locator('[data-e2e="chat-session-row"]').first().locator('.chat-session-select').click()

    await waitForStorageUpdate(appPage)

    const localSnapshot = await readLocalStorage<LocalChatSnapshot>(['chatSessionsV1', 'chatPreferencesV1'])
    expect((localSnapshot.chatSessionsV1 ?? []).length).toBeGreaterThanOrEqual(2)
    expect(localSnapshot.chatPreferencesV1?.activeSessionId).toBeTruthy()

    await appPage.locator('[data-e2e="chat-close"]').click()
    await expect(appPage.locator('[data-e2e="chat-workspace-shell"]')).toHaveCount(0)

    await appPage.reload()
    await appPage.locator('[data-e2e="chat-widget-open"]').click()

    await expect(appPage.locator('[data-e2e="chat-session-row"]')).toHaveCount(rowCountBefore + 1)
  })

  test('restores exact session when clicking chat entry in search history widget', async ({
    appPage,
    readLocalStorage,
  }) => {
    await goToWidgetSettingsTab(appPage)
    await addWidgetFromSettings(appPage, 'chat')
    await addWidgetFromSettings(appPage, 'search-history')
    await closeSettings(appPage)

    await appPage.locator('[data-e2e="chat-widget-open"]').click()
    await appPage.locator('[data-e2e="chat-input"]').fill('Remember this conversation for restore flow.')
    await appPage.locator('[data-e2e="chat-send"]').click()
    await expect(appPage.locator('[data-e2e="chat-message-assistant"]').first()).toContainText('Stubbed assistant')

    await waitForStorageUpdate(appPage)

    const localSnapshot = await readLocalStorage<LocalChatSnapshot>(['chatSessionsV1', 'chatPreferencesV1'])
    const activeSessionId =
      localSnapshot.chatPreferencesV1?.activeSessionId ?? localSnapshot.chatSessionsV1?.[0]?.id

    expect(activeSessionId).toBeTruthy()

    await appPage.locator('[data-e2e="chat-close"]').click()

    await setSyncStorage(appPage, {
      searchHistory: [
        {
          id: 'history-chat-restore',
          type: 'chat',
          title: 'Resume chat',
          query: 'Remember this conversation for restore flow.',
          chatId: activeSessionId,
          url: '#',
          favicon: 'https://www.google.com/favicon.ico',
          timestamp: Date.now(),
        },
      ],
    })

    await appPage.reload()

    const historyWidget = appPage.locator('[data-widget-type="search-history"]').first()
    await expect(historyWidget.locator('.history-item.clickable').first()).toBeVisible()
    await historyWidget.locator('.history-item.clickable').first().click()

    await expect(appPage.locator('[data-e2e="chat-workspace-shell"]')).toBeVisible()
    await expect(appPage.locator(`[data-e2e="chat-session-${activeSessionId}"]`)).toBeVisible()
    await expect(appPage.locator('[data-e2e="chat-message-assistant"]').first()).toContainText('Stubbed assistant')

    const syncSnapshot = await getSyncStorage<{ searchHistory?: Array<{ id: string; chatId?: string }> }>(
      appPage,
      'searchHistory',
    )
    expect(syncSnapshot.searchHistory?.[0]?.chatId).toBe(activeSessionId)
  })
})
