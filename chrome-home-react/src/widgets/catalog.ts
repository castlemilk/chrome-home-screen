import type { WidgetTypeDefinition } from '../layout/layoutEngine'

export type WidgetCatalogEntry = WidgetTypeDefinition & {
  name: string
  description: string
  icon: string
  defaultConfig: Record<string, unknown>
}

export type WidgetInstance = {
  id: string
  type: string
  config: Record<string, unknown>
}

export const WIDGET_TYPES: Record<string, WidgetCatalogEntry> = {
  WEATHER: {
    id: 'weather',
    name: 'Weather',
    description: 'Current weather and forecast',
    icon: '🌤️',
    defaultConfig: {
      location: '',
      units: 'celsius',
      showAdvanced: false,
      showHourly: true,
      showDaily: true,
    },
    defaultSize: { w: 4, h: 5 },
    minSize: { w: 2, h: 2 },
    responsiveMinSize: {
      xl: { w: 3, h: 3 },
      lg: { w: 3, h: 3 },
      md: { w: 2, h: 2 },
      sm: { w: 2, h: 2 },
      xs: { w: 2, h: 2 },
      xxs: { w: 2, h: 2 },
    },
  },
  STOCKS: {
    id: 'stocks',
    name: 'Stocks',
    description: 'Track your favorite stocks',
    icon: '📈',
    defaultConfig: {
      watchlists: [
        {
          id: 'default',
          name: 'Main',
          symbols: ['AAPL', 'GOOGL', 'MSFT'],
        },
      ],
      activeWatchlistId: 'default',
      symbols: ['AAPL', 'GOOGL', 'MSFT'],
      interval: '1d',
      showSummary: true,
      showChart: true,
      refreshIntervalSec: 60,
    },
    defaultSize: { w: 4, h: 5 },
    minSize: { w: 2, h: 3 },
    responsiveMinSize: {
      xl: { w: 3, h: 4 },
      lg: { w: 3, h: 4 },
      md: { w: 2, h: 3 },
      sm: { w: 2, h: 3 },
      xs: { w: 1, h: 3 },
      xxs: { w: 1, h: 3 },
    },
  },
  WORLD_CLOCK: {
    id: 'world-clock',
    name: 'World Clock',
    description: 'Multiple time zones at a glance',
    icon: '🌍',
    defaultConfig: {
      clocks: [
        { city: 'New York', timezone: 'America/New_York', offset: '-5' },
        { city: 'London', timezone: 'Europe/London', offset: '0' },
        { city: 'Tokyo', timezone: 'Asia/Tokyo', offset: '+9' },
      ],
      displayFormat: {
        showSeconds: true,
        use24Hour: true,
        showDate: true,
        showDayOfWeek: true,
        showTimezone: false,
      },
      showTimeTravel: true,
    },
    defaultSize: { w: 4, h: 5 },
    minSize: { w: 2, h: 3 },
    responsiveMinSize: {
      xl: { w: 3, h: 4 },
      lg: { w: 3, h: 4 },
      md: { w: 2, h: 3 },
      sm: { w: 2, h: 3 },
      xs: { w: 1, h: 2 },
      xxs: { w: 1, h: 2 },
    },
  },
  TODO: {
    id: 'todo',
    name: 'Todo List',
    description: 'Keep track of your tasks',
    icon: '✅',
    defaultConfig: {
      showCompleted: true,
      showRemainingCount: true,
      allowInlineEdit: true,
      inputPlaceholder: 'Add new task...',
    },
    defaultSize: { w: 3, h: 5 },
    minSize: { w: 2, h: 3 },
    responsiveMinSize: {
      xl: { w: 3, h: 4 },
      lg: { w: 3, h: 4 },
      md: { w: 2, h: 3 },
      sm: { w: 2, h: 3 },
      xs: { w: 1, h: 3 },
      xxs: { w: 1, h: 3 },
    },
  },
  CALENDAR: {
    id: 'calendar',
    name: 'Calendar',
    description: 'View your upcoming events',
    icon: '📅',
    defaultConfig: {
      startWeekOnMonday: true,
      showWeekNumbers: false,
      showAdjacentDays: true,
      highlightToday: true,
    },
    defaultSize: { w: 6, h: 5 },
    minSize: { w: 2, h: 3 },
    responsiveMinSize: {
      xl: { w: 4, h: 4 },
      lg: { w: 4, h: 4 },
      md: { w: 3, h: 3 },
      sm: { w: 2, h: 3 },
      xs: { w: 1, h: 3 },
      xxs: { w: 1, h: 3 },
    },
  },
  NEWS: {
    id: 'news',
    name: 'News Feed',
    description: 'Stay updated with latest news',
    icon: '📰',
    defaultConfig: {
      topic: 'top',
      limit: 6,
      openInNewTab: true,
      showSource: true,
    },
    defaultSize: { w: 5, h: 6 },
    minSize: { w: 2, h: 3 },
    responsiveMinSize: {
      xl: { w: 4, h: 4 },
      lg: { w: 3, h: 4 },
      md: { w: 3, h: 3 },
      sm: { w: 3, h: 3 },
      xs: { w: 2, h: 3 },
      xxs: { w: 2, h: 3 },
    },
  },
  SEARCH_HISTORY: {
    id: 'search-history',
    name: 'Search History',
    description: 'Recent searches with favicons',
    icon: '🔍',
    defaultConfig: {
      displayLimit: 10,
      showTypeBadges: true,
      showTimestamps: true,
      allowDelete: true,
    },
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 2, h: 2 },
    responsiveMinSize: {
      xl: { w: 3, h: 3 },
      lg: { w: 3, h: 3 },
      md: { w: 2, h: 2 },
      sm: { w: 2, h: 2 },
      xs: { w: 1, h: 2 },
      xxs: { w: 1, h: 2 },
    },
  },
  GOOGLE_APPS: {
    id: 'google-apps',
    name: 'Google Apps',
    description: 'Quick access to Google services',
    icon: '🎯',
    defaultConfig: {
      appIds: ['search', 'gmail', 'calendar', 'drive', 'docs', 'sheets', 'meet', 'maps'],
      columns: 4,
      showLabels: true,
      openInNewTab: true,
    },
    defaultSize: { w: 3, h: 4 },
    minSize: { w: 2, h: 3 },
    responsiveMinSize: {
      xl: { w: 3, h: 4 },
      lg: { w: 3, h: 4 },
      md: { w: 2, h: 3 },
      sm: { w: 2, h: 3 },
      xs: { w: 2, h: 3 },
      xxs: { w: 2, h: 3 },
    },
  },
  CHAT: {
    id: 'chat',
    name: 'AI Chat',
    description: 'Launch a ChatGPT-style workspace',
    icon: '💬',
    defaultConfig: {
      ctaLabel: 'Open Chat Workspace',
      description: 'Open the workspace for ChatGPT-style conversations.',
      showSessionCount: true,
      showLastActive: true,
    },
    defaultSize: { w: 3, h: 3 },
    minSize: { w: 2, h: 2 },
    responsiveMinSize: {
      xl: { w: 3, h: 3 },
      lg: { w: 3, h: 3 },
      md: { w: 2, h: 2 },
      sm: { w: 2, h: 2 },
      xs: { w: 2, h: 2 },
      xxs: { w: 2, h: 2 },
    },
  },
}

export const ALL_WIDGET_TYPES = Object.values(WIDGET_TYPES)
