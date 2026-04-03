import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { storage } from '../utils/storage'
import { getJwstFallbackUrl, getJwstManifestId, jwstBackgrounds } from '../backgrounds/catalog'

export type SearchHistoryItem = {
  id?: string
  query?: string
  type?: string
  chatId?: string | null
  url?: string
  title?: string
  favicon?: string
  timestamp?: string
  [key: string]: unknown
}

type QuickLink = {
  name: string
  url: string
  icon: string
}

export type SettingsState = {
  userName: string
  background: string
  backgroundType: string
  searchEngine: string
  quickLinks: QuickLink[]
  backgroundSource?: string
  backgroundUrl?: string
  onboardingVersion?: number
  onboardingDismissed?: boolean
  [key: string]: unknown
}

type SettingsContextValue = {
  settings: SettingsState
  isHydrated: boolean
  updateSettings: (newSettings: Partial<SettingsState>) => void
  searchHistory: SearchHistoryItem[]
  addSearchHistory: (item: SearchHistoryItem) => void
  clearSearchHistory: () => void
  removeSearchHistoryItem: (id: string) => void
}

type StorageBootstrapResult = {
  settings?: Partial<SettingsState>
  searchHistory?: SearchHistoryItem[]
}

const DEFAULT_SETTINGS: SettingsState = {
  userName: '',
  background: 'gradient1',
  backgroundType: 'gradient',
  searchEngine: 'google',
  quickLinks: [
    { name: 'Gmail', url: 'https://gmail.com', icon: 'https://www.google.com/favicon.ico' },
    { name: 'YouTube', url: 'https://youtube.com', icon: 'https://www.youtube.com/favicon.ico' },
    { name: 'GitHub', url: 'https://github.com', icon: 'https://github.com/favicon.ico' },
  ],
}

export const ONBOARDING_VERSION = 1

export type FreshInstallRandomizer = () => number

type FreshInstallSpaceBackground = {
  id: string
  backgroundUrl: string
  backgroundSource: 'local'
}

const FRESH_INSTALL_SPACE_BACKGROUNDS: FreshInstallSpaceBackground[] = jwstBackgrounds.map(
  (background) => ({
    id: getJwstManifestId(background.localFile),
    backgroundUrl: getJwstFallbackUrl(background.localFile),
    backgroundSource: 'local',
  }),
)

function clampIndex(index: number, size: number): number {
  if (size <= 0) {
    return 0
  }

  return Math.max(0, Math.min(size - 1, index))
}

export function getFreshInstallSpaceBackgroundPool(): string[] {
  return FRESH_INSTALL_SPACE_BACKGROUNDS.map((background) => background.id)
}

function pickFreshInstallSpaceBackground(
  randomizer: FreshInstallRandomizer = Math.random,
): FreshInstallSpaceBackground {
  const rawIndex = Math.floor(randomizer() * FRESH_INSTALL_SPACE_BACKGROUNDS.length)
  const selectedIndex = clampIndex(rawIndex, FRESH_INSTALL_SPACE_BACKGROUNDS.length)

  return FRESH_INSTALL_SPACE_BACKGROUNDS[selectedIndex]
}

export function buildFreshInstallSettings(
  randomizer: FreshInstallRandomizer = Math.random,
): SettingsState {
  const background = pickFreshInstallSpaceBackground(randomizer)

  return {
    ...DEFAULT_SETTINGS,
    background: background.id,
    backgroundType: 'image',
    backgroundSource: background.backgroundSource,
    backgroundUrl: background.backgroundUrl,
    onboardingVersion: ONBOARDING_VERSION,
    onboardingDismissed: false,
  }
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined)

function applyBodyBackground(backgroundType: string, background: string): void {
  if (backgroundType === 'gradient') {
    document.body.className = ''
    document.body.setAttribute('data-bg', background)
    return
  }

  if (backgroundType === 'image') {
    document.body.className = 'image-background'
    document.body.removeAttribute('data-bg')
  }
}

export const useSettings = (): SettingsContextValue => {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider')
  }
  return context
}

type SettingsProviderProps = {
  children: ReactNode
}

export const SettingsProvider = ({ children }: SettingsProviderProps) => {
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS)
  const [isHydrated, setIsHydrated] = useState(false)
  const [searchHistory, setSearchHistory] = useState<SearchHistoryItem[]>([])

  useEffect(() => {
    storage.sync.get(['settings', 'searchHistory'], (result) => {
      const bootstrap = result as StorageBootstrapResult

      if (bootstrap.settings) {
        setSettings((previous) => ({
          ...previous,
          ...bootstrap.settings,
        }))
      } else {
        const freshInstallSettings = buildFreshInstallSettings()
        setSettings(freshInstallSettings)
        storage.sync.set({ settings: freshInstallSettings })
      }

      if (Array.isArray(bootstrap.searchHistory)) {
        setSearchHistory(bootstrap.searchHistory)
      }

      setIsHydrated(true)
    })
  }, [])

  useEffect(() => {
    applyBodyBackground(settings.backgroundType, settings.background)
  }, [settings.backgroundType, settings.background])

  const updateSettings = useCallback((newSettings: Partial<SettingsState>) => {
    setSettings((previous) => {
      const updated = { ...previous, ...newSettings }
      storage.sync.set({ settings: updated })
      return updated
    })
  }, [])

  const addSearchHistory = useCallback((item: SearchHistoryItem) => {
    setSearchHistory((previous) => {
      const nextHistory = [item, ...previous].slice(0, 50)
      storage.sync.set({ searchHistory: nextHistory })
      return nextHistory
    })
  }, [])

  const clearSearchHistory = useCallback(() => {
    setSearchHistory([])
    storage.sync.set({ searchHistory: [] })
  }, [])

  const removeSearchHistoryItem = useCallback((id: string) => {
    setSearchHistory((previous) => {
      const nextHistory = previous.filter((item) => item.id !== id)
      storage.sync.set({ searchHistory: nextHistory })
      return nextHistory
    })
  }, [])

  return (
    <SettingsContext.Provider
      value={{
        settings,
        isHydrated,
        updateSettings,
        searchHistory,
        addSearchHistory,
        clearSearchHistory,
        removeSearchHistoryItem,
      }}
    >
      {children}
    </SettingsContext.Provider>
  )
}
