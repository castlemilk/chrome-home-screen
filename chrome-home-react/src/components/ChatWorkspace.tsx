import { useEffect, useMemo, useRef, useState } from 'react'
import type { UIMessage } from 'ai'
import { useChat } from '@ai-sdk/react'
import { MessageSquare, Plus, X, Copy, Check, Square, RefreshCw } from 'lucide-react'
import { createChromeRuntimeChatTransport } from '../chat/chromeTransport'
import {
  createEmptySession,
  getChatPreferences,
  getChatSessions,
  saveChatPreferences,
  saveChatSessions,
  type ChatSession,
} from '../chat/storage'
import './ChatWorkspace.css'

type ChatWorkspaceProps = {
  isOpen: boolean
  onClose: () => void
  initialPrompt?: string
  restoreSessionId?: string | null
  onPromptConsumed?: () => void
}

function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('')
    .trim()
}

function deriveSessionTitle(messages: UIMessage[], fallback: string): string {
  const firstUser = messages.find((message) => message.role === 'user')
  const firstText = firstUser ? getMessageText(firstUser) : ''
  if (!firstText) {
    return fallback
  }
  return firstText.slice(0, 42)
}

const SESSION_PERSIST_DEBOUNCE_MS = 220

function areMessagesEquivalent(previous: UIMessage[], next: UIMessage[]): boolean {
  if (previous === next) {
    return true
  }
  if (previous.length !== next.length) {
    return false
  }

  for (let index = 0; index < previous.length; index += 1) {
    const left = previous[index]
    const right = next[index]
    if (!right) {
      return false
    }

    if (left.id !== right.id || left.role !== right.role) {
      return false
    }

    if (getMessageText(left) !== getMessageText(right)) {
      return false
    }
  }

  return true
}

type ActiveChatPaneProps = {
  session: ChatSession
  initialPrompt?: string
  onPromptConsumed?: () => void
  onMessagesChange: (messages: UIMessage[]) => void
}

const ActiveChatPane = ({
  session,
  initialPrompt,
  onPromptConsumed,
  onMessagesChange,
}: ActiveChatPaneProps) => {
  const transport = useMemo(() => createChromeRuntimeChatTransport(), [])
  const [input, setInput] = useState('')
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
  const autoPromptSentRef = useRef(false)
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null)

  const { messages, sendMessage, regenerate, stop, status, error } = useChat({
    id: session.id,
    messages: session.messages,
    transport,
    body: {
      sessionId: session.id,
    },
  } as any)

  useEffect(() => {
    onMessagesChange(messages)
  }, [messages, onMessagesChange])

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, status])

  useEffect(() => {
    if (!initialPrompt?.trim() || autoPromptSentRef.current) {
      return
    }

    autoPromptSentRef.current = true
    void sendMessage({ text: initialPrompt.trim() })
    onPromptConsumed?.()
  }, [initialPrompt, onPromptConsumed, sendMessage])

  const onSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const value = input.trim()
    if (!value || status === 'submitted' || status === 'streaming') {
      return
    }

    setInput('')
    void sendMessage({ text: value })
  }

  const onCopy = async (messageId: string, text: string): Promise<void> => {
    await navigator.clipboard.writeText(text)
    setCopiedMessageId(messageId)
    window.setTimeout(() => setCopiedMessageId(null), 1500)
  }

  const isStreaming = status === 'submitted' || status === 'streaming'

  return (
    <div className="chat-workspace-main" data-e2e="chat-workspace-main">
      <div className="chat-workspace-toolbar">
        <span className={`chat-status ${status}`}>Status: {status}</span>
        <div className="chat-workspace-toolbar-actions">
          <button
            type="button"
            className="chat-toolbar-btn"
            data-e2e="chat-stop"
            aria-label="Stop generation"
            disabled={!isStreaming}
            onClick={() => {
              void stop()
            }}
          >
            <Square size={14} />
            Stop
          </button>
          <button
            type="button"
            className="chat-toolbar-btn"
            data-e2e="chat-regenerate"
            aria-label="Regenerate response"
            disabled={isStreaming || messages.length === 0}
            onClick={() => {
              void regenerate()
            }}
          >
            <RefreshCw size={14} />
            Regenerate
          </button>
        </div>
      </div>

      <div className="chat-workspace-messages" data-e2e="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-workspace-empty" data-e2e="chat-empty-state">
            <MessageSquare size={26} />
            <h3>Start a conversation</h3>
            <p>Streaming responses, session history, and quick restore are enabled.</p>
          </div>
        ) : null}

        {messages.map((message) => {
          const text = getMessageText(message)
          return (
            <div
              key={message.id}
              className={`chat-message-row ${message.role}`}
              data-e2e={`chat-message-${message.role}`}
            >
              <div className="chat-message-bubble">
                <div className="chat-message-role">
                  {message.role === 'assistant' ? 'Assistant' : 'You'}
                </div>
                <div className="chat-message-text">{text || '...'}</div>
                {message.role === 'assistant' && text ? (
                  <button
                    type="button"
                    className="chat-copy-btn"
                    data-e2e="chat-copy"
                    aria-label="Copy assistant response"
                    onClick={() => {
                      void onCopy(message.id, text)
                    }}
                  >
                    {copiedMessageId === message.id ? <Check size={14} /> : <Copy size={14} />}
                    {copiedMessageId === message.id ? 'Copied' : 'Copy'}
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}

        {error ? (
          <div className="chat-workspace-error" data-e2e="chat-error">
            {error.message}
          </div>
        ) : null}

        <div ref={scrollAnchorRef} />
      </div>

      <form className="chat-workspace-input" data-e2e="chat-input-form" onSubmit={onSubmit}>
        <input
          type="text"
          placeholder="Message the assistant..."
          value={input}
          data-e2e="chat-input"
          onChange={(event) => setInput(event.target.value)}
          disabled={isStreaming}
        />
        <button
          type="submit"
          className="chat-send-btn"
          data-e2e="chat-send"
          aria-label="Send message"
          disabled={!input.trim() || isStreaming}
        >
          Send
        </button>
      </form>
    </div>
  )
}

const ChatWorkspace = ({
  isOpen,
  onClose,
  initialPrompt,
  restoreSessionId,
  onPromptConsumed,
}: ChatWorkspaceProps) => {
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [isHydrated, setIsHydrated] = useState(false)
  const sessionPersistTimerRef = useRef<number | null>(null)
  const sessionsRef = useRef<ChatSession[]>([])

  useEffect(() => {
    sessionsRef.current = sessions
  }, [sessions])

  useEffect(() => {
    if (!isOpen) {
      setIsHydrated(false)
      return
    }

    let mounted = true
    setIsHydrated(false)

    const hydrate = async (): Promise<void> => {
      const [storedSessions, preferences] = await Promise.all([
        getChatSessions(),
        getChatPreferences(),
      ])
      if (!mounted) {
        return
      }

      const hydratedSessions =
        storedSessions.length > 0 ? storedSessions : [createEmptySession(nextId('chat'))]

      let preferredSessionId = preferences.activeSessionId
      if (restoreSessionId) {
        preferredSessionId = restoreSessionId
      }

      const existingActive = hydratedSessions.find((session) => session.id === preferredSessionId)
      const fallbackActive = existingActive?.id ?? hydratedSessions[0].id

      setSessions(hydratedSessions)
      setActiveSessionId(fallbackActive)
      setIsHydrated(true)
    }

    void hydrate()

    return () => {
      mounted = false
    }
  }, [isOpen, restoreSessionId])

  useEffect(() => {
    if (!isOpen || !isHydrated) {
      return
    }
    if (sessionPersistTimerRef.current !== null) {
      window.clearTimeout(sessionPersistTimerRef.current)
    }

    sessionPersistTimerRef.current = window.setTimeout(() => {
      void saveChatSessions(sessions)
      sessionPersistTimerRef.current = null
    }, SESSION_PERSIST_DEBOUNCE_MS)

    return () => {
      if (sessionPersistTimerRef.current !== null) {
        window.clearTimeout(sessionPersistTimerRef.current)
      }
    }
  }, [isHydrated, isOpen, sessions])

  useEffect(() => {
    if (isOpen || !isHydrated) {
      return
    }

    if (sessionPersistTimerRef.current !== null) {
      window.clearTimeout(sessionPersistTimerRef.current)
      sessionPersistTimerRef.current = null
    }

    void saveChatSessions(sessionsRef.current)
  }, [isHydrated, isOpen])

  useEffect(() => {
    if (!isOpen || !isHydrated || !activeSessionId) {
      return
    }
    void saveChatPreferences({ activeSessionId })
  }, [activeSessionId, isHydrated, isOpen])

  const orderedSessions = useMemo(
    () => [...sessions].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    [sessions]
  )
  const activeSession = useMemo(
    () => sessions.find((session) => session.id === activeSessionId) ?? null,
    [activeSessionId, sessions]
  )

  const onCreateSession = (): void => {
    const session = createEmptySession(nextId('chat'))
    setSessions((previous) => [...previous, session])
    setActiveSessionId(session.id)
  }

  const onDeleteSession = (sessionId: string): void => {
    const fallbackSession = createEmptySession(nextId('chat'))

    setSessions((previous) => {
      const filtered = previous.filter((session) => session.id !== sessionId)
      if (filtered.length > 0) {
        return filtered
      }
      return [fallbackSession]
    })

    setActiveSessionId((currentActiveSessionId) => {
      if (currentActiveSessionId !== sessionId) {
        return currentActiveSessionId
      }

      const fallback = sessionsRef.current.find((session) => session.id !== sessionId)
      return fallback?.id ?? fallbackSession.id
    })
  }

  const onMessagesChange = (messages: UIMessage[]): void => {
    if (!activeSessionId) {
      return
    }

    setSessions((previous) => {
      let changed = false
      const nextSessions = previous.map((session) => {
        if (session.id !== activeSessionId) {
          return session
        }

        if (areMessagesEquivalent(session.messages, messages)) {
          return session
        }

        changed = true
        return {
          ...session,
          title: deriveSessionTitle(messages, session.title),
          updatedAt: new Date().toISOString(),
          messages,
        }
      })

      return changed ? nextSessions : previous
    })
  }

  if (!isOpen) {
    return null
  }

  return (
    <div className="chat-workspace-overlay" data-e2e="chat-workspace-overlay" onClick={onClose}>
      <div
        className="chat-workspace-shell"
        role="dialog"
        aria-label="AI chat workspace"
        data-e2e="chat-workspace-shell"
        onClick={(event) => event.stopPropagation()}
      >
        <aside className="chat-workspace-sidebar" data-e2e="chat-sidebar">
          <div className="chat-workspace-sidebar-header">
            <h2>Chat Workspace</h2>
            <button
              type="button"
              className="chat-close-btn"
              data-e2e="chat-close"
              aria-label="Close chat workspace"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>

          <button
            type="button"
            className="chat-new-session-btn"
            data-e2e="chat-new-session"
            aria-label="Start a new chat"
            onClick={onCreateSession}
          >
            <Plus size={14} />
            New Chat
          </button>

          <div className="chat-session-list" data-e2e="chat-session-list">
            {orderedSessions.map((session) => (
              <div
                key={session.id}
                className={`chat-session-row ${activeSessionId === session.id ? 'active' : ''}`}
                data-e2e="chat-session-row"
              >
                <button
                  type="button"
                  className="chat-session-select"
                  data-e2e={`chat-session-${session.id}`}
                  onClick={() => setActiveSessionId(session.id)}
                >
                  <span className="chat-session-title">{session.title}</span>
                  <span className="chat-session-time">
                    {new Date(session.updatedAt).toLocaleTimeString()}
                  </span>
                </button>

                {sessions.length > 1 ? (
                  <button
                    type="button"
                    className="chat-session-delete"
                    aria-label="Delete chat session"
                    data-e2e="chat-session-delete"
                    onClick={() => onDeleteSession(session.id)}
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </aside>

        {activeSession ? (
          <ActiveChatPane
            key={activeSession.id}
            session={activeSession}
            initialPrompt={initialPrompt}
            onPromptConsumed={onPromptConsumed}
            onMessagesChange={onMessagesChange}
          />
        ) : null}
      </div>
    </div>
  )
}

export default ChatWorkspace
