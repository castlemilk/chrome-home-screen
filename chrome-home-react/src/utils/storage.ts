// Chrome storage API wrapper with a resilient localStorage fallback for development.

type StorageValues = Record<string, unknown>
type StorageGetKeys = string | string[] | null | StorageValues | undefined
type StorageGetCallback = (result: StorageValues) => void

type StorageAreaLike = {
  get: (keys: StorageGetKeys, callback: StorageGetCallback) => void
  set: (items: StorageValues, callback?: () => void) => void
}

type StorageLike = {
  sync: StorageAreaLike
}

function normalizeKeys(keys: StorageGetKeys): string[] {
  if (typeof keys === 'string') {
    return [keys]
  }

  if (Array.isArray(keys)) {
    return keys
  }

  if (keys && typeof keys === 'object') {
    return Object.keys(keys)
  }

  return Object.keys(localStorage)
}

const mockStorage: StorageLike = {
  sync: {
    get: (keys, callback) => {
      const result: StorageValues = {}
      const requestedKeys = normalizeKeys(keys)

      requestedKeys.forEach((key) => {
        const stored = localStorage.getItem(key)
        if (stored === null) {
          if (keys && typeof keys === 'object' && !Array.isArray(keys) && Object.prototype.hasOwnProperty.call(keys, key)) {
            result[key] = (keys as StorageValues)[key]
          }
          return
        }

        try {
          result[key] = JSON.parse(stored) as unknown
        } catch {
          result[key] = stored
        }
      })

      callback(result)
    },
    set: (items, callback) => {
      Object.entries(items).forEach(([key, value]) => {
        localStorage.setItem(key, JSON.stringify(value))
      })

      callback?.()
    },
  },
}

export const storage: StorageLike = typeof window !== 'undefined' && window.chrome?.storage ? window.chrome.storage : mockStorage
