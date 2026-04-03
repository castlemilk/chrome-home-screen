import type { ImageManifest, ManifestImage } from '../services/imageService'

export type GradientBackground = {
  value: string
  name: string
  colors: string
  description: string
}

export type JwstBackground = {
  name: string
  localFile: string
  description: string
  distance: string
  captured: string
}

export type JwstSelectableBackground = JwstBackground & {
  id: string
  thumbnail: string
  source: 'gcs' | 'local'
  backgroundUrl: string
}

export type UnsplashCategoryKey = 'space' | 'nature' | 'architecture' | 'abstract'

export type UnsplashBackground = {
  id: string
  url: string
  name: string
  description: string
}

export const gradientBackgrounds: GradientBackground[] = [
  {
    name: 'Purple Dream',
    value: 'gradient1',
    colors: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    description: 'Moody indigo and violet tones that keep the page calm without fading into grey.',
  },
  {
    name: 'Sunset',
    value: 'gradient2',
    colors: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    description: 'Hot pink and coral with a warm edge that makes quick glances feel more lively.',
  },
  {
    name: 'Ocean',
    value: 'gradient3',
    colors: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
    description: 'Bright cyan and blue for a clean, high-clarity look that stays cool all day.',
  },
  {
    name: 'Forest',
    value: 'gradient4',
    colors: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
    description: 'Fresh green and teal tones that feel airy, optimistic, and easy on the eyes.',
  },
  {
    name: 'Warm',
    value: 'gradient5',
    colors: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
    description:
      'Rose, peach, and golden light for a softer backdrop with a little morning energy.',
  },
  {
    name: 'Cool',
    value: 'gradient6',
    colors: 'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
    description: 'Deep navy under electric aqua for a darker, more cinematic workspace.',
  },
]

export const jwstBackgrounds: JwstBackground[] = [
  {
    name: 'Tarantula Nebula',
    localFile: 'tarantula-nebula.jpg',
    description: 'A dense starburst nursery packed with hot young stars and glowing gas filaments.',
    distance: '161,000 light-years',
    captured: 'July 2022',
  },
  {
    name: 'Carina Nebula',
    localFile: '53612916394_734d0e1e4a_o.jpg',
    description:
      "Towering dust walls and hidden newborn stars carved into Webb's sharpest cosmic cliffs.",
    distance: '7,500 light-years',
    captured: 'July 2022',
  },
  {
    name: 'Southern Ring Nebula',
    localFile: '53876176351_9cbdfa7df1_o.jpg',
    description:
      'A dying sun-like star shedding luminous shells that drift outward in layered rings.',
    distance: '2,000 light-years',
    captured: 'July 2022',
  },
  {
    name: "Stephan's Quintet",
    localFile: '53876484333_958b3c2c84_o.jpg',
    description:
      'Five galaxies in close gravitational turmoil, with shock waves crossing the group.',
    distance: '290 million light-years',
    captured: 'July 2022',
  },
  {
    name: "Webb's First Deep Field",
    localFile: '53951942710_9389759151_o.jpg',
    description:
      'A tiny patch of sky crowded with ancient galaxies magnified by a foreground cluster.',
    distance: '4.6 billion light-years',
    captured: 'July 2022',
  },
  {
    name: 'Cosmic Cliffs',
    localFile: '54088897300_3e378b6a5f_o.jpg',
    description:
      'Jagged ridges of gas and dust where radiation sculpts the next generation of stars.',
    distance: '7,500 light-years',
    captured: 'July 2022',
  },
  {
    name: 'Pillars of Creation',
    localFile: '54107357754_d57a5943c5_o.jpg',
    description:
      "The Eagle Nebula's famous columns, textured with dense knots where stars still form.",
    distance: '6,500 light-years',
    captured: 'October 2022',
  },
  {
    name: 'NGC 346',
    localFile: '54107470055_7387a886d1_o.jpg',
    description:
      'A bright stellar nursery in the Small Magellanic Cloud filled with young blue stars.',
    distance: '200,000 light-years',
    captured: 'December 2022',
  },
  {
    name: 'Rho Ophiuchi',
    localFile: '54167157727_9c8df56be1_o.jpg',
    description:
      'The nearest star-forming cloud to Earth, layered with dark dust and red molecular gas.',
    distance: '390 light-years',
    captured: 'July 2023',
  },
  {
    name: 'Ring Nebula',
    localFile: '54213487373_132699b1df_o.jpg',
    description: 'A planetary nebula seen edge-on enough to reveal its turbulent inner structure.',
    distance: '2,500 light-years',
    captured: 'August 2023',
  },
  {
    name: 'Orion Nebula',
    localFile: '54565613170_7e8bef5479_o.jpg',
    description:
      "The Milky Way's best-known stellar nursery, rich with protostars and violet haze.",
    distance: '1,350 light-years',
    captured: 'September 2023',
  },
  {
    name: 'Wolf-Rayet Star',
    localFile: '54626159771_b9d4f2ea0f_o.jpg',
    description:
      'WR 124 throwing off turbulent shells before ending its life in a future supernova.',
    distance: '15,000 light-years',
    captured: 'March 2023',
  },
  {
    name: 'Saturn',
    localFile: '54639970389_dfbc0c75f6_o.jpg',
    description:
      "Saturn's rings and cloud bands rendered in crisp infrared, glowing like polished brass.",
    distance: '886 million miles',
    captured: 'June 2023',
  },
  {
    name: 'Phantom Galaxy',
    localFile: '54644815047_f6aaedf588_o.jpg',
    description:
      'A near-perfect face-on spiral whose delicate arms unwind from a bright structured core.',
    distance: '32 million light-years',
    captured: 'August 2022',
  },
  {
    name: 'Cartwheel Galaxy',
    localFile: '54688092157_efd8cef20a_o.jpg',
    description:
      'A collision-scarred ring galaxy with rippling spokes and bursts of new star formation.',
    distance: '500 million light-years',
    captured: 'August 2022',
  },
  {
    name: 'Neptune',
    localFile: '54692963181_e9ddaf3294_o.jpg',
    description:
      'Infrared Neptune with faint rings, bright clouds, and an otherworldly ice-blue glow.',
    distance: '2.7 billion miles',
    captured: 'July 2022',
  },
]

export const unsplashCategoryOrder: UnsplashCategoryKey[] = [
  'space',
  'nature',
  'architecture',
  'abstract',
]

export const unsplashCategoryLabels: Record<UnsplashCategoryKey, string> = {
  space: 'Space',
  nature: 'Nature',
  architecture: 'Architecture',
  abstract: 'Abstract',
}

export const unsplashCollections: Record<UnsplashCategoryKey, UnsplashBackground[]> = {
  space: [
    {
      id: 'space1',
      url: 'https://images.unsplash.com/photo-1419242902214-272b3f66ee7a?w=1920',
      name: 'Galaxy',
      description:
        'A wide star field with a bright galactic core for a classic deep-space backdrop.',
    },
    {
      id: 'space2',
      url: 'https://images.unsplash.com/photo-1446776653964-20c1d3a81b06?w=1920',
      name: 'Northern Lights',
      description: 'Green aurora curtains over a dark horizon with plenty of negative space.',
    },
    {
      id: 'space3',
      url: 'https://images.unsplash.com/photo-1444703686981-a3abbc4d4fe3?w=1920',
      name: 'Milky Way',
      description:
        'A clean Milky Way arc over silhouetted terrain, dramatic without overwhelming widgets.',
    },
    {
      id: 'space4',
      url: 'https://images.unsplash.com/photo-1465101162946-4377e57745c3?w=1920',
      name: 'Space Clouds',
      description:
        'Nebula-like clouds and stars for a softer cosmic look with extra color variation.',
    },
    {
      id: 'space5',
      url: 'https://images.unsplash.com/photo-1502134249126-9f3755a50d78?w=1920',
      name: 'Starfield',
      description:
        'Dense pinpoints of light across a dark sky when you want contrast and minimal clutter.',
    },
    {
      id: 'space6',
      url: 'https://images.unsplash.com/photo-1454789548928-9efd52dc4031?w=1920',
      name: 'Earth from Space',
      description:
        "Earth's limb glowing against black space for a more grounded mission-control feel.",
    },
  ],
  nature: [
    {
      id: 'nature1',
      url: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1920',
      name: 'Mountains',
      description: 'Sunlit alpine peaks and layered ridges that keep the page bright and open.',
    },
    {
      id: 'nature2',
      url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1920',
      name: 'Foggy Hills',
      description:
        'Soft mist rolling through forested hills for a quiet, low-distraction morning look.',
    },
    {
      id: 'nature3',
      url: 'https://images.unsplash.com/photo-1426604966848-d7adac402bff?w=1920',
      name: 'Forest',
      description: 'Deep green canopy texture with enough darkness to make glass panels stand out.',
    },
    {
      id: 'nature4',
      url: 'https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?w=1920',
      name: 'Forest Path',
      description: 'A centered woodland trail that adds depth without fighting the main layout.',
    },
    {
      id: 'nature5',
      url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=1920',
      name: 'Mountain Lake',
      description: 'Still water and distant peaks for a balanced scene with calm reflections.',
    },
    {
      id: 'nature6',
      url: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=1920',
      name: 'Valley',
      description: 'A sweeping valley view with depth, clean sky, and plenty of breathing room.',
    },
  ],
  architecture: [
    {
      id: 'arch1',
      url: 'https://images.unsplash.com/photo-1449824913935-59a10b8d2000?w=1920',
      name: 'City Street',
      description:
        'Warm urban light and street perspective that give the page energy and structure.',
    },
    {
      id: 'arch2',
      url: 'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?w=1920',
      name: 'City Skyline',
      description:
        'A crisp skyline silhouette with clean geometry and a polished metropolitan feel.',
    },
    {
      id: 'arch3',
      url: 'https://images.unsplash.com/photo-1486325212027-8081e485255e?w=1920',
      name: 'Modern Building',
      description:
        'Minimal architectural lines and glass reflections for a sharper design-forward background.',
    },
    {
      id: 'arch4',
      url: 'https://images.unsplash.com/photo-1513584684374-8bab748fbf90?w=1920',
      name: 'Architecture',
      description:
        'Layered facades and repeating forms that feel ordered without becoming too busy.',
    },
    {
      id: 'arch5',
      url: 'https://images.unsplash.com/photo-1494145904049-0dca59b4bbad?w=1920',
      name: 'City Lights',
      description: 'Night lights and bokeh glow for a richer, more cinematic city backdrop.',
    },
    {
      id: 'arch6',
      url: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=1920',
      name: 'Dubai',
      description: 'High-rise drama with warm desert light and a distinctly modern skyline.',
    },
  ],
  abstract: [
    {
      id: 'abstract1',
      url: 'https://images.unsplash.com/photo-1567095761054-7a02e69e5c43?w=1920',
      name: 'Gradient',
      description: 'Soft blended color bands for a minimal backdrop that still feels tactile.',
    },
    {
      id: 'abstract2',
      url: 'https://images.unsplash.com/photo-1604076913837-52ab5629fba9?w=1920',
      name: 'Liquid',
      description: 'Fluid folds and glossy highlights that add motion without adding clutter.',
    },
    {
      id: 'abstract3',
      url: 'https://images.unsplash.com/photo-1557672172-298e090bd0f1?w=1920',
      name: 'Watercolor',
      description: 'Washed color transitions and paper-like softness for a lighter artistic feel.',
    },
    {
      id: 'abstract4',
      url: 'https://images.unsplash.com/photo-1549490349-8643362247b5?w=1920',
      name: 'Smoke',
      description:
        'Dark drifting plumes that create atmosphere while keeping central content legible.',
    },
    {
      id: 'abstract5',
      url: 'https://images.unsplash.com/photo-1574169208507-84376144848b?w=1920',
      name: 'Paint',
      description:
        'Bold pigment texture with more character when you want the page to feel expressive.',
    },
    {
      id: 'abstract6',
      url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1920',
      name: 'Geometric',
      description: 'Faceted shapes and shadowed planes for a crisp modern abstract background.',
    },
  ],
}

function normalizeJwstLookupKey(value: string): string {
  return value.trim().toLowerCase().replace(/\.[^.]+$/u, '')
}

export function getJwstManifestId(localFile: string): string {
  return localFile.replace(/\.[^.]+$/u, '')
}

const jwstBackgroundIndex = new Map<string, JwstBackground>()

for (const background of jwstBackgrounds) {
  for (const key of [background.name, background.localFile, getJwstManifestId(background.localFile)]) {
    jwstBackgroundIndex.set(normalizeJwstLookupKey(key), background)
  }
}

function createManifestImageIndex(manifest: ImageManifest | null): Map<string, ManifestImage> {
  const index = new Map<string, ManifestImage>()

  for (const image of manifest?.images ?? []) {
    for (const key of [image.id, image.name]) {
      index.set(normalizeJwstLookupKey(key), image)
    }
  }

  return index
}

export function getJwstFallbackUrl(localFile: string): string {
  return `images/jwst-optimized/${localFile}`
}

export function getJwstBackgroundById(value: string): JwstBackground | undefined {
  return jwstBackgroundIndex.get(normalizeJwstLookupKey(value))
}

export function findJwstManifestImage(
  manifest: ImageManifest | null,
  value: string
): ManifestImage | undefined {
  return createManifestImageIndex(manifest).get(normalizeJwstLookupKey(value))
}

export function createJwstSelectableBackgrounds(
  manifest: ImageManifest | null
): JwstSelectableBackground[] {
  const manifestImagesByKey = createManifestImageIndex(manifest)

  return jwstBackgrounds.map((background) => {
    const manifestImage =
      manifestImagesByKey.get(normalizeJwstLookupKey(getJwstManifestId(background.localFile))) ??
      manifestImagesByKey.get(normalizeJwstLookupKey(background.name))
    const thumbnail =
      manifestImage?.variants.find(
        (variant) => variant.size === 'thumbnail' && variant.format === 'jpg'
      )?.url ??
      manifestImage?.variants.find(
        (variant) => variant.size === 'thumbnail' && variant.format === 'webp'
      )?.url ??
      manifestImage?.variants.find(
        (variant) => variant.size === 'preview' && variant.format === 'jpg'
      )?.url ??
      manifestImage?.variants.find(
        (variant) => variant.size === 'preview' && variant.format === 'webp'
      )?.url ??
      manifestImage?.variants[0]?.url ??
      getJwstFallbackUrl(background.localFile)

    return {
      ...background,
      id: manifestImage?.id ?? background.localFile,
      thumbnail,
      source: manifestImage ? 'gcs' : 'local',
      backgroundUrl: getJwstFallbackUrl(background.localFile),
    }
  })
}
