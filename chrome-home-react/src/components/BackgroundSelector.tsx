import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useSettings } from '../contexts/SettingsContext'
import imageService from '../services/imageService'
import type { ImageManifest } from '../services/imageService'
import {
  findJwstManifestImage,
  getJwstBackgroundById,
  getJwstFallbackUrl,
} from '../backgrounds/catalog'

const LOCAL_IMAGE_SUFFIXES = ['.jpg', '.png']

function isLocalImagePath(value: string): boolean {
  return LOCAL_IMAGE_SUFFIXES.some((suffix) => value.includes(suffix))
}

const BackgroundSelector = () => {
  const { settings, updateSettings } = useSettings()
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    let cancelled = false

    const loadBackground = async (): Promise<void> => {
      if (settings.backgroundType !== 'image' || !settings.background) {
        if (!cancelled) {
          setBackgroundUrl(null)
          setIsLoading(false)
        }
        return
      }

      const selectedBackground = String(settings.background)
      const configuredFallbackUrl =
        typeof settings.backgroundUrl === 'string' && settings.backgroundUrl.length > 0
          ? settings.backgroundUrl
          : null
      const catalogEntry = getJwstBackgroundById(selectedBackground)
      const usesGcsSource =
        settings.backgroundSource === 'gcs' ||
        (!settings.backgroundUrl && !selectedBackground.includes('.'))

      if (usesGcsSource) {
        if (!cancelled) {
          setIsLoading(true)
        }

        try {
          const manifest = (await imageService.loadManifest()) as ImageManifest | null
          const image = findJwstManifestImage(manifest, selectedBackground)
          const resolvedCatalogEntry =
            catalogEntry ?? (image ? getJwstBackgroundById(image.id) : undefined)
          const catalogFallbackUrl = resolvedCatalogEntry
            ? getJwstFallbackUrl(resolvedCatalogEntry.localFile)
            : null
          const resolvedFallbackUrl = configuredFallbackUrl ?? catalogFallbackUrl
          const variant =
            image?.variants.find((item) => item.size === 'full' && item.format === 'webp') ??
            image?.variants.find((item) => item.size === 'large' && item.format === 'webp') ??
            image?.variants.find((item) => item.size === 'full') ??
            image?.variants.find((item) => item.size === 'large') ??
            image?.variants.find((item) => item.size === 'preview') ??
            image?.variants[0]

          if (
            !cancelled &&
            !configuredFallbackUrl &&
            resolvedFallbackUrl &&
            settings.backgroundSource === 'gcs'
          ) {
            updateSettings({ backgroundUrl: resolvedFallbackUrl })
          }

          if (!cancelled) {
            setBackgroundUrl(variant?.url ?? resolvedFallbackUrl ?? null)
          }
        } catch (error) {
          console.error('Failed to load GCS image:', error)
          if (!cancelled) {
            setBackgroundUrl(
              configuredFallbackUrl ??
                (catalogEntry ? getJwstFallbackUrl(catalogEntry.localFile) : null) ??
                (isLocalImagePath(selectedBackground)
                  ? getJwstFallbackUrl(selectedBackground)
                  : null)
            )
          }
        } finally {
          if (!cancelled) {
            setIsLoading(false)
          }
        }
        return
      }

      if (
        !cancelled &&
        typeof settings.backgroundUrl === 'string' &&
        settings.backgroundUrl.length > 0
      ) {
        setBackgroundUrl(settings.backgroundUrl)
        setIsLoading(false)
        return
      }

      if (!cancelled && isLocalImagePath(selectedBackground)) {
        setBackgroundUrl(getJwstFallbackUrl(selectedBackground))
      }
      if (!cancelled) {
        setIsLoading(false)
      }
    }

    void loadBackground()

    return () => {
      cancelled = true
    }
  }, [
    settings.background,
    settings.backgroundSource,
    settings.backgroundType,
    settings.backgroundUrl,
    updateSettings,
  ])

  const style = useMemo<CSSProperties>(() => {
    if (!backgroundUrl) {
      return {}
    }

    return {
      backgroundImage: `url(${backgroundUrl})`,
      opacity: isLoading ? 0.5 : 1,
    }
  }, [backgroundUrl, isLoading])

  return (
    <div
      className={`background-layer ${settings.backgroundType === 'image' && backgroundUrl ? 'loaded' : ''}`}
      style={style}
    />
  )
}

export default BackgroundSelector
