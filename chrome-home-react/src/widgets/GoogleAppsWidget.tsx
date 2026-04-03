import { useMemo } from 'react'
import type { WidgetBaseRenderProps } from './registry'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'

type GoogleAppsWidgetConfig = {
  appIds?: string[]
  columns?: number
  showLabels?: boolean
  openInNewTab?: boolean
}

type GoogleAppsWidgetProps = {
  config: WidgetBaseRenderProps['config']
  onConfigUpdate: WidgetBaseRenderProps['onConfigUpdate']
}

type GoogleAppsWidgetVariantProps = GoogleAppsWidgetProps & {
  variant: 'display' | 'config'
}

type GoogleAppEntry = {
  id: string
  name: string
  url: string
  icon: string
}

const GOOGLE_APPS: GoogleAppEntry[] = [
  {
    id: 'account',
    name: 'Account',
    url: 'https://myaccount.google.com/',
    icon: 'https://www.gstatic.com/images/branding/product/1x/avatar_circle_blue_512dp.png',
  },
  {
    id: 'drive',
    name: 'Drive',
    url: 'https://drive.google.com/',
    icon: 'https://ssl.gstatic.com/images/branding/product/2x/drive_2020q4_48dp.png',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    url: 'https://mail.google.com/',
    icon: 'https://ssl.gstatic.com/ui/v1/icons/mail/rfr/logo_gmail_lockup_default_1x_r5.png',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    url: 'https://youtube.com/',
    icon: 'https://www.youtube.com/s/desktop/6e27a787/img/favicon_144x144.png',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/',
    icon: 'https://www.gstatic.com/lamda/images/favicon_v1_150160cddff7f294ce30.svg',
  },
  {
    id: 'maps',
    name: 'Maps',
    url: 'https://maps.google.com/',
    icon: 'https://www.google.com/images/branding/product/2x/maps_96in128dp.png',
  },
  {
    id: 'search',
    name: 'Search',
    url: 'https://www.google.com/',
    icon: 'https://www.google.com/images/branding/googleg/1x/googleg_standard_color_128dp.png',
  },
  {
    id: 'calendar',
    name: 'Calendar',
    url: 'https://calendar.google.com/',
    icon: 'https://calendar.google.com/googlecalendar/images/favicons_2020q4/calendar_31.ico',
  },
  {
    id: 'photos',
    name: 'Photos',
    url: 'https://photos.google.com/',
    icon: 'https://www.gstatic.com/images/branding/product/1x/photos_48dp.png',
  },
  {
    id: 'meet',
    name: 'Meet',
    url: 'https://meet.google.com/',
    icon: 'https://fonts.gstatic.com/s/i/productlogos/meet_2020q4/v6/web-96dp/logo_meet_2020q4_color_2x_web_96dp.png',
  },
  {
    id: 'docs',
    name: 'Docs',
    url: 'https://docs.google.com/',
    icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon7.ico',
  },
  {
    id: 'sheets',
    name: 'Sheets',
    url: 'https://sheets.google.com/',
    icon: 'https://ssl.gstatic.com/docs/spreadsheets/favicon3.ico',
  },
  {
    id: 'slides',
    name: 'Slides',
    url: 'https://slides.google.com/',
    icon: 'https://ssl.gstatic.com/docs/presentations/images/favicon5.ico',
  },
  {
    id: 'keep',
    name: 'Keep',
    url: 'https://keep.google.com/',
    icon: 'https://www.gstatic.com/images/branding/product/1x/keep_2020q4_48dp.png',
  },
  {
    id: 'translate',
    name: 'Translate',
    url: 'https://translate.google.com/',
    icon: 'https://ssl.gstatic.com/translate/favicon.ico',
  },
  {
    id: 'contacts',
    name: 'Contacts',
    url: 'https://contacts.google.com/',
    icon: 'https://ssl.gstatic.com/contacts/images/favicon.ico',
  },
]

const DEFAULT_APP_IDS = ['search', 'gmail', 'calendar', 'drive', 'docs', 'sheets', 'meet', 'maps']

function normalizeConfig(
  config: WidgetBaseRenderProps['config']
): Required<GoogleAppsWidgetConfig> {
  const validIds = new Set(GOOGLE_APPS.map((entry) => entry.id))
  const selectedIds = Array.isArray(config.appIds)
    ? config.appIds.filter(
        (entry): entry is string => typeof entry === 'string' && validIds.has(entry)
      )
    : []
  const columns = Number(config.columns)

  return {
    appIds: selectedIds.length > 0 ? selectedIds : DEFAULT_APP_IDS,
    columns: Number.isFinite(columns) ? Math.min(5, Math.max(2, Math.round(columns))) : 4,
    showLabels: config.showLabels !== false,
    openInNewTab: config.openInNewTab !== false,
  }
}

function GoogleAppsWidget({ config, onConfigUpdate, variant }: GoogleAppsWidgetVariantProps) {
  const resolved = useMemo(() => normalizeConfig(config), [config])

  const selectedApps = useMemo(() => {
    const order = new Map(resolved.appIds.map((id, index) => [id, index]))
    return GOOGLE_APPS.filter((app) => order.has(app.id)).sort(
      (left, right) => (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0)
    )
  }, [resolved.appIds])

  const updateConfig = (partial: Partial<GoogleAppsWidgetConfig>): void => {
    onConfigUpdate({
      ...config,
      ...partial,
    })
  }

  const toggleApp = (appId: string): void => {
    if (resolved.appIds.includes(appId)) {
      if (resolved.appIds.length <= 1) {
        return
      }
      updateConfig({ appIds: resolved.appIds.filter((entry) => entry !== appId) })
      return
    }
    updateConfig({ appIds: [...resolved.appIds, appId] })
  }

  const openApp = (url: string): void => {
    if (resolved.openInNewTab) {
      window.open(url, '_blank', 'noopener,noreferrer')
      return
    }
    window.location.href = url
  }

  if (variant === 'config') {
    return (
      <WidgetConfigLayout
        title="Google Apps"
        description="Choose visible shortcuts and launcher behavior."
      >
        <WidgetConfigSection
          title="Visible Apps"
          description={`${resolved.appIds.length} selected`}
        >
          <div className="google-app-picker-grid">
            {GOOGLE_APPS.map((app) => (
              <button
                key={app.id}
                type="button"
                className={`google-app-picker-item ${resolved.appIds.includes(app.id) ? 'selected' : ''}`}
                onClick={() => toggleApp(app.id)}
              >
                {app.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="config-button"
            onClick={() => updateConfig({ appIds: DEFAULT_APP_IDS })}
          >
            Reset Selection
          </button>
        </WidgetConfigSection>

        <WidgetConfigSection title="Layout">
          <label className="config-label" htmlFor="google-app-columns">
            Columns
          </label>
          <input
            id="google-app-columns"
            type="number"
            min={2}
            max={5}
            className="config-input"
            value={resolved.columns}
            onChange={(event) =>
              updateConfig({
                columns: Math.min(5, Math.max(2, Number(event.target.value) || 4)),
              })
            }
          />
        </WidgetConfigSection>

        <WidgetConfigSection title="Behavior">
          <WidgetConfigToggle
            label="Show app names"
            description="Hide labels for a tighter icon-first launcher."
            checked={resolved.showLabels}
            onChange={(checked) => updateConfig({ showLabels: checked })}
          />
          <WidgetConfigToggle
            label="Open links in a new tab"
            description="Keep the dashboard open while launching apps."
            checked={resolved.openInNewTab}
            onChange={(checked) => updateConfig({ openInNewTab: checked })}
          />
        </WidgetConfigSection>
      </WidgetConfigLayout>
    )
  }

  return (
    <div className="google-apps-widget">
      <div
        className="google-apps-grid"
        style={{
          gridTemplateColumns: `repeat(${resolved.columns}, minmax(0, 1fr))`,
        }}
      >
        {selectedApps.map((app) => (
          <button
            key={app.id}
            type="button"
            className={`google-app-item ${resolved.showLabels ? '' : 'icon-only'}`.trim()}
            onClick={() => openApp(app.url)}
            aria-label={`Open ${app.name}`}
          >
            <div className="google-app-icon">
              <img src={app.icon} alt={app.name} loading="lazy" />
            </div>
            {resolved.showLabels ? <div className="google-app-name">{app.name}</div> : null}
          </button>
        ))}
      </div>
    </div>
  )
}

export function GoogleAppsWidgetDisplay(props: GoogleAppsWidgetProps) {
  return <GoogleAppsWidget {...props} variant="display" />
}

export function GoogleAppsWidgetConfig(props: GoogleAppsWidgetProps) {
  return <GoogleAppsWidget {...props} variant="config" />
}

export default GoogleAppsWidgetDisplay
