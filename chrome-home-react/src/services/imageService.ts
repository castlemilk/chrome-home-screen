/**
 * Image Service - Fetches and manages images from Google Cloud Storage.
 */

const MANIFEST_URL = 'https://storage.googleapis.com/chrome-home-images/manifest.json'
const CACHE_KEY = 'gcs_image_manifest'
const CACHE_DURATION_MS = 24 * 60 * 60 * 1000

type VariantSize = 'full' | 'large' | 'preview' | 'thumbnail' | string
type VariantFormat = 'jpg' | 'webp' | string

export type ImageVariant = {
  size: VariantSize
  format: VariantFormat
  url: string
  [key: string]: unknown
}

export type ManifestImage = {
  id: string
  name: string
  variants: ImageVariant[]
  [key: string]: unknown
}

export type ImageManifest = {
  images: ManifestImage[]
  [key: string]: unknown
}

type CachedManifest = {
  data: ImageManifest
  timestamp: number
}

export type ImageVariantResult = ImageVariant & {
  imageName: string
  imageId: string
}

class ImageService {
  private manifest: ImageManifest | null = null
  private lastFetch: number | null = null

  async loadManifest(): Promise<ImageManifest | null> {
    const cached = this.getCachedManifest()

    if (cached && Date.now() - cached.timestamp < CACHE_DURATION_MS) {
      this.manifest = cached.data
      return this.manifest
    }

    try {
      const response = await fetch(MANIFEST_URL, { cache: 'no-store' })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      const payload = (await response.json()) as ImageManifest
      this.manifest = payload
      this.lastFetch = Date.now()
      this.cacheManifest(payload)
      return this.manifest
    } catch (error) {
      console.error('Failed to load image manifest:', error)

      if (cached) {
        this.manifest = cached.data
        return this.manifest
      }

      return null
    }
  }

  async getRandomImage(size: VariantSize = 'preview', format: VariantFormat = 'webp'): Promise<ImageVariantResult | null> {
    const manifest = await this.loadManifest()
    if (!manifest?.images?.length) {
      return null
    }

    const randomIndex = Math.floor(Math.random() * manifest.images.length)
    const image = manifest.images[randomIndex]
    const variant = image.variants.find((entry) => entry.size === size && entry.format === format) ?? image.variants[0]

    if (!variant) {
      return null
    }

    return {
      ...variant,
      imageName: image.name,
      imageId: image.id,
    }
  }

  async getRandomImages(count = 5, size: VariantSize = 'preview', format: VariantFormat = 'webp'): Promise<ImageVariant[]> {
    const manifest = await this.loadManifest()
    if (!manifest?.images?.length) {
      return []
    }

    const shuffled = [...manifest.images].sort(() => Math.random() - 0.5)
    return shuffled.slice(0, Math.min(count, shuffled.length)).flatMap((image) => {
      const variant = image.variants.find((entry) => entry.size === size && entry.format === format) ?? image.variants[0]
      return variant ? [variant] : []
    })
  }

  async preloadImages(count = 5, size: VariantSize = 'preview', format: VariantFormat = 'webp'): Promise<Array<ImageVariant & { loaded: true }>> {
    const images = await this.getRandomImages(count, size, format)

    const preloadPromises = images.map(
      (variant) =>
        new Promise<ImageVariant & { loaded: true }>((resolve, reject) => {
          const img = new Image()
          img.onload = () => resolve({ ...variant, loaded: true })
          img.onerror = () => reject(new Error(`Failed to load: ${variant.url}`))
          img.src = variant.url
        }),
    )

    try {
      return await Promise.all(preloadPromises)
    } catch (error) {
      console.warn('Some images failed to preload:', error)
      return []
    }
  }

  async getAllImages(): Promise<ManifestImage[]> {
    const manifest = await this.loadManifest()
    return manifest?.images ?? []
  }

  private cacheManifest(data: ImageManifest): void {
    try {
      const cacheData: CachedManifest = {
        data,
        timestamp: Date.now(),
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(cacheData))
    } catch (error) {
      console.warn('Failed to cache image manifest:', error)
    }
  }

  private getCachedManifest(): CachedManifest | null {
    try {
      const cached = localStorage.getItem(CACHE_KEY)
      if (!cached) {
        return null
      }
      return JSON.parse(cached) as CachedManifest
    } catch (error) {
      console.warn('Failed to read image cache:', error)
      return null
    }
  }

  clearCache(): void {
    localStorage.removeItem(CACHE_KEY)
    this.manifest = null
    this.lastFetch = null
  }
}

export const imageService = new ImageService()
export default imageService
