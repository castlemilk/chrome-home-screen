import { describe, expect, it } from 'vitest'
import { getWeatherIconSvgStyle, getWeatherIconTone } from './weatherIconTheme'

describe('weather icon theme', () => {
  it('maps clear conditions to a warm accent', () => {
    expect(getWeatherIconTone('CLEAR')).toEqual({
      color: '#ffd166',
      glow: 'rgba(255, 209, 102, 0.34)',
    })
  })

  it('maps rain variants to the rain palette', () => {
    expect(getWeatherIconTone('LIGHT_RAIN_SHOWERS')).toEqual({
      color: '#74c8ff',
      glow: 'rgba(116, 200, 255, 0.24)',
    })
    expect(getWeatherIconTone('RAIN_AND_SNOW')).toEqual({
      color: '#c9f2ff',
      glow: 'rgba(201, 242, 255, 0.24)',
    })
  })

  it('maps thunderstorm variants to the storm palette', () => {
    expect(getWeatherIconTone('SCATTERED_THUNDERSTORMS')).toEqual({
      color: '#b794ff',
      glow: 'rgba(183, 148, 255, 0.28)',
    })
  })

  it('returns styled svg props for fallback icons', () => {
    expect(getWeatherIconSvgStyle('PARTLY_CLOUDY')).toMatchObject({
      color: '#ffc656',
    })
    expect(getWeatherIconSvgStyle('PARTLY_CLOUDY').filter).toContain('rgba(255, 198, 86, 0.28)')
  })
})
