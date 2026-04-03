import { type ComponentType, type LazyExoticComponent, lazy } from 'react'
import type { WidgetInstance } from './catalog'

export type WidgetItemClick = (item: unknown) => void

export type WidgetBaseRenderProps = {
  config: Record<string, unknown>
  onConfigUpdate: (config: Record<string, unknown>) => void
  onItemClick?: WidgetItemClick
  onOpenChatWorkspace?: () => void
  onOpenConfig?: () => void
}

export type WidgetCallbacks = {
  onChatHistoryClick?: WidgetItemClick
  onOpenChatWorkspace?: () => void
}

type SplitWidgetRegistryEntry = {
  mode: 'split'
  displayComponent: LazyExoticComponent<ComponentType<WidgetBaseRenderProps>>
  configComponent: LazyExoticComponent<ComponentType<WidgetBaseRenderProps>>
  bindCallbacks?: (
    callbacks: WidgetCallbacks
  ) => Pick<WidgetBaseRenderProps, 'onItemClick' | 'onOpenChatWorkspace'>
}

type WidgetRegistryEntry = SplitWidgetRegistryEntry

const WIDGET_REGISTRY: Record<string, WidgetRegistryEntry> = {
  weather: {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/GoogleWeatherWidget').then((module) => ({
        default: module.GoogleWeatherWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/GoogleWeatherWidget').then((module) => ({
        default: module.GoogleWeatherWidgetConfig,
      }))
    ),
  },
  stocks: {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/StockWidget').then((module) => ({
        default: module.StockWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/StockWidget').then((module) => ({
        default: module.StockWidgetConfig,
      }))
    ),
  },
  'world-clock': {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/WorldClockWidget').then((module) => ({
        default: module.WorldClockWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/WorldClockWidget').then((module) => ({
        default: module.WorldClockWidgetConfig,
      }))
    ),
  },
  todo: {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/TodoWidget').then((module) => ({
        default: module.TodoWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/TodoWidget').then((module) => ({
        default: module.TodoWidgetConfig,
      }))
    ),
  },
  calendar: {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/CalendarWidget').then((module) => ({
        default: module.CalendarWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/CalendarWidget').then((module) => ({
        default: module.CalendarWidgetConfig,
      }))
    ),
  },
  news: {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/NewsWidget').then((module) => ({
        default: module.NewsWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/NewsWidget').then((module) => ({
        default: module.NewsWidgetConfig,
      }))
    ),
  },
  'search-history': {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/SearchHistoryWidget').then((module) => ({
        default: module.SearchHistoryWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/SearchHistoryWidget').then((module) => ({
        default: module.SearchHistoryWidgetConfig,
      }))
    ),
    bindCallbacks: ({ onChatHistoryClick }) => ({
      onItemClick: onChatHistoryClick,
    }),
  },
  'google-apps': {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/GoogleAppsWidget').then((module) => ({
        default: module.GoogleAppsWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/GoogleAppsWidget').then((module) => ({
        default: module.GoogleAppsWidgetConfig,
      }))
    ),
  },
  chat: {
    mode: 'split',
    displayComponent: lazy(() =>
      import('../widgets/ChatWidget').then((module) => ({
        default: module.ChatWidgetDisplay,
      }))
    ),
    configComponent: lazy(() =>
      import('../widgets/ChatWidget').then((module) => ({
        default: module.ChatWidgetConfig,
      }))
    ),
    bindCallbacks: ({ onOpenChatWorkspace }) => ({
      onOpenChatWorkspace,
    }),
  },
}

export type WidgetVariant = 'config' | 'display'

type BuildWidgetRenderPropsOptions = {
  widget: WidgetInstance
  callbacks?: WidgetCallbacks
  onConfigUpdate: (widgetId: string, config: Record<string, unknown>) => void
  onOpenConfig?: () => void
}

export function getWidgetComponent(
  widgetType: string,
  variant: WidgetVariant
): LazyExoticComponent<ComponentType<WidgetBaseRenderProps>> | null {
  const entry = WIDGET_REGISTRY[widgetType]
  if (!entry) {
    return null
  }

  return variant === 'config' ? entry.configComponent : entry.displayComponent
}

export function resolveWidgetCallbacks(
  widgetType: string,
  callbacks?: WidgetCallbacks
): Pick<WidgetBaseRenderProps, 'onItemClick' | 'onOpenChatWorkspace'> {
  if (!callbacks) {
    return {}
  }

  const binder = WIDGET_REGISTRY[widgetType]?.bindCallbacks
  if (!binder) {
    return {}
  }

  return binder(callbacks)
}

export function buildWidgetRenderProps(
  options: BuildWidgetRenderPropsOptions
): WidgetBaseRenderProps {
  const { widget, callbacks, onConfigUpdate, onOpenConfig } = options

  return {
    config: widget.config,
    onConfigUpdate: (config) => onConfigUpdate(widget.id, config),
    onOpenConfig,
    ...resolveWidgetCallbacks(widget.type, callbacks),
  }
}
