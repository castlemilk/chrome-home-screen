import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./auth', () => ({
  default: {
    authenticatedFetch: vi.fn(),
  },
}))

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

describe('weatherData', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('falls back to Open-Meteo geocoding when the backend lookup is unavailable', async () => {
    const authModule = await import('./auth')
    const weatherModule = await import('./weatherData')

    vi.mocked(authModule.default.authenticatedFetch).mockResolvedValue(
      new Response('missing', { status: 404 })
    )
    fetchMock.mockResolvedValue(
      jsonResponse({
        results: [
          {
            id: 2078025,
            name: 'Adelaide',
            latitude: -34.92866,
            longitude: 138.59863,
            country: 'Australia',
            admin1: 'South Australia',
          },
        ],
      })
    )

    const results = await weatherModule.searchWeatherLocations('Adelaide')

    expect(results).toEqual([
      {
        name: 'Adelaide, South Australia, Australia',
        value: 'Adelaide',
        lat: -34.92866,
        lon: 138.59863,
        placeId: 'open-meteo-2078025',
      },
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('https://geocoding-api.open-meteo.com/v1/search?')
    )
  })

  it('normalizes Open-Meteo weather responses into the widget weather shape', async () => {
    const authModule = await import('./auth')
    const weatherModule = await import('./weatherData')

    vi.mocked(authModule.default.authenticatedFetch).mockResolvedValue(
      new Response('missing', { status: 404 })
    )
    fetchMock.mockResolvedValue(
      jsonResponse({
        current: {
          time: '2026-03-07T10:00',
          temperature_2m: 24.4,
          apparent_temperature: 26.1,
          relative_humidity_2m: 58,
          weather_code: 2,
          is_day: 1,
          wind_speed_10m: 14.2,
          wind_direction_10m: 315,
          wind_gusts_10m: 20.1,
          pressure_msl: 1012.4,
          cloud_cover: 34,
          precipitation: 0,
          showers: 0,
          snowfall: 0,
          visibility: 10000,
          uv_index: 6.1,
          dew_point_2m: 15.2,
        },
        hourly: {
          time: ['2026-03-07T10:00', '2026-03-07T11:00'],
          temperature_2m: [24.4, 25.1],
          apparent_temperature: [26.1, 26.9],
          relative_humidity_2m: [58, 55],
          weather_code: [2, 3],
          precipitation_probability: [10, 20],
          wind_speed_10m: [14.2, 16.4],
          wind_direction_10m: [315, 320],
          wind_gusts_10m: [20.1, 22.3],
          pressure_msl: [1012.4, 1011.9],
          visibility: [10000, 9500],
          cloud_cover: [34, 41],
          uv_index: [6.1, 6.8],
          dew_point_2m: [15.2, 15.8],
        },
        daily: {
          time: ['2026-03-07', '2026-03-08'],
          weather_code: [1, 63],
          temperature_2m_max: [29.1, 27.3],
          temperature_2m_min: [18.2, 17.1],
          apparent_temperature_max: [31.0, 28.5],
          apparent_temperature_min: [17.5, 16.8],
          precipitation_probability_max: [20, 70],
          wind_speed_10m_max: [19.5, 22.7],
          wind_gusts_10m_max: [30.1, 35.2],
          wind_direction_10m_dominant: [300, 280],
          sunrise: ['2026-03-07T06:30', '2026-03-08T06:31'],
          sunset: ['2026-03-07T19:32', '2026-03-08T19:31'],
          uv_index_max: [8.1, 5.4],
        },
      })
    )

    const data = await weatherModule.fetchWeatherSnapshot({
      lat: -34.92866,
      lon: 138.59863,
      location: 'Adelaide',
      hours: 24,
    })

    expect(data.location).toBe('Adelaide')
    expect(data.current).toMatchObject({
      temperature: { degrees: 24.4 },
      feelsLikeTemperature: { degrees: 26.1 },
      relativeHumidity: 58,
      weatherCondition: {
        type: 'PARTLY_CLOUDY',
        description: { text: 'Partly Cloudy' },
      },
      wind: {
        speed: { value: 14.2, unit: 'KILOMETERS_PER_HOUR' },
        direction: { degrees: 315, cardinal: 'NW' },
      },
      visibility: { distance: 10, unit: 'KILOMETERS' },
      precipitation: {
        probability: { percent: 10, type: 'RAIN' },
      },
    })
    expect(data.forecast?.hourly).toHaveLength(2)
    expect(data.forecast?.hourly?.[1]).toMatchObject({
      weatherCondition: {
        type: 'CLOUDY',
      },
      precipitationProbability: {
        percent: 20,
      },
      visibility: {
        distance: 9.5,
        unit: 'KILOMETERS',
      },
    })
    expect(data.forecast?.daily?.[1]).toMatchObject({
      date: '2026-03-08',
      weatherCondition: {
        type: 'RAIN',
        description: { text: 'Rain' },
      },
      sunEvents: {
        sunriseTime: '2026-03-08T06:31',
        sunsetTime: '2026-03-08T19:31',
      },
    })
  })

  it('adds a backend refresh flag when a weather refresh is forced', async () => {
    const authModule = await import('./auth')
    const weatherModule = await import('./weatherData')

    vi.mocked(authModule.default.authenticatedFetch).mockResolvedValue(
      jsonResponse({
        current: { temperature: { degrees: 23 } },
        forecast: { hourly: [], daily: [] },
      })
    )

    await weatherModule.fetchWeatherSnapshot({
      lat: -34.92866,
      lon: 138.59863,
      location: 'Adelaide',
      hours: 24,
      forceRefresh: true,
    })

    expect(vi.mocked(authModule.default.authenticatedFetch)).toHaveBeenCalledWith(
      expect.stringContaining('_refresh=1'),
      expect.any(Object)
    )
  })
})
