// API Configuration
interface ApiEndpoints {
  currentWeather: string
  forecast: string
  geocode: string
  weather: string
}

interface ApiConfig {
  WEATHER_SERVICE_URL: string
  endpoints: ApiEndpoints
}

export const DEFAULT_WEATHER_SERVICE_URL =
  'https://beautiful-home-screen.web.app'

export const API_CONFIG: ApiConfig = {
  // Weather service URL - prefer the stable Firebase Hosting hostname.
  // For local development: http://localhost:8080
  // For production: https://beautiful-home-screen.web.app
  WEATHER_SERVICE_URL: import.meta.env.VITE_WEATHER_SERVICE_URL || DEFAULT_WEATHER_SERVICE_URL,
  
  // API endpoints
  endpoints: {
    currentWeather: '/api/current',
    forecast: '/api/forecast',
    geocode: '/api/geocode',
    weather: '/api/weather', // Combined endpoint
  }
}

// Helper function to build API URLs
export const buildApiUrl = (
  endpoint: keyof ApiEndpoints, 
  params: Record<string, string | number | boolean | null | undefined> = {}
): string => {
  const url = new URL(`${API_CONFIG.WEATHER_SERVICE_URL}${API_CONFIG.endpoints[endpoint]}`)
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined) {
      url.searchParams.append(key, String(value))
    }
  })
  return url.toString()
}
