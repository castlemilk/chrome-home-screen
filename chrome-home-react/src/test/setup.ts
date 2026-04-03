import '@testing-library/jest-dom'
import { vi, beforeEach, afterEach } from 'vitest'

type StorageSnapshot = Record<string, unknown>
type StorageGetKeys = string | string[] | StorageSnapshot | null | undefined
type StorageAreaName = 'sync' | 'local'
type StorageChangeMap = Record<string, chrome.storage.StorageChange>

const mockStorage: Record<StorageAreaName, StorageSnapshot> = {
  sync: {},
  local: {},
}

const storageChangedListeners = new Set<
  (
    changes: StorageChangeMap,
    areaName: 'sync' | 'local' | 'managed' | 'session'
  ) => void
>()

function clearStorageSnapshot(storage: StorageSnapshot): void {
  for (const key of Object.keys(storage)) {
    delete storage[key]
  }
}

function normalizeStorageResult(
  storage: StorageSnapshot,
  keys: StorageGetKeys
): StorageSnapshot {
  if (keys == null) {
    return { ...storage }
  }

  if (typeof keys === 'string') {
    return keys in storage ? { [keys]: storage[keys] } : {}
  }

  if (Array.isArray(keys)) {
    return keys.reduce<StorageSnapshot>((acc, key) => {
      if (key in storage) {
        acc[key] = storage[key]
      }
      return acc
    }, {})
  }

  const defaults = { ...keys }
  for (const key of Object.keys(defaults)) {
    if (key in storage) {
      defaults[key] = storage[key]
    }
  }
  return defaults
}

function emitStorageChange(areaName: StorageAreaName, changes: StorageChangeMap): void {
  for (const listener of storageChangedListeners) {
    listener(changes, areaName)
  }
}

function createStorageArea(areaName: StorageAreaName): chrome.storage.StorageArea {
  const target = mockStorage[areaName]

  const get = (
    firstArg?: StorageGetKeys | ((items: StorageSnapshot) => void),
    secondArg?: (items: StorageSnapshot) => void
  ): Promise<StorageSnapshot> | void => {
    const callback = typeof firstArg === 'function' ? firstArg : secondArg
    const keys = typeof firstArg === 'function' ? null : firstArg
    const result = normalizeStorageResult(target, keys)
    callback?.(result)

    if (callback) {
      return
    }
    return Promise.resolve(result)
  }

  const set = (items: StorageSnapshot, callback?: () => void): Promise<void> | void => {
    const changes = Object.entries(items).reduce<StorageChangeMap>(
      (acc, [key, newValue]) => {
        acc[key] = { oldValue: target[key], newValue }
        return acc
      },
      {}
    )

    Object.assign(target, items)
    callback?.()

    if (Object.keys(changes).length > 0) {
      emitStorageChange(areaName, changes)
    }

    if (callback) {
      return
    }
    return Promise.resolve()
  }

  const remove = (
    keys: string | string[],
    callback?: () => void
  ): Promise<void> | void => {
    const keyList = Array.isArray(keys) ? keys : [keys]
    const changes = keyList.reduce<StorageChangeMap>((acc, key) => {
      if (key in target) {
        acc[key] = { oldValue: target[key], newValue: undefined }
        delete target[key]
      }
      return acc
    }, {})

    callback?.()

    if (Object.keys(changes).length > 0) {
      emitStorageChange(areaName, changes)
    }

    if (callback) {
      return
    }
    return Promise.resolve()
  }

  const clear = (callback?: () => void): Promise<void> | void => {
    const changes = Object.entries(target).reduce<StorageChangeMap>(
      (acc, [key, oldValue]) => {
        acc[key] = { oldValue, newValue: undefined }
        return acc
      },
      {}
    )

    for (const key of Object.keys(target)) {
      delete target[key]
    }

    callback?.()

    if (Object.keys(changes).length > 0) {
      emitStorageChange(areaName, changes)
    }

    if (callback) {
      return
    }
    return Promise.resolve()
  }

  const getBytesInUse = (
    firstArg?: string | string[] | null | ((bytesInUse: number) => void),
    secondArg?: (bytesInUse: number) => void
  ): Promise<number> | void => {
    const callback = typeof firstArg === 'function' ? firstArg : secondArg
    const keys = typeof firstArg === 'function' ? null : firstArg
    const result = normalizeStorageResult(target, keys)
    const bytes = new TextEncoder().encode(JSON.stringify(result)).length
    callback?.(bytes)

    if (callback) {
      return
    }
    return Promise.resolve(bytes)
  }

  const getKeys = (callback?: (keys: string[]) => void): Promise<string[]> | void => {
    const keys = Object.keys(target)
    callback?.(keys)
    if (callback) {
      return
    }
    return Promise.resolve(keys)
  }

  const setAccessLevel = (
    _accessOptions: { accessLevel: `${chrome.storage.AccessLevel}` },
    callback?: () => void
  ): Promise<void> | void => {
    callback?.()
    if (callback) {
      return
    }
    return Promise.resolve()
  }

  return {
    get: vi.fn(get) as unknown as chrome.storage.StorageArea['get'],
    set: vi.fn(set) as unknown as chrome.storage.StorageArea['set'],
    remove: vi.fn(remove) as unknown as chrome.storage.StorageArea['remove'],
    clear: vi.fn(clear) as unknown as chrome.storage.StorageArea['clear'],
    getBytesInUse: vi.fn(getBytesInUse) as unknown as chrome.storage.StorageArea['getBytesInUse'],
    getKeys: vi.fn(getKeys) as unknown as chrome.storage.StorageArea['getKeys'],
    setAccessLevel: vi.fn(setAccessLevel) as unknown as chrome.storage.StorageArea['setAccessLevel'],
    onChanged: createChromeEvent<(
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: 'sync' | 'local' | 'managed' | 'session'
    ) => void>(),
  } as unknown as chrome.storage.StorageArea
}

function createChromeEvent<T extends (...args: any[]) => void>(): chrome.events.Event<T> {
  const listeners = new Set<T>()
  return {
    addListener: vi.fn((listener: T) => {
      listeners.add(listener)
    }),
    removeListener: vi.fn((listener: T) => {
      listeners.delete(listener)
    }),
    hasListener: vi.fn((listener: T) => listeners.has(listener)),
    hasListeners: vi.fn(() => listeners.size > 0),
    getRules: vi.fn(),
    removeRules: vi.fn(),
    addRules: vi.fn(),
  } as unknown as chrome.events.Event<T>
}

const storageChangedEvent = {
  addListener: vi.fn(
    (
      listener: (
        changes: { [key: string]: chrome.storage.StorageChange },
        areaName: 'sync' | 'local' | 'managed' | 'session'
      ) => void
    ) => {
      storageChangedListeners.add(listener)
    }
  ),
  removeListener: vi.fn(
    (
      listener: (
        changes: { [key: string]: chrome.storage.StorageChange },
        areaName: 'sync' | 'local' | 'managed' | 'session'
      ) => void
    ) => {
      storageChangedListeners.delete(listener)
    }
  ),
  hasListener: vi.fn(
    (
      listener: (
        changes: { [key: string]: chrome.storage.StorageChange },
        areaName: 'sync' | 'local' | 'managed' | 'session'
      ) => void
    ) => storageChangedListeners.has(listener)
  ),
  hasListeners: vi.fn(() => storageChangedListeners.size > 0),
  getRules: vi.fn(),
  removeRules: vi.fn(),
  addRules: vi.fn(),
} as unknown as typeof chrome.storage.onChanged

const runtimeOnMessage = createChromeEvent<
  (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void
  ) => void
>()

const runtimeOnConnect = createChromeEvent<(port: chrome.runtime.Port) => void>()

const mockChrome = {
  storage: {
    sync: createStorageArea('sync'),
    local: createStorageArea('local'),
    onChanged: storageChangedEvent,
  },
  runtime: {
    id: 'test-extension-id',
    getURL: vi.fn((path = '') => `chrome-extension://test-extension-id/${path}`),
    getManifest: vi.fn(() => ({
      version: '1.0.0',
      manifest_version: 3 as const,
      name: 'Chrome Home Extension',
    })),
    onMessage: runtimeOnMessage,
    onConnect: runtimeOnConnect,
    onInstalled: createChromeEvent<(details: chrome.runtime.InstalledDetails) => void>(),
    onStartup: createChromeEvent<() => void>(),
    connect: vi.fn(
      () =>
        ({
          name: 'chat-stream',
          disconnect: vi.fn(),
          postMessage: vi.fn(),
          onDisconnect: createChromeEvent<(port: chrome.runtime.Port) => void>(),
          onMessage: createChromeEvent<(message: unknown, port: chrome.runtime.Port) => void>(),
        }) as unknown as chrome.runtime.Port
    ),
    sendMessage: vi.fn(),
  },
  tabs: {
    create: vi.fn(),
    query: vi.fn(),
    reload: vi.fn(),
  },
  search: {
    query: vi.fn(),
  },
} as unknown as typeof chrome

Object.defineProperty(globalThis, 'chrome', {
  value: mockChrome,
  writable: true,
  configurable: true,
})

const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
Object.defineProperty(globalThis, 'fetch', {
  value: fetchMock,
  writable: true,
  configurable: true,
})

Object.defineProperty(globalThis, 'indexedDB', {
  value: {
    open: vi.fn(),
    deleteDatabase: vi.fn(),
    cmp: vi.fn(),
    databases: vi.fn(async () => []),
  } as unknown as IDBFactory,
  writable: true,
  configurable: true,
})

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn((query: string) => {
    const mediaQueryList: MediaQueryList = {
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }
    return mediaQueryList
  }),
})

beforeEach(() => {
  clearStorageSnapshot(mockStorage.sync)
  clearStorageSnapshot(mockStorage.local)
  storageChangedListeners.clear()

  globalThis.fetch = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 200 })
  )
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.clearAllMocks()
})
