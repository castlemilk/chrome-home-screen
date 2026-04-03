import React, { useEffect, useMemo, useState } from 'react'
import ReactDOM from 'react-dom/client'
import {
  Home,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  LayoutGrid,
  Palette,
  BarChart3,
  ExternalLink,
} from 'lucide-react'
import './popup.css'

type ExtensionSettings = {
  userName?: string
}

type SyncStorageSnapshot = {
  settings?: ExtensionSettings
  widgets?: unknown[]
}

const EXTENSION_SURFACES = new Set(['chrome://newtab/', 'chrome://newtab'])

function isExtensionHomeUrl(url: string | undefined): boolean {
  if (!url) {
    return false
  }
  return url.includes('chrome-extension://') || EXTENSION_SURFACES.has(url)
}

function Popup() {
  const [userName, setUserName] = useState('')
  const [widgetCount, setWidgetCount] = useState(0)
  const [version, setVersion] = useState('1.0.0')
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    chrome.storage.sync.get(['settings', 'widgets'], (result: SyncStorageSnapshot) => {
      if (result.settings?.userName) {
        setUserName(result.settings.userName)
      }
      setWidgetCount(Array.isArray(result.widgets) ? result.widgets.length : 0)
    })

    setVersion(chrome.runtime.getManifest().version)
  }, [])

  const userBadge = useMemo(() => {
    if (!userName) {
      return 'Operator'
    }
    return userName
  }, [userName])

  const openNewTab = (): void => {
    chrome.tabs.create({ url: 'chrome://newtab' })
    window.close()
  }

  const withCurrentTab = (callback: (tab: chrome.tabs.Tab | undefined) => void): void => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      callback(tabs[0])
    })
  }

  const refreshAllData = (): void => {
    setRefreshing(true)

    withCurrentTab((currentTab) => {
      if (currentTab?.id && isExtensionHomeUrl(currentTab.url)) {
        chrome.tabs.reload(currentTab.id, () => {
          window.setTimeout(() => {
            setRefreshing(false)
            window.close()
          }, 480)
        })
        return
      }

      setRefreshing(false)
    })
  }

  const openSettingsTab = (tab: string | null = null): void => {
    const targetTab = tab ?? 'appearance'

    withCurrentTab((currentTab) => {
      chrome.storage.local.set({ openSettingsOnLoad: true, settingsTab: targetTab }, () => {
        if (currentTab?.id && isExtensionHomeUrl(currentTab.url)) {
          chrome.tabs.reload(currentTab.id)
          window.close()
          return
        }

        chrome.tabs.create({ url: chrome.runtime.getURL('index.html') })
        window.close()
      })
    })
  }

  return (
    <div className="popup-container">
      <header className="popup-header">
        <div className="popup-branding">
          <div className="popup-title">
            <Home size={20} />
            <span>Chrome Home</span>
          </div>
          <div className="popup-subtitle">Command Center</div>
        </div>
        <div className="popup-version">v{version}</div>
      </header>

      <div className="popup-glow" aria-hidden="true" />

      <section className="user-info">
        <div className="user-main">
          <div className="user-name">{userBadge}</div>
          <div className="user-greeting">Control your new tab experience</div>
        </div>
        <div className="user-pill">
          <BarChart3 size={14} />
          <span>
            {widgetCount} widget{widgetCount === 1 ? '' : 's'} active
          </span>
        </div>
      </section>

      <main className="popup-content">
        <section className="menu-section">
          <div className="section-title">Quick Actions</div>
          <button type="button" className="quick-action" onClick={openNewTab}>
            <Plus size={16} />
            <span>Open New Tab</span>
            <ExternalLink size={14} />
          </button>
          <button type="button" className="quick-action" onClick={refreshAllData} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? 'spinning' : ''} />
            <span>{refreshing ? 'Refreshed!' : 'Refresh All Data'}</span>
          </button>
        </section>

        <section className="menu-section">
          <div className="section-title">Settings</div>
          <button type="button" className="menu-item" onClick={() => openSettingsTab()}>
            <div className="menu-item-icon">
              <Settings size={17} />
            </div>
            <div className="menu-item-text">
              <div className="menu-item-title">Full Settings</div>
              <div className="menu-item-description">Customize appearance & widgets</div>
            </div>
          </button>
          <button type="button" className="menu-item" onClick={() => openSettingsTab('widgets')}>
            <div className="menu-item-icon">
              <LayoutGrid size={17} />
            </div>
            <div className="menu-item-text">
              <div className="menu-item-title">Manage Widgets</div>
              <div className="menu-item-description">Add, remove, and arrange modules</div>
            </div>
          </button>
          <button type="button" className="menu-item" onClick={() => openSettingsTab('appearance')}>
            <div className="menu-item-icon">
              <Palette size={17} />
            </div>
            <div className="menu-item-text">
              <div className="menu-item-title">Change Background</div>
              <div className="menu-item-description">Switch visual mood and wallpaper</div>
            </div>
          </button>
          <button type="button" className="menu-item" onClick={() => openSettingsTab('general')}>
            <div className="menu-item-icon">
              <Sparkles size={17} />
            </div>
            <div className="menu-item-text">
              <div className="menu-item-title">AI Chat Settings</div>
              <div className="menu-item-description">Tune provider and model behavior</div>
            </div>
          </button>
        </section>
      </main>
    </div>
  )
}

export default Popup

const container = document.getElementById('popup-root')
if (container) {
  const root = ReactDOM.createRoot(container)
  root.render(
    <React.StrictMode>
      <Popup />
    </React.StrictMode>,
  )
}
