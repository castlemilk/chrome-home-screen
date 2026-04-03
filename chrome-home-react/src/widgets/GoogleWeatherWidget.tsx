import { useState, useEffect, useRef } from 'react'
import {
  Sun,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudDrizzle,
  CloudFog,
  Wind,
  Droplets,
  MapPin,
  Thermometer,
  Eye,
  Gauge,
  Sunrise,
  Sunset,
  Moon,
  CloudHail,
  Tornado,
  AlertTriangle,
  Umbrella,
  CloudOff,
} from 'lucide-react'
import cacheService, { CacheConfig } from '../services/cache'
import {
  fetchWeatherSnapshot,
  geocodeWeatherLocation,
  searchWeatherLocations,
  type WeatherLocationSuggestion,
} from '../services/weatherData'
import { useSettings } from '../contexts/SettingsContext'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'
import {
  getWeatherIconSvgStyle,
  normalizeWeatherCondition,
} from './weatherIconTheme'
import '../weather-expandable.css'

type WeatherWidgetConfig = {
  location?: string
  lat?: number
  lon?: number
  placeId?: string
  showAdvanced?: boolean
  showHourly?: boolean
  showDaily?: boolean
}

type GoogleWeatherWidgetProps = {
  config: WeatherWidgetConfig
  onConfigUpdate: (config: WeatherWidgetConfig) => void
}

type GoogleWeatherWidgetVariantProps = GoogleWeatherWidgetProps & {
  variant: 'display' | 'config'
}

const GoogleWeatherWidget = ({
  config,
  onConfigUpdate,
  variant,
}: GoogleWeatherWidgetVariantProps) => {
  const { settings } = useSettings()
  const [weather, setWeather] = useState(null)
  const [loading, setLoading] = useState(true)
  const [locationSearch, setLocationSearch] = useState('')
  const [suggestions, setSuggestions] = useState<WeatherLocationSuggestion[]>([])
  const [expandedView, setExpandedView] = useState(false)
  const [expandedDay, setExpandedDay] = useState(null) // Only one day can be expanded
  const [expandedHours, setExpandedHours] = useState(new Set())
  const [, setLastRefresh] = useState(null)
  const hourlyScrollRef = useRef(null)
  const isGeocodingRef = useRef(false)
  const widgetContainerRef = useRef(null)
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showAdvancedData = config.showAdvanced === true
  const hasCoordinates = typeof config.lat === 'number' && typeof config.lon === 'number'

  // Save UI state to cache
  const saveUIState = async (newState) => {
    const stateToSave = {
      expandedView: newState.expandedView ?? expandedView,
      expandedDay: newState.expandedDay ?? expandedDay,
      expandedHours: newState.expandedHours
        ? Array.from(newState.expandedHours)
        : Array.from(expandedHours),
      locationId:
        config.placeId ||
        (hasCoordinates ? `${config.lat},${config.lon}` : config.location || 'unknown'),
    }

    try {
      await cacheService.set(
        `${CacheConfig.WEATHER_UI_STATE.key}_${stateToSave.locationId}`,
        stateToSave
      )
    } catch (error) {
      console.warn('Failed to save weather UI state:', error)
    }
  }

  // Load UI state from cache
  const loadUIState = async () => {
    if (!hasCoordinates) return

    const locationId = config.placeId || `${config.lat},${config.lon}`
    try {
      const cachedState = await cacheService.get(
        `${CacheConfig.WEATHER_UI_STATE.key}_${locationId}`,
        CacheConfig.WEATHER_UI_STATE.maxAge
      )

      if (cachedState) {
        setExpandedView(cachedState.expandedView || false)
        setExpandedDay(cachedState.expandedDay || null)
        setExpandedHours(new Set(cachedState.expandedHours || []))
      }
    } catch (error) {
      console.warn('Failed to load weather UI state:', error)
    }
  }

  // Toggle expanded state for a specific day (only one at a time)
  const toggleDayExpanded = (dayIndex) => {
    const newExpandedDay = expandedDay === dayIndex ? null : dayIndex
    setExpandedDay(newExpandedDay)
    saveUIState({ expandedDay: newExpandedDay })
  }

  // Toggle expanded state for a specific hour
  const toggleHourExpanded = (hourIndex) => {
    setExpandedHours((prev) => {
      const newSet = new Set(prev)
      if (newSet.has(hourIndex)) {
        newSet.delete(hourIndex)
      } else {
        newSet.add(hourIndex)
      }
      saveUIState({ expandedHours: newSet })
      return newSet
    })
  }

  // Toggle current weather expanded view
  const toggleExpandedView = () => {
    const newExpandedView = !expandedView
    setExpandedView(newExpandedView)
    saveUIState({ expandedView: newExpandedView })
  }
  // Handle horizontal scroll with mouse wheel - works anywhere in the hourly forecast
  useEffect(() => {
    const scrollContainer = hourlyScrollRef.current
    if (!scrollContainer) return

    const handleWheel = (e) => {
      // Convert vertical scroll to horizontal scroll
      // Only if there's actual horizontal scroll available
      if (e.deltaY !== 0) {
        const hasHorizontalScroll = scrollContainer.scrollWidth > scrollContainer.clientWidth

        if (hasHorizontalScroll) {
          e.preventDefault()
          // Smooth scroll with momentum
          scrollContainer.scrollLeft += e.deltaY
        }
      }
    }

    scrollContainer.addEventListener('wheel', handleWheel, { passive: false })
    return () => scrollContainer.removeEventListener('wheel', handleWheel)
  }, [weather])

  useEffect(() => {
    setLocationSearch(config.location || '')
  }, [config.location])

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current)
      }
    }
  }, [])

  // Weather icon component - use Google's actual icons
  const WeatherIcon = ({ iconUri, condition, size = 48, className = '', isDark = false }) => {
    const [iconLoadFailed, setIconLoadFailed] = useState(false)

    useEffect(() => {
      setIconLoadFailed(false)
    }, [iconUri, isDark])

    // If we have a Google icon URI, use it
    if (iconUri && !iconLoadFailed) {
      const theme = isDark ? '_dark' : ''
      const iconUrl = `${iconUri}${theme}.svg`
      return (
        <img
          src={iconUrl}
          alt=""
          aria-label={condition || 'Weather'}
          className={`weather-icon-img ${className}`}
          style={{ width: size, height: size }}
          loading="lazy"
          onError={() => setIconLoadFailed(true)}
        />
      )
    }

    // Fallback to Lucide icons based on condition type
    const normalizedCondition = normalizeWeatherCondition(condition)
    const iconProps = {
      size,
      strokeWidth: 1.9,
      style: getWeatherIconSvgStyle(normalizedCondition),
      className: ['weather-icon-svg', className].filter(Boolean).join(' '),
    }

    if (!normalizedCondition) return <Cloud {...iconProps} />

    if (normalizedCondition.includes('TORNADO')) {
      return <Tornado {...iconProps} />
    }

    if (normalizedCondition.includes('THUNDER')) {
      return <CloudLightning {...iconProps} />
    }

    if (normalizedCondition.includes('HAIL')) {
      return <CloudHail {...iconProps} />
    }

    if (normalizedCondition.includes('SNOW') || normalizedCondition.includes('BLIZZARD')) {
      return <CloudSnow {...iconProps} />
    }

    if (normalizedCondition.includes('DRIZZLE')) {
      return <CloudDrizzle {...iconProps} />
    }

    if (normalizedCondition.includes('RAIN') || normalizedCondition.includes('SHOWER')) {
      return <CloudRain {...iconProps} />
    }

    if (normalizedCondition.includes('FOG') || normalizedCondition.includes('MIST')) {
      return <CloudFog {...iconProps} />
    }

    if (normalizedCondition.includes('WIND')) {
      return <Wind {...iconProps} />
    }

    if (normalizedCondition.includes('SMOKE') || normalizedCondition.includes('DUST')) {
      return <CloudOff {...iconProps} />
    }

    if (normalizedCondition.includes('CLEAR') || normalizedCondition.includes('SUNNY')) {
      return <Sun {...iconProps} />
    }

    return <Cloud {...iconProps} />
  }

  // Search for locations using the microservice
  const searchLocations = async (query) => {
    if (query.length < 2) {
      setSuggestions([])
      return
    }

    try {
      setSuggestions(await searchWeatherLocations(query))
    } catch (error) {
      console.error('Location search error:', error)
      setSuggestions([])
    }
  }

  // Handle location search with debounce
  const handleLocationSearch = (value) => {
    setLocationSearch(value)

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current)
    }

    searchTimeoutRef.current = setTimeout(() => {
      searchLocations(value)
    }, 300)
  }

  // Select location
  const selectLocation = (location) => {
    onConfigUpdate({
      ...config,
      location: location.value,
      lat: location.lat,
      lon: location.lon,
      placeId: location.placeId,
    })
    setLocationSearch(location.value)
    setSuggestions([])
  }

  // Fetch weather data using the microservice with caching
  const fetchWeather = async (forceRefresh = false) => {
    if (!hasCoordinates) {
      // If no coordinates, try to get them from location name
      if (config.location && !isGeocodingRef.current) {
        try {
          isGeocodingRef.current = true // Set flag to prevent multiple geocoding attempts
          const resolvedLocation = await geocodeWeatherLocation(config.location)
          if (resolvedLocation) {
            onConfigUpdate({
              ...config,
              location: resolvedLocation.value,
              lat: resolvedLocation.lat,
              lon: resolvedLocation.lon,
              placeId: resolvedLocation.placeId,
            })
            // Don't reset flag here - let the component unmount or location change reset it
            return // Will trigger re-fetch with coordinates
          }
          isGeocodingRef.current = false // Reset flag if geocoding failed
        } catch (error) {
          console.error('Geocoding error:', error)
          isGeocodingRef.current = false // Reset flag on error
        }
      }
      setLoading(false)
      return
    }

    // Reset geocoding flag when we have coordinates
    isGeocodingRef.current = false

    try {
      setLoading(true)

      // Check cache first - request only next 24 hours for hourly forecast
      const cacheKey = cacheService.getCacheKey('weather_snapshot', {
        lat: config.lat,
        lon: config.lon,
        hours: 24, // Limit hourly forecast to next 24 hours only
      })

      let data
      if (!forceRefresh) {
        data = await cacheService.get(cacheKey, CacheConfig.WEATHER.maxAge)
      }

      if (!data) {
        data = await fetchWeatherSnapshot({
          lat: config.lat,
          lon: config.lon,
          location: config.location,
          hours: 24,
          forceRefresh,
        })

        if (!data?.current || !data?.forecast) {
          throw new Error('Weather data response is incomplete')
        }

        // Cache the data with timestamp
        await cacheService.set(cacheKey, data)
      }
      const currentData = data.current
      const forecastData = data.forecast

      // Process current weather from actual API response
      const current = currentData

      // Process hourly forecast (if available) - Next 24 hours from now
      let hourly = []
      if (forecastData && forecastData.hourly && Array.isArray(forecastData.hourly)) {
        const now = new Date()
        const currentTime = now.getTime()
        const next24Hours = currentTime + 24 * 60 * 60 * 1000 // 24 hours from now

        // Filter and process only future hours (from now to next 24 hours)
        const currentHour = now.getHours()
        const futureHours = forecastData.hourly
          .map((hour) => {
            const date = new Date(hour.timestamp || hour.time)
            return {
              ...hour,
              parsedDate: date,
              timestamp: date.getTime(),
            }
          })
          .filter((hour) => {
            // Include current hour and all future hours within next 24 hours
            return hour.timestamp >= currentTime - 3600000 && hour.timestamp <= next24Hours
          })
          .sort((a, b) => a.timestamp - b.timestamp) // Sort chronologically
          .slice(0, 24) // Limit to 24 items

        hourly = futureHours.map((hour, index) => {
          const date = hour.parsedDate
          const hours = date.getHours()

          // Show "Now" only for the actual current hour (not next hour)
          const isCurrentHour = hours === currentHour && index === 0

          return {
            timestamp: date.getTime(),
            time: isCurrentHour
              ? 'Now'
              : hours === 0
                ? '12AM'
                : hours < 12
                  ? `${hours}AM`
                  : hours === 12
                    ? '12PM'
                    : `${hours - 12}PM`,
            temp: hour.temperature?.degrees ? Math.round(hour.temperature.degrees) : 0,
            feelsLike: hour.feelsLikeTemperature?.degrees
              ? Math.round(hour.feelsLikeTemperature.degrees)
              : null,
            condition: hour.weatherCondition?.type || 'CLEAR',
            iconUri: hour.weatherCondition?.iconBaseUri,
            description: hour.weatherCondition?.description?.text,
            precipitation: hour.precipitationProbability?.percent || 0,
            wind: hour.wind?.speed?.value ? Math.round(hour.wind.speed.value) : 0,
            humidity: hour.relativeHumidity || null,
            uvIndex: hour.uvIndex || 0,
            visibility: hour.visibility?.distance || null,
            visibilityUnit: hour.visibility?.unit || 'KILOMETERS',
            windDirection: hour.wind?.direction?.cardinal || null,
            windGust: hour.wind?.gust?.value ? Math.round(hour.wind.gust.value) : 0,
            cloudCover: hour.cloudCover ?? null,
            pressure: hour.airPressure?.meanSeaLevelMillibars
              ? Math.round(hour.airPressure.meanSeaLevelMillibars)
              : null,
            dewPoint: hour.dewPoint?.degrees ? Math.round(hour.dewPoint.degrees) : null,
            thunderstormProbability: hour.thunderstormProbability?.percent || 0,
            isNow: isCurrentHour,
          }
        })
      }

      // Process daily forecast (if available)
      let daily = []
      if (forecastData && forecastData.daily && Array.isArray(forecastData.daily)) {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        daily = forecastData.daily.slice(0, 5).map((day, index) => {
          const date = new Date(day.date || day.timestamp)
          const dayName = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : dayNames[date.getDay()]

          // Extract precipitation data (handle both old and new structure)
          let precipPercent = 0
          let precipAmount = 0
          if (day.precipitationProbability?.percent !== undefined) {
            precipPercent = day.precipitationProbability.percent
          } else if (day.precipitationProbability?.probability?.percent !== undefined) {
            precipPercent = day.precipitationProbability.probability.percent
          }
          if (day.precipitationProbability?.qpf?.quantity !== undefined) {
            precipAmount = day.precipitationProbability.qpf.quantity
          }

          // Extract sun/moon events
          let sunrise = null,
            sunset = null,
            moonPhase = null
          if (day.sunEvents) {
            sunrise = day.sunEvents.sunriseTime ? new Date(day.sunEvents.sunriseTime) : null
            sunset = day.sunEvents.sunsetTime ? new Date(day.sunEvents.sunsetTime) : null
          }
          if (day.moonEvents?.moonPhase) {
            moonPhase = day.moonEvents.moonPhase
          }

          return {
            name: dayName,
            date: date,
            high: day.maxTemperature?.degrees ? Math.round(day.maxTemperature.degrees) : 0,
            low: day.minTemperature?.degrees ? Math.round(day.minTemperature.degrees) : 0,
            feelsLikeHigh: day.feelsLikeMaxTemperature?.degrees
              ? Math.round(day.feelsLikeMaxTemperature.degrees)
              : null,
            feelsLikeLow: day.feelsLikeMinTemperature?.degrees
              ? Math.round(day.feelsLikeMinTemperature.degrees)
              : null,
            condition: day.weatherCondition?.type || 'CLEAR',
            iconUri: day.weatherCondition?.iconBaseUri,
            description: day.weatherCondition?.description?.text,
            precipitation: precipPercent,
            precipAmount: precipAmount,
            wind: day.wind?.speed?.value ? Math.round(day.wind.speed.value) : 0,
            windGust: day.wind?.gust?.value ? Math.round(day.wind.gust.value) : null,
            windDirection: day.wind?.direction?.cardinal || null,
            humidity: day.relativeHumidity || null,
            uvIndex: day.uvIndex || 0,
            sunrise: sunrise,
            sunset: sunset,
            moonPhase: moonPhase,
            daytime: day.daytimeForecast,
            nighttime: day.nighttimeForecast,
          }
        })
      }

      // Set weather data from actual API structure
      setWeather({
        location: data.location || config.location || 'Unknown Location',
        lastUpdated: data.lastUpdated ? new Date(data.lastUpdated) : new Date(), // Handle cached timestamp
        current: {
          temp: current.temperature?.degrees ? Math.round(current.temperature.degrees) : 0,
          feelsLike: current.feelsLikeTemperature?.degrees
            ? Math.round(current.feelsLikeTemperature.degrees)
            : null,
          condition: current.weatherCondition?.type || 'CLEAR',
          iconUri: current.weatherCondition?.iconBaseUri,
          description:
            current.weatherCondition?.description?.text ||
            getWeatherDescription(current.weatherCondition?.type),
          humidity: current.relativeHumidity || null,
          pressure: current.airPressure?.meanSeaLevelMillibars
            ? Math.round(current.airPressure.meanSeaLevelMillibars)
            : null,
          visibility: current.visibility?.distance || null,
          visibilityUnit: current.visibility?.unit || 'KILOMETERS',
          windSpeed: current.wind?.speed?.value ? Math.round(current.wind.speed.value) : null,
          windUnit: current.wind?.speed?.unit || 'KILOMETERS_PER_HOUR',
          windDirection: current.wind?.direction?.degrees || null,
          windCardinal: current.wind?.direction?.cardinal || null,
          windGust: current.wind?.gust?.value ? Math.round(current.wind.gust.value) : null,
          uvIndex: current.uvIndex || 0,
          cloudCover: current.cloudCover ?? null,
          dewPoint: current.dewPoint?.degrees ? Math.round(current.dewPoint.degrees) : null,
          precipitationProbability: current.precipitation?.probability?.percent || 0,
          precipitationType: current.precipitation?.probability?.type || 'RAIN',
          thunderstormProbability: current.thunderstormProbability || 0,
          isDaytime: current.isDaytime,
        },
        hourly: hourly,
        daily: daily,
      })

      setLoading(false)
    } catch (error) {
      console.error('Weather fetch error:', error)

      setWeather({
        location: config.location || 'Unknown Location',
        lastUpdated: new Date(), // Error state timestamp
        current: {
          temp: 0,
          condition: 'Unknown',
          description: 'Weather data unavailable',
        },
        hourly: [],
        daily: [],
        error: true,
      })

      setLoading(false)
    }
  }

  // Get weather description from code
  const getWeatherDescription = (code) => {
    const descriptions = {
      CLEAR: 'Clear',
      MOSTLY_CLEAR: 'Mostly Clear',
      PARTLY_CLOUDY: 'Partly Cloudy',
      MOSTLY_CLOUDY: 'Mostly Cloudy',
      CLOUDY: 'Cloudy',
      WINDY: 'Windy',
      WIND_AND_RAIN: 'Wind and Rain',
      LIGHT_RAIN_SHOWERS: 'Light Rain Showers',
      CHANCE_OF_SHOWERS: 'Chance of Showers',
      SCATTERED_SHOWERS: 'Scattered Showers',
      RAIN_SHOWERS: 'Rain Showers',
      HEAVY_RAIN_SHOWERS: 'Heavy Rain Showers',
      LIGHT_TO_MODERATE_RAIN: 'Light to Moderate Rain',
      MODERATE_TO_HEAVY_RAIN: 'Moderate to Heavy Rain',
      RAIN: 'Rain',
      LIGHT_RAIN: 'Light Rain',
      HEAVY_RAIN: 'Heavy Rain',
      RAIN_PERIODICALLY_HEAVY: 'Rain Periodically Heavy',
      LIGHT_SNOW_SHOWERS: 'Light Snow Showers',
      CHANCE_OF_SNOW_SHOWERS: 'Chance of Snow Showers',
      SCATTERED_SNOW_SHOWERS: 'Scattered Snow Showers',
      SNOW_SHOWERS: 'Snow Showers',
      HEAVY_SNOW_SHOWERS: 'Heavy Snow Showers',
      LIGHT_TO_MODERATE_SNOW: 'Light to Moderate Snow',
      MODERATE_TO_HEAVY_SNOW: 'Moderate to Heavy Snow',
      SNOW: 'Snow',
      LIGHT_SNOW: 'Light Snow',
      HEAVY_SNOW: 'Heavy Snow',
      SNOWSTORM: 'Snowstorm',
      SNOW_PERIODICALLY_HEAVY: 'Snow Periodically Heavy',
      HEAVY_SNOW_STORM: 'Heavy Snow Storm',
      BLOWING_SNOW: 'Blowing Snow',
      RAIN_AND_SNOW: 'Rain and Snow',
      HAIL: 'Hail',
      HAIL_SHOWERS: 'Hail Showers',
      THUNDERSTORM: 'Thunderstorm',
      THUNDERSHOWER: 'Thundershower',
      LIGHT_THUNDERSTORM_RAIN: 'Light Thunderstorm Rain',
      SCATTERED_THUNDERSTORMS: 'Scattered Thunderstorms',
      HEAVY_THUNDERSTORM: 'Heavy Thunderstorm',
    }
    return descriptions[code] || code || 'Unknown'
  }

  // Get UV Index description
  const getUVDescription = (uvi) => {
    if (!uvi) return { text: 'N/A', color: '#999' }
    if (uvi <= 2) return { text: 'Low', color: '#00e400' }
    if (uvi <= 5) return { text: 'Moderate', color: '#ffff00' }
    if (uvi <= 7) return { text: 'High', color: '#ff7e00' }
    if (uvi <= 10) return { text: 'Very High', color: '#ff0000' }
    return { text: 'Extreme', color: '#8f3f97' }
  }

  // Get AQI description
  const getAQIDescription = (aqi) => {
    if (!aqi) return { text: 'N/A', color: '#999' }
    if (aqi <= 50) return { text: 'Good', color: '#00e400' }
    if (aqi <= 100) return { text: 'Moderate', color: '#ffff00' }
    if (aqi <= 150) return { text: 'Unhealthy for Sensitive', color: '#ff7e00' }
    if (aqi <= 200) return { text: 'Unhealthy', color: '#ff0000' }
    if (aqi <= 300) return { text: 'Very Unhealthy', color: '#8f3f97' }
    return { text: 'Hazardous', color: '#7e0023' }
  }

  // Format time
  const formatTime = (date) => {
    if (!date) return 'N/A'
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }

  // Force refresh weather data
  const refreshWeather = async () => {
    await fetchWeather(true)
    setLastRefresh(new Date())
  }

  // Initialize location on first load
  useEffect(() => {
    // If no location is set at all, try to get user's location or default to NYC
    if (!config.location && !hasCoordinates) {
      // Try to get user's current location
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          // Success callback
          (position) => {
            onConfigUpdate({
              ...config,
              location: 'Current Location',
              lat: position.coords.latitude,
              lon: position.coords.longitude,
            })
          },
          // Error callback - user denied or geolocation failed
          (error) => {
            console.log('Geolocation not available, defaulting to New York:', error.message)
            // Default to New York City
            onConfigUpdate({
              ...config,
              location: 'New York',
              lat: 40.7128,
              lon: -74.006,
            })
          },
          // Options
          {
            enableHighAccuracy: false,
            timeout: 5000,
            maximumAge: 0,
          }
        )
      } else {
        // Geolocation not supported, default to NYC
        console.log('Geolocation not supported, defaulting to New York')
        onConfigUpdate({
          ...config,
          location: 'New York',
          lat: 40.7128,
          lon: -74.006,
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // Run only once on mount

  useEffect(() => {
    // Only fetch weather if we have coordinates
    if (hasCoordinates) {
      fetchWeather()
      loadUIState()
    } else if (config.location && !hasCoordinates) {
      // Only try to geocode if we have a location but no coordinates
      fetchWeather()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.lat, config.lon, config.location])

  useEffect(() => {
    if (!showAdvancedData) {
      setExpandedView(false)
      setExpandedDay(null)
      setExpandedHours(new Set())
    }
  }, [showAdvancedData])

  if (variant === 'config') {
    return (
      <WidgetConfigLayout
        title="Weather"
        description="Choose your location and control how detailed the forecast appears."
      >
        <WidgetConfigSection title="Location">
          <div className="location-search">
            <input
              type="text"
              className="config-input"
              placeholder="Search for a city..."
              value={locationSearch}
              onChange={(e) => handleLocationSearch(e.target.value)}
            />
            {suggestions.length > 0 && (
              <div className="location-suggestions">
                {suggestions.map((suggestion, index) => (
                  <button
                    type="button"
                    key={`${suggestion.placeId}-${index}`}
                    className="location-suggestion"
                    onClick={() => selectLocation(suggestion)}
                  >
                    <MapPin size={14} />
                    {suggestion.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </WidgetConfigSection>

        <WidgetConfigSection title="Forecast">
          <WidgetConfigToggle
            label="Show Hourly Forecast"
            description="Display the 24-hour rolling temperature timeline."
            checked={config.showHourly !== false}
            onChange={(checked) => onConfigUpdate({ ...config, showHourly: checked })}
          />
          <WidgetConfigToggle
            label="Show Daily Forecast"
            description="Display the 5-day outlook below the current conditions."
            checked={config.showDaily !== false}
            onChange={(checked) => onConfigUpdate({ ...config, showDaily: checked })}
          />
          <WidgetConfigToggle
            label="Enable advanced details"
            description="Allow expanded weather cards with additional metrics."
            checked={showAdvancedData}
            onChange={(checked) => onConfigUpdate({ ...config, showAdvanced: checked })}
          />
        </WidgetConfigSection>
      </WidgetConfigLayout>
    )
  }

  if (loading) {
    return (
      <div className="weather-widget-advanced">
        <div className="weather-loading">Loading weather...</div>
      </div>
    )
  }

  if (!weather) {
    return (
      <div className="weather-widget-advanced">
        <div className="weather-empty">Please configure location in settings</div>
      </div>
    )
  }

  if (weather.error === true) {
    return (
      <div className="weather-widget-advanced">
        <div className="weather-current">
          <div className="weather-location">{weather.location}</div>
          <div className="weather-main">
            <div className="weather-temp">--°</div>
            <WeatherIcon iconUri={undefined} condition="CLOUDY" size={48} />
          </div>
          <div className="weather-description">Weather data unavailable</div>
        </div>
      </div>
    )
  }

  const hourlyEnabled =
    typeof config.showHourly === 'boolean'
      ? config.showHourly
      : settings.weatherShowHourly !== false
  const dailyEnabled =
    typeof config.showDaily === 'boolean' ? config.showDaily : settings.weatherShowDaily !== false
  const showHourlyForecast = hourlyEnabled && weather.hourly.length > 0
  const showDailyForecast = dailyEnabled && weather.daily.length > 0
  const todayForecast = weather.daily?.[0]
  const showForecastStack = showHourlyForecast || showDailyForecast

  return (
    <div
      ref={widgetContainerRef}
      className={`weather-widget-advanced ${expandedView ? 'expanded' : ''}`}
    >
      {/* Current Weather */}
      <div className="weather-current">
        <div className="weather-header">
          <div className="weather-location">
            <MapPin size={14} />
            {weather.location}
          </div>
          <div className="weather-header-actions">
            <button
              className="refresh-toggle"
              type="button"
              onClick={refreshWeather}
              aria-label="Refresh weather data"
              title="Refresh weather data"
              disabled={loading}
            >
              ↻
            </button>
            {showAdvancedData ? (
              <button
                className="expand-toggle"
                type="button"
                onClick={toggleExpandedView}
                aria-label={expandedView ? 'Collapse weather details' : 'Expand weather details'}
                title={expandedView ? 'Show less' : 'Show more'}
              >
                {expandedView ? '−' : '+'}
              </button>
            ) : null}
          </div>
        </div>

        <div className="weather-main">
          <div className="weather-temp-group">
            <div className="weather-temp">{weather.current.temp}°</div>
            {weather.current.feelsLike && weather.current.feelsLike !== weather.current.temp && (
              <div className="weather-feels-like">Feels {weather.current.feelsLike}°</div>
            )}
          </div>
          <WeatherIcon
            iconUri={weather.current.iconUri}
            condition={weather.current.condition}
            size={56}
            isDark={false}
          />
        </div>

        <div className="weather-description">{weather.current.description}</div>

        <div className="weather-headline-row">
          {weather.current.condition ? (
            <div className="weather-condition-chip">
              {String(weather.current.condition).replaceAll('_', ' ')}
            </div>
          ) : null}
          {weather.current.moonPhase ? (
            <div className="weather-moon-chip">
              <Moon size={13} />
              <span>{String(weather.current.moonPhase).replaceAll('_', ' ')}</span>
            </div>
          ) : null}
        </div>

        {/* Primary Stats - Always Visible */}
        <div className="weather-primary-stats">
          {/* UV Index - Prominently displayed */}
          {weather.current.uvIndex !== null && weather.current.uvIndex !== undefined && (
            <div
              className="weather-uv-badge"
              style={{
                backgroundColor: getUVDescription(weather.current.uvIndex).color,
                color: weather.current.uvIndex > 5 ? 'white' : 'black',
              }}
            >
              <Sun size={14} />
              <span>UV {weather.current.uvIndex}</span>
            </div>
          )}

          {/* Precipitation */}
          {weather.current.precipitationProbability > 0 && (
            <div className="weather-precip-badge">
              <Umbrella size={14} />
              <span>{weather.current.precipitationProbability}%</span>
            </div>
          )}

          {/* Wind */}
          {weather.current.windSpeed !== null && (
            <div className="weather-wind-badge">
              <Wind size={14} />
              <span>{weather.current.windSpeed}</span>
              {weather.current.windCardinal && (
                <span className="wind-dir">{weather.current.windCardinal}</span>
              )}
            </div>
          )}

          {/* Humidity */}
          {weather.current.humidity !== null && (
            <div className="weather-humid-badge">
              <Droplets size={14} />
              <span>{weather.current.humidity}%</span>
            </div>
          )}
        </div>

        <div className="weather-insight-strip">
          {todayForecast?.sunrise ? (
            <div className="weather-insight-card">
              <Sunrise size={12} />
              <span>Sunrise {formatTime(todayForecast.sunrise)}</span>
            </div>
          ) : null}
          {todayForecast?.sunset ? (
            <div className="weather-insight-card">
              <Sunset size={12} />
              <span>Sunset {formatTime(todayForecast.sunset)}</span>
            </div>
          ) : null}
          {weather.current.airQuality?.aqi !== undefined &&
          weather.current.airQuality?.aqi !== null ? (
            <div className="weather-insight-card">
              <AlertTriangle size={12} />
              <span>AQI {weather.current.airQuality.aqi}</span>
            </div>
          ) : null}
        </div>

        {/* Expandable Details */}
        {showAdvancedData && expandedView && (
          <div className="weather-details-expanded">
            <div className="weather-detail-grid">
              {weather.current.pressure !== null && (
                <div className="weather-detail">
                  <Gauge size={14} />
                  <span className="detail-label">Pressure</span>
                  <span className="detail-value">{weather.current.pressure} hPa</span>
                </div>
              )}

              {weather.current.visibility !== null && (
                <div className="weather-detail">
                  <Eye size={14} />
                  <span className="detail-label">Visibility</span>
                  <span className="detail-value">
                    {weather.current.visibility}{' '}
                    {weather.current.visibilityUnit === 'MILES' ? 'mi' : 'km'}
                  </span>
                </div>
              )}

              {weather.current.dewPoint !== null && (
                <div className="weather-detail">
                  <Thermometer size={14} />
                  <span className="detail-label">Dew Point</span>
                  <span className="detail-value">{weather.current.dewPoint}°</span>
                </div>
              )}

              {weather.current.cloudCover !== null && (
                <div className="weather-detail">
                  <Cloud size={14} />
                  <span className="detail-label">Cloud Cover</span>
                  <span className="detail-value">{weather.current.cloudCover}%</span>
                </div>
              )}

              {weather.current.windGust !== null && (
                <div className="weather-detail">
                  <Wind size={14} />
                  <span className="detail-label">Wind Gust</span>
                  <span className="detail-value">{weather.current.windGust} km/h</span>
                </div>
              )}

              {weather.current.thunderstormProbability > 0 && (
                <div className="weather-detail">
                  <CloudLightning size={14} />
                  <span className="detail-label">T-Storm</span>
                  <span className="detail-value">{weather.current.thunderstormProbability}%</span>
                </div>
              )}
            </div>

            {weather.current.airQuality && (
              <div className="weather-air-quality">
                <div className="air-quality-label">Air Quality</div>
                <div
                  className="air-quality-value"
                  style={{ color: getAQIDescription(weather.current.airQuality.aqi).color }}
                >
                  {getAQIDescription(weather.current.airQuality.aqi).text}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Last Updated */}
        {weather.lastUpdated && (
          <div className="weather-updated">Last updated: {formatTime(weather.lastUpdated)}</div>
        )}
      </div>

      {showForecastStack ? (
        <div
          className={`weather-forecast-stack ${showHourlyForecast && showDailyForecast ? 'dual' : 'single'}`}
        >
          {/* Hourly Forecast */}
          {showHourlyForecast && (
            <div className="weather-forecast">
              <div className="weather-section" data-section="hourly">
                <div className="section-title">24-Hour Forecast</div>
                <div className="weather-hourly-container">
                  <div className="weather-hourly-scroll" ref={hourlyScrollRef}>
                    <div className="weather-hourly">
                      {weather.hourly.map((hour, index) => {
                        const isExpanded = expandedHours.has(index)
                        return (
                          <div
                            key={index}
                            className={`hourly-item ${hour.isNow ? 'hourly-now' : ''} ${isExpanded ? 'expanded' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleHourExpanded(index)
                            }}
                            style={{ cursor: 'pointer' }}
                          >
                            <div className="hourly-time">{hour.time}</div>
                            <WeatherIcon
                              iconUri={hour.iconUri}
                              condition={hour.condition}
                              size={32}
                              isDark={false}
                            />
                            <div className="hourly-temp">{hour.temp}°</div>
                            {hour.feelsLike !== null && hour.feelsLike !== hour.temp && (
                              <div
                                className="hourly-feels"
                                style={{ fontSize: '10px', opacity: 0.8 }}
                              >
                                {hour.feelsLike}°
                              </div>
                            )}

                            {/* Basic info always visible */}
                            {hour.precipitation > 0 && (
                              <div className="hourly-rain">
                                <Umbrella size={12} />
                                <span>{hour.precipitation}%</span>
                              </div>
                            )}

                            {/* Expandable details */}
                            {isExpanded && (
                              <div className="hourly-details-expanded">
                                {hour.wind > 0 && (
                                  <div className="hourly-detail-item">
                                    <Wind size={11} />
                                    <span className="detail-label">Wind</span>
                                    <span className="detail-value">
                                      {hour.wind} {hour.windDirection || ''}
                                    </span>
                                  </div>
                                )}

                                {hour.uvIndex !== undefined && hour.uvIndex !== null && (
                                  <div className="hourly-detail-item">
                                    <Sun size={11} />
                                    <span className="detail-label">UV</span>
                                    <span
                                      className="detail-value"
                                      style={{
                                        color: getUVDescription(hour.uvIndex).color,
                                        fontWeight: 600,
                                      }}
                                    >
                                      {hour.uvIndex}
                                    </span>
                                  </div>
                                )}

                                {hour.humidity !== null && (
                                  <div className="hourly-detail-item">
                                    <Droplets size={11} />
                                    <span className="detail-label">Humidity</span>
                                    <span className="detail-value">{hour.humidity}%</span>
                                  </div>
                                )}

                                {hour.cloudCover !== undefined && (
                                  <div className="hourly-detail-item">
                                    <Cloud size={11} />
                                    <span className="detail-label">Clouds</span>
                                    <span className="detail-value">{hour.cloudCover}%</span>
                                  </div>
                                )}

                                {hour.visibility !== null && hour.visibility !== undefined && (
                                  <div className="hourly-detail-item">
                                    <Eye size={11} />
                                    <span className="detail-label">Visibility</span>
                                    <span className="detail-value">
                                      {hour.visibility}{' '}
                                      {hour.visibilityUnit === 'MILES' ? 'mi' : 'km'}
                                    </span>
                                  </div>
                                )}

                                {hour.pressure !== null && hour.pressure !== undefined && (
                                  <div className="hourly-detail-item">
                                    <Gauge size={11} />
                                    <span className="detail-label">Pressure</span>
                                    <span className="detail-value">{hour.pressure} hPa</span>
                                  </div>
                                )}

                                {hour.dewPoint !== null && hour.dewPoint !== undefined && (
                                  <div className="hourly-detail-item">
                                    <Thermometer size={11} />
                                    <span className="detail-label">Dew Point</span>
                                    <span className="detail-value">{hour.dewPoint}°</span>
                                  </div>
                                )}

                                {hour.windGust > 0 && (
                                  <div className="hourly-detail-item">
                                    <Wind size={11} />
                                    <span className="detail-label">Gust</span>
                                    <span className="detail-value">{hour.windGust} km/h</span>
                                  </div>
                                )}

                                {hour.thunderstormProbability > 0 && (
                                  <div className="hourly-detail-item">
                                    <CloudLightning size={11} />
                                    <span className="detail-label">T-Storm</span>
                                    <span className="detail-value">
                                      {hour.thunderstormProbability}%
                                    </span>
                                  </div>
                                )}

                                {hour.description && (
                                  <div className="hourly-description">{hour.description}</div>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Daily Forecast */}
          {showDailyForecast && (
            <div className="weather-forecast">
              <div className="weather-section" data-section="daily">
                <div className="section-title">5-Day Forecast</div>
                <div className="weather-daily-grid">
                  {weather.daily.slice(0, 5).map((day, index) => {
                    const isExpanded = expandedDay === index
                    return (
                      <div
                        key={index}
                        className={`weather-day-column ${isExpanded ? 'expanded' : ''}`}
                        onClick={() => toggleDayExpanded(index)}
                      >
                        {/* Day header */}
                        <div className="day-name">{day.name}</div>

                        {/* Weather icon */}
                        <WeatherIcon
                          iconUri={day.iconUri}
                          condition={day.condition}
                          size={isExpanded ? 40 : 32}
                          isDark={false}
                        />

                        {/* Temperature */}
                        <div className="day-temps">
                          <span className="temp-high">{day.high}°</span>
                          <span className="temp-low">{day.low}°</span>
                        </div>

                        {/* Basic info always visible */}
                        {day.precipitation > 0 && (
                          <div className="day-rain">
                            <Umbrella size={12} />
                            <span>{day.precipitation}%</span>
                          </div>
                        )}

                        {/* Expanded details - smoothly animate in */}
                        {isExpanded && (
                          <div className="day-details-expanded">
                            {/* UV Index */}
                            {day.uvIndex > 0 && (
                              <div className="detail-row">
                                <Sun size={11} />
                                <span className="detail-label">UV</span>
                                <span
                                  className="detail-value"
                                  style={{
                                    color: getUVDescription(day.uvIndex).color,
                                    fontWeight: 600,
                                  }}
                                >
                                  {day.uvIndex}
                                </span>
                              </div>
                            )}

                            {/* Wind */}
                            {day.wind > 0 && (
                              <div className="detail-row">
                                <Wind size={11} />
                                <span className="detail-label">Wind</span>
                                <span className="detail-value">
                                  {day.wind} {day.windDirection || ''}
                                </span>
                              </div>
                            )}

                            {/* Humidity */}
                            {day.humidity !== null && (
                              <div className="detail-row">
                                <Droplets size={11} />
                                <span className="detail-label">Humidity</span>
                                <span className="detail-value">{day.humidity}%</span>
                              </div>
                            )}

                            {/* Feels Like */}
                            {(day.feelsLikeHigh !== null || day.feelsLikeLow !== null) && (
                              <div className="detail-row">
                                <Thermometer size={11} />
                                <span className="detail-label">Feels</span>
                                <span className="detail-value">
                                  {day.feelsLikeHigh}°/{day.feelsLikeLow}°
                                </span>
                              </div>
                            )}

                            {/* Sun times */}
                            {day.sunrise && day.sunset && (
                              <>
                                <div className="detail-row">
                                  <Sunrise size={11} />
                                  <span className="detail-label">Rise</span>
                                  <span className="detail-value">{formatTime(day.sunrise)}</span>
                                </div>
                                <div className="detail-row">
                                  <Sunset size={11} />
                                  <span className="detail-label">Set</span>
                                  <span className="detail-value">{formatTime(day.sunset)}</span>
                                </div>
                              </>
                            )}

                            {/* Description if available */}
                            {day.description && (
                              <div className="detail-description">
                                <span style={{ fontSize: '0.65rem', opacity: 0.8 }}>
                                  {day.description}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export const GoogleWeatherWidgetDisplay = (props: GoogleWeatherWidgetProps) => {
  return <GoogleWeatherWidget {...props} variant="display" />
}

export const GoogleWeatherWidgetConfig = (props: GoogleWeatherWidgetProps) => {
  return <GoogleWeatherWidget {...props} variant="config" />
}

export default GoogleWeatherWidgetDisplay
