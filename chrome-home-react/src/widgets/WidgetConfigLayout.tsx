import type { ReactNode } from 'react'

type WidgetConfigLayoutProps = {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

type WidgetConfigSectionProps = {
  title: string
  description?: string
  children: ReactNode
}

type WidgetConfigToggleProps = {
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

export function WidgetConfigLayout({
  title,
  description,
  children,
  footer,
}: WidgetConfigLayoutProps) {
  return (
    <div className="widget-config-content widget-config-layout">
      <div className="widget-config-layout-header">
        <h3 className="widget-config-layout-title">{title}</h3>
        {description ? <p className="widget-config-layout-description">{description}</p> : null}
      </div>

      <div className="widget-config-layout-body">{children}</div>

      {footer ? <div className="widget-config-layout-footer">{footer}</div> : null}
    </div>
  )
}

export function WidgetConfigSection({ title, description, children }: WidgetConfigSectionProps) {
  return (
    <section className="widget-config-section">
      <div className="widget-config-section-head">
        <h4 className="widget-config-section-title">{title}</h4>
        {description ? <p className="widget-config-section-description">{description}</p> : null}
      </div>
      <div className="widget-config-section-body">{children}</div>
    </section>
  )
}

export function WidgetConfigToggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: WidgetConfigToggleProps) {
  return (
    <label className={`widget-config-toggle ${disabled ? 'disabled' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
      />
      <span className="widget-config-toggle-label">{label}</span>
      {description ? <span className="widget-config-toggle-description">{description}</span> : null}
    </label>
  )
}
