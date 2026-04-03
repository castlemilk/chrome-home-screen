import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Settings, Move, Sparkles } from 'lucide-react'
import { Responsive, WidthProvider } from 'react-grid-layout'
import WidgetContainer from './components/WidgetContainer'
import TimeDisplay from './components/TimeDisplay'
import Greeting from './components/Greeting'
import SearchBar from './components/SearchBar'
import BackgroundSelector from './components/BackgroundSelector'
import OnboardingWizard from './components/OnboardingWizard'
import SettingsPanel from './components/SettingsPanel'
import ChatWorkspace from './components/ChatWorkspace'
import { WidgetProvider } from './contexts/WidgetContext'
import { SettingsProvider, useSettings, ONBOARDING_VERSION } from './contexts/SettingsContext'
import { storage } from './utils/storage'
import { ALL_WIDGET_TYPES, type WidgetCatalogEntry, type WidgetInstance } from './widgets/catalog'
import {
  appendWidgetToLayouts,
  GRID_COLUMNS,
  normalizeAndReflowLayouts,
  preserveReportedLayoutsForActiveBreakpoint,
  rebuildLayouts,
  removeWidgetFromLayouts,
  type LayoutItem,
  type LayoutsMap,
} from './layout/layoutEngine'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'

type E2EPositionUpdate = {
  widgetId: string
  breakpoint: keyof LayoutsMap
  position: { x: number; y: number }
}

type E2ESizeUpdate = {
  widgetId: string
  breakpoint: keyof LayoutsMap
  size: { w: number; h: number }
}

declare global {
  interface Window {
    __BHS_E2E__?: {
      moveWidget: (update: E2EPositionUpdate) => void
      resizeWidget: (update: E2ESizeUpdate) => void
      getLayouts: () => LayoutsMap
    }
  }
}

const ResponsiveGridLayout = WidthProvider(Responsive)

const defaultLayouts: LayoutsMap = {
  xl: [
    { i: 'time-display', x: 4, y: 0, w: 4, h: 2, static: false, minW: 3, minH: 1, maxW: 12 },
    { i: 'greeting', x: 4, y: 2, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 12 },
    { i: 'search-bar', x: 4, y: 3, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 8 },
  ],
  lg: [
    { i: 'time-display', x: 4, y: 0, w: 4, h: 2, static: false, minW: 3, minH: 1, maxW: 12 },
    { i: 'greeting', x: 4, y: 2, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 12 },
    { i: 'search-bar', x: 4, y: 3, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 8 },
  ],
  md: [
    { i: 'time-display', x: 2, y: 0, w: 4, h: 2, static: false, minW: 3, minH: 1, maxW: 8 },
    { i: 'greeting', x: 2, y: 2, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 8 },
    { i: 'search-bar', x: 2, y: 3, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 6 },
  ],
  sm: [
    { i: 'time-display', x: 1, y: 0, w: 4, h: 2, static: false, minW: 3, minH: 1, maxW: 6 },
    { i: 'greeting', x: 1, y: 2, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 6 },
    { i: 'search-bar', x: 1, y: 3, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 5 },
  ],
  xs: [
    { i: 'time-display', x: 0, y: 0, w: 4, h: 2, static: false, minW: 3, minH: 1, maxW: 4 },
    { i: 'greeting', x: 0, y: 2, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 4 },
    { i: 'search-bar', x: 0, y: 3, w: 4, h: 1, static: false, minW: 3, minH: 1, maxW: 4 },
  ],
  xxs: [
    { i: 'time-display', x: 0, y: 0, w: 2, h: 2, static: false, minW: 2, minH: 1, maxW: 2 },
    { i: 'greeting', x: 0, y: 2, w: 2, h: 1, static: false, minW: 2, minH: 1, maxW: 2 },
    { i: 'search-bar', x: 0, y: 3, w: 2, h: 1, static: false, minW: 2, minH: 1, maxW: 2 },
  ],
}

const LAYOUT_PERSIST_DEBOUNCE_MS = 150
const GRID_BREAKPOINT_WIDTHS = {
  xl: 1400,
  lg: 1200,
  md: 996,
  sm: 768,
  xs: 480,
  xxs: 0,
} satisfies Record<keyof LayoutsMap, number>

function getBreakpointForWidth(width: number): keyof LayoutsMap {
  if (width > GRID_BREAKPOINT_WIDTHS.xl) {
    return 'xl'
  }

  if (width > GRID_BREAKPOINT_WIDTHS.lg) {
    return 'lg'
  }

  if (width > GRID_BREAKPOINT_WIDTHS.md) {
    return 'md'
  }

  if (width > GRID_BREAKPOINT_WIDTHS.sm) {
    return 'sm'
  }

  if (width > GRID_BREAKPOINT_WIDTHS.xs) {
    return 'xs'
  }

  return 'xxs'
}

function calculateRowHeight(viewportHeight: number): number {
  const baseHeight = viewportHeight / 15
  const minHeight = 50
  const maxHeight = 100
  return Math.max(minHeight, Math.min(maxHeight, baseHeight))
}

function AppContent() {
  const { settings, updateSettings, isHydrated: areSettingsHydrated } = useSettings()
  const [widgets, setWidgets] = useState<WidgetInstance[]>([])
  const [layouts, setLayouts] = useState<LayoutsMap>(defaultLayouts)
  const [isHydrated, setIsHydrated] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [settingsTab, setSettingsTab] = useState('appearance')
  const [isDragging, setIsDragging] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [viewport, setViewport] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  })
  const [activeBreakpoint, setActiveBreakpoint] = useState<keyof LayoutsMap>(() =>
    getBreakpointForWidth(window.innerWidth)
  )
  const [showChatWorkspace, setShowChatWorkspace] = useState(false)
  const [chatInitialPrompt, setChatInitialPrompt] = useState('')
  const [chatRestoreSessionId, setChatRestoreSessionId] = useState<string | null>(null)
  const widgetStorage = useMemo(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return chrome.storage.local
    }

    return storage.sync
  }, [])
  const persistTimerRef = useRef<number | null>(null)
  const widgetsRef = useRef<WidgetInstance[]>([])
  const widgetIdsRef = useRef<string[]>([])
  const layoutsRef = useRef<LayoutsMap>(defaultLayouts)
  const activeBreakpointRef = useRef<keyof LayoutsMap>(getBreakpointForWidth(window.innerWidth))

  const widgetIdsInOrder = useMemo(() => widgets.map((widget) => widget.id), [widgets])
  const rowHeight = useMemo(() => calculateRowHeight(viewport.height), [viewport.height])
  const topActionState = editMode ? 'Layout mode active' : 'Layout mode ready'
  const showOnboarding =
    areSettingsHydrated &&
    settings.onboardingVersion === ONBOARDING_VERSION &&
    settings.onboardingDismissed !== true

  useEffect(() => {
    let frameId: number | null = null

    const handleResize = () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId)
      }

      frameId = window.requestAnimationFrame(() => {
        const nextViewport = {
          width: window.innerWidth,
          height: window.innerHeight,
        }
        const nextBreakpoint = getBreakpointForWidth(nextViewport.width)

        setViewport((previous) => {
          if (previous.width === nextViewport.width && previous.height === nextViewport.height) {
            return previous
          }
          return nextViewport
        })
        activeBreakpointRef.current = nextBreakpoint
        setActiveBreakpoint(nextBreakpoint)
      })
    }

    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId)
      }
    }
  }, [])

  useEffect(() => {
    widgetsRef.current = widgets
  }, [widgets])

  useEffect(() => {
    widgetIdsRef.current = widgetIdsInOrder
  }, [widgetIdsInOrder])

  useEffect(() => {
    layoutsRef.current = layouts
  }, [layouts])

  useEffect(() => {
    activeBreakpointRef.current = activeBreakpoint
  }, [activeBreakpoint])

  const resetLayouts = useCallback(() => {
    const currentWidgetIds = widgetsRef.current.map((widget) => widget.id)
    const rebuilt = rebuildLayouts({
      widgetIds: currentWidgetIds,
      widgetTypes: ALL_WIDGET_TYPES,
      coreLayouts: defaultLayouts,
    })
    layoutsRef.current = rebuilt
    setLayouts(rebuilt)
    widgetStorage.set({ widgets: widgetsRef.current, layouts: rebuilt })
  }, [widgetStorage])

  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'R') {
        event.preventDefault()
        resetLayouts()
      }
    }

    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [resetLayouts])

  useEffect(() => {
    const handleMessage = (
      request: { action?: string; tab?: string },
      _sender: chrome.runtime.MessageSender,
      sendResponse: (arg0: { success: boolean }) => void
    ): boolean | undefined => {
      if (request.action === 'openSettings') {
        if (request.tab) {
          setSettingsTab(request.tab)
        }
        setShowSettings(true)
        sendResponse({ success: true })
        return true
      }
      if (request.action === 'refreshAll') {
        window.location.reload()
        sendResponse({ success: true })
        return true
      }
      return undefined
    }

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(handleMessage)
      return () => {
        chrome.runtime.onMessage.removeListener(handleMessage)
      }
    }

    return undefined
  }, [])

  useEffect(() => {
    widgetStorage.get(
      ['widgets', 'layouts'],
      (result: { widgets?: WidgetInstance[]; layouts?: Partial<LayoutsMap> }) => {
        const storedWidgets = result.widgets ?? []
        widgetsRef.current = storedWidgets
        widgetIdsRef.current = storedWidgets.map((widget) => widget.id)
        setWidgets(storedWidgets)

        const normalizedLayouts = normalizeAndReflowLayouts({
          layouts: result.layouts ?? {},
          widgetIdsInOrder: storedWidgets.map((widget) => widget.id),
          widgetTypes: ALL_WIDGET_TYPES,
          coreLayouts: defaultLayouts,
        })

        layoutsRef.current = normalizedLayouts
        setLayouts(normalizedLayouts)
        setIsHydrated(true)
        widgetStorage.set({ widgets: storedWidgets, layouts: normalizedLayouts })
      }
    )

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(
        ['openSettingsOnLoad', 'settingsTab'],
        (result: { openSettingsOnLoad?: boolean; settingsTab?: string }) => {
          if (result.openSettingsOnLoad) {
            setSettingsTab(result.settingsTab || 'appearance')
            setShowSettings(true)
            chrome.storage.local.remove(['openSettingsOnLoad', 'settingsTab'])
          }
        }
      )
    }
  }, [widgetStorage])

  useEffect(() => {
    if (!isHydrated) {
      return
    }
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current)
    }

    persistTimerRef.current = window.setTimeout(() => {
      widgetStorage.set({ widgets, layouts })
      persistTimerRef.current = null
    }, LAYOUT_PERSIST_DEBOUNCE_MS)

    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current)
      }
    }
  }, [isHydrated, layouts, widgetStorage, widgets])

  const openChatWorkspace = useCallback(
    (options?: { prompt?: string; restoreSessionId?: string | null }) => {
      setChatInitialPrompt(options?.prompt ?? '')
      setChatRestoreSessionId(options?.restoreSessionId ?? null)
      setShowChatWorkspace(true)
    },
    []
  )

  const addWidget = useCallback(
    (widgetType: WidgetCatalogEntry) => {
      const newWidgetId = `${widgetType.id}-${Date.now()}`
      const nextWidgets = [
        ...widgetsRef.current,
        {
          id: newWidgetId,
          type: widgetType.id,
          config: { ...widgetType.defaultConfig },
        },
      ]

      widgetsRef.current = nextWidgets
      widgetIdsRef.current = nextWidgets.map((widget) => widget.id)
      setWidgets(nextWidgets)

      const nextLayouts = appendWidgetToLayouts({
        layouts: layoutsRef.current,
        widgetId: newWidgetId,
        widgetType,
        coreLayouts: defaultLayouts,
        allWidgetTypes: ALL_WIDGET_TYPES,
        widgetIdsInOrder: nextWidgets.map((widget) => widget.id),
      })

      layoutsRef.current = nextLayouts
      setLayouts(nextLayouts)
      widgetStorage.set({ widgets: nextWidgets, layouts: nextLayouts })
    },
    [widgetStorage]
  )

  const removeWidget = useCallback(
    (widgetId: string) => {
      const nextWidgets = widgetsRef.current.filter((widget) => widget.id !== widgetId)
      widgetsRef.current = nextWidgets
      widgetIdsRef.current = nextWidgets.map((widget) => widget.id)
      setWidgets(nextWidgets)

      const removed = removeWidgetFromLayouts({
        layouts: layoutsRef.current,
        widgetId,
        coreLayouts: defaultLayouts,
      })

      const normalized = normalizeAndReflowLayouts({
        layouts: removed,
        widgetIdsInOrder: nextWidgets.map((widget) => widget.id),
        widgetTypes: ALL_WIDGET_TYPES,
        coreLayouts: defaultLayouts,
      })

      layoutsRef.current = normalized
      setLayouts(normalized)
      widgetStorage.set({ widgets: nextWidgets, layouts: normalized })
    },
    [widgetStorage]
  )

  const updateWidgetConfig = useCallback(
    (widgetId: string, newConfig: Record<string, unknown>) => {
      setWidgets((previous) => {
        const updatedWidgets = previous.map((widget) =>
          widget.id === widgetId ? { ...widget, config: newConfig } : widget
        )
        widgetsRef.current = updatedWidgets
        widgetIdsRef.current = updatedWidgets.map((widget) => widget.id)
        widgetStorage.set({ widgets: updatedWidgets, layouts: layoutsRef.current })
        return updatedWidgets
      })
    },
    [widgetStorage]
  )

  const onLayoutChange = useCallback(
    (currentLayout: LayoutItem[], reportedLayouts: Partial<LayoutsMap>) => {
      if (!editMode) {
        return
      }

      const mergedLayouts = preserveReportedLayoutsForActiveBreakpoint({
        savedLayouts: layoutsRef.current,
        reportedLayouts,
        currentLayout,
        activeBreakpoint: activeBreakpointRef.current,
      })

      const normalized = normalizeAndReflowLayouts({
        layouts: mergedLayouts,
        widgetIdsInOrder: widgetIdsRef.current,
        widgetTypes: ALL_WIDGET_TYPES,
        coreLayouts: defaultLayouts,
      })

      layoutsRef.current = normalized
      setLayouts(normalized)
      widgetStorage.set({ widgets: widgetsRef.current, layouts: normalized })
    },
    [editMode, widgetStorage]
  )

  const onDragStart = useCallback(() => setIsDragging(true), [])
  const onDragStop = useCallback(() => setIsDragging(false), [])
  const onChatHistoryClick = useCallback(
    (item: unknown) => {
      const historyItem = item as { query?: string; chatId?: string | null }
      openChatWorkspace({
        prompt: historyItem?.query,
        restoreSessionId: historyItem?.chatId ?? null,
      })
    },
    [openChatWorkspace]
  )
  const onWidgetChatOpen = useCallback(() => {
    openChatWorkspace()
  }, [openChatWorkspace])
  const widgetContextValue = useMemo(
    () => ({
      widgets,
      addWidget,
      removeWidget,
      updateWidgetConfig,
    }),
    [addWidget, removeWidget, updateWidgetConfig, widgets]
  )

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const moveWidget = ({ widgetId, breakpoint, position }: E2EPositionUpdate): void => {
      setLayouts((previous) => {
        const base = previous[breakpoint] ?? []
        const patched = {
          ...previous,
          [breakpoint]: base.map((item) =>
            item.i === widgetId ? { ...item, x: position.x, y: position.y } : item
          ),
        }

        const normalized = normalizeAndReflowLayouts({
          layouts: patched,
          widgetIdsInOrder: widgetIdsRef.current,
          widgetTypes: ALL_WIDGET_TYPES,
          coreLayouts: defaultLayouts,
        })

        layoutsRef.current = normalized
        return normalized
      })
    }

    const resizeWidget = ({ widgetId, breakpoint, size }: E2ESizeUpdate): void => {
      setLayouts((previous) => {
        const base = previous[breakpoint] ?? []
        const patched = {
          ...previous,
          [breakpoint]: base.map((item) =>
            item.i === widgetId ? { ...item, w: size.w, h: size.h } : item
          ),
        }

        const normalized = normalizeAndReflowLayouts({
          layouts: patched,
          widgetIdsInOrder: widgetIdsRef.current,
          widgetTypes: ALL_WIDGET_TYPES,
          coreLayouts: defaultLayouts,
        })

        layoutsRef.current = normalized
        return normalized
      })
    }

    window.__BHS_E2E__ = {
      moveWidget,
      resizeWidget,
      getLayouts: () => layoutsRef.current,
    }

    return () => {
      delete window.__BHS_E2E__
    }
  }, [])

  return (
    <WidgetProvider value={widgetContextValue}>
      <div
        className={`app ${isDragging ? 'dragging' : ''} ${editMode ? 'edit-mode' : ''}`}
        data-e2e="home-app"
        data-e2e-ready={isHydrated && areSettingsHydrated ? 'true' : 'false'}
        data-e2e-breakpoint={activeBreakpoint}
      >
        <BackgroundSelector />

        <ResponsiveGridLayout
          className="grid-layout"
          layouts={layouts}
          onLayoutChange={onLayoutChange}
          onDragStart={onDragStart}
          onDragStop={onDragStop}
          onBreakpointChange={(nextBreakpoint) => {
            const resolvedBreakpoint = nextBreakpoint as keyof LayoutsMap
            activeBreakpointRef.current = resolvedBreakpoint
            setActiveBreakpoint(resolvedBreakpoint)
          }}
          breakpoints={GRID_BREAKPOINT_WIDTHS}
          cols={GRID_COLUMNS}
          rowHeight={rowHeight}
          margin={viewport.width < 768 ? [8, 8] : [16, 16]}
          containerPadding={viewport.width < 768 ? [10, 10] : [20, 20]}
          isDraggable={editMode}
          isResizable={editMode}
          draggableHandle=".drag-handle"
          resizeHandles={['se']}
          compactType={null}
          preventCollision={true}
          autoSize={false}
          useCSSTransforms={true}
          verticalCompact={false}
        >
          <div key="time-display" className="grid-item core-item" data-e2e="core-time-display">
            {editMode && (
              <div className="drag-handle">
                <Move size={16} />
              </div>
            )}
            <TimeDisplay />
          </div>

          <div key="greeting" className="grid-item core-item" data-e2e="core-greeting">
            {editMode && (
              <div className="drag-handle">
                <Move size={16} />
              </div>
            )}
            <Greeting />
          </div>

          <div key="search-bar" className="grid-item core-item" data-e2e="core-search-bar">
            {editMode && (
              <div className="drag-handle">
                <Move size={16} />
              </div>
            )}
            <SearchBar onOpenChatWorkspace={openChatWorkspace} />
          </div>

          {widgets.map((widget) => (
            <div
              key={widget.id}
              className="grid-item widget-item"
              data-e2e={`widget-instance-${widget.id}`}
              data-widget-type={widget.type}
            >
              {editMode && (
                <div className="drag-handle widget-drag-handle">
                  <Move size={16} />
                </div>
              )}
              <WidgetContainer
                widget={widget}
                onRemove={removeWidget}
                onConfigUpdate={updateWidgetConfig}
                editMode={editMode}
                onChatHistoryClick={onChatHistoryClick}
                onOpenChatWorkspace={onWidgetChatOpen}
              />
            </div>
          ))}
        </ResponsiveGridLayout>

        <div className="top-actions-shell">
          <div className="top-actions-meta" aria-hidden="true">
            <span className="top-actions-kicker">Control Deck</span>
            <span className="top-actions-state">{topActionState}</span>
          </div>

          <div className="top-actions" data-e2e="top-actions">
            <motion.button
              className={`edit-mode-btn ${editMode ? 'active' : ''}`}
              data-e2e="toggle-edit-mode"
              aria-label={editMode ? 'Exit edit mode' : 'Enter edit mode'}
              onClick={() => setEditMode((previous) => !previous)}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              title={editMode ? 'Exit Edit Mode' : 'Edit Layout'}
            >
              <Move size={18} />
              <span className="top-action-label">Layout</span>
            </motion.button>

            <motion.button
              className="settings-btn"
              data-e2e="open-settings"
              aria-label="Open settings"
              onClick={() => setShowSettings(true)}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              title="Open Settings"
            >
              <Settings size={18} />
              <span className="top-action-label">Settings</span>
            </motion.button>

            <motion.button
              className="chat-launch-btn"
              data-e2e="open-chat-workspace"
              aria-label="Open chat workspace"
              onClick={() => openChatWorkspace()}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              title="Open Chat Workspace"
            >
              <Sparkles size={18} />
              <span className="top-action-label">Chat</span>
            </motion.button>
          </div>
        </div>

        {showOnboarding ? (
          <OnboardingWizard
            editMode={editMode}
            onEnableLayoutMode={() => setEditMode(true)}
            onOpenWidgetGallery={() => {
              setSettingsTab('widgets')
              setShowSettings(true)
            }}
            onOpenBackgroundSettings={() => {
              setSettingsTab('appearance')
              setShowSettings(true)
            }}
            onDismiss={() => updateSettings({ onboardingDismissed: true })}
          />
        ) : null}

        <AnimatePresence>
          {showSettings ? (
            <SettingsPanel onClose={() => setShowSettings(false)} initialTab={settingsTab} />
          ) : null}
        </AnimatePresence>

        <ChatWorkspace
          isOpen={showChatWorkspace}
          initialPrompt={chatInitialPrompt}
          restoreSessionId={chatRestoreSessionId}
          onPromptConsumed={() => {
            setChatInitialPrompt('')
            setChatRestoreSessionId(null)
          }}
          onClose={() => {
            setShowChatWorkspace(false)
            setChatInitialPrompt('')
            setChatRestoreSessionId(null)
          }}
        />
      </div>
    </WidgetProvider>
  )
}

function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  )
}

export default App
