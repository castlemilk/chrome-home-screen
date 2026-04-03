import type { UIMessage } from 'ai'

export const CHAT_SESSIONS_STORAGE_KEY = 'chatSessionsV1'
export const CHAT_PREFERENCES_STORAGE_KEY = 'chatPreferencesV1'

export type ChatSession = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messages: UIMessage[]
}

export type ChatPreferences = {
  activeSessionId: string | null
}

function withChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local)
}

function storageGet<T>(key: string, fallback: T): Promise<T> {
  if (withChromeStorage()) {
    return new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => {
        resolve((result[key] as T | undefined) ?? fallback)
      })
    })
  }

  try {
    const raw = localStorage.getItem(key)
    if (!raw) {
      return Promise.resolve(fallback)
    }
    return Promise.resolve(JSON.parse(raw) as T)
  } catch {
    return Promise.resolve(fallback)
  }
}

function storageSet<T>(key: string, value: T): Promise<void> {
  if (withChromeStorage()) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, () => resolve())
    })
  }

  localStorage.setItem(key, JSON.stringify(value))
  return Promise.resolve()
}

export async function getChatSessions(): Promise<ChatSession[]> {
  return storageGet<ChatSession[]>(CHAT_SESSIONS_STORAGE_KEY, [])
}

export async function saveChatSessions(sessions: ChatSession[]): Promise<void> {
  await storageSet(CHAT_SESSIONS_STORAGE_KEY, sessions)
}

export async function getChatPreferences(): Promise<ChatPreferences> {
  return storageGet<ChatPreferences>(CHAT_PREFERENCES_STORAGE_KEY, {
    activeSessionId: null,
  })
}

export async function saveChatPreferences(preferences: ChatPreferences): Promise<void> {
  await storageSet(CHAT_PREFERENCES_STORAGE_KEY, preferences)
}

export function createEmptySession(id: string): ChatSession {
  const now = new Date().toISOString()
  return {
    id,
    title: 'New Chat',
    createdAt: now,
    updatedAt: now,
    messages: [],
  }
}
