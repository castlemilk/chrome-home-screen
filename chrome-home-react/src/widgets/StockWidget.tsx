import {
  type CSSProperties,
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { ReactSortable } from 'react-sortablejs'
import { ParentSize } from '@visx/responsive'
import { LinePath, AreaClosed, Line } from '@visx/shape'
import { curveMonotoneX } from '@visx/curve'
import { scaleTime, scaleLinear } from '@visx/scale'
import { useTooltip, TooltipWithBounds, defaultStyles } from '@visx/tooltip'
import { localPoint } from '@visx/event'
import { bisector } from '@visx/vendor/d3-array'
import { Group } from '@visx/group'
import cacheService, { CacheConfig } from '../services/cache'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'

type StockChartPoint = {
  timestamp: number
  close: number
  high?: number | null
  low?: number | null
  open?: number | null
}

type StockRecord = {
  symbol: string
  price: number
  change: number
  changePercent: number
  previousClose?: number
  chartData: StockChartPoint[]
  error: boolean
}

type StockSuggestion = {
  symbol: string
  shortname?: string
  longname?: string
  exchDisp?: string
  quoteType?: string
}

type StockWatchlist = {
  id: string
  name: string
  symbols: string[]
}

type StockWidgetConfig = {
  symbols?: string[]
  watchlists?: StockWatchlist[]
  activeWatchlistId?: string
  interval?: string
  showSummary?: boolean
  showChart?: boolean
  refreshIntervalSec?: number
  [key: string]: unknown
}

type StockWidgetProps = {
  config: StockWidgetConfig
  onConfigUpdate: (nextConfig: StockWidgetConfig) => void
  onOpenConfig?: () => void
}

type StockWidgetVariantProps = StockWidgetProps & {
  variant: 'display' | 'config'
}

type SparklineProps = {
  data: StockChartPoint[]
  width: number
  height: number
  symbol: string
}

type IntervalOption = {
  value: string
  label: string
  range: string
}

type ResolvedStockWidgetConfig = {
  watchlists: StockWatchlist[]
  activeWatchlistId: string
  interval: string
  showSummary: boolean
  showChart: boolean
  refreshIntervalSec: number
}

const INTERVALS: IntervalOption[] = [
  { value: '1d', label: '1D', range: '1d' },
  { value: '5d', label: '5D', range: '5d' },
  { value: '1mo', label: '1M', range: '1mo' },
  { value: '3mo', label: '3M', range: '3mo' },
  { value: '6mo', label: '6M', range: '6mo' },
  { value: '1y', label: '1Y', range: '1y' },
]

const DEFAULT_REFRESH_INTERVAL_SEC = 60
const DEFAULT_WATCHLIST_ID = 'default'
const DEFAULT_WATCHLIST_NAME = 'Main'

function normalizeRefreshIntervalSec(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) {
    return DEFAULT_REFRESH_INTERVAL_SEC
  }
  return Math.min(600, Math.max(15, Math.round(parsed)))
}

const SELECTION_BADGE_STYLE: CSSProperties = {
  position: 'absolute',
  top: 20,
  background: 'rgba(0, 0, 0, 0.85)',
  padding: '6px 10px',
  borderRadius: '6px',
  fontSize: '12px',
  fontWeight: 700,
  pointerEvents: 'none',
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
  whiteSpace: 'nowrap',
  zIndex: 10,
}

const TOOLTIP_STYLE: CSSProperties = {
  ...defaultStyles,
  background: 'rgba(15, 15, 15, 0.95)',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  color: 'white',
  padding: '10px 12px',
  borderRadius: '8px',
  fontSize: '12px',
  pointerEvents: 'none',
  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
  minWidth: '120px',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
}

function normalizeSymbols(entries: unknown): string[] {
  if (!Array.isArray(entries)) {
    return []
  }

  const deduped = new Set<string>()
  entries.forEach((entry) => {
    if (typeof entry !== 'string') {
      return
    }

    const normalized = entry.trim().toUpperCase()
    if (normalized.length > 0) {
      deduped.add(normalized)
    }
  })

  return Array.from(deduped)
}

function getWatchlistFallbackName(index: number): string {
  return index === 0 ? DEFAULT_WATCHLIST_NAME : `Watchlist ${index + 1}`
}

function normalizeWatchlists(config: StockWidgetConfig): StockWatchlist[] {
  const providedWatchlists = Array.isArray(config.watchlists) ? config.watchlists : []
  const normalizedWatchlists: StockWatchlist[] = []
  const usedIds = new Set<string>()

  providedWatchlists.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      return
    }

    const idCandidate =
      typeof entry.id === 'string' && entry.id.trim().length > 0
        ? entry.id.trim()
        : `watchlist-${index + 1}`
    let nextId = idCandidate
    let duplicateIndex = 2

    while (usedIds.has(nextId)) {
      nextId = `${idCandidate}-${duplicateIndex}`
      duplicateIndex += 1
    }

    usedIds.add(nextId)

    normalizedWatchlists.push({
      id: nextId,
      name:
        typeof entry.name === 'string' && entry.name.trim().length > 0
          ? entry.name.trim()
          : getWatchlistFallbackName(index),
      symbols: normalizeSymbols(entry.symbols),
    })
  })

  if (normalizedWatchlists.length > 0) {
    return normalizedWatchlists
  }

  return [
    {
      id: DEFAULT_WATCHLIST_ID,
      name: DEFAULT_WATCHLIST_NAME,
      symbols: normalizeSymbols(config.symbols),
    },
  ]
}

function normalizeStockWidgetConfig(config: StockWidgetConfig): ResolvedStockWidgetConfig {
  const watchlists = normalizeWatchlists(config)
  const currentInterval =
    typeof config.interval === 'string' &&
    INTERVALS.some((interval) => interval.value === config.interval)
      ? config.interval
      : '1d'
  const activeWatchlistId =
    typeof config.activeWatchlistId === 'string' &&
    watchlists.some((watchlist) => watchlist.id === config.activeWatchlistId)
      ? config.activeWatchlistId
      : watchlists[0]?.id ?? DEFAULT_WATCHLIST_ID

  return {
    watchlists,
    activeWatchlistId,
    interval: currentInterval,
    showSummary: config.showSummary !== false,
    showChart: config.showChart !== false,
    refreshIntervalSec: normalizeRefreshIntervalSec(config.refreshIntervalSec),
  }
}

function createWatchlistId(): string {
  return `watchlist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function getNextWatchlistName(watchlists: StockWatchlist[]): string {
  const usedNames = new Set(watchlists.map((watchlist) => watchlist.name.trim().toLowerCase()))
  let nextIndex = watchlists.length + 1
  let candidate = `Watchlist ${nextIndex}`

  while (usedNames.has(candidate.toLowerCase())) {
    nextIndex += 1
    candidate = `Watchlist ${nextIndex}`
  }

  return candidate
}

const Sparkline = ({ data, width, height, symbol }: SparklineProps) => {
  const { tooltipData, tooltipLeft, tooltipTop, tooltipOpen, showTooltip, hideTooltip } =
    useTooltip<StockChartPoint>()

  const [selectionStart, setSelectionStart] = useState<Date | null>(null)
  const [selectionEnd, setSelectionEnd] = useState<Date | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [dragStartX, setDragStartX] = useState<number | null>(null)
  const [cursorX, setCursorX] = useState<number | null>(null)

  const getDate = useCallback((point: StockChartPoint) => new Date(point.timestamp * 1000), [])
  const getPrice = useCallback((point: StockChartPoint) => point.close, [])

  const dateScale = useMemo(
    () =>
      scaleTime({
        range: [0, width],
        domain: [getDate(data[0]), getDate(data[data.length - 1])],
      }),
    [data, getDate, width]
  )

  const priceScale = useMemo(() => {
    const prices = data.map(getPrice)
    const minPrice = Math.min(...prices)
    const maxPrice = Math.max(...prices)
    const padding = (maxPrice - minPrice) * 0.1

    return scaleLinear({
      range: [height, 0],
      domain: [minPrice - padding, maxPrice + padding],
      nice: true,
    })
  }, [data, getPrice, height])

  const bisectDate = useMemo(
    () => bisector<StockChartPoint, Date>((point) => getDate(point)).left,
    [getDate]
  )

  const selectionChange = useMemo(() => {
    if (!selectionStart || !selectionEnd || data.length === 0) {
      return null
    }

    const startIndex = bisectDate(data, selectionStart, 1)
    const endIndex = bisectDate(data, selectionEnd, 1)

    if (startIndex >= data.length || endIndex >= data.length) {
      return null
    }

    const startPrice = data[Math.max(0, startIndex - 1)]?.close ?? data[0]?.close
    const endPrice =
      data[Math.min(data.length - 1, endIndex)]?.close ?? data[data.length - 1]?.close
    if (!startPrice || !endPrice) {
      return null
    }

    return ((endPrice - startPrice) / startPrice) * 100
  }, [bisectDate, data, selectionEnd, selectionStart])

  const isPositive = data[data.length - 1].close >= data[0].close
  const color = isPositive ? '#10b981' : '#ef4444'
  const selectionColor = selectionChange !== null && selectionChange >= 0 ? '#10b981' : '#ef4444'

  const handleMouseDown = (event: MouseEvent<SVGRectElement>) => {
    const { x } = localPoint(event) || { x: 0 }
    setDragStartX(x)
    setIsDragging(true)
  }

  const handleMouseMove = (event: MouseEvent<SVGRectElement>) => {
    const { x } = localPoint(event) || { x: 0 }
    setCursorX(x)

    if (isDragging && dragStartX !== null) {
      const dragDistance = Math.abs(x - dragStartX)
      if (dragDistance <= 10) {
        return
      }

      if (!selectionStart) {
        setSelectionStart(dateScale.invert(dragStartX))
      }
      setSelectionEnd(dateScale.invert(x))
      hideTooltip()
      return
    }

    const x0 = dateScale.invert(x)
    const index = bisectDate(data, x0, 1)
    const leftPoint = data[index - 1]
    const rightPoint = data[index]
    let closest = leftPoint
    if (rightPoint && leftPoint) {
      closest =
        x0.valueOf() - getDate(leftPoint).valueOf() > getDate(rightPoint).valueOf() - x0.valueOf()
          ? rightPoint
          : leftPoint
    }

    if (!closest) {
      return
    }

    showTooltip({
      tooltipData: closest,
      tooltipLeft: x,
      tooltipTop: priceScale(getPrice(closest)),
    })
  }

  const handleMouseUp = () => {
    if (selectionStart && selectionEnd) {
      const startX = dateScale(selectionStart)
      const endX = dateScale(selectionEnd)
      if (Math.abs(endX - startX) < 10) {
        setSelectionStart(null)
        setSelectionEnd(null)
      }
    }

    setIsDragging(false)
    setDragStartX(null)
  }

  const handleMouseLeave = () => {
    setIsDragging(false)
    hideTooltip()
    setSelectionStart(null)
    setSelectionEnd(null)
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'visible' }}>
      <svg
        width={width}
        height={height}
        style={{ cursor: isDragging ? 'col-resize' : 'crosshair', display: 'block' }}
      >
        <defs>
          <linearGradient id={`gradient-${symbol}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <Group>
          <AreaClosed
            data={data}
            x={(point) => dateScale(getDate(point))}
            y={(point) => priceScale(getPrice(point))}
            yScale={priceScale}
            strokeWidth={0}
            fill={`url(#gradient-${symbol})`}
            curve={curveMonotoneX}
          />

          <LinePath
            data={data}
            x={(point) => dateScale(getDate(point))}
            y={(point) => priceScale(getPrice(point))}
            stroke={color}
            strokeWidth={2}
            strokeOpacity={0.8}
            curve={curveMonotoneX}
          />

          {selectionStart && selectionEnd
            ? (() => {
                const startIndex = bisectDate(data, selectionStart, 1)
                const endIndex = bisectDate(data, selectionEnd, 1)
                const selectedData = data.slice(
                  Math.max(0, startIndex - 1),
                  Math.min(data.length, endIndex + 1)
                )

                if (selectedData.length <= 1) {
                  return null
                }

                return (
                  <g>
                    <LinePath
                      data={selectedData}
                      x={(point) => dateScale(getDate(point))}
                      y={(point) => priceScale(getPrice(point))}
                      stroke={selectionColor}
                      strokeWidth={4}
                      strokeOpacity={1}
                      curve={curveMonotoneX}
                      pointerEvents="none"
                    />

                    <Line
                      from={{ x: dateScale(getDate(selectedData[0])), y: 0 }}
                      to={{ x: dateScale(getDate(selectedData[0])), y: height }}
                      stroke={selectionColor}
                      strokeWidth={2}
                      opacity={0.8}
                      pointerEvents="none"
                    />

                    <Line
                      from={{ x: dateScale(getDate(selectedData[selectedData.length - 1])), y: 0 }}
                      to={{
                        x: dateScale(getDate(selectedData[selectedData.length - 1])),
                        y: height,
                      }}
                      stroke={selectionColor}
                      strokeWidth={2}
                      opacity={0.8}
                      pointerEvents="none"
                    />

                    <circle
                      cx={dateScale(getDate(selectedData[0]))}
                      cy={priceScale(getPrice(selectedData[0]))}
                      r={5}
                      fill={selectionColor}
                      stroke="white"
                      strokeWidth={2}
                      pointerEvents="none"
                    />

                    <circle
                      cx={dateScale(getDate(selectedData[selectedData.length - 1]))}
                      cy={priceScale(getPrice(selectedData[selectedData.length - 1]))}
                      r={5}
                      fill={selectionColor}
                      stroke="white"
                      strokeWidth={2}
                      pointerEvents="none"
                    />
                  </g>
                )
              })()
            : null}

          <rect
            width={width}
            height={height}
            fill="transparent"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            style={{ cursor: isDragging ? 'col-resize' : 'crosshair' }}
          />

          {tooltipData && tooltipOpen && !isDragging ? (
            <g>
              <Line
                from={{ x: tooltipLeft, y: 0 }}
                to={{ x: tooltipLeft, y: height }}
                stroke={color}
                strokeWidth={1}
                pointerEvents="none"
                strokeDasharray="2,2"
                opacity={0.5}
              />
              <circle
                cx={dateScale(getDate(tooltipData))}
                cy={priceScale(getPrice(tooltipData))}
                r={4}
                fill={color}
                stroke="white"
                strokeWidth={2}
                style={{ pointerEvents: 'none' }}
              />
            </g>
          ) : null}
        </Group>
      </svg>

      {selectionChange !== null &&
      selectionStart &&
      selectionEnd &&
      Math.abs(dateScale(selectionEnd) - dateScale(selectionStart)) > 5 &&
      cursorX !== null ? (
        <div
          style={{
            ...SELECTION_BADGE_STYLE,
            left: cursorX + 15,
            color: selectionColor,
          }}
        >
          {selectionChange >= 0 ? '+' : ''}
          {selectionChange.toFixed(2)}%
        </div>
      ) : null}

      {tooltipOpen && tooltipData && !isDragging ? (
        <TooltipWithBounds
          top={tooltipTop - 12}
          left={tooltipLeft}
          style={TOOLTIP_STYLE}
          offsetLeft={12}
          offsetTop={12}
        >
          <div
            style={{
              fontWeight: 700,
              fontSize: '14px',
              marginBottom: '4px',
              color: '#ffffff',
            }}
          >
            ${getPrice(tooltipData).toFixed(2)}
          </div>
          <div
            style={{
              fontSize: '11px',
              opacity: 0.8,
              color: 'rgba(255, 255, 255, 0.8)',
            }}
          >
            {(() => {
              const date = new Date(tooltipData.timestamp * 1000)
              const time = date.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
              })
              const day = date.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })
              return `${day} · ${time}`
            })()}
          </div>
        </TooltipWithBounds>
      ) : null}
    </div>
  )
}

const StockWidget = ({ config, onConfigUpdate, onOpenConfig, variant }: StockWidgetVariantProps) => {
  const [stocks, setStocks] = useState<StockRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState<StockSuggestion[]>([])
  const searchTimeoutRef = useRef<number | null>(null)
  const latestStocksRef = useRef<StockRecord[]>([])
  const requestSequenceRef = useRef(0)

  const resolvedConfig = useMemo(() => normalizeStockWidgetConfig(config), [config])
  const { watchlists, activeWatchlistId, interval: currentInterval, showSummary, showChart } =
    resolvedConfig
  const activeInterval = useMemo(
    () => INTERVALS.find((interval) => interval.value === currentInterval) || INTERVALS[0],
    [currentInterval]
  )
  const refreshIntervalSec = resolvedConfig.refreshIntervalSec
  const activeWatchlist = useMemo(
    () =>
      watchlists.find((watchlist) => watchlist.id === activeWatchlistId) ??
      watchlists[0] ?? {
        id: DEFAULT_WATCHLIST_ID,
        name: DEFAULT_WATCHLIST_NAME,
        symbols: [],
      },
    [activeWatchlistId, watchlists]
  )
  const symbols = activeWatchlist.symbols
  const showWatchlistSelector = watchlists.length > 1
  const showSummaryBar = showSummary || showWatchlistSelector
  const symbolCountLabel = `${symbols.length} ${symbols.length === 1 ? 'symbol' : 'symbols'}`

  useEffect(() => {
    latestStocksRef.current = stocks
  }, [stocks])

  const commitConfig = useCallback(
    (nextPartial: Partial<ResolvedStockWidgetConfig>) => {
      const nextWatchlists = nextPartial.watchlists ?? watchlists
      const nextActiveWatchlist =
        nextWatchlists.find(
          (watchlist) => watchlist.id === (nextPartial.activeWatchlistId ?? activeWatchlistId)
        ) ?? nextWatchlists[0] ?? {
          id: DEFAULT_WATCHLIST_ID,
          name: DEFAULT_WATCHLIST_NAME,
          symbols: [],
        }

      onConfigUpdate({
        ...config,
        watchlists: nextWatchlists,
        activeWatchlistId: nextActiveWatchlist.id,
        symbols: nextActiveWatchlist.symbols,
        interval: nextPartial.interval ?? currentInterval,
        showSummary: nextPartial.showSummary ?? showSummary,
        showChart: nextPartial.showChart ?? showChart,
        refreshIntervalSec: nextPartial.refreshIntervalSec ?? refreshIntervalSec,
      })
    },
    [
      activeWatchlistId,
      config,
      currentInterval,
      onConfigUpdate,
      refreshIntervalSec,
      showChart,
      showSummary,
      watchlists,
    ]
  )

  const updateActiveWatchlist = useCallback(
    (updates: Partial<StockWatchlist>) => {
      const nextWatchlists = watchlists.map((watchlist) => {
        if (watchlist.id !== activeWatchlist.id) {
          return watchlist
        }

        return {
          ...watchlist,
          ...updates,
          name:
            typeof updates.name === 'string' && updates.name.trim().length > 0
              ? updates.name.trim()
              : watchlist.name,
          symbols: updates.symbols ? normalizeSymbols(updates.symbols) : watchlist.symbols,
        }
      })

      commitConfig({
        watchlists: nextWatchlists,
        activeWatchlistId: activeWatchlist.id,
      })
    },
    [activeWatchlist.id, commitConfig, watchlists]
  )

  const fetchStockData = useCallback(async () => {
    requestSequenceRef.current += 1
    const requestId = requestSequenceRef.current

    if (symbols.length === 0) {
      setStocks([])
      setLoading(false)
      setIsRefreshing(false)
      return
    }

    const canRefreshInPlace =
      latestStocksRef.current.length > 0 &&
      latestStocksRef.current.length === symbols.length &&
      latestStocksRef.current.every((stock, index) => stock.symbol === symbols[index])

    if (canRefreshInPlace) {
      setIsRefreshing(true)
    } else {
      setLoading(true)
      setIsRefreshing(false)
    }

    try {
      const stockData = await Promise.all(
        symbols.map(async (symbol) => {
          try {
            const interval =
              activeInterval.value === '1d' ? '5m' : activeInterval.value === '5d' ? '30m' : '1d'

            const now = new Date()
            const isMarketHours =
              now.getDay() !== 0 && now.getDay() !== 6 && now.getHours() >= 9 && now.getHours() < 16
            const maxAge = isMarketHours ? CacheConfig.STOCKS.maxAge : 15 * 60 * 1000

            const data = await cacheService.fetchWithCache(
              `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`,
              {
                params: {
                  interval,
                  range: activeInterval.range,
                },
                maxAge,
              }
            )

            if (data.chart && data.chart.result && data.chart.result[0]) {
              const result = data.chart.result[0]
              const quote = result.indicators.quote[0]
              const meta = result.meta
              const timestamps = result.timestamp

              const currentPrice = meta.regularMarketPrice || quote.close[quote.close.length - 1]
              const previousClose = meta.previousClose || meta.chartPreviousClose
              const change = currentPrice - previousClose
              const changePercent = (change / previousClose) * 100

              const chartData = timestamps
                .map((timestamp: number, index: number) => ({
                  timestamp,
                  close: quote.close[index],
                  high: quote.high[index],
                  low: quote.low[index],
                  open: quote.open[index],
                }))
                .filter(
                  (point: StockChartPoint) =>
                    typeof point.close === 'number' && Number.isFinite(point.close)
                )
                .map((point: StockChartPoint) => ({
                  ...point,
                  close: Number(point.close),
                }))

              return {
                symbol,
                price: currentPrice,
                change,
                changePercent,
                previousClose,
                chartData,
                error: false,
              } satisfies StockRecord
            }

            return {
              symbol,
              price: 0,
              change: 0,
              changePercent: 0,
              chartData: [],
              error: true,
            } satisfies StockRecord
          } catch (error) {
            console.error(`Error fetching ${symbol}:`, error)
            return {
              symbol,
              price: 0,
              change: 0,
              changePercent: 0,
              chartData: [],
              error: true,
            } satisfies StockRecord
          }
        })
      )

      if (requestSequenceRef.current !== requestId) {
        return
      }

      setStocks(stockData)
    } catch (error) {
      if (requestSequenceRef.current !== requestId) {
        return
      }
      console.error('Stock fetch error:', error)
    } finally {
      if (requestSequenceRef.current === requestId) {
        setLoading(false)
        setIsRefreshing(false)
      }
    }
  }, [activeInterval.range, activeInterval.value, symbols])

  const searchStocks = useCallback(async (query: string) => {
    if (query.length < 1) {
      setSuggestions([])
      return
    }

    try {
      const response = await fetch(
        `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
          query
        )}&quotesCount=10&newsCount=0&listsCount=0&enableFuzzyQuery=false`
      )
      const data = await response.json()

      if (data.quotes && data.quotes.length > 0) {
        setSuggestions(
          data.quotes
            .filter(
              (quote: StockSuggestion) => quote.quoteType === 'EQUITY' || quote.quoteType === 'ETF'
            )
            .slice(0, 8)
        )
      } else {
        setSuggestions([])
      }
    } catch (error) {
      console.error('Stock search error:', error)
      setSuggestions([])
    }
  }, [])

  const handleSearchInput = useCallback(
    (value: string) => {
      setSearchQuery(value)

      if (searchTimeoutRef.current !== null) {
        window.clearTimeout(searchTimeoutRef.current)
      }

      searchTimeoutRef.current = window.setTimeout(() => {
        void searchStocks(value)
      }, 300)
    },
    [searchStocks]
  )

  const handleIntervalChange = useCallback(
    (newInterval: string) => {
      commitConfig({ interval: newInterval })
    },
    [commitConfig]
  )

  const handleWatchlistChange = useCallback(
    (nextWatchlistId: string) => {
      commitConfig({ activeWatchlistId: nextWatchlistId })
    },
    [commitConfig]
  )

  const addWatchlist = useCallback(() => {
    const nextWatchlist = {
      id: createWatchlistId(),
      name: getNextWatchlistName(watchlists),
      symbols: [],
    } satisfies StockWatchlist

    commitConfig({
      watchlists: [...watchlists, nextWatchlist],
      activeWatchlistId: nextWatchlist.id,
    })
  }, [commitConfig, watchlists])

  const removeActiveWatchlist = useCallback(() => {
    if (watchlists.length <= 1) {
      return
    }

    const activeIndex = watchlists.findIndex((watchlist) => watchlist.id === activeWatchlist.id)
    const nextWatchlists = watchlists.filter((watchlist) => watchlist.id !== activeWatchlist.id)
    const fallbackWatchlist = nextWatchlists[Math.max(0, activeIndex - 1)] ?? nextWatchlists[0]

    commitConfig({
      watchlists: nextWatchlists,
      activeWatchlistId: fallbackWatchlist?.id,
    })
  }, [activeWatchlist.id, commitConfig, watchlists])

  const addStockFromSearch = useCallback(
    (quote: StockSuggestion) => {
      const symbol = quote.symbol.trim().toUpperCase()
      if (!symbols.includes(symbol)) {
        updateActiveWatchlist({
          symbols: [...symbols, symbol],
        })
      }
      setSearchQuery('')
      setSuggestions([])
    },
    [symbols, updateActiveWatchlist]
  )

  const removeStock = useCallback(
    (symbol: string) => {
      updateActiveWatchlist({
        symbols: symbols.filter((entry) => entry !== symbol),
      })
    },
    [symbols, updateActiveWatchlist]
  )

  useEffect(() => {
    void fetchStockData()
    const intervalId = window.setInterval(() => {
      void fetchStockData()
    }, refreshIntervalSec * 1000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [fetchStockData, refreshIntervalSec])

  useEffect(
    () => () => {
      if (searchTimeoutRef.current !== null) {
        window.clearTimeout(searchTimeoutRef.current)
      }
    },
    []
  )

  const sortableStocks = useMemo(
    () => stocks.map((stock, index) => ({ ...stock, id: `${stock.symbol}-${index}` })),
    [stocks]
  )

  const sortableSymbols = useMemo(
    () => symbols.map((symbol, index) => ({ id: `${symbol}-${index}`, symbol })),
    [symbols]
  )

  if (variant === 'config') {
    return (
      <WidgetConfigLayout
        title="Stocks"
        description="Manage watchlists, chart interval, and auto-refresh behavior."
      >
        <WidgetConfigSection
          title="Watchlists"
          description="Create named watchlists and decide which symbols belong to each one."
        >
          <div className="stock-watchlist-toolbar">
            <div className="stock-watchlist-tabs stock-watchlist-tabs-config" role="tablist" aria-label="Watchlists">
              {watchlists.map((watchlist) => (
                <button
                  key={watchlist.id}
                  type="button"
                  role="tab"
                  aria-selected={watchlist.id === activeWatchlist.id}
                  className={`stock-watchlist-tab stock-watchlist-tab-config ${watchlist.id === activeWatchlist.id ? 'active' : ''}`}
                  onClick={() => handleWatchlistChange(watchlist.id)}
                >
                  {watchlist.name}
                </button>
              ))}
            </div>
            <button type="button" className="config-button" onClick={addWatchlist}>
              Add Watchlist
            </button>
          </div>

          <div className="stock-watchlist-name-row">
            <div className="stock-watchlist-name-field">
              <label className="config-label" htmlFor="stock-watchlist-name">
                Watchlist Name
              </label>
              <input
                id="stock-watchlist-name"
                className="config-input"
                type="text"
                value={activeWatchlist.name}
                onChange={(event) => updateActiveWatchlist({ name: event.target.value })}
              />
            </div>
            <button
              type="button"
              className="config-button danger"
              onClick={removeActiveWatchlist}
              disabled={watchlists.length <= 1}
            >
              Delete Watchlist
            </button>
          </div>

          <label className="config-label">{activeWatchlist.name} Symbols</label>
          <ReactSortable
            list={sortableSymbols}
            setList={(newList) => {
              const reordered = newList.map((item) => item.symbol)
              updateActiveWatchlist({ symbols: reordered })
            }}
            animation={200}
            className="stock-symbols-list"
            ghostClass="stock-ghost"
            dragClass="stock-drag"
          >
            {symbols.map((symbol, index) => (
              <div
                key={`${symbol}-${index}`}
                className="stock-symbol-item draggable"
                data-id={`${symbol}-${index}`}
              >
                <span>{symbol}</span>
                <button
                  type="button"
                  className="stock-remove-btn"
                  aria-label={`Remove ${symbol}`}
                  onClick={() => removeStock(symbol)}
                >
                  ×
                </button>
              </div>
            ))}
          </ReactSortable>

          <div className="stock-search-container">
            <input
              type="text"
              className="config-input"
              placeholder="Search stocks..."
              value={searchQuery}
              onChange={(event) => handleSearchInput(event.target.value)}
            />
            {suggestions.length > 0 ? (
              <div className="stock-suggestions">
                {suggestions.map((quote) => (
                  <button
                    type="button"
                    key={quote.symbol}
                    className="stock-suggestion"
                    onClick={() => addStockFromSearch(quote)}
                  >
                    <div className="stock-suggestion-symbol">{quote.symbol}</div>
                    <div className="stock-suggestion-name">{quote.shortname || quote.longname}</div>
                    <div className="stock-suggestion-type">{quote.exchDisp}</div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </WidgetConfigSection>

        <WidgetConfigSection title="Chart">
          <label className="config-label">Chart Interval</label>
          <div className="interval-selector">
            {INTERVALS.map((interval) => (
              <button
                key={interval.value}
                type="button"
                className={`interval-btn ${currentInterval === interval.value ? 'active' : ''}`}
                onClick={() => handleIntervalChange(interval.value)}
              >
                {interval.label}
              </button>
            ))}
          </div>
          <WidgetConfigToggle
            label="Show symbol count"
            description="Display the active watchlist symbol count above the list."
            checked={showSummary}
            onChange={(checked) => commitConfig({ showSummary: checked })}
          />
          <WidgetConfigToggle
            label="Show sparkline charts"
            description="Hide mini charts for a cleaner compact list."
            checked={showChart}
            onChange={(checked) => commitConfig({ showChart: checked })}
          />
        </WidgetConfigSection>

        <WidgetConfigSection title="Refresh">
          <label className="config-label" htmlFor="stock-refresh-seconds">
            Auto-refresh every (seconds)
          </label>
          <input
            id="stock-refresh-seconds"
            className="config-input"
            type="number"
            min={15}
            max={600}
            value={refreshIntervalSec}
            onChange={(event) =>
              commitConfig({
                refreshIntervalSec: normalizeRefreshIntervalSec(event.target.value),
              })
            }
          />
        </WidgetConfigSection>
      </WidgetConfigLayout>
    )
  }

  if (loading) {
    return (
      <div className="stock-widget" aria-busy="true">
        <div className="stock-loading">Loading stocks...</div>
      </div>
    )
  }

  if (stocks.length === 0) {
    return (
      <div className="stock-widget">
        {showSummaryBar ? (
          <div className="stock-summary-bar">
            {showWatchlistSelector ? (
              <div className="stock-watchlist-tabs stock-watchlist-tabs-display" role="tablist" aria-label="Watchlists">
                {watchlists.map((watchlist) => (
                  <button
                    key={watchlist.id}
                    type="button"
                    role="tab"
                    aria-selected={watchlist.id === activeWatchlist.id}
                    className={`stock-watchlist-tab stock-watchlist-tab-display ${watchlist.id === activeWatchlist.id ? 'active' : ''}`}
                    onClick={() => handleWatchlistChange(watchlist.id)}
                  >
                    <span className="stock-watchlist-tab-label">{watchlist.name}</span>
                    <span className="stock-watchlist-tab-meta">{watchlist.symbols.length}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {showSummary ? <div className="stock-summary-count">{symbolCountLabel}</div> : null}
          </div>
        ) : null}

        <div className="stock-empty stock-empty-state">
          <div className="stock-empty-title">This watchlist is empty</div>
          <div className="stock-empty-copy">
            Add symbols to {activeWatchlist.name} to start tracking quotes and charts.
          </div>
          {onOpenConfig ? (
            <button type="button" className="stock-empty-action" onClick={onOpenConfig}>
              Open Watchlist Settings
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="stock-widget" aria-busy={isRefreshing}>
      {showSummaryBar ? (
        <div className="stock-summary-bar">
          {showWatchlistSelector ? (
            <div className="stock-watchlist-tabs stock-watchlist-tabs-display" role="tablist" aria-label="Watchlists">
              {watchlists.map((watchlist) => (
                <button
                  key={watchlist.id}
                  type="button"
                  role="tab"
                  aria-selected={watchlist.id === activeWatchlist.id}
                  className={`stock-watchlist-tab stock-watchlist-tab-display ${watchlist.id === activeWatchlist.id ? 'active' : ''}`}
                  onClick={() => handleWatchlistChange(watchlist.id)}
                >
                  <span className="stock-watchlist-tab-label">{watchlist.name}</span>
                  <span className="stock-watchlist-tab-meta">{watchlist.symbols.length}</span>
                </button>
              ))}
            </div>
          ) : null}
          {showSummary ? <div className="stock-summary-count">{symbolCountLabel}</div> : null}
        </div>
      ) : null}

      <div className="stock-interval-header">
        {INTERVALS.map((interval) => (
          <button
            type="button"
            key={interval.value}
            className={`interval-btn ${currentInterval === interval.value ? 'active' : ''}`}
            onClick={() => handleIntervalChange(interval.value)}
          >
            {interval.label}
          </button>
        ))}
      </div>

      <ReactSortable
        list={sortableStocks}
        setList={(newList) => {
          const reorderedSymbols = newList.map((item) => item.symbol)
          updateActiveWatchlist({ symbols: reorderedSymbols })
        }}
        animation={200}
        className="stock-list"
        ghostClass="stock-ghost"
        dragClass="stock-drag"
      >
        {stocks.map((stock, index) => {
          if (stock.error) {
            return (
              <div
                key={`${stock.symbol}-${index}`}
                className="stock-item error draggable"
                data-id={`${stock.symbol}-${index}`}
              >
                <div className="stock-info">
                  <div className="stock-symbol">{stock.symbol}</div>
                  <div className="stock-error">Unable to load</div>
                </div>
              </div>
            )
          }

          const isPositive = stock.change > 0
          const isNegative = stock.change < 0

          return (
            <div
              key={`${stock.symbol}-${index}`}
              className="stock-item draggable"
              data-id={`${stock.symbol}-${index}`}
            >
              <div className="stock-main">
                <div className="stock-info">
                  <div className="stock-symbol">{stock.symbol}</div>
                  <div className="stock-price">${stock.price.toFixed(2)}</div>
                </div>
                <div
                  className={`stock-change ${isPositive ? 'positive' : isNegative ? 'negative' : 'neutral'}`}
                >
                  <div className="stock-change-icon">
                    {isPositive ? (
                      <TrendingUp size={16} />
                    ) : isNegative ? (
                      <TrendingDown size={16} />
                    ) : (
                      <Minus size={16} />
                    )}
                  </div>
                  <div className="stock-change-values">
                    <div className="stock-change-amount">
                      {isPositive ? '+' : ''}
                      {stock.change.toFixed(2)}
                    </div>
                    <div className="stock-change-percent">
                      ({isPositive ? '+' : ''}
                      {stock.changePercent.toFixed(2)}%)
                    </div>
                  </div>
                </div>
              </div>
              {showChart && stock.chartData && stock.chartData.length > 0 ? (
                <div className="stock-chart">
                  <ParentSize>
                    {({ width, height }) => (
                      <Sparkline
                        data={stock.chartData}
                        width={width}
                        height={height || 50}
                        symbol={stock.symbol}
                      />
                    )}
                  </ParentSize>
                </div>
              ) : null}
            </div>
          )
        })}
      </ReactSortable>
    </div>
  )
}

export const StockWidgetDisplay = (props: StockWidgetProps) => {
  return <StockWidget {...props} variant="display" />
}

export const StockWidgetConfig = (props: StockWidgetProps) => {
  return <StockWidget {...props} variant="config" />
}

export default StockWidgetDisplay
