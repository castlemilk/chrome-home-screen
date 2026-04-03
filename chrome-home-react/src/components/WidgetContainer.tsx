import { Suspense, memo, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Settings, X } from 'lucide-react'
import type { WidgetInstance } from '../widgets/catalog'
import {
  buildWidgetRenderProps,
  getWidgetComponent,
  type WidgetCallbacks,
  type WidgetItemClick,
  type WidgetVariant,
} from '../widgets/registry'

type WidgetContainerProps = {
  widget: WidgetInstance
  onRemove: (widgetId: string) => void
  onConfigUpdate: (widgetId: string, config: Record<string, unknown>) => void
  editMode: boolean
  onChatHistoryClick?: WidgetItemClick
  onOpenChatWorkspace?: () => void
}

type WidgetBodyProps = {
  widget: WidgetInstance
  variant: WidgetVariant
  onConfigUpdate: (widgetId: string, config: Record<string, unknown>) => void
  callbacks: WidgetCallbacks
  onOpenConfig: () => void
}

const WidgetFallback = () => (
  <div className="widget-loading-placeholder" data-e2e="widget-loading" />
)

const WidgetBody = ({ widget, variant, onConfigUpdate, callbacks, onOpenConfig }: WidgetBodyProps) => {
  const WidgetComponent = getWidgetComponent(widget.type, variant)
  if (!WidgetComponent) {
    return null
  }

  const renderProps = buildWidgetRenderProps({
    widget,
    callbacks,
    onConfigUpdate,
    onOpenConfig,
  })

  return (
    <Suspense fallback={<WidgetFallback />}>
      <WidgetComponent {...renderProps} />
    </Suspense>
  )
}

const WidgetContainer = memo(
  ({
    widget,
    onRemove,
    onConfigUpdate,
    editMode,
    onChatHistoryClick,
    onOpenChatWorkspace,
  }: WidgetContainerProps) => {
    const [showConfig, setShowConfig] = useState(false)
    const widgetCallbacks = useMemo(
      () => ({
        onChatHistoryClick,
        onOpenChatWorkspace,
      }),
      [onChatHistoryClick, onOpenChatWorkspace]
    )

    return (
      <motion.div
        className="widget-container"
        data-e2e={`widget-card-${widget.id}`}
        data-widget-type={widget.type}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.8 }}
      >
        {!editMode ? (
          <div className="widget-header">
            <div className="widget-actions">
              <button
                className="widget-action-btn"
                type="button"
                data-e2e={`widget-config-${widget.id}`}
                aria-label="Configure widget"
                onClick={() => setShowConfig((previous) => !previous)}
              >
                <Settings size={16} />
              </button>
              <button
                className="widget-action-btn"
                type="button"
                data-e2e={`widget-remove-${widget.id}`}
                aria-label="Remove widget"
                onClick={() => {
                  if (showConfig) {
                    setShowConfig(false)
                    return
                  }
                  onRemove(widget.id)
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
        ) : null}

        <AnimatePresence mode="wait">
          {showConfig ? (
            <motion.div
              key="config"
              className="widget-config"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <WidgetBody
                widget={widget}
                variant="config"
                onConfigUpdate={onConfigUpdate}
                callbacks={widgetCallbacks}
                onOpenConfig={() => setShowConfig(true)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="widget"
              className="widget-content"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <WidgetBody
                widget={widget}
                variant="display"
                onConfigUpdate={onConfigUpdate}
                callbacks={widgetCallbacks}
                onOpenConfig={() => setShowConfig(true)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    )
  },
  (previous, next) =>
    previous.widget === next.widget &&
    previous.editMode === next.editMode &&
    previous.onRemove === next.onRemove &&
    previous.onConfigUpdate === next.onConfigUpdate &&
    previous.onChatHistoryClick === next.onChatHistoryClick &&
    previous.onOpenChatWorkspace === next.onOpenChatWorkspace
)

WidgetContainer.displayName = 'WidgetContainer'

export default WidgetContainer
