import { test, expect } from './fixtures'
import { closeSettings, getSyncStorage } from './helpers'

test.describe('first run onboarding', () => {
  test('seeds a random space background and shows a dismissible onboarding walkthrough', async ({
    appPage,
  }) => {
    test.setTimeout(180_000)

    await appPage.evaluate(async () => {
      await Promise.all([
        new Promise<void>((resolve) => {
          chrome.storage.sync.clear(() => resolve())
        }),
        new Promise<void>((resolve) => {
          chrome.storage.local.clear(() => resolve())
        }),
      ])

      window.location.reload()
    })

    await appPage.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')
    await expect(appPage.locator('[data-e2e="onboarding-wizard"]')).toBeVisible()
    await expect(appPage.locator('.background-layer.loaded')).toHaveCount(1)

    const freshInstallSettings = await getSyncStorage<{ settings: Record<string, string | boolean> }>(
      appPage,
      'settings'
    )

    expect(freshInstallSettings.settings.backgroundType).toBe('image')
    expect(freshInstallSettings.settings.backgroundSource).toBe('local')
    expect(freshInstallSettings.settings.backgroundUrl).toContain('images/jwst-optimized/')
    expect(freshInstallSettings.settings.background).not.toBe('gradient1')
    expect(freshInstallSettings.settings.onboardingDismissed).toBe(false)

    await appPage.locator('[data-e2e="onboarding-step-widgets"]').click()
    await appPage.locator('[data-e2e="onboarding-action-widgets"]').click()
    await expect(appPage.locator('[data-e2e="settings-container"]')).toBeVisible()
    await expect(appPage.locator('[data-e2e="settings-tab-widgets"].active')).toHaveCount(1)
    await expect(appPage.getByText('Available Widgets')).toBeVisible()
    await closeSettings(appPage)

    await appPage.locator('[data-e2e="onboarding-step-background"]').click()
    await appPage.locator('[data-e2e="onboarding-action-background"]').click()
    await expect(appPage.locator('[data-e2e="settings-container"]')).toBeVisible()
    await expect(appPage.locator('[data-e2e="settings-tab-appearance"].active')).toHaveCount(1)
    await expect(appPage.getByRole('heading', { name: 'Background', exact: true })).toBeVisible()
    await closeSettings(appPage)

    await appPage.locator('[data-e2e="onboarding-dismiss"]').click()

    await expect(appPage.locator('[data-e2e="onboarding-wizard"]')).toHaveCount(0)

    const dismissedSettings = await getSyncStorage<{ settings: Record<string, string | boolean> }>(
      appPage,
      'settings'
    )
    expect(dismissedSettings.settings.onboardingDismissed).toBe(true)

    await appPage.reload()
    await appPage.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')
    await expect(appPage.locator('[data-e2e="onboarding-wizard"]')).toHaveCount(0)
  })
})
