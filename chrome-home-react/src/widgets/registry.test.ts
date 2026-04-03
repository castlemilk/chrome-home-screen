import { describe, expect, it, vi } from 'vitest'
import { buildWidgetRenderProps, getWidgetComponent, resolveWidgetCallbacks } from './registry'

describe('widget registry composition', () => {
  it('maps search-history callbacks to onItemClick only', () => {
    const onChatHistoryClick = vi.fn()

    const callbacks = resolveWidgetCallbacks('search-history', {
      onChatHistoryClick,
      onOpenChatWorkspace: vi.fn(),
    })

    expect(callbacks.onItemClick).toBe(onChatHistoryClick)
    expect(callbacks.onOpenChatWorkspace).toBeUndefined()
  })

  it('maps chat callbacks to onOpenChatWorkspace only', () => {
    const onOpenChatWorkspace = vi.fn()

    const callbacks = resolveWidgetCallbacks('chat', {
      onChatHistoryClick: vi.fn(),
      onOpenChatWorkspace,
    })

    expect(callbacks.onOpenChatWorkspace).toBe(onOpenChatWorkspace)
    expect(callbacks.onItemClick).toBeUndefined()
  })

  it('resolves split widget components by variant', () => {
    const chatDisplay = getWidgetComponent('chat', 'display')
    const chatConfig = getWidgetComponent('chat', 'config')
    const weatherDisplay = getWidgetComponent('weather', 'display')
    const weatherConfig = getWidgetComponent('weather', 'config')

    expect(chatDisplay).toBeDefined()
    expect(chatConfig).toBeDefined()
    expect(weatherDisplay).toBeDefined()
    expect(weatherConfig).toBeDefined()
    expect(chatDisplay).not.toBe(chatConfig)
    expect(weatherDisplay).not.toBe(weatherConfig)
  })

  it('builds explicit props for split widgets', () => {
    const onConfigUpdate = vi.fn()
    const onOpenChatWorkspace = vi.fn()
    const onOpenConfig = vi.fn()

    const chatDisplayProps = buildWidgetRenderProps({
      widget: {
        id: 'chat-1',
        type: 'chat',
        config: { foo: 'bar' },
      },
      callbacks: {
        onChatHistoryClick: vi.fn(),
        onOpenChatWorkspace,
      },
      onConfigUpdate,
      onOpenConfig,
    })

    const chatConfigProps = buildWidgetRenderProps({
      widget: {
        id: 'chat-1',
        type: 'chat',
        config: { foo: 'baz' },
      },
      callbacks: {
        onChatHistoryClick: vi.fn(),
        onOpenChatWorkspace,
      },
      onConfigUpdate,
      onOpenConfig,
    })

    const weatherConfigProps = buildWidgetRenderProps({
      widget: {
        id: 'weather-1',
        type: 'weather',
        config: { units: 'celsius' },
      },
      onConfigUpdate,
      onOpenConfig,
    })

    expect('isConfigMode' in chatDisplayProps).toBe(false)
    expect('isConfigMode' in chatConfigProps).toBe(false)
    expect('isConfigMode' in weatherConfigProps).toBe(false)
    expect(chatDisplayProps.onOpenChatWorkspace).toBe(onOpenChatWorkspace)
    expect(chatConfigProps.onOpenChatWorkspace).toBe(onOpenChatWorkspace)
    expect(chatDisplayProps.onItemClick).toBeUndefined()
    expect(chatDisplayProps.onOpenConfig).toBe(onOpenConfig)
    expect(weatherConfigProps.onOpenConfig).toBe(onOpenConfig)

    chatDisplayProps.onConfigUpdate({ foo: 'updated' })
    expect(onConfigUpdate).toHaveBeenCalledWith('chat-1', { foo: 'updated' })
  })

  it('returns null for unknown widget components', () => {
    expect(getWidgetComponent('unknown-widget', 'display')).toBeNull()
  })
})
