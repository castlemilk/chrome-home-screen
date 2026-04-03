import { describe, expect, it } from 'vitest'
import {
  buildFreshInstallSettings,
  getFreshInstallSpaceBackgroundPool,
  type FreshInstallRandomizer,
} from './SettingsContext'

describe('SettingsContext fresh install defaults', () => {
  it('chooses a space background for fresh installs', () => {
    const backgroundPool = getFreshInstallSpaceBackgroundPool()
    const pickLast: FreshInstallRandomizer = () => 0.9999

    const settings = buildFreshInstallSettings(pickLast)

    expect(backgroundPool).toContain(settings.background)
    expect(settings.backgroundType).toBe('image')
    expect(settings.backgroundSource).toBe('local')
    expect(settings.backgroundUrl).toContain('images/jwst-optimized/')
  })

  it('uses the provided randomizer deterministically', () => {
    const backgroundPool = getFreshInstallSpaceBackgroundPool()
    const pickFirst: FreshInstallRandomizer = () => 0

    const settings = buildFreshInstallSettings(pickFirst)

    expect(settings.background).toBe(backgroundPool[0])
  })
})
