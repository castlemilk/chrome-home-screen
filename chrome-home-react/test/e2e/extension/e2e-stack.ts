import type { BrowserContext, Page, Route } from '@playwright/test'

const STUB_REMOTE_IMAGE = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#081127" />
        <stop offset="100%" stop-color="#1c3f74" />
      </linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bg)" />
    <circle cx="220" cy="180" r="3" fill="#ffffff" />
    <circle cx="460" cy="120" r="2" fill="#dceaff" />
    <circle cx="910" cy="220" r="2.5" fill="#ffffff" />
    <circle cx="1270" cy="150" r="2" fill="#cbe0ff" />
  </svg>
`

function json(route: Route, payload: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(payload),
    headers: {
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    },
  })
}

function createStockSeries(basePrice: number): {
  timestamps: number[]
  close: number[]
  open: number[]
  high: number[]
  low: number[]
} {
  const now = Math.floor(Date.now() / 1000)
  const points = 12

  const timestamps: number[] = []
  const close: number[] = []
  const open: number[] = []
  const high: number[] = []
  const low: number[] = []

  for (let index = 0; index < points; index += 1) {
    const offset = (points - index) * 300
    const value = basePrice + index * 0.6
    timestamps.push(now - offset)
    close.push(Number(value.toFixed(2)))
    open.push(Number((value - 0.25).toFixed(2)))
    high.push(Number((value + 0.4).toFixed(2)))
    low.push(Number((value - 0.6).toFixed(2)))
  }

  return { timestamps, close, open, high, low }
}

function stubStockPrice(symbol: string): number {
  const map: Record<string, number> = {
    AAPL: 214,
    GOOGL: 167,
    MSFT: 426,
    TSLA: 262,
    NVDA: 887,
  }

  return map[symbol.toUpperCase()] ?? 120
}

function createWeatherPayload(locationLabel: string) {
  const now = Date.now()

  return {
    current: {
      temperature: { degrees: 22 },
      feelsLikeTemperature: { degrees: 24 },
      weatherCondition: {
        type: 'PARTLY_CLOUDY',
        iconBaseUri: 'https://maps.gstatic.com/weather/v1/partly_cloudy',
        description: { text: 'Partly cloudy' },
      },
      relativeHumidity: 59,
      visibility: { distance: 10, unit: 'KILOMETERS' },
      wind: {
        speed: { value: 12, unit: 'KILOMETERS_PER_HOUR' },
        direction: { degrees: 45, cardinal: 'NE' },
      },
      uvIndex: 4,
      isDaytime: true,
      precipitation: {
        probability: { percent: 10, type: 'RAIN' },
      },
    },
    forecast: {
      hourly: Array.from({ length: 24 }, (_, idx) => ({
        timestamp: new Date(now + idx * 60 * 60 * 1000).toISOString(),
        temperature: { degrees: 18 + (idx % 6) },
        feelsLikeTemperature: { degrees: 18 + (idx % 6) },
        weatherCondition: {
          type: idx % 3 === 0 ? 'CLEAR' : 'PARTLY_CLOUDY',
          iconBaseUri: 'https://maps.gstatic.com/weather/v1/clear',
          description: { text: idx % 3 === 0 ? 'Clear' : 'Partly cloudy' },
        },
        precipitationProbability: { percent: idx % 2 === 0 ? 10 : 30 },
      })),
      daily: Array.from({ length: 5 }, (_, idx) => ({
        date: new Date(now + idx * 24 * 60 * 60 * 1000).toISOString(),
        maxTemperature: { degrees: 24 + idx },
        minTemperature: { degrees: 14 + idx },
        weatherCondition: {
          type: idx % 2 === 0 ? 'CLEAR' : 'LIGHT_RAIN',
          iconBaseUri: 'https://maps.gstatic.com/weather/v1/clear',
          description: { text: idx % 2 === 0 ? 'Clear' : 'Light rain' },
        },
        precipitationProbability: { percent: idx % 2 === 0 ? 10 : 40 },
      })),
    },
    location: locationLabel,
    lastUpdated: new Date(now).toISOString(),
  }
}

function formatOpenMeteoDateTime(date: Date): string {
  return date.toISOString().slice(0, 16)
}

function formatOpenMeteoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function createOpenMeteoForecastPayload() {
  const start = new Date()
  start.setMinutes(0, 0, 0)

  const hourlyTimes = Array.from({ length: 24 }, (_, idx) => {
    const next = new Date(start.getTime() + idx * 60 * 60 * 1000)
    return formatOpenMeteoDateTime(next)
  })

  const dailyTimes = Array.from({ length: 5 }, (_, idx) => {
    const next = new Date(start.getTime() + idx * 24 * 60 * 60 * 1000)
    return formatOpenMeteoDate(next)
  })

  return {
    current: {
      time: hourlyTimes[0],
      temperature_2m: 22.4,
      apparent_temperature: 23.1,
      relative_humidity_2m: 61,
      weather_code: 2,
      is_day: 1,
      wind_speed_10m: 14.5,
      wind_direction_10m: 135,
      wind_gusts_10m: 19.3,
      pressure_msl: 1015.2,
      cloud_cover: 38,
      precipitation: 0,
      showers: 0,
      snowfall: 0,
      visibility: 12000,
      uv_index: 5.4,
      dew_point_2m: 14.8,
    },
    hourly: {
      time: hourlyTimes,
      temperature_2m: hourlyTimes.map((_, idx) => 20 + (idx % 4)),
      apparent_temperature: hourlyTimes.map((_, idx) => 21 + (idx % 4)),
      relative_humidity_2m: hourlyTimes.map((_, idx) => 58 + (idx % 6)),
      weather_code: hourlyTimes.map((_, idx) => (idx % 3 === 0 ? 0 : 2)),
      precipitation_probability: hourlyTimes.map((_, idx) => (idx % 2 === 0 ? 10 : 30)),
      wind_speed_10m: hourlyTimes.map((_, idx) => 12 + idx * 0.4),
      wind_direction_10m: hourlyTimes.map((_, idx) => 120 + idx * 3),
      wind_gusts_10m: hourlyTimes.map((_, idx) => 18 + idx * 0.5),
      pressure_msl: hourlyTimes.map((_, idx) => 1014 - idx * 0.2),
      visibility: hourlyTimes.map(() => 12000),
      cloud_cover: hourlyTimes.map((_, idx) => 30 + idx),
      uv_index: hourlyTimes.map((_, idx) => (idx < 6 ? 5 - idx * 0.4 : 0)),
      dew_point_2m: hourlyTimes.map((_, idx) => 13 + idx * 0.2),
    },
    daily: {
      time: dailyTimes,
      weather_code: [1, 2, 63, 0, 3],
      temperature_2m_max: [29, 28, 24, 27, 26],
      temperature_2m_min: [17, 16, 15, 16, 14],
      apparent_temperature_max: [30, 29, 25, 28, 27],
      apparent_temperature_min: [16, 15, 14, 15, 13],
      precipitation_probability_max: [10, 20, 70, 5, 15],
      wind_speed_10m_max: [18, 20, 22, 17, 19],
      wind_gusts_10m_max: [25, 28, 31, 24, 26],
      wind_direction_10m_dominant: [135, 150, 160, 120, 110],
      sunrise: dailyTimes.map((day) => `${day}T06:30`),
      sunset: dailyTimes.map((day) => `${day}T19:15`),
      uv_index_max: [7, 6, 4, 7, 6],
    },
  }
}

export async function installE2EStack(context: BrowserContext): Promise<void> {
  await context.route(
    'https://storage.googleapis.com/chrome-home-images/manifest.json',
    async (route) => {
      await json(route, {
        images: [
          {
            id: 'tarantula-nebula',
            name: 'tarantula-nebula',
            variants: [
              {
                size: 'thumbnail',
                format: 'jpg',
                url: 'https://storage.googleapis.com/chrome-home-images/images/tarantula-nebula_thumbnail.jpg',
              },
              {
                size: 'full',
                format: 'webp',
                url: 'https://storage.googleapis.com/chrome-home-images/images/tarantula-nebula_full.webp',
              },
            ],
          },
          {
            id: '54213487373_132699b1df_o',
            name: 'JWST Image 54213487373',
            variants: [
              {
                size: 'thumbnail',
                format: 'jpg',
                url: 'https://storage.googleapis.com/chrome-home-images/images/54213487373_132699b1df_o_thumbnail.jpg',
              },
              {
                size: 'full',
                format: 'webp',
                url: 'https://storage.googleapis.com/chrome-home-images/images/54213487373_132699b1df_o_full.webp',
              },
            ],
          },
        ],
      })
    }
  )

  await context.route(
    'https://storage.googleapis.com/chrome-home-images/images/**',
    async (route) => {
      await route.fulfill({
        status: 200,
        body: STUB_REMOTE_IMAGE,
        contentType: 'image/svg+xml; charset=utf-8',
        headers: {
          'access-control-allow-origin': '*',
          'cache-control': 'no-store',
        },
      })
    }
  )

  await context.route('https://images.unsplash.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      body: STUB_REMOTE_IMAGE,
      contentType: 'image/svg+xml; charset=utf-8',
      headers: {
        'access-control-allow-origin': '*',
        'cache-control': 'no-store',
      },
    })
  })

  await context.route(
    'https://beautiful-home-screen.web.app/api/auth/register',
    async (route) => {
      await json(route, { success: true, message: 'registered-stub' })
    }
  )

  await context.route(
    'https://beautiful-home-screen.web.app/api/geocode**',
    async (route) => {
      const url = new URL(route.request().url())
      const address = url.searchParams.get('address')?.trim() || 'New York'

      await json(route, {
        results: [
          {
            formatted_address: `${address}, Stubland`,
            place_id: `stub-${address.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            address_components: [{ long_name: address }],
            geometry: {
              location: {
                lat: 37.7749,
                lng: -122.4194,
              },
            },
          },
        ],
      })
    }
  )

  await context.route(
    'https://beautiful-home-screen.web.app/api/weather**',
    async (route) => {
      const url = new URL(route.request().url())
      const label = `Lat ${url.searchParams.get('lat') || '0'}, Lon ${url.searchParams.get('lon') || '0'}`
      await json(route, createWeatherPayload(label))
    }
  )

  await context.route(
    'https://beautiful-home-screen.web.app/api/current**',
    async (route) => {
      await json(route, {
        temperature: { value: 20 },
        weatherCode: 'CLEAR',
        humidity: { value: 0.55 },
      })
    }
  )

  await context.route('https://geocoding-api.open-meteo.com/v1/search**', async (route) => {
    const url = new URL(route.request().url())
    const name = url.searchParams.get('name')?.trim() || 'Adelaide'

    await json(route, {
      results: [
        {
          id: 2078025,
          name: name.toLowerCase().includes('adel') ? 'Adelaide' : name,
          latitude: -34.92866,
          longitude: 138.59863,
          country: 'Australia',
          admin1: 'South Australia',
        },
      ],
    })
  })

  await context.route('https://api.open-meteo.com/v1/forecast**', async (route) => {
    await json(route, createOpenMeteoForecastPayload())
  })

  await context.route('https://query2.finance.yahoo.com/v1/finance/search**', async (route) => {
    const url = new URL(route.request().url())
    const q = url.searchParams.get('q')?.toUpperCase() ?? ''

    const universe = [
      {
        symbol: 'AAPL',
        quoteType: 'EQUITY',
        shortname: 'Apple Inc.',
        longname: 'Apple Inc.',
        exchDisp: 'NASDAQ',
      },
      {
        symbol: 'GOOGL',
        quoteType: 'EQUITY',
        shortname: 'Alphabet Inc.',
        longname: 'Alphabet Inc.',
        exchDisp: 'NASDAQ',
      },
      {
        symbol: 'MSFT',
        quoteType: 'EQUITY',
        shortname: 'Microsoft Corp.',
        longname: 'Microsoft Corporation',
        exchDisp: 'NASDAQ',
      },
      {
        symbol: 'TSLA',
        quoteType: 'EQUITY',
        shortname: 'Tesla Inc.',
        longname: 'Tesla Inc.',
        exchDisp: 'NASDAQ',
      },
      {
        symbol: 'NVDA',
        quoteType: 'EQUITY',
        shortname: 'NVIDIA Corp.',
        longname: 'NVIDIA Corporation',
        exchDisp: 'NASDAQ',
      },
    ]

    const quotes = universe.filter(
      (entry) => entry.symbol.includes(q) || entry.shortname.toUpperCase().includes(q)
    )

    await json(route, {
      quotes: quotes.length > 0 ? quotes : universe.slice(0, 3),
    })
  })

  await context.route('https://query1.finance.yahoo.com/v8/finance/chart/**', async (route) => {
    const url = new URL(route.request().url())
    const symbol = url.pathname.split('/').pop() || 'AAPL'
    const baseline = stubStockPrice(symbol)
    const series = createStockSeries(baseline)

    await json(route, {
      chart: {
        result: [
          {
            meta: {
              symbol,
              regularMarketPrice: series.close[series.close.length - 1],
              previousClose: baseline,
              chartPreviousClose: baseline,
            },
            timestamp: series.timestamps,
            indicators: {
              quote: [
                {
                  close: series.close,
                  open: series.open,
                  high: series.high,
                  low: series.low,
                },
              ],
            },
          },
        ],
      },
    })
  })

  await context.route('https://openrouter.ai/api/v1/chat/completions', async (route) => {
    const body = [
      'data: {"id":"chatcmpl-stub","choices":[{"delta":{"role":"assistant"}}]}',
      'data: {"id":"chatcmpl-stub","choices":[{"delta":{"content":"Stubbed OpenRouter stream for e2e."}}]}',
      'data: {"id":"chatcmpl-stub","choices":[{"finish_reason":"stop","delta":{}}]}',
      'data: [DONE]',
      '',
    ].join('\n')

    await route.fulfill({
      status: 200,
      body,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
        'access-control-allow-origin': '*',
      },
    })
  })
}

export async function enableE2EStubMode(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.all([
      new Promise<void>((resolve) => {
        chrome.storage.sync.clear(() => resolve())
      }),
      new Promise<void>((resolve) => {
        chrome.storage.local.clear(() => resolve())
      }),
    ])

    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ chatE2EStubMode: true }, () => resolve())
    })

    await new Promise<void>((resolve) => {
      chrome.storage.sync.set(
        {
          settings: {
            userName: 'E2E',
            background: 'gradient1',
            backgroundType: 'gradient',
            searchEngine: 'google',
          },
          searchHistory: [],
          widgets: [],
          layouts: {},
        },
        () => resolve()
      )
    })
  })
}
