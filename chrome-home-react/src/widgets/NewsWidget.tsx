import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, Newspaper } from 'lucide-react'
import type { WidgetBaseRenderProps } from './registry'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'

type NewsTopic = 'top' | 'technology' | 'business' | 'science' | 'world'

type NewsItem = {
  id: string
  title: string
  url: string
  source: string
  publishedAt: string
}

type NewsWidgetConfig = {
  topic?: NewsTopic
  limit?: number
  openInNewTab?: boolean
  showSource?: boolean
}

type NewsWidgetProps = {
  config: WidgetBaseRenderProps['config']
  onConfigUpdate: WidgetBaseRenderProps['onConfigUpdate']
}

type NewsWidgetVariantProps = NewsWidgetProps & {
  variant: 'display' | 'config'
}

const TOPIC_OPTIONS: Array<{ value: NewsTopic; label: string }> = [
  { value: 'top', label: 'Top Stories' },
  { value: 'technology', label: 'Technology' },
  { value: 'business', label: 'Business' },
  { value: 'science', label: 'Science' },
  { value: 'world', label: 'World' },
]

const RSS_BY_TOPIC: Record<NewsTopic, string> = {
  top: 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en',
  technology:
    'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en',
  business:
    'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en',
  science: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-US&gl=US&ceid=US:en',
  world: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en',
}

const FALLBACK_NEWS: Record<NewsTopic, NewsItem[]> = {
  top: [
    {
      id: 'top-1',
      title: 'Global markets open mixed as investors assess inflation signals',
      url: 'https://www.reuters.com/world/',
      source: 'Reuters',
      publishedAt: '',
    },
    {
      id: 'top-2',
      title: 'Major cities expand transit plans to reduce commuter pressure',
      url: 'https://apnews.com/hub/world-news',
      source: 'AP',
      publishedAt: '',
    },
    {
      id: 'top-3',
      title: 'Climate resilience projects accelerate in coastal communities',
      url: 'https://www.bbc.com/news',
      source: 'BBC',
      publishedAt: '',
    },
  ],
  technology: [
    {
      id: 'tech-1',
      title: 'AI model releases focus on efficiency and real-time tooling',
      url: 'https://www.theverge.com/tech',
      source: 'The Verge',
      publishedAt: '',
    },
    {
      id: 'tech-2',
      title: 'Browser and extension security updates roll out this week',
      url: 'https://www.cnet.com/tech/',
      source: 'CNET',
      publishedAt: '',
    },
    {
      id: 'tech-3',
      title: 'Cloud providers announce new developer platform integrations',
      url: 'https://techcrunch.com/',
      source: 'TechCrunch',
      publishedAt: '',
    },
  ],
  business: [
    {
      id: 'biz-1',
      title: 'Consumer spending trends remain uneven across sectors',
      url: 'https://www.wsj.com/news/business',
      source: 'WSJ',
      publishedAt: '',
    },
    {
      id: 'biz-2',
      title: 'Logistics firms invest in automation to improve delivery times',
      url: 'https://www.ft.com/companies',
      source: 'Financial Times',
      publishedAt: '',
    },
    {
      id: 'biz-3',
      title: 'Small businesses adopt new digital payment workflows',
      url: 'https://www.bloomberg.com/business',
      source: 'Bloomberg',
      publishedAt: '',
    },
  ],
  science: [
    {
      id: 'science-1',
      title: 'Space observatories share fresh deep-field imagery updates',
      url: 'https://www.nasa.gov/news/all-news/',
      source: 'NASA',
      publishedAt: '',
    },
    {
      id: 'science-2',
      title: 'New battery research targets longer life and faster charging',
      url: 'https://www.sciencenews.org/',
      source: 'Science News',
      publishedAt: '',
    },
    {
      id: 'science-3',
      title: 'Marine ecosystems show recovery in protected zones',
      url: 'https://www.nature.com/news',
      source: 'Nature',
      publishedAt: '',
    },
  ],
  world: [
    {
      id: 'world-1',
      title: 'Regional talks continue on energy and supply chain cooperation',
      url: 'https://www.aljazeera.com/news/',
      source: 'Al Jazeera',
      publishedAt: '',
    },
    {
      id: 'world-2',
      title: 'Public infrastructure projects expand in multiple capitals',
      url: 'https://www.dw.com/en/top-stories/s-9097',
      source: 'DW',
      publishedAt: '',
    },
    {
      id: 'world-3',
      title: 'Cross-border education programs see renewed funding',
      url: 'https://www.reuters.com/world/',
      source: 'Reuters',
      publishedAt: '',
    },
  ],
}

function normalizeNewsConfig(config: WidgetBaseRenderProps['config']): Required<NewsWidgetConfig> {
  const topic = typeof config.topic === 'string' ? config.topic : 'top'
  const isKnownTopic = TOPIC_OPTIONS.some((entry) => entry.value === topic)
  const limit = Number(config.limit)

  return {
    topic: isKnownTopic ? (topic as NewsTopic) : 'top',
    limit: Number.isFinite(limit) ? Math.min(12, Math.max(3, Math.round(limit))) : 6,
    openInNewTab: config.openInNewTab !== false,
    showSource: config.showSource !== false,
  }
}

function parseFeed(xml: string): NewsItem[] {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xml, 'application/xml')

  return Array.from(doc.querySelectorAll('item'))
    .map((node, index) => {
      const title = node.querySelector('title')?.textContent?.trim() ?? ''
      const link = node.querySelector('link')?.textContent?.trim() ?? ''
      const source = node.querySelector('source')?.textContent?.trim() ?? 'News'
      const pubDate = node.querySelector('pubDate')?.textContent?.trim() ?? ''

      return {
        id: `${title}-${index}`,
        title,
        url: link,
        source,
        publishedAt: pubDate,
      }
    })
    .filter((item) => item.title.length > 0 && item.url.length > 0)
}

function formatTimestamp(raw: string): string {
  if (!raw) {
    return ''
  }
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const NewsWidget = ({ config, onConfigUpdate, variant }: NewsWidgetVariantProps) => {
  const resolved = useMemo(() => normalizeNewsConfig(config), [config])
  const [items, setItems] = useState<NewsItem[]>(() => FALLBACK_NEWS[resolved.topic])
  const [loading, setLoading] = useState(true)
  const [usingFallback, setUsingFallback] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    const loadFeed = async () => {
      setLoading(true)
      setUsingFallback(false)

      try {
        const response = await fetch(RSS_BY_TOPIC[resolved.topic], {
          signal: controller.signal,
        })
        if (!response.ok) {
          throw new Error(`RSS request failed: ${response.status}`)
        }

        const xml = await response.text()
        const parsedItems = parseFeed(xml)
        if (parsedItems.length === 0) {
          throw new Error('RSS feed returned no items')
        }

        setItems(parsedItems)
      } catch (error) {
        if ((error as { name?: string }).name === 'AbortError') {
          return
        }
        setItems(FALLBACK_NEWS[resolved.topic])
        setUsingFallback(true)
      } finally {
        setLoading(false)
      }
    }

    void loadFeed()

    return () => controller.abort()
  }, [resolved.topic])

  const visibleItems = useMemo(() => items.slice(0, resolved.limit), [items, resolved.limit])

  const updateConfig = (partial: Partial<NewsWidgetConfig>) => {
    onConfigUpdate({
      ...config,
      ...partial,
    })
  }

  if (variant === 'config') {
    return (
      <WidgetConfigLayout
        title="News Settings"
        description="Choose which headlines appear and how links open."
      >
        <WidgetConfigSection title="Feed">
          <label className="config-label" htmlFor="news-topic-select">
            Topic
          </label>
          <select
            id="news-topic-select"
            className="config-select"
            value={resolved.topic}
            onChange={(event) => updateConfig({ topic: event.target.value as NewsTopic })}
          >
            {TOPIC_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <label className="config-label" htmlFor="news-limit-input">
            Headlines to show
          </label>
          <input
            id="news-limit-input"
            className="config-input"
            type="number"
            min={3}
            max={12}
            value={resolved.limit}
            onChange={(event) =>
              updateConfig({
                limit: Math.min(12, Math.max(3, Number(event.target.value) || 6)),
              })
            }
          />
        </WidgetConfigSection>

        <WidgetConfigSection title="Display">
          <WidgetConfigToggle
            label="Show source labels"
            description="Display publisher name and publish date under each headline."
            checked={resolved.showSource}
            onChange={(checked) => updateConfig({ showSource: checked })}
          />
          <WidgetConfigToggle
            label="Open links in a new tab"
            description="Keep your current dashboard in place while reading."
            checked={resolved.openInNewTab}
            onChange={(checked) => updateConfig({ openInNewTab: checked })}
          />
        </WidgetConfigSection>
      </WidgetConfigLayout>
    )
  }

  if (loading) {
    return (
      <div className="news-widget">
        <div className="news-empty">Loading headlines...</div>
      </div>
    )
  }

  return (
    <div className="news-widget">
      <div className="news-header">
        <span className="news-title">
          <Newspaper size={14} />
          {TOPIC_OPTIONS.find((entry) => entry.value === resolved.topic)?.label}
        </span>
        {usingFallback ? <span className="news-badge">Fallback</span> : null}
      </div>

      <div className="news-list">
        {visibleItems.map((item) => (
          <button
            type="button"
            key={item.id}
            className="news-item"
            onClick={() => {
              if (resolved.openInNewTab) {
                window.open(item.url, '_blank', 'noopener,noreferrer')
                return
              }
              window.location.href = item.url
            }}
            aria-label={`Open article: ${item.title}`}
          >
            <span className="news-item-title">{item.title}</span>
            {resolved.showSource ? (
              <span className="news-item-meta">
                <span>{item.source}</span>
                {formatTimestamp(item.publishedAt) ? (
                  <span>{formatTimestamp(item.publishedAt)}</span>
                ) : null}
                <ExternalLink size={12} />
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  )
}

export const NewsWidgetDisplay = (props: NewsWidgetProps) => {
  return <NewsWidget {...props} variant="display" />
}

export const NewsWidgetConfig = (props: NewsWidgetProps) => {
  return <NewsWidget {...props} variant="config" />
}

export default NewsWidgetDisplay
