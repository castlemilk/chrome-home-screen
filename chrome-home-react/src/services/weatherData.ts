import authService from './auth'
import { buildApiUrl } from '../config/api'

const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const BACKEND_UNAVAILABLE_TTL_MS = 5 * 60 * 1000

let backendUnavailableUntil = 0

export type WeatherLocationSuggestion = {
  name: string
  value: string
  lat: number
  lon: number
  placeId: string
}

type BackendGeocodeResponse = {
  results?: Array<{
    formatted_address?: string
    place_id?: string
    address_components?: Array<{ long_name?: string }>
    geometry?: {
      location?: {
        lat?: number
        lng?: number
      }
    }
  }>
}

type WeatherApiResponse = {
  current?: Record<string, unknown>
  forecast?: {
    hourly?: Array<Record<string, unknown>>
    daily?: Array<Record<string, unknown>>
  }
  lastUpdated?: string
  location?: string
}

type OpenMeteoGeocodingResponse = {
  results?: Array<{
    id?: number
    name?: string
    latitude?: number
    longitude?: number
    country?: string
    admin1?: string
  }>
}

type OpenMeteoForecastResponse = {
  current?: {
    time?: string
    temperature_2m?: number
    apparent_temperature?: number
    relative_humidity_2m?: number
    weather_code?: number
    is_day?: number
    wind_speed_10m?: number
    wind_direction_10m?: number
    wind_gusts_10m?: number
    pressure_msl?: number
    cloud_cover?: number
    precipitation?: number
    showers?: number
    snowfall?: number
    visibility?: number
    uv_index?: number
    dew_point_2m?: number
  }
  hourly?: {
    time?: string[]
    temperature_2m?: number[]
    apparent_temperature?: number[]
    relative_humidity_2m?: number[]
    weather_code?: number[]
    precipitation_probability?: number[]
    wind_speed_10m?: number[]
    wind_direction_10m?: number[]
    wind_gusts_10m?: number[]
    pressure_msl?: number[]
    visibility?: number[]
    cloud_cover?: number[]
    uv_index?: number[]
    dew_point_2m?: number[]
  }
  daily?: {
    time?: string[]
    weather_code?: number[]
    temperature_2m_max?: number[]
    temperature_2m_min?: number[]
    apparent_temperature_max?: number[]
    apparent_temperature_min?: number[]
    precipitation_probability_max?: number[]
    wind_speed_10m_max?: number[]
    wind_gusts_10m_max?: number[]
    wind_direction_10m_dominant?: number[]
    sunrise?: string[]
    sunset?: string[]
    uv_index_max?: number[]
  }
}

type FetchWeatherSnapshotParams = {
  lat: number
  lon: number
  location?: string
  hours?: number
  forceRefresh?: boolean
}

function shouldUseBackend(): boolean {
  return Date.now() >= backendUnavailableUntil
}

function markBackendUnavailable(): void {
  backendUnavailableUntil = Date.now() + BACKEND_UNAVAILABLE_TTL_MS
}

function markBackendAvailable(): void {
  backendUnavailableUntil = 0
}

function buildLocationLabel(parts: Array<string | undefined>): string {
  const uniqueParts: string[] = []

  for (const part of parts) {
    const normalized = part?.trim()
    if (!normalized || uniqueParts.includes(normalized)) {
      continue
    }
    uniqueParts.push(normalized)
  }

  return uniqueParts.join(', ')
}

function toCardinalDirection(degrees?: number | null): string | null {
  if (typeof degrees !== 'number' || Number.isNaN(degrees)) {
    return null
  }

  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  const normalized = ((degrees % 360) + 360) % 360
  return directions[Math.round(normalized / 45) % directions.length]
}

function toKilometers(distanceMeters?: number | null): number | null {
  if (typeof distanceMeters !== 'number') {
    return null
  }

  return Number((distanceMeters / 1000).toFixed(1))
}

function getArrayValue<T>(values: T[] | undefined, index: number): T | null {
  if (!Array.isArray(values) || index < 0 || index >= values.length) {
    return null
  }

  return values[index] ?? null
}

function findCurrentHourlyIndex(
  times: string[] | undefined,
  currentTime: string | undefined
): number {
  if (!Array.isArray(times) || !currentTime) {
    return 0
  }

  const exactIndex = times.findIndex((time) => time === currentTime)
  if (exactIndex >= 0) {
    return exactIndex
  }

  const currentHour = currentTime.slice(0, 13)
  const hourIndex = times.findIndex((time) => time.startsWith(currentHour))
  return hourIndex >= 0 ? hourIndex : 0
}

function mapWeatherCodeToCondition(code?: number | null): { type: string; description: string } {
  switch (code) {
    case 0:
      return { type: 'CLEAR', description: 'Clear' }
    case 1:
      return { type: 'MOSTLY_CLEAR', description: 'Mostly Clear' }
    case 2:
      return { type: 'PARTLY_CLOUDY', description: 'Partly Cloudy' }
    case 3:
      return { type: 'CLOUDY', description: 'Cloudy' }
    case 45:
    case 48:
      return { type: 'CLOUDY', description: 'Foggy' }
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return { type: 'LIGHT_RAIN', description: 'Drizzle' }
    case 61:
      return { type: 'LIGHT_RAIN', description: 'Light Rain' }
    case 63:
      return { type: 'RAIN', description: 'Rain' }
    case 65:
      return { type: 'HEAVY_RAIN', description: 'Heavy Rain' }
    case 66:
    case 67:
      return { type: 'RAIN', description: 'Freezing Rain' }
    case 71:
      return { type: 'LIGHT_SNOW', description: 'Light Snow' }
    case 73:
      return { type: 'SNOW', description: 'Snow' }
    case 75:
    case 77:
      return { type: 'HEAVY_SNOW', description: 'Heavy Snow' }
    case 80:
      return { type: 'LIGHT_RAIN_SHOWERS', description: 'Light Showers' }
    case 81:
      return { type: 'RAIN_SHOWERS', description: 'Rain Showers' }
    case 82:
      return { type: 'HEAVY_RAIN_SHOWERS', description: 'Heavy Showers' }
    case 85:
      return { type: 'SNOW_SHOWERS', description: 'Snow Showers' }
    case 86:
      return { type: 'HEAVY_SNOW_SHOWERS', description: 'Heavy Snow Showers' }
    case 95:
      return { type: 'THUNDERSTORM', description: 'Thunderstorm' }
    case 96:
    case 99:
      return { type: 'HEAVY_THUNDERSTORM', description: 'Severe Thunderstorm' }
    default:
      return { type: 'CLOUDY', description: 'Weather Unavailable' }
  }
}

function isBackendFailure(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return true
  }

  if (!(error instanceof Error)) {
    return false
  }

  return (
    error.message.includes('404') ||
    error.message.includes('5') ||
    error.message.includes('NetworkError') ||
    error.message.includes('Failed to fetch')
  )
}

async function fetchBackendJson<T>(
  endpoint: 'geocode' | 'weather',
  params: Record<string, string | number>,
  timeoutMs = 4_000
): Promise<T | null> {
  if (!shouldUseBackend()) {
    return null
  }

  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await authService.authenticatedFetch(buildApiUrl(endpoint, params), {
      signal: controller.signal,
    })

    if (!response.ok) {
      const error = new Error(`Backend request failed with status ${response.status}`)

      if (response.status === 404 || response.status >= 500) {
        markBackendUnavailable()
      }

      throw error
    }

    markBackendAvailable()
    return (await response.json()) as T
  } catch (error) {
    if (isBackendFailure(error)) {
      markBackendUnavailable()
    }

    console.warn(`Weather backend ${endpoint} request failed, falling back:`, error)
    return null
  } finally {
    window.clearTimeout(timeoutId)
  }
}

function mapBackendLocations(data: BackendGeocodeResponse | null): WeatherLocationSuggestion[] {
  if (!data?.results?.length) {
    return []
  }

  return data.results
    .map((result) => {
      const lat = result.geometry?.location?.lat
      const lon = result.geometry?.location?.lng

      if (typeof lat !== 'number' || typeof lon !== 'number') {
        return null
      }

      return {
        name: result.formatted_address || result.address_components?.[0]?.long_name || 'Unknown',
        value: result.address_components?.[0]?.long_name || result.formatted_address || 'Unknown',
        lat,
        lon,
        placeId: result.place_id || `backend-${lat},${lon}`,
      }
    })
    .filter((result): result is WeatherLocationSuggestion => result !== null)
}

async function fetchOpenMeteoLocations(query: string): Promise<WeatherLocationSuggestion[]> {
  const url = new URL(OPEN_METEO_GEOCODING_URL)
  url.searchParams.set('name', query)
  url.searchParams.set('count', '5')
  url.searchParams.set('language', 'en')
  url.searchParams.set('format', 'json')

  const response = await fetch(url.toString())
  if (!response.ok) {
    throw new Error(`Open-Meteo geocoding failed with status ${response.status}`)
  }

  const data = (await response.json()) as OpenMeteoGeocodingResponse

  return (data.results || [])
    .map((result) => {
      if (typeof result.latitude !== 'number' || typeof result.longitude !== 'number') {
        return null
      }

      const label = buildLocationLabel([result.name, result.admin1, result.country])

      return {
        name: label || result.name || 'Unknown',
        value: result.name || label || 'Unknown',
        lat: result.latitude,
        lon: result.longitude,
        placeId: `open-meteo-${result.id ?? `${result.latitude},${result.longitude}`}`,
      }
    })
    .filter((result): result is WeatherLocationSuggestion => result !== null)
}

async function fetchOpenMeteoWeather({
  lat,
  lon,
  location,
  hours = 24,
}: FetchWeatherSnapshotParams): Promise<WeatherApiResponse> {
  const url = new URL(OPEN_METEO_FORECAST_URL)
  url.searchParams.set('latitude', String(lat))
  url.searchParams.set('longitude', String(lon))
  url.searchParams.set('timezone', 'auto')
  url.searchParams.set(
    'current',
    [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'weather_code',
      'is_day',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'pressure_msl',
      'cloud_cover',
      'precipitation',
      'showers',
      'snowfall',
      'visibility',
      'uv_index',
      'dew_point_2m',
    ].join(',')
  )
  url.searchParams.set(
    'hourly',
    [
      'temperature_2m',
      'apparent_temperature',
      'relative_humidity_2m',
      'weather_code',
      'precipitation_probability',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'pressure_msl',
      'visibility',
      'cloud_cover',
      'uv_index',
      'dew_point_2m',
    ].join(',')
  )
  url.searchParams.set(
    'daily',
    [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
      'wind_direction_10m_dominant',
      'sunrise',
      'sunset',
      'uv_index_max',
    ].join(',')
  )
  url.searchParams.set('forecast_hours', String(hours))
  url.searchParams.set('forecast_days', '5')

  const response = await fetch(url.toString())
  if (!response.ok) {
    throw new Error(`Open-Meteo forecast failed with status ${response.status}`)
  }

  const data = (await response.json()) as OpenMeteoForecastResponse
  const currentTime = data.current?.time
  const currentIndex = findCurrentHourlyIndex(data.hourly?.time, currentTime)
  const currentCondition = mapWeatherCodeToCondition(data.current?.weather_code)

  const hourlyTimes = data.hourly?.time || []
  const hourly = hourlyTimes.slice(0, hours).map((time, index) => {
    const condition = mapWeatherCodeToCondition(getArrayValue(data.hourly?.weather_code, index))

    return {
      timestamp: new Date(time).toISOString(),
      temperature: {
        degrees: getArrayValue(data.hourly?.temperature_2m, index) ?? 0,
      },
      feelsLikeTemperature: {
        degrees: getArrayValue(data.hourly?.apparent_temperature, index) ?? 0,
      },
      relativeHumidity: getArrayValue(data.hourly?.relative_humidity_2m, index),
      weatherCondition: {
        type: condition.type,
        description: { text: condition.description },
      },
      precipitationProbability: {
        percent: getArrayValue(data.hourly?.precipitation_probability, index) ?? 0,
      },
      wind: {
        speed: {
          value: getArrayValue(data.hourly?.wind_speed_10m, index) ?? 0,
          unit: 'KILOMETERS_PER_HOUR',
        },
        direction: {
          degrees: getArrayValue(data.hourly?.wind_direction_10m, index),
          cardinal: toCardinalDirection(getArrayValue(data.hourly?.wind_direction_10m, index)),
        },
        gust: {
          value: getArrayValue(data.hourly?.wind_gusts_10m, index) ?? 0,
          unit: 'KILOMETERS_PER_HOUR',
        },
      },
      uvIndex: getArrayValue(data.hourly?.uv_index, index) ?? 0,
      visibility: {
        distance: toKilometers(getArrayValue(data.hourly?.visibility, index)),
        unit: 'KILOMETERS',
      },
      cloudCover: getArrayValue(data.hourly?.cloud_cover, index),
      airPressure: {
        meanSeaLevelMillibars: getArrayValue(data.hourly?.pressure_msl, index),
      },
      dewPoint: {
        degrees: getArrayValue(data.hourly?.dew_point_2m, index),
      },
    }
  })

  const dailyTimes = data.daily?.time || []
  const daily = dailyTimes.slice(0, 5).map((time, index) => {
    const condition = mapWeatherCodeToCondition(getArrayValue(data.daily?.weather_code, index))

    return {
      date: time,
      maxTemperature: {
        degrees: getArrayValue(data.daily?.temperature_2m_max, index) ?? 0,
      },
      minTemperature: {
        degrees: getArrayValue(data.daily?.temperature_2m_min, index) ?? 0,
      },
      feelsLikeMaxTemperature: {
        degrees: getArrayValue(data.daily?.apparent_temperature_max, index),
      },
      feelsLikeMinTemperature: {
        degrees: getArrayValue(data.daily?.apparent_temperature_min, index),
      },
      weatherCondition: {
        type: condition.type,
        description: { text: condition.description },
      },
      precipitationProbability: {
        percent: getArrayValue(data.daily?.precipitation_probability_max, index) ?? 0,
      },
      wind: {
        speed: {
          value: getArrayValue(data.daily?.wind_speed_10m_max, index) ?? 0,
          unit: 'KILOMETERS_PER_HOUR',
        },
        gust: {
          value: getArrayValue(data.daily?.wind_gusts_10m_max, index) ?? 0,
          unit: 'KILOMETERS_PER_HOUR',
        },
        direction: {
          degrees: getArrayValue(data.daily?.wind_direction_10m_dominant, index),
          cardinal: toCardinalDirection(
            getArrayValue(data.daily?.wind_direction_10m_dominant, index)
          ),
        },
      },
      uvIndex: getArrayValue(data.daily?.uv_index_max, index) ?? 0,
      sunEvents: {
        sunriseTime: getArrayValue(data.daily?.sunrise, index),
        sunsetTime: getArrayValue(data.daily?.sunset, index),
      },
    }
  })

  return {
    location,
    lastUpdated: new Date().toISOString(),
    current: {
      temperature: {
        degrees: data.current?.temperature_2m ?? 0,
      },
      feelsLikeTemperature: {
        degrees: data.current?.apparent_temperature ?? 0,
      },
      relativeHumidity: data.current?.relative_humidity_2m ?? null,
      weatherCondition: {
        type: currentCondition.type,
        description: { text: currentCondition.description },
      },
      wind: {
        speed: {
          value: data.current?.wind_speed_10m ?? 0,
          unit: 'KILOMETERS_PER_HOUR',
        },
        direction: {
          degrees: data.current?.wind_direction_10m ?? null,
          cardinal: toCardinalDirection(data.current?.wind_direction_10m),
        },
        gust: {
          value: data.current?.wind_gusts_10m ?? 0,
          unit: 'KILOMETERS_PER_HOUR',
        },
      },
      uvIndex: data.current?.uv_index ?? 0,
      isDaytime: data.current?.is_day === 1,
      precipitation: {
        amount: data.current?.precipitation ?? 0,
        showers: data.current?.showers ?? 0,
        snowfall: data.current?.snowfall ?? 0,
        probability: {
          percent:
            getArrayValue(data.hourly?.precipitation_probability, currentIndex) ??
            ((data.current?.precipitation ?? 0) > 0 ? 100 : 0),
          type: (data.current?.snowfall ?? 0) > 0 ? 'SNOW' : 'RAIN',
        },
      },
      visibility: {
        distance: toKilometers(data.current?.visibility),
        unit: 'KILOMETERS',
      },
      airPressure: {
        meanSeaLevelMillibars: data.current?.pressure_msl ?? null,
      },
      cloudCover: data.current?.cloud_cover ?? null,
      dewPoint: {
        degrees: data.current?.dew_point_2m ?? null,
      },
    },
    forecast: {
      hourly,
      daily,
    },
  }
}

export async function searchWeatherLocations(query: string): Promise<WeatherLocationSuggestion[]> {
  const backendResults = mapBackendLocations(
    await fetchBackendJson<BackendGeocodeResponse>('geocode', { address: query })
  )

  if (backendResults.length > 0) {
    return backendResults
  }

  return fetchOpenMeteoLocations(query)
}

export async function geocodeWeatherLocation(
  query: string
): Promise<WeatherLocationSuggestion | null> {
  const results = await searchWeatherLocations(query)
  return results[0] ?? null
}

export async function fetchWeatherSnapshot(
  params: FetchWeatherSnapshotParams
): Promise<WeatherApiResponse> {
  const backendData = await fetchBackendJson<WeatherApiResponse>('weather', {
    lat: params.lat,
    lon: params.lon,
    hours: params.hours ?? 24,
    ...(params.forceRefresh ? { _refresh: 1 } : {}),
  })

  if (backendData?.current && backendData?.forecast) {
    return backendData
  }

  return fetchOpenMeteoWeather(params)
}
