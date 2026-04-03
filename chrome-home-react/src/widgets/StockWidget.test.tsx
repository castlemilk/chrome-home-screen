import { useState, type ReactNode } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StockWidgetDisplay } from './StockWidget'
import cacheService from '../services/cache'

vi.mock('react-sortablejs', () => ({
  ReactSortable: ({
    children,
    className,
  }: {
    children: ReactNode
    className?: string
  }) => <div className={className}>{children}</div>,
}))

vi.mock('../services/cache', () => ({
  default: {
    fetchWithCache: vi.fn(),
  },
  CacheConfig: {
    STOCKS: {
      maxAge: 60_000,
    },
  },
}))

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

type StockWidgetTestConfig = {
  symbols?: string[]
  watchlists?: Array<{
    id: string
    name: string
    symbols: string[]
  }>
  activeWatchlistId?: string
  interval: string
  showSummary: boolean
  showChart: boolean
  refreshIntervalSec?: number
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function buildChartResponse(symbol: string, prices: number[]) {
  return {
    chart: {
      result: [
        {
          meta: {
            regularMarketPrice: prices[prices.length - 1],
            previousClose: prices[0],
          },
          timestamp: prices.map((_, index) => 1_700_000_000 + index * 60),
          indicators: {
            quote: [
              {
                close: prices,
                high: prices,
                low: prices,
                open: prices,
              },
            ],
          },
          symbol,
        },
      ],
    },
  }
}

function StockWidgetHarness({ initialConfig }: { initialConfig: StockWidgetTestConfig }) {
  const [config, setConfig] = useState(initialConfig)
  return <StockWidgetDisplay config={config} onConfigUpdate={setConfig} />
}

describe('StockWidget', () => {
  const mockedFetchWithCache = vi.mocked(cacheService.fetchWithCache)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the symbol count without the redundant watchlist title', async () => {
    mockedFetchWithCache.mockResolvedValue(buildChartResponse('AAPL', [100, 101, 103]))

    render(
      <StockWidgetHarness
        initialConfig={{
          symbols: ['AAPL'],
          interval: '1d',
          showSummary: true,
          showChart: false,
        }}
      />
    )

    expect(screen.getByText('Loading stocks...')).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText('$103.00')).toBeInTheDocument())

    expect(screen.getByText('1 symbol')).toBeInTheDocument()
    expect(screen.queryByText('Watchlist')).not.toBeInTheDocument()
  })

  it('keeps existing stocks visible while refreshing after an interval change', async () => {
    const oneMonthResponse = createDeferred<ReturnType<typeof buildChartResponse>>()

    mockedFetchWithCache.mockImplementation(async (_url, options) => {
      const range = options?.params?.range

      if (range === '1d') {
        return buildChartResponse('AAPL', [100, 101, 101])
      }

      if (range === '1mo') {
        return oneMonthResponse.promise
      }

      throw new Error(`Unexpected range: ${String(range)}`)
    })

    render(
      <StockWidgetHarness
        initialConfig={{
          symbols: ['AAPL'],
          interval: '1d',
          showSummary: true,
          showChart: false,
        }}
      />
    )

    await waitFor(() => expect(screen.getByText('$101.00')).toBeInTheDocument())

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '1M' }))

    expect(screen.getByRole('button', { name: '1M' })).toHaveClass('active')
    expect(screen.getByText('$101.00')).toBeInTheDocument()
    expect(screen.queryByText('Loading stocks...')).not.toBeInTheDocument()

    oneMonthResponse.resolve(buildChartResponse('AAPL', [100, 106, 110]))

    await waitFor(() => expect(screen.getByText('$110.00')).toBeInTheDocument())
    expect(mockedFetchWithCache).toHaveBeenCalledWith(
      'https://query1.finance.yahoo.com/v8/finance/chart/AAPL',
      expect.objectContaining({
        params: {
          interval: '1d',
          range: '1mo',
        },
      })
    )
  })

  it('renders tab buttons when multiple watchlists are configured', async () => {
    mockedFetchWithCache.mockImplementation(async (url) => {
      if (url.includes('/AAPL')) {
        return buildChartResponse('AAPL', [100, 102, 103])
      }

      return buildChartResponse('TSLA', [250, 252, 255])
    })

    render(
      <StockWidgetHarness
        initialConfig={{
          watchlists: [
            { id: 'main', name: 'Main', symbols: ['AAPL'] },
            { id: 'growth', name: 'Growth', symbols: ['TSLA'] },
          ],
          activeWatchlistId: 'main',
          symbols: ['AAPL'],
          interval: '1d',
          showSummary: false,
          showChart: false,
        }}
      />
    )

    await waitFor(() => expect(screen.getByText('$103.00')).toBeInTheDocument())

    const user = userEvent.setup()
    const tablist = screen.getByRole('tablist', { name: 'Watchlists' })
    const growthTab = within(tablist).getByRole('tab', { name: /Growth/ })

    expect(growthTab).toBeInTheDocument()
    await user.click(growthTab)
    await waitFor(() => expect(screen.getByText('$255.00')).toBeInTheDocument())
  })

  it('surfaces an action to open settings when the active watchlist is empty', async () => {
    const onOpenConfig = vi.fn()

    render(
      <StockWidgetDisplay
        config={{
          watchlists: [
            { id: 'main', name: 'Main', symbols: ['AAPL'] },
            { id: 'growth', name: 'Growth', symbols: [] },
          ],
          activeWatchlistId: 'growth',
          interval: '1d',
          showSummary: true,
          showChart: false,
        }}
        onConfigUpdate={vi.fn()}
        onOpenConfig={onOpenConfig}
      />
    )

    await waitFor(() => expect(screen.getByText('This watchlist is empty')).toBeInTheDocument())

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Open Watchlist Settings' }))

    expect(onOpenConfig).toHaveBeenCalledTimes(1)
  })
})
