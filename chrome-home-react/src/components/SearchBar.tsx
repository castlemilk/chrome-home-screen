import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { Search, Sparkles, Filter } from 'lucide-react'
import { useSettings } from '../contexts/SettingsContext'

export type SearchHistoryItem = {
  id?: string
  query?: string
  type?: string
  chatId?: string
  url?: string
  title?: string
  favicon?: string
  timestamp?: string
}

type SearchBarProps = {
  onOpenChatWorkspace?: (options?: { prompt?: string; restoreSessionId?: string | null }) => void
}

type SearchType = 'all' | 'images' | 'videos' | 'news' | 'maps' | 'shopping'
type TimeRange = '' | 'hour' | 'day' | 'week' | 'month' | 'year'

const searchTypeConfig: Record<SearchType, { label: string; operator: string }> = {
  all: { label: 'All', operator: '' },
  images: { label: 'Images', operator: '' },
  videos: { label: 'Videos', operator: 'inurl:youtube.com OR site:vimeo.com' },
  news: { label: 'News', operator: '' },
  maps: { label: 'Maps', operator: '' },
  shopping: { label: 'Shopping', operator: '' },
}

const SEARCH_PREFERENCES_STORAGE_KEY = 'searchPreferences:v2'

const timeRangeConfig: Record<TimeRange, { label: string; lookbackMs?: number }> = {
  '': { label: 'Any time' },
  hour: { label: 'Past hour', lookbackMs: 3_600_000 },
  day: { label: 'Past 24 hours', lookbackMs: 86_400_000 },
  week: { label: 'Past week', lookbackMs: 604_800_000 },
  month: { label: 'Past month', lookbackMs: 2_592_000_000 },
  year: { label: 'Past year', lookbackMs: 31_536_000_000 },
}

function getTimeRangeOperator(timeRange: TimeRange): string {
  const lookbackMs = timeRangeConfig[timeRange].lookbackMs
  if (!lookbackMs) {
    return ''
  }

  const date = new Date(Date.now() - lookbackMs).toISOString().split('T')[0]
  return `after:${date}`
}

const quickSuggestions = ['weather', 'news today', 'stocks', 'youtube', 'github', 'chatgpt']

const SearchBar = ({ onOpenChatWorkspace }: SearchBarProps) => {
  const [query, setQuery] = useState('')
  const [isFocused, setIsFocused] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [mode, setMode] = useState<'search' | 'chat'>('search')
  const [searchType, setSearchType] = useState<SearchType>('all')
  const [timeRange, setTimeRange] = useState<TimeRange>('')
  const [showFilters, setShowFilters] = useState(false)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const queryRef = useRef('')
  const modeRef = useRef<'search' | 'chat'>('search')

  const { addSearchHistory } = useSettings()

  useEffect(() => {
    queryRef.current = query
  }, [query])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    const savedPrefs =
      localStorage.getItem(SEARCH_PREFERENCES_STORAGE_KEY) ??
      localStorage.getItem('searchPreferences')
    if (!savedPrefs) {
      return
    }

    try {
      const prefs = JSON.parse(savedPrefs) as { searchType?: SearchType; timeRange?: TimeRange }
      if (prefs.searchType) setSearchType(prefs.searchType)
      if (prefs.timeRange !== undefined) setTimeRange(prefs.timeRange)
    } catch {
      // Ignore malformed preference payloads.
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(
      SEARCH_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        searchType,
        timeRange,
      })
    )
  }, [searchType, timeRange])

  useEffect(() => {
    if (query.length > 0 && query.length < 3) {
      setSuggestions(quickSuggestions.filter((item) => item.startsWith(query.toLowerCase())))
      return
    }
    setSuggestions([])
  }, [query])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSearchSubmit = (searchQuery: string): void => {
    const timestamp = new Date().toISOString()

    if (searchQuery.includes('.') || searchQuery.startsWith('http')) {
      const url = searchQuery.startsWith('http') ? searchQuery : `https://${searchQuery}`
      const urlObj = new URL(url)

      addSearchHistory({
        id: Date.now().toString(),
        query: searchQuery,
        url,
        favicon: `https://www.google.com/s2/favicons?domain=${urlObj.hostname}&sz=32`,
        title: searchQuery,
        type: 'direct',
        timestamp,
      })

      window.location.href = url
      return
    }

    addSearchHistory({
      id: Date.now().toString(),
      query: searchQuery,
      url: '#',
      favicon:
        'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%234285f4"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>',
      title: searchQuery,
      type: 'search',
      timestamp,
    })

    let enhancedQuery = searchQuery

    if (searchType !== 'all' && searchTypeConfig[searchType].operator) {
      enhancedQuery = `${enhancedQuery} ${searchTypeConfig[searchType].operator}`
    }

    const timeRangeOperator = getTimeRangeOperator(timeRange)
    if (timeRangeOperator) {
      enhancedQuery = `${enhancedQuery} ${timeRangeOperator}`
    }

    if (window.chrome?.search?.query) {
      if (searchType === 'images') {
        window.location.href = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(searchQuery)}`
        return
      }
      if (searchType === 'news') {
        window.location.href = `https://news.google.com/search?q=${encodeURIComponent(searchQuery)}`
        return
      }
      if (searchType === 'maps') {
        window.location.href = `https://maps.google.com/maps?q=${encodeURIComponent(searchQuery)}`
        return
      }
      if (searchType === 'shopping') {
        window.location.href = `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(searchQuery)}`
        return
      }

      window.chrome.search.query({
        text: enhancedQuery,
        disposition: 'CURRENT_TAB',
      })
      return
    }

    window.location.href = `https://www.google.com/search?q=${encodeURIComponent(enhancedQuery)}`
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()

    if (mode === 'chat') {
      onOpenChatWorkspace?.({
        prompt: query.trim() || undefined,
      })
      return
    }

    const searchQuery = query.trim()
    if (!searchQuery) {
      return
    }

    handleSearchSubmit(searchQuery)
  }

  const toggleMode = useCallback((): void => {
    const nextMode = modeRef.current === 'search' ? 'chat' : 'search'
    modeRef.current = nextMode
    setMode(nextMode)

    if (nextMode === 'chat') {
      const prompt = queryRef.current.trim()
      onOpenChatWorkspace?.({
        prompt: prompt || undefined,
      })
    }
  }, [onOpenChatWorkspace])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        toggleMode()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleMode])

  return (
    <div
      ref={containerRef}
      className={`search-container ${isFocused ? 'focused' : ''} ${mode}`}
      data-e2e="search-container"
    >
      <form className="search-form" onSubmit={handleSubmit}>
        <div className="search-input-wrapper">
          <button
            type="button"
            className={`mode-toggle ${mode}`}
            data-e2e="search-mode-toggle"
            aria-label={mode === 'search' ? 'Switch to chat mode' : 'Switch to search mode'}
            onClick={toggleMode}
            title={mode === 'search' ? 'Switch to Chat (⌘K)' : 'Switch to Search (⌘K)'}
          >
            {mode === 'search' ? (
              <Search className="icon-lucide" size={18} />
            ) : (
              <Sparkles className="icon-lucide sparkle-icon" size={18} />
            )}
          </button>

          <input
            ref={inputRef}
            type="text"
            placeholder={
              mode === 'chat' ? 'Press Enter to open chat workspace...' : 'Search the web...'
            }
            value={query}
            className="search-input"
            data-e2e="search-input"
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              window.setTimeout(() => setIsFocused(false), 150)
            }}
          />

          {mode === 'chat' ? <div className="search-input-hint">AI Assistant</div> : null}

          {mode === 'search' ? (
            <button
              type="button"
              className={`filter-toggle ${showFilters ? 'active' : ''}`}
              data-e2e="search-filter-toggle"
              aria-label="Toggle search filters"
              onClick={() => setShowFilters((previous) => !previous)}
            >
              <Filter className="icon-lucide" size={16} />
            </button>
          ) : null}
        </div>

        {mode === 'search' && showFilters ? (
          <div className="search-filters" data-e2e="search-filters">
            <div className="filter-group">
              <label className="filter-label">Type:</label>
              <div className="filter-options">
                {Object.entries(searchTypeConfig).map(([key, config]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-option ${searchType === key ? 'active' : ''}`}
                    data-e2e={`search-type-${key}`}
                    onClick={() => setSearchType(key as SearchType)}
                  >
                    {config.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <label className="filter-label">Time:</label>
              <div className="filter-options">
                {Object.entries(timeRangeConfig).map(([key, config]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-option ${timeRange === key ? 'active' : ''}`}
                    data-e2e={`search-time-${key || 'any'}`}
                    onClick={() => setTimeRange(key as TimeRange)}
                  >
                    {config.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {mode === 'search' && isFocused && suggestions.length > 0 ? (
          <div className="search-suggestions" data-e2e="search-suggestions">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="search-suggestion"
                data-e2e={`search-suggestion-${suggestion}`}
                onClick={() => {
                  setQuery(suggestion)
                  setSuggestions([])
                  inputRef.current?.focus()
                }}
              >
                <Search className="suggestion-icon" size={14} />
                <span>{suggestion}</span>
              </button>
            ))}
          </div>
        ) : null}
      </form>
    </div>
  )
}

export default SearchBar
