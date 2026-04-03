import type { Page, Locator } from '@playwright/test'
import { expect } from './fixtures'

export const WIDGET_TYPE_IDS = [
  'weather',
  'stocks',
  'world-clock',
  'todo',
  'calendar',
  'news',
  'search-history',
  'google-apps',
  'chat',
] as const

export async function openSettings(page: Page): Promise<void> {
  await page.locator('[data-e2e="open-settings"]').click()
  await expect(page.locator('[data-e2e="settings-container"]')).toBeVisible()
}

export async function closeSettings(page: Page): Promise<void> {
  const closeButton = page.locator('[data-e2e="settings-close"]')
  await closeButton.scrollIntoViewIfNeeded()
  await closeButton.evaluate((node) => {
    ;(node as HTMLElement).click()
  })
  await expect(page.locator('[data-e2e="settings-container"]')).toHaveCount(0)
}

export async function goToWidgetSettingsTab(page: Page): Promise<void> {
  await openSettings(page)
  await page.locator('[data-e2e="settings-tab-widgets"]').click()
  await expect(page.locator('[data-e2e="settings-add-widget-weather"]')).toBeVisible()
}

export async function addWidgetFromSettings(page: Page, widgetType: string): Promise<void> {
  const card = page.locator(`[data-e2e="settings-add-widget-${widgetType}"]`)
  await card.scrollIntoViewIfNeeded()

  const isAlreadyAdded = await card.locator('.widget-option-add.added').count()
  if (isAlreadyAdded === 0) {
    await card.evaluate((node) => {
      ;(node as HTMLElement).click()
    })
  }

  await expect(card.locator('.widget-option-add.added')).toHaveCount(1)
}

export async function enterEditMode(page: Page): Promise<void> {
  const toggle = page.locator('[data-e2e="toggle-edit-mode"]')
  await toggle.evaluate((node) => {
    ;(node as HTMLElement).click()
  })
  await expect(page.locator('.app.edit-mode')).toHaveCount(1)
}

export async function openWidgetConfigByType(page: Page, widgetType: string, index = 0): Promise<Locator> {
  const widget = page.locator(`[data-widget-type="${widgetType}"]`).nth(index)
  await expect(widget).toHaveCount(1)
  await widget.scrollIntoViewIfNeeded()
  await widget.hover()

  const configButton = widget.locator('button[aria-label="Configure widget"]')
  await expect(configButton).toBeVisible()
  await configButton.evaluate((node) => {
    ;(node as HTMLElement).click()
  })
  const panel = widget.locator('.widget-config')
  await expect(panel).toBeVisible()
  return panel
}

export async function getSyncStorage<T>(page: Page, keys?: string[] | string): Promise<T> {
  const result = await page.evaluate(async (requestedKeys) => {
    return new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.sync.get(requestedKeys ?? null, (result) => resolve(result))
    })
  }, keys)
  return result as T
}

export async function setSyncStorage(page: Page, payload: Record<string, unknown>): Promise<void> {
  await page.evaluate(async (items) => {
    await new Promise<void>((resolve) => {
      chrome.storage.sync.set(items, () => resolve())
    })
  }, payload)
}

export async function setLocalStorage(page: Page, payload: Record<string, unknown>): Promise<void> {
  await page.evaluate(async (items) => {
    await new Promise<void>((resolve) => {
      chrome.storage.local.set(items, () => resolve())
    })
  }, payload)
}

export async function getLocalStorage<T>(page: Page, keys?: string[] | string): Promise<T> {
  const result = await page.evaluate(async (requestedKeys) => {
    return new Promise<Record<string, unknown>>((resolve) => {
      chrome.storage.local.get(requestedKeys ?? null, (snapshot) => resolve(snapshot))
    })
  }, keys)
  return result as T
}

export async function getWidgetIdsByType(page: Page, widgetType: string): Promise<string[]> {
  return page.evaluate((type) => {
    const nodes = document.querySelectorAll(`[data-widget-type="${type}"]`)
    return Array.from(nodes)
      .map((node) => node.getAttribute('data-e2e') || '')
      .map((value) => value.replace('widget-instance-', ''))
      .filter(Boolean)
  }, widgetType)
}

export async function waitForStorageUpdate(page: Page): Promise<void> {
  await page.waitForTimeout(250)
}
