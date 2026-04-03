import { useCallback, useEffect, useMemo, useState } from 'react'
import { MessageSquare, Sparkles } from 'lucide-react'
import { CHAT_SESSIONS_STORAGE_KEY, getChatSessions, type ChatSession } from '../chat/storage'
import type { WidgetBaseRenderProps } from './registry'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'
import './ChatWidget.css'

type ChatWidgetConfig = {
  ctaLabel?: string
  description?: string
  showSessionCount?: boolean
  showLastActive?: boolean
}

type ChatWidgetProps = Pick<
  WidgetBaseRenderProps,
  'config' | 'onConfigUpdate' | 'onOpenChatWorkspace'
>

const DEFAULT_CHAT_WIDGET_CONFIG: Required<ChatWidgetConfig> = {
  ctaLabel: 'Open Chat Workspace',
  description: 'Open the workspace for ChatGPT-style conversations.',
  showSessionCount: true,
  showLastActive: true,
}

function normalizeChatWidgetConfig(
  config: WidgetBaseRenderProps['config']
): Required<ChatWidgetConfig> {
  const ctaLabel =
    typeof config.ctaLabel === 'string' && config.ctaLabel.trim().length > 0
      ? config.ctaLabel.trim()
      : DEFAULT_CHAT_WIDGET_CONFIG.ctaLabel
  const description =
    typeof config.description === 'string' && config.description.trim().length > 0
      ? config.description.trim()
      : DEFAULT_CHAT_WIDGET_CONFIG.description

  return {
    ctaLabel,
    description,
    showSessionCount: config.showSessionCount !== false,
    showLastActive: config.showLastActive !== false,
  }
}

const useChatSessionMetrics = () => {
  const [sessionCount, setSessionCount] = useState(0)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)

  const applySessionMetrics = useCallback((sessions: ChatSession[]): void => {
    setSessionCount(sessions.length)
    const newest = sessions.reduce<string | null>((latest, session) => {
      if (!latest || session.updatedAt > latest) {
        return session.updatedAt
      }
      return latest
    }, null)
    setLastUpdated(newest)
  }, [])

  useEffect(() => {
    let mounted = true
    const refreshIfMounted = async (): Promise<void> => {
      const sessions = await getChatSessions()
      if (!mounted) {
        return
      }
      applySessionMetrics(sessions)
    }

    void refreshIfMounted()

    const onVisibilityChange = (): void => {
      if (!document.hidden) {
        void refreshIfMounted()
      }
    }

    const onStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ): void => {
      if (areaName !== 'local' || !changes[CHAT_SESSIONS_STORAGE_KEY]) {
        return
      }
      const nextValue = changes[CHAT_SESSIONS_STORAGE_KEY].newValue as ChatSession[] | undefined
      if (nextValue) {
        applySessionMetrics(nextValue)
        return
      }
      void refreshIfMounted()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(onStorageChanged)
    }

    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(onStorageChanged)
      }
    }
  }, [applySessionMetrics])

  return { sessionCount, lastUpdated }
}

export const ChatWidgetDisplay = ({ config, onOpenChatWorkspace }: ChatWidgetProps) => {
  const { sessionCount, lastUpdated } = useChatSessionMetrics()
  const resolved = useMemo(() => normalizeChatWidgetConfig(config), [config])

  return (
    <div className="chat-widget" data-e2e="chat-widget-tile">
      <div className="chat-widget-header">
        <div className="chat-widget-title-wrap">
          <Sparkles size={16} />
          <h3 className="chat-widget-title">AI Chat</h3>
        </div>
        {resolved.showSessionCount ? (
          <span className="chat-widget-count" data-e2e="chat-widget-session-count">
            {sessionCount} session{sessionCount === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>

      <p className="chat-widget-description">{resolved.description}</p>

      <button
        type="button"
        className="chat-widget-open"
        aria-label="Open AI chat workspace"
        data-e2e="chat-widget-open"
        onClick={onOpenChatWorkspace}
      >
        <MessageSquare size={16} />
        {resolved.ctaLabel}
      </button>

      {resolved.showLastActive ? (
        <div className="chat-widget-footer">
          {lastUpdated
            ? `Last active: ${new Date(lastUpdated).toLocaleTimeString()}`
            : 'No chats yet'}
        </div>
      ) : null}
    </div>
  )
}

export const ChatWidgetConfig = ({ config, onConfigUpdate }: ChatWidgetProps) => {
  const resolved = useMemo(() => normalizeChatWidgetConfig(config), [config])

  const updateConfig = (partial: Partial<ChatWidgetConfig>) => {
    onConfigUpdate({
      ...config,
      ...partial,
    })
  }

  return (
    <div data-e2e="chat-widget-config">
      <WidgetConfigLayout
        title="AI Chat"
        description="Tune how the chat launcher looks and what context it shows."
        footer={
          <button
            type="button"
            className="config-button"
            onClick={() => onConfigUpdate({ ...DEFAULT_CHAT_WIDGET_CONFIG })}
          >
            Reset to Defaults
          </button>
        }
      >
        <WidgetConfigSection title="Content">
          <label className="config-label" htmlFor="chat-widget-description">
            Description
          </label>
          <input
            id="chat-widget-description"
            className="config-input"
            value={resolved.description}
            onChange={(event) => updateConfig({ description: event.target.value })}
          />

          <label className="config-label" htmlFor="chat-widget-button-label">
            Button label
          </label>
          <input
            id="chat-widget-button-label"
            className="config-input"
            value={resolved.ctaLabel}
            onChange={(event) => updateConfig({ ctaLabel: event.target.value })}
          />
        </WidgetConfigSection>

        <WidgetConfigSection title="Status Indicators">
          <WidgetConfigToggle
            label="Show session count"
            description="Display current number of saved chat sessions."
            checked={resolved.showSessionCount}
            onChange={(checked) => updateConfig({ showSessionCount: checked })}
          />
          <WidgetConfigToggle
            label="Show last active time"
            description="Show recent activity timestamp in the footer."
            checked={resolved.showLastActive}
            onChange={(checked) => updateConfig({ showLastActive: checked })}
          />
        </WidgetConfigSection>
      </WidgetConfigLayout>
    </div>
  )
}

export default ChatWidgetDisplay
