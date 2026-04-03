// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion } from 'framer-motion'
import { X, Image, Plus, Check, Server, Cloud, Loader } from 'lucide-react'
import { useSettings } from '../contexts/SettingsContext'
import { useWidgets } from '../contexts/WidgetContext'
import { useState, useEffect } from 'react'
import { WIDGET_TYPES } from '../widgets/catalog'
import imageService from '../services/imageService'
import {
  createJwstSelectableBackgrounds,
  gradientBackgrounds,
  unsplashCollections,
  unsplashCategoryLabels,
  unsplashCategoryOrder,
  type JwstSelectableBackground,
  type UnsplashBackground,
  type UnsplashCategoryKey,
} from '../backgrounds/catalog'
import {
  getChatConfiguration,
  updateChatConfig,
  getLocalModels,
  testConnection,
} from '../services/chatService'

type SettingsPanelProps = {
  onClose: () => void
  initialTab?: string
}

type BackgroundView = 'all' | 'gradients' | 'jwst' | 'unsplash'

const SettingsPanel = ({ onClose, initialTab = 'appearance' }: SettingsPanelProps) => {
  const { settings, updateSettings } = useSettings()
  const { addWidget, widgets } = useWidgets()
  const [activeTab, setActiveTab] = useState(initialTab)
  const [gcsImages, setGcsImages] = useState<JwstSelectableBackground[]>(
    createJwstSelectableBackgrounds(null)
  )
  const [gcsLoading, setGcsLoading] = useState(false)
  const [chatConfig, setChatConfig] = useState(null)
  const [localModels, setLocalModels] = useState([])
  const [testingConnection, setTestingConnection] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState(null)

  // Update active tab when initialTab changes (e.g., from popup message)
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  // Load GCS images and chat config when panel opens
  useEffect(() => {
    loadGCSImages()
    loadChatConfig()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load chat models when switching to local provider
  useEffect(() => {
    if (chatConfig?.provider === 'local') {
      loadLocalModels()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatConfig?.provider])

  const loadChatConfig = async () => {
    const config = await getChatConfiguration()
    setChatConfig(config)
  }

  const loadLocalModels = async () => {
    try {
      const models = await getLocalModels()
      setLocalModels(models)
    } catch (error) {
      console.error('Failed to load local models:', error)
      setLocalModels([])
    }
  }

  const handleChatConfigUpdate = async (updates) => {
    const newConfig = { ...chatConfig, ...updates }
    setChatConfig(newConfig)
    await updateChatConfig(newConfig)

    // Reload models if switching to local
    if (updates.provider === 'local') {
      loadLocalModels()
    }
  }

  const handleTestConnection = async () => {
    setTestingConnection(true)
    setConnectionStatus(null)

    try {
      const result = await testConnection()
      if (result.success) {
        setConnectionStatus({ success: true, message: 'Connection successful!' })
        await loadLocalModels()
      } else {
        setConnectionStatus({
          success: false,
          message: 'error' in result ? result.error : 'Connection failed',
        })
      }
    } catch (error) {
      setConnectionStatus({
        success: false,
        message: error instanceof Error ? error.message : 'Connection failed',
      })
    } finally {
      setTestingConnection(false)
    }
  }

  const loadGCSImages = async () => {
    setGcsLoading(true)
    try {
      const manifest = await imageService.loadManifest()
      setGcsImages(createJwstSelectableBackgrounds(manifest))
    } catch (error) {
      console.error('Failed to load GCS images:', error)
      setGcsImages(createJwstSelectableBackgrounds(null))
    } finally {
      setGcsLoading(false)
    }
  }

  const [selectedUnsplashCategory, setSelectedUnsplashCategory] =
    useState<UnsplashCategoryKey>('space')
  const [backgroundSearch, setBackgroundSearch] = useState('')
  const [backgroundView, setBackgroundView] = useState<BackgroundView>('all')

  // Check if a widget type is already added
  const isWidgetAdded = (widgetTypeId) => {
    return widgets.some((w) => w.type === widgetTypeId)
  }

  // Handle widget addition
  const handleWidgetAdd = (widgetType) => {
    addWidget(widgetType)
  }

  const handleBackgroundChange = (type, value, imageUrl = null, source = 'local') => {
    updateSettings({
      backgroundType: type,
      background: value,
      backgroundUrl: imageUrl,
      backgroundSource: source,
    })
    // Update body background
    if (type === 'gradient') {
      document.body.className = ''
      document.body.setAttribute('data-bg', value)
    } else if (type === 'image') {
      document.body.className = 'image-background'
      document.body.removeAttribute('data-bg')
    }
  }

  const isJwstOptionActive = (image: JwstSelectableBackground) => {
    if (settings.backgroundType !== 'image') {
      return false
    }

    if (settings.background === image.id && settings.backgroundSource === image.source) {
      return true
    }

    return (
      typeof settings.backgroundUrl === 'string' &&
      settings.backgroundUrl.length > 0 &&
      settings.backgroundUrl === image.backgroundUrl &&
      (settings.backgroundSource === 'gcs' || settings.backgroundSource === 'local')
    )
  }

  const normalizedBackgroundSearch = backgroundSearch.trim().toLowerCase()

  const matchesBackgroundSearch = (values: Array<string | undefined>) => {
    if (!normalizedBackgroundSearch) {
      return true
    }

    return values.some((value) => value?.toLowerCase().includes(normalizedBackgroundSearch))
  }

  const visibleGradients = gradientBackgrounds.filter((gradient) =>
    matchesBackgroundSearch([gradient.name, gradient.description])
  )

  const visibleJwstImages = gcsImages.filter((image) =>
    matchesBackgroundSearch([image.name, image.description, image.distance, image.captured])
  )

  const visibleUnsplashImages: Array<UnsplashBackground & { category: UnsplashCategoryKey }> = (
    normalizedBackgroundSearch
      ? unsplashCategoryOrder.flatMap((category) =>
          unsplashCollections[category].map((image) => ({ ...image, category }))
        )
      : unsplashCollections[selectedUnsplashCategory].map((image) => ({
          ...image,
          category: selectedUnsplashCategory,
        }))
  ).filter((image) =>
    matchesBackgroundSearch([image.name, image.description, unsplashCategoryLabels[image.category]])
  )

  const showGradientSection = backgroundView === 'all' || backgroundView === 'gradients'
  const showJwstSection = backgroundView === 'all' || backgroundView === 'jwst'
  const showUnsplashSection = backgroundView === 'all' || backgroundView === 'unsplash'
  const hasVisibleBackgroundResults =
    (showGradientSection && visibleGradients.length > 0) ||
    (showJwstSection && visibleJwstImages.length > 0) ||
    (showUnsplashSection && visibleUnsplashImages.length > 0)

  return (
    <motion.div
      className="settings-overlay"
      data-e2e="settings-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="settings-container"
        data-e2e="settings-container"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header">
          <h2 className="settings-title">Settings</h2>
          <button
            className="settings-close-btn"
            aria-label="Close settings"
            data-e2e="settings-close"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <div className="settings-tabs">
          <button
            className={`settings-tab ${activeTab === 'appearance' ? 'active' : ''}`}
            data-e2e="settings-tab-appearance"
            onClick={() => setActiveTab('appearance')}
          >
            Appearance
          </button>
          <button
            className={`settings-tab ${activeTab === 'general' ? 'active' : ''}`}
            data-e2e="settings-tab-general"
            onClick={() => setActiveTab('general')}
          >
            General
          </button>
          <button
            className={`settings-tab ${activeTab === 'widgets' ? 'active' : ''}`}
            data-e2e="settings-tab-widgets"
            onClick={() => setActiveTab('widgets')}
          >
            Widgets
          </button>
        </div>

        <div className="settings-content">
          {activeTab === 'appearance' && (
            <div className="settings-section">
              <div className="settings-group">
                <h3 className="settings-group-title">Background</h3>
                <div className="background-toolbar" data-e2e="background-browser-toolbar">
                  <label className="background-search">
                    <span className="background-search-label">Search backgrounds</span>
                    <input
                      type="search"
                      className="background-search-input"
                      placeholder="Search by mood, place, or object"
                      value={backgroundSearch}
                      data-e2e="background-search"
                      onChange={(e) => setBackgroundSearch(e.target.value)}
                    />
                  </label>

                  <div
                    className="background-filter-chips"
                    role="tablist"
                    aria-label="Background sources"
                  >
                    {(
                      [
                        ['all', 'All'],
                        ['gradients', 'Gradients'],
                        ['jwst', 'NASA Webb'],
                        ['unsplash', 'Unsplash'],
                      ] as Array<[BackgroundView, string]>
                    ).map(([view, label]) => (
                      <button
                        key={view}
                        type="button"
                        className={`background-filter-chip ${backgroundView === view ? 'active' : ''}`}
                        data-e2e={`background-view-${view}`}
                        aria-pressed={backgroundView === view}
                        onClick={() => setBackgroundView(view)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {showGradientSection && visibleGradients.length > 0 && (
                  <div className="background-section" data-e2e="background-section-gradients">
                    <h4 className="background-section-title">Gradients</h4>
                    <div className="background-grid">
                      {visibleGradients.map((gradient) => (
                        <button
                          key={gradient.value}
                          type="button"
                          className={`background-option ${settings.backgroundType === 'gradient' && settings.background === gradient.value ? 'active' : ''}`}
                          data-e2e={`background-option-gradient-${gradient.value}`}
                          aria-pressed={
                            settings.backgroundType === 'gradient' &&
                            settings.background === gradient.value
                          }
                          title={`${gradient.name}. ${gradient.description}`}
                          onClick={() => handleBackgroundChange('gradient', gradient.value)}
                        >
                          <div
                            className="background-preview gradient-preview"
                            style={{ background: gradient.colors }}
                          />
                          <div className="background-copy">
                            <span className="background-name">{gradient.name}</span>
                            <span className="background-description">{gradient.description}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showJwstSection && (
                  <div className="background-section" data-e2e="background-section-jwst">
                    <h4 className="background-section-title">NASA Webb Images</h4>
                    {gcsLoading && (
                      <p className="background-section-hint">
                        Syncing the latest NASA thumbnails. Local fallbacks stay selectable.
                      </p>
                    )}
                    {visibleJwstImages.length > 0 ? (
                      <div className="background-grid image-grid">
                        {visibleJwstImages.map((image) => (
                          <button
                            key={image.id}
                            type="button"
                            className={`background-option jwst-image-option ${isJwstOptionActive(image) ? 'active' : ''}`}
                            data-e2e={`background-option-jwst-${image.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                            aria-pressed={isJwstOptionActive(image)}
                            title={`${image.name}. ${image.description}`}
                            onClick={() =>
                              handleBackgroundChange(
                                'image',
                                image.id,
                                image.backgroundUrl,
                                image.source
                              )
                            }
                          >
                            <div className="background-preview image-preview">
                              <img src={image.thumbnail} alt={image.name} loading="lazy" />
                              <div className="image-icon">
                                <Image size={16} />
                              </div>
                              {image.description && (
                                <div className="jwst-metadata-tooltip">
                                  <div className="jwst-metadata-title">{image.name}</div>
                                  <div className="jwst-metadata-description">
                                    {image.description}
                                  </div>
                                  {image.distance && (
                                    <div className="jwst-metadata-info">
                                      <strong>Distance:</strong> {image.distance}
                                    </div>
                                  )}
                                  {image.captured && (
                                    <div className="jwst-metadata-info">
                                      <strong>Captured:</strong> {image.captured}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="background-copy">
                              <span className="background-name">{image.name}</span>
                              <span className="background-description">{image.description}</span>
                              <div className="background-meta-row">
                                <span className="background-meta-pill">{image.distance}</span>
                                <span className="background-meta-pill">{image.captured}</span>
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : gcsImages.length > 0 ? (
                      <p className="background-section-empty" data-e2e="background-empty-jwst">
                        No NASA Webb backgrounds match that search.
                      </p>
                    ) : (
                      <p className="background-section-empty" data-e2e="background-empty-jwst">
                        No images available.
                      </p>
                    )}
                  </div>
                )}

                {showUnsplashSection && (
                  <div className="background-section" data-e2e="background-section-unsplash">
                    <h4 className="background-section-title">Unsplash Photos</h4>
                    <div className="unsplash-categories">
                      {unsplashCategoryOrder.map((category) => (
                        <button
                          key={category}
                          type="button"
                          className={`unsplash-cat ${selectedUnsplashCategory === category ? 'active' : ''}`}
                          data-e2e={`unsplash-category-${category}`}
                          aria-pressed={selectedUnsplashCategory === category}
                          onClick={() => setSelectedUnsplashCategory(category)}
                        >
                          {unsplashCategoryLabels[category]}
                        </button>
                      ))}
                    </div>
                    {normalizedBackgroundSearch && (
                      <p className="background-section-hint">
                        Search scans all Unsplash categories while keeping your last selected tab.
                      </p>
                    )}
                    {visibleUnsplashImages.length > 0 ? (
                      <div className="background-grid image-grid">
                        {visibleUnsplashImages.map((image) => (
                          <button
                            key={image.id}
                            type="button"
                            className={`background-option ${settings.backgroundType === 'image' && settings.background === image.id && settings.backgroundSource === 'unsplash' ? 'active' : ''}`}
                            data-e2e={`background-option-unsplash-${image.id}`}
                            aria-pressed={
                              settings.backgroundType === 'image' &&
                              settings.background === image.id &&
                              settings.backgroundSource === 'unsplash'
                            }
                            title={`${image.name}. ${image.description}`}
                            onClick={() =>
                              handleBackgroundChange('image', image.id, image.url, 'unsplash')
                            }
                          >
                            <div className="background-preview image-preview">
                              <img src={image.url} alt={image.name} loading="lazy" />
                              <div className="image-icon">
                                <Image size={16} />
                              </div>
                            </div>
                            <div className="background-copy">
                              <span className="background-name">{image.name}</span>
                              <span className="background-description">{image.description}</span>
                              {normalizedBackgroundSearch && (
                                <div className="background-meta-row">
                                  <span className="background-meta-pill">
                                    {unsplashCategoryLabels[image.category]}
                                  </span>
                                </div>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="background-section-empty" data-e2e="background-empty-unsplash">
                        No Unsplash backgrounds match that search.
                      </p>
                    )}
                  </div>
                )}

                {!hasVisibleBackgroundResults && (
                  <div className="background-empty-state" data-e2e="background-empty-state">
                    <h4>No backgrounds match that search.</h4>
                    <p>Try a broader mood, object, or place name, or switch the source filter.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'general' && (
            <div className="settings-section">
              <div className="settings-group">
                <h3 className="settings-group-title">Personalization</h3>
                <div className="config-group">
                  <label className="config-label">Your Name</label>
                  <input
                    type="text"
                    className="config-input"
                    placeholder="Enter your name"
                    value={settings.userName || ''}
                    onChange={(e) => updateSettings({ userName: e.target.value })}
                  />
                  <p className="config-help">Used in the greeting message</p>
                </div>
              </div>

              <div className="settings-group">
                <h3 className="settings-group-title">Search</h3>
                <div className="config-group">
                  <label className="config-label">Default Search Engine</label>
                  <select
                    className="config-select"
                    value={settings.searchEngine || 'google'}
                    onChange={(e) => updateSettings({ searchEngine: e.target.value })}
                  >
                    <option value="google">Google</option>
                    <option value="duckduckgo">DuckDuckGo</option>
                    <option value="bing">Bing</option>
                  </select>
                </div>
              </div>

              <div className="settings-group">
                <h3 className="settings-group-title">AI Chat</h3>
                {chatConfig && (
                  <>
                    <div className="config-group">
                      <label className="config-label">Provider</label>
                      <div className="provider-options">
                        <button
                          className={`provider-option ${chatConfig.provider === 'openrouter' ? 'active' : ''}`}
                          onClick={() => handleChatConfigUpdate({ provider: 'openrouter' })}
                        >
                          <Cloud size={18} />
                          <span>OpenRouter (Cloud)</span>
                        </button>
                        <button
                          className={`provider-option ${chatConfig.provider === 'local' ? 'active' : ''}`}
                          onClick={() => handleChatConfigUpdate({ provider: 'local' })}
                        >
                          <Server size={18} />
                          <span>Local Model</span>
                        </button>
                      </div>
                    </div>

                    {chatConfig.provider === 'openrouter' && (
                      <div className="config-group">
                        <label className="config-label">OpenRouter API Key</label>
                        <input
                          type="password"
                          className="config-input"
                          placeholder="Enter your API key"
                          value={chatConfig.openrouterApiKey || ''}
                          onChange={(e) =>
                            handleChatConfigUpdate({ openrouterApiKey: e.target.value })
                          }
                        />
                        <p className="config-help">
                          Get your API key from{' '}
                          <a
                            href="https://openrouter.ai/keys"
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: '#63b3ed', textDecoration: 'underline' }}
                          >
                            openrouter.ai
                          </a>
                        </p>
                      </div>
                    )}

                    {chatConfig.provider === 'local' && (
                      <>
                        <div className="config-group">
                          <label className="config-label">Local Model URL</label>
                          <input
                            type="text"
                            className="config-input"
                            placeholder="http://localhost:11434"
                            value={chatConfig.localModelUrl || ''}
                            onChange={(e) =>
                              handleChatConfigUpdate({ localModelUrl: e.target.value })
                            }
                          />
                          <p className="config-help">
                            URL for your local model server (e.g., Ollama, LM Studio)
                          </p>
                        </div>

                        <div className="config-group">
                          <label className="config-label">Model Name</label>
                          {localModels.length > 0 ? (
                            <select
                              className="config-select"
                              value={chatConfig.localModelName || ''}
                              onChange={(e) =>
                                handleChatConfigUpdate({ localModelName: e.target.value })
                              }
                            >
                              <option value="">Select a model</option>
                              {localModels.map((model) => (
                                <option key={model} value={model}>
                                  {model}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              className="config-input"
                              placeholder="llama2, mistral, etc."
                              value={chatConfig.localModelName || ''}
                              onChange={(e) =>
                                handleChatConfigUpdate({ localModelName: e.target.value })
                              }
                            />
                          )}
                          <p className="config-help">
                            Name of the model to use (e.g., llama2, mistral, codellama)
                          </p>
                        </div>

                        <div className="config-group">
                          <button
                            className="test-connection-btn"
                            onClick={handleTestConnection}
                            disabled={testingConnection}
                          >
                            {testingConnection ? (
                              <>
                                <Loader size={16} className="animate-spin" />
                                Testing...
                              </>
                            ) : (
                              <>
                                <Server size={16} />
                                Test Connection
                              </>
                            )}
                          </button>
                          {connectionStatus && (
                            <p
                              className={`config-help ${connectionStatus.success ? 'success' : 'error'}`}
                            >
                              {connectionStatus.message}
                            </p>
                          )}
                        </div>
                      </>
                    )}

                    <div className="config-group">
                      <label className="config-label">Temperature</label>
                      <input
                        type="range"
                        min="0"
                        max="2"
                        step="0.1"
                        className="config-slider"
                        value={chatConfig.temperature || 0.7}
                        onChange={(e) =>
                          handleChatConfigUpdate({ temperature: parseFloat(e.target.value) })
                        }
                      />
                      <div className="slider-value">{chatConfig.temperature || 0.7}</div>
                      <p className="config-help">
                        Controls randomness (0 = deterministic, 2 = very creative)
                      </p>
                    </div>

                    <div className="config-group">
                      <label className="config-label">Max Tokens</label>
                      <input
                        type="number"
                        className="config-input"
                        min="100"
                        max="8000"
                        step="100"
                        value={chatConfig.maxTokens || 2000}
                        onChange={(e) =>
                          handleChatConfigUpdate({ maxTokens: parseInt(e.target.value) || 2000 })
                        }
                      />
                      <p className="config-help">Maximum length of the response</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {activeTab === 'widgets' && (
            <div className="settings-section">
              <div className="settings-group">
                <h3 className="settings-group-title">Widget Settings</h3>
                <p className="settings-description">Configure widget display options</p>

                <div className="config-group">
                  <label className="config-label">Weather Widget</label>
                  <div className="config-row">
                    <label className="config-checkbox">
                      <input
                        type="checkbox"
                        checked={settings.weatherShowDaily !== false}
                        onChange={(e) => updateSettings({ weatherShowDaily: e.target.checked })}
                      />
                      <span className="checkbox-label">Show 5-Day Forecast</span>
                    </label>
                  </div>
                  <div className="config-row">
                    <label className="config-checkbox">
                      <input
                        type="checkbox"
                        checked={settings.weatherShowHourly !== false}
                        onChange={(e) => updateSettings({ weatherShowHourly: e.target.checked })}
                      />
                      <span className="checkbox-label">Show Hourly Forecast</span>
                    </label>
                  </div>
                  <p className="config-help">
                    5-day forecast is automatically hidden when widget height is too small
                  </p>
                </div>
              </div>

              <div className="settings-group">
                <h3 className="settings-group-title">Available Widgets</h3>
                <p className="settings-description">
                  Add widgets to customize your home screen. Click multiple widgets to add them all
                  at once!
                </p>
                <div className="widget-grid">
                  {Object.values(WIDGET_TYPES).map((widgetType) => {
                    const isAdded = isWidgetAdded(widgetType.id)

                    return (
                      <motion.div
                        key={widgetType.id}
                        className="widget-option-card"
                        data-e2e={`settings-add-widget-${widgetType.id}`}
                        onClick={() => !isAdded && handleWidgetAdd(widgetType)}
                        whileHover={{ scale: isAdded ? 1 : 1.02 }}
                        whileTap={{ scale: isAdded ? 1 : 0.98 }}
                      >
                        <span className="widget-option-icon">{widgetType.icon}</span>
                        <h3 className="widget-option-name">{widgetType.name}</h3>
                        <p className="widget-option-description">{widgetType.description}</p>
                        <div className={`widget-option-add ${isAdded ? 'added' : ''}`}>
                          <AnimatePresence mode="wait">
                            {isAdded ? (
                              <motion.div
                                key="check"
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                exit={{ scale: 0 }}
                                transition={{ duration: 0.2 }}
                              >
                                <Check size={16} />
                              </motion.div>
                            ) : (
                              <motion.div
                                key="plus"
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                exit={{ scale: 0 }}
                                transition={{ duration: 0.2 }}
                              >
                                <Plus size={16} />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

export default SettingsPanel
