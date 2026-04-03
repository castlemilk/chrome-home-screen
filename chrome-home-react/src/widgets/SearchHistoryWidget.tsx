import { type ReactNode, useMemo, useState } from 'react'
import {
  Clock,
  X,
  Trash2,
  ExternalLink,
  Search,
  Globe,
  Image,
  FileText,
  Video,
  ShoppingBag,
} from 'lucide-react'
import { useSettings, type SearchHistoryItem } from '../contexts/SettingsContext'
import type { WidgetBaseRenderProps } from './registry'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'

type SearchHistoryWidgetConfig = {
  displayLimit?: number
  showTypeBadges?: boolean
  showTimestamps?: boolean
  allowDelete?: boolean
}

type SearchHistoryWidgetProps = Pick<
  WidgetBaseRenderProps,
  'config' | 'onConfigUpdate' | 'onItemClick'
>

function getTypeIcon(type?: string): ReactNode {
  switch (type) {
    case 'images':
      return <Image size={14} />
    case 'videos':
      return <Video size={14} />
    case 'news':
      return <FileText size={14} />
    case 'shopping':
      return <ShoppingBag size={14} />
    case 'sites':
      return <Globe size={14} />
    case 'direct':
      return <Globe size={14} />
    default:
      return <Search size={14} />
  }
}

function formatTime(timestamp?: string): string {
  if (!timestamp) {
    return 'Just now'
  }

  const date = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60_000) {
    return 'Just now'
  }

  if (diff < 3_600_000) {
    const minutes = Math.floor(diff / 60_000)
    return `${minutes}m ago`
  }

  if (diff < 86_400_000) {
    const hours = Math.floor(diff / 3_600_000)
    return `${hours}h ago`
  }

  if (diff < 604_800_000) {
    const days = Math.floor(diff / 86_400_000)
    return `${days}d ago`
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function normalizeSearchHistoryConfig(
  config: Record<string, unknown>
): Required<SearchHistoryWidgetConfig> {
  const rawLimit = Number(config.displayLimit || 10)
  const displayLimit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(5, rawLimit)) : 10

  return {
    displayLimit,
    showTypeBadges: config.showTypeBadges !== false,
    showTimestamps: config.showTimestamps !== false,
    allowDelete: config.allowDelete !== false,
  }
}

function openHistoryItem(item: SearchHistoryItem, onItemClick?: (item: unknown) => void): void {
  if (item.type === 'chat' && onItemClick) {
    onItemClick(item)
    return
  }

  if (item.url === '#' && item.query) {
    if (window.chrome?.search?.query) {
      window.chrome.search.query({
        text: item.query,
        disposition: 'CURRENT_TAB',
      })
      return
    }

    window.location.href = `https://www.google.com/search?q=${encodeURIComponent(item.query)}`
    return
  }

  if (item.url && item.url !== '#') {
    window.location.href = item.url
  }
}

export const SearchHistoryWidgetConfig = ({ config, onConfigUpdate }: SearchHistoryWidgetProps) => {
  const { searchHistory, clearSearchHistory } = useSettings()
  const [showConfirmClear, setShowConfirmClear] = useState(false)
  const resolved = useMemo(() => normalizeSearchHistoryConfig(config), [config])

  const updateConfig = (partial: Partial<SearchHistoryWidgetConfig>) => {
    onConfigUpdate({
      ...config,
      ...partial,
    })
  }

  return (
    <WidgetConfigLayout
      title="Search History"
      description="Choose how many entries to show and which metadata appears in each row."
    >
      <WidgetConfigSection title="Display">
        <label className="config-label" htmlFor="history-limit-input">
          Items to show
        </label>
        <input
          id="history-limit-input"
          type="number"
          className="config-input"
          value={resolved.displayLimit}
          onChange={(event) =>
            updateConfig({
              displayLimit: Math.min(50, Math.max(5, parseInt(event.target.value, 10) || 10)),
            })
          }
          min="5"
          max="50"
        />

        <WidgetConfigToggle
          label="Show search type badges"
          description="Display tags such as images, videos, and shopping."
          checked={resolved.showTypeBadges}
          onChange={(checked) => updateConfig({ showTypeBadges: checked })}
        />

        <WidgetConfigToggle
          label="Show timestamps"
          description="Display relative time for each history entry."
          checked={resolved.showTimestamps}
          onChange={(checked) => updateConfig({ showTimestamps: checked })}
        />

        <WidgetConfigToggle
          label="Allow deleting from widget"
          description="Show per-item delete buttons directly in the list."
          checked={resolved.allowDelete}
          onChange={(checked) => updateConfig({ allowDelete: checked })}
        />
      </WidgetConfigSection>

      <WidgetConfigSection title="History Management">
        <div className="history-stats">
          <p>{searchHistory.length} items in history</p>
        </div>
        {showConfirmClear ? (
          <div className="confirm-clear">
            <p>Are you sure you want to clear all history?</p>
            <div className="confirm-buttons">
              <button
                className="config-button danger"
                onClick={() => {
                  clearSearchHistory()
                  setShowConfirmClear(false)
                }}
              >
                Yes, Clear All
              </button>
              <button className="config-button" onClick={() => setShowConfirmClear(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button className="config-button danger" onClick={() => setShowConfirmClear(true)}>
            <Trash2 size={16} />
            Clear All History
          </button>
        )}
      </WidgetConfigSection>
    </WidgetConfigLayout>
  )
}

export const SearchHistoryWidgetDisplay = ({ config, onItemClick }: SearchHistoryWidgetProps) => {
  const { searchHistory, removeSearchHistoryItem } = useSettings()
  const resolved = useMemo(() => normalizeSearchHistoryConfig(config), [config])

  const displayItems = useMemo(
    () => searchHistory.slice(0, resolved.displayLimit),
    [resolved.displayLimit, searchHistory]
  )

  if (searchHistory.length === 0) {
    return (
      <div className="search-history-widget">
        <div className="history-empty">
          <Clock size={32} />
          <p>No search history yet</p>
          <p className="history-empty-hint">Your searches will appear here</p>
        </div>
      </div>
    )
  }

  return (
    <div className="search-history-widget">
      <div className="history-list">
        {displayItems.map((item, index) => (
          <div
            key={item.id ?? `${item.query ?? 'history-item'}-${item.timestamp ?? index}`}
            className="history-item clickable"
            onClick={() => openHistoryItem(item, onItemClick)}
            style={{ cursor: 'pointer' }}
          >
            <div className="history-favicon">
              <img
                src={item.favicon}
                alt=""
                loading="lazy"
                onError={(event) => {
                  const image = event.currentTarget
                  image.style.display = 'none'
                  const fallback = image.nextElementSibling as HTMLElement | null
                  if (fallback) {
                    fallback.style.display = 'flex'
                  }
                }}
              />
              <div className="favicon-fallback" style={{ display: 'none' }}>
                {getTypeIcon(item.type)}
              </div>
            </div>

            <div className="history-content">
              <div className="history-title">{item.title}</div>
              <div className="history-meta">
                {resolved.showTimestamps ? (
                  <span className="history-time">{formatTime(item.timestamp)}</span>
                ) : null}
                {resolved.showTypeBadges && item.type !== 'all' && item.type !== 'direct' ? (
                  <span className="history-type">
                    {getTypeIcon(item.type)}
                    <span>{item.type}</span>
                  </span>
                ) : null}
              </div>
            </div>

            <div className="history-actions">
              {item.type === 'chat' ? (
                <button
                  className="history-action"
                  onClick={(event) => {
                    event.stopPropagation()
                    if (onItemClick) {
                      onItemClick(item)
                    }
                  }}
                  title="Open Chat"
                >
                  <ExternalLink size={14} />
                </button>
              ) : item.url && item.url !== '#' ? (
                <a
                  href={item.url}
                  className="history-action"
                  title="Open"
                  onClick={(event) => event.stopPropagation()}
                >
                  <ExternalLink size={14} />
                </a>
              ) : null}
              {resolved.allowDelete ? (
                <button
                  className="history-action"
                  onClick={(event) => {
                    event.stopPropagation()
                    if (item.id) {
                      removeSearchHistoryItem(item.id)
                    }
                  }}
                  title="Remove"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {searchHistory.length > resolved.displayLimit ? (
        <div className="history-footer">
          <span className="history-more">
            +{searchHistory.length - resolved.displayLimit} more items
          </span>
        </div>
      ) : null}
    </div>
  )
}

export default SearchHistoryWidgetDisplay
