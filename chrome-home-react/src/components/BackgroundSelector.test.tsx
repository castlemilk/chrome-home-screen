import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImageManifest } from '../services/imageService'
import BackgroundSelector from './BackgroundSelector'
import imageService from '../services/imageService'
import { useSettings } from '../contexts/SettingsContext'

vi.mock('../services/imageService', () => ({
  default: {
    loadManifest: vi.fn(),
  },
}))

vi.mock('../contexts/SettingsContext', () => ({
  useSettings: vi.fn(),
}))

describe('BackgroundSelector', () => {
  const mockedUseSettings = vi.mocked(useSettings)
  const mockedLoadManifest = vi.mocked(imageService.loadManifest)
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleErrorSpy.mockRestore()
  })

  it('falls back to the packaged NASA asset when the manifest request fails', async () => {
    const updateSettings = vi.fn()
    mockedUseSettings.mockReturnValue({
      settings: {
        backgroundType: 'image',
        background: 'tarantula-nebula',
        backgroundSource: 'gcs',
        backgroundUrl: 'images/jwst-optimized/tarantula-nebula.jpg',
      },
      updateSettings,
    } as any)
    mockedLoadManifest.mockRejectedValue(new Error('offline'))

    const { container } = render(<BackgroundSelector />)
    const layer = container.querySelector('.background-layer') as HTMLDivElement

    await waitFor(() =>
      expect(layer.style.backgroundImage).toContain('images/jwst-optimized/tarantula-nebula.jpg')
    )
    expect(updateSettings).not.toHaveBeenCalled()
  })

  it('hydrates a missing NASA fallback URL from a realistic GCS manifest record', async () => {
    const updateSettings = vi.fn()
    const manifest: ImageManifest = {
      images: [
        {
          id: 'tarantula-nebula',
          name: 'tarantula-nebula',
          variants: [
            {
              size: 'full',
              format: 'webp',
              url: 'https://storage.googleapis.com/chrome-home-images/images/tarantula-nebula_full.webp',
            },
          ],
        },
      ],
    }

    mockedUseSettings.mockReturnValue({
      settings: {
        backgroundType: 'image',
        background: 'tarantula-nebula',
        backgroundSource: 'gcs',
      },
      updateSettings,
    } as any)
    mockedLoadManifest.mockResolvedValue(manifest)

    const { container } = render(<BackgroundSelector />)
    const layer = container.querySelector('.background-layer') as HTMLDivElement

    await waitFor(() =>
      expect(layer.style.backgroundImage).toContain('tarantula-nebula_full.webp')
    )
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({
        backgroundUrl: 'images/jwst-optimized/tarantula-nebula.jpg',
      })
    )
  })

  it('recovers the packaged fallback even when an old GCS selection stores only the manifest id', async () => {
    const updateSettings = vi.fn()
    mockedUseSettings.mockReturnValue({
      settings: {
        backgroundType: 'image',
        background: '54213487373_132699b1df_o',
        backgroundSource: 'gcs',
      },
      updateSettings,
    } as any)
    mockedLoadManifest.mockRejectedValue(new Error('offline'))

    const { container } = render(<BackgroundSelector />)
    const layer = container.querySelector('.background-layer') as HTMLDivElement

    await waitFor(() =>
      expect(layer.style.backgroundImage).toContain(
        'images/jwst-optimized/54213487373_132699b1df_o.jpg'
      )
    )
  })
})
