import { test, expect } from './fixtures'
import { closeSettings, getSyncStorage, openSettings, waitForStorageUpdate } from './helpers'

test.describe('settings and popup', () => {
  test('opens settings and switches across tabs', async ({ appPage }) => {
    await openSettings(appPage)

    await expect(appPage.locator('[data-e2e="settings-tab-appearance"]')).toBeVisible()
    await expect(appPage.locator('[data-e2e="settings-tab-general"]')).toBeVisible()
    await expect(appPage.locator('[data-e2e="settings-tab-widgets"]')).toBeVisible()

    await appPage.locator('[data-e2e="settings-tab-general"]').click()
    await expect(appPage.getByText('Personalization')).toBeVisible()

    await appPage.locator('[data-e2e="settings-tab-widgets"]').click()
    await expect(appPage.getByText('Available Widgets')).toBeVisible()

    await appPage.locator('[data-e2e="settings-tab-appearance"]').click()
    await expect(appPage.getByRole('heading', { name: 'Background' })).toBeVisible()

    await closeSettings(appPage)
  })

  test('supports filtered background browsing and persists selections across sources', async ({
    appPage,
  }) => {
    await openSettings(appPage)

    await expect(appPage.locator('[data-e2e="background-browser-toolbar"]')).toBeVisible()
    await expect(appPage.locator('[data-e2e="background-search"]')).toBeVisible()
    await expect(appPage.locator('[data-e2e="background-view-all"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    )

    await expect(
      appPage.locator('[data-e2e="background-option-gradient-gradient1"] .background-description')
    ).toHaveText('Moody indigo and violet tones that keep the page calm without fading into grey.')

    await appPage.locator('[data-e2e="background-view-gradients"]').click()
    await expect(appPage.locator('[data-e2e="background-section-jwst"]')).toHaveCount(0)
    await appPage.locator('[data-e2e="background-search"]').fill('lively')
    await expect(appPage.locator('[data-e2e="background-option-gradient-gradient2"]')).toBeVisible()

    await appPage.locator('[data-e2e="background-option-gradient-gradient2"]').click()
    await waitForStorageUpdate(appPage)

    const gradientStorage = await getSyncStorage<{ settings: Record<string, string> }>(
      appPage,
      'settings'
    )
    expect(gradientStorage.settings.backgroundType).toBe('gradient')
    expect(gradientStorage.settings.background).toBe('gradient2')

    await appPage.locator('[data-e2e="background-search"]').fill('')
    await appPage.locator('[data-e2e="background-view-jwst"]').click()
    await expect(appPage.locator('[data-e2e="background-section-gradients"]')).toHaveCount(0)
    await appPage.locator('[data-e2e="background-search"]').fill('tarantula')
    await expect(
      appPage.locator(
        '[data-e2e="background-option-jwst-tarantula-nebula"] .background-description'
      )
    ).toHaveText('A dense starburst nursery packed with hot young stars and glowing gas filaments.')
    await appPage.locator('[data-e2e="background-option-jwst-tarantula-nebula"]').click()
    await waitForStorageUpdate(appPage)

    const nasaStorage = await getSyncStorage<{ settings: Record<string, string> }>(
      appPage,
      'settings'
    )
    expect(nasaStorage.settings.backgroundType).toBe('image')
    expect(nasaStorage.settings.background).toBe('tarantula-nebula')
    expect(nasaStorage.settings.backgroundSource).toBe('gcs')
    expect(nasaStorage.settings.backgroundUrl).toBe('images/jwst-optimized/tarantula-nebula.jpg')

    await expect(appPage.locator('.background-layer.loaded')).toHaveCount(1)

    await appPage.locator('[data-e2e="background-view-unsplash"]').click()
    await appPage.locator('[data-e2e="background-search"]').fill('valley')
    await expect(
      appPage.locator('[data-e2e="background-option-unsplash-nature6"] .background-meta-pill')
    ).toHaveText('Nature')
    await appPage.locator('[data-e2e="background-option-unsplash-nature6"]').click()
    await waitForStorageUpdate(appPage)

    const unsplashStorage = await getSyncStorage<{ settings: Record<string, string> }>(
      appPage,
      'settings'
    )
    expect(unsplashStorage.settings.background).toBe('nature6')
    expect(unsplashStorage.settings.backgroundSource).toBe('unsplash')
    expect(unsplashStorage.settings.backgroundUrl).toContain('images.unsplash.com')

    await appPage.locator('[data-e2e="background-search"]').fill('')
    await appPage.locator('[data-e2e="unsplash-category-nature"]').click()
    await expect(appPage.locator('[data-e2e="background-option-unsplash-nature2"]')).toBeVisible()

    await appPage.locator('[data-e2e="background-view-all"]').click()
    await appPage.locator('[data-e2e="background-search"]').fill('zzzz-no-match')
    await expect(appPage.locator('[data-e2e="background-empty-state"]')).toBeVisible()

    await closeSettings(appPage)
  })

  test('popup smoke: renders actions and settings shortcuts', async ({ openPopupPage }) => {
    const popupPage = await openPopupPage()

    await expect(popupPage.locator('.popup-title span').first()).toHaveText('Chrome Home')
    await expect(popupPage.getByRole('button', { name: 'Open New Tab' })).toBeVisible()
    await expect(popupPage.getByRole('button', { name: 'Refresh All Data' })).toBeVisible()
    await expect(popupPage.getByText('Manage Widgets')).toBeVisible()
    await expect(popupPage.getByText('Change Background')).toBeVisible()

    await popupPage.close()
  })
})
