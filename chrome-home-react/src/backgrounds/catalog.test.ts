import { describe, expect, it } from 'vitest'
import {
  createJwstSelectableBackgrounds,
  getJwstFallbackUrl,
  getJwstManifestId,
  gradientBackgrounds,
  jwstBackgrounds,
  unsplashCollections,
} from './catalog'

describe('background catalog', () => {
  it('provides descriptive copy for every selectable background', () => {
    for (const background of gradientBackgrounds) {
      expect(background.description.length).toBeGreaterThan(30)
    }

    for (const background of jwstBackgrounds) {
      expect(background.description.length).toBeGreaterThan(40)
      expect(background.distance.length).toBeGreaterThan(3)
      expect(background.captured.length).toBeGreaterThan(3)
    }

    for (const collection of Object.values(unsplashCollections)) {
      for (const background of collection) {
        expect(background.description.length).toBeGreaterThan(30)
      }
    }
  })

  it('builds selectable NASA backgrounds with packaged fallback assets', () => {
    const selectableBackgrounds = createJwstSelectableBackgrounds(null)

    expect(selectableBackgrounds).toHaveLength(jwstBackgrounds.length)
    expect(selectableBackgrounds[0]).toMatchObject({
      id: jwstBackgrounds[0].localFile,
      source: 'local',
      thumbnail: getJwstFallbackUrl(jwstBackgrounds[0].localFile),
      backgroundUrl: getJwstFallbackUrl(jwstBackgrounds[0].localFile),
    })
  })

  it('matches GCS NASA records by manifest id instead of relying on the display name', () => {
    const selectableBackgrounds = createJwstSelectableBackgrounds({
      images: [
        {
          id: getJwstManifestId(jwstBackgrounds[1].localFile),
          name: 'JWST Image 53612916394',
          variants: [
            {
              size: 'thumbnail',
              format: 'jpg',
              url: 'https://storage.googleapis.com/chrome-home-images/images/53612916394_734d0e1e4a_o_thumbnail.jpg',
            },
          ],
        },
      ],
    })

    expect(selectableBackgrounds[1]).toMatchObject({
      id: getJwstManifestId(jwstBackgrounds[1].localFile),
      source: 'gcs',
      thumbnail:
        'https://storage.googleapis.com/chrome-home-images/images/53612916394_734d0e1e4a_o_thumbnail.jpg',
      backgroundUrl: getJwstFallbackUrl(jwstBackgrounds[1].localFile),
    })
  })
})
