import type { CSSProperties } from 'react'

type WeatherIconTone = {
  color: string
  glow: string
}

const WEATHER_ICON_TONES = {
  clear: { color: '#ffd166', glow: 'rgba(255, 209, 102, 0.34)' },
  partlyCloudy: { color: '#ffc656', glow: 'rgba(255, 198, 86, 0.28)' },
  cloudy: { color: '#d9e7f5', glow: 'rgba(204, 222, 242, 0.24)' },
  rain: { color: '#74c8ff', glow: 'rgba(116, 200, 255, 0.24)' },
  snow: { color: '#c9f2ff', glow: 'rgba(201, 242, 255, 0.24)' },
  hail: { color: '#9ddfff', glow: 'rgba(157, 223, 255, 0.26)' },
  storm: { color: '#b794ff', glow: 'rgba(183, 148, 255, 0.28)' },
  wind: { color: '#98d8ff', glow: 'rgba(152, 216, 255, 0.22)' },
  fog: { color: '#bfd4eb', glow: 'rgba(191, 212, 235, 0.2)' },
  neutral: { color: '#d7e3f1', glow: 'rgba(215, 227, 241, 0.2)' },
} satisfies Record<string, WeatherIconTone>

export function normalizeWeatherCondition(condition?: string | null): string {
  return String(condition ?? '').trim().toUpperCase()
}

export function getWeatherIconTone(condition?: string | null): WeatherIconTone {
  const normalized = normalizeWeatherCondition(condition)

  if (!normalized) {
    return WEATHER_ICON_TONES.neutral
  }

  if (normalized.includes('THUNDER')) {
    return WEATHER_ICON_TONES.storm
  }

  if (normalized.includes('HAIL')) {
    return WEATHER_ICON_TONES.hail
  }

  if (normalized.includes('SNOW') || normalized.includes('BLIZZARD')) {
    return WEATHER_ICON_TONES.snow
  }

  if (normalized.includes('RAIN') || normalized.includes('SHOWER') || normalized.includes('DRIZZLE')) {
    return WEATHER_ICON_TONES.rain
  }

  if (normalized.includes('FOG') || normalized.includes('MIST')) {
    return WEATHER_ICON_TONES.fog
  }

  if (normalized.includes('WIND')) {
    return WEATHER_ICON_TONES.wind
  }

  if (normalized.includes('PARTLY') || normalized.includes('MOSTLY_CLEAR')) {
    return WEATHER_ICON_TONES.partlyCloudy
  }

  if (normalized.includes('CLEAR') || normalized.includes('SUNNY')) {
    return WEATHER_ICON_TONES.clear
  }

  if (normalized.includes('CLOUD') || normalized.includes('OVERCAST')) {
    return WEATHER_ICON_TONES.cloudy
  }

  return WEATHER_ICON_TONES.neutral
}

export function getWeatherIconSvgStyle(condition?: string | null): CSSProperties {
  const tone = getWeatherIconTone(condition)

  return {
    color: tone.color,
    filter: `drop-shadow(0 4px 12px rgba(6, 16, 36, 0.26)) drop-shadow(0 0 16px ${tone.glow})`,
  }
}
