import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { WidgetBaseRenderProps } from './registry'
import { WidgetConfigLayout, WidgetConfigSection, WidgetConfigToggle } from './WidgetConfigLayout'

type CalendarWidgetConfig = {
  startWeekOnMonday?: boolean
  showWeekNumbers?: boolean
  showAdjacentDays?: boolean
  highlightToday?: boolean
}

type CalendarWidgetProps = {
  config: WidgetBaseRenderProps['config']
  onConfigUpdate: WidgetBaseRenderProps['onConfigUpdate']
}

type CalendarWidgetVariantProps = CalendarWidgetProps & {
  variant: 'display' | 'config'
}

type CalendarCell = {
  key: string
  date: Date
  isCurrentMonth: boolean
  isToday: boolean
}

const DEFAULT_CONFIG: Required<CalendarWidgetConfig> = {
  startWeekOnMonday: true,
  showWeekNumbers: false,
  showAdjacentDays: true,
  highlightToday: true,
}

const WEEKDAY_LABELS = {
  monday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  sunday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
} as const

function normalizeCalendarConfig(
  config: WidgetBaseRenderProps['config']
): Required<CalendarWidgetConfig> {
  return {
    startWeekOnMonday: config.startWeekOnMonday !== false,
    showWeekNumbers: config.showWeekNumbers === true,
    showAdjacentDays: config.showAdjacentDays !== false,
    highlightToday: config.highlightToday !== false,
  }
}

function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

function buildMonthGrid(monthCursor: Date, startWeekOnMonday: boolean): CalendarCell[] {
  const firstOfMonth = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1)
  const firstWeekday = firstOfMonth.getDay()
  const offset = startWeekOnMonday ? (firstWeekday + 6) % 7 : firstWeekday
  const gridStart = new Date(firstOfMonth)
  gridStart.setDate(firstOfMonth.getDate() - offset)

  const today = new Date()
  const cells: CalendarCell[] = []

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(gridStart)
    date.setDate(gridStart.getDate() + index)
    cells.push({
      key: toMonthKey(date),
      date,
      isCurrentMonth: date.getMonth() === monthCursor.getMonth(),
      isToday: isSameDay(date, today),
    })
  }

  return cells
}

function getIsoWeekNumber(date: Date): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

const CalendarWidget = ({ config, onConfigUpdate, variant }: CalendarWidgetVariantProps) => {
  const resolved = useMemo(() => normalizeCalendarConfig(config), [config])
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const weekdayLabels = resolved.startWeekOnMonday ? WEEKDAY_LABELS.monday : WEEKDAY_LABELS.sunday

  const cells = useMemo(
    () => buildMonthGrid(monthCursor, resolved.startWeekOnMonday),
    [monthCursor, resolved.startWeekOnMonday]
  )

  const rows = useMemo(() => {
    const chunks: CalendarCell[][] = []
    for (let index = 0; index < cells.length; index += 7) {
      chunks.push(cells.slice(index, index + 7))
    }
    return chunks
  }, [cells])

  const monthLabel = monthCursor.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  const updateConfig = (partial: Partial<CalendarWidgetConfig>) => {
    onConfigUpdate({
      ...config,
      ...partial,
    })
  }

  if (variant === 'config') {
    return (
      <WidgetConfigLayout
        title="Calendar Settings"
        description="Set how your month view is laid out inside the widget."
      >
        <WidgetConfigSection title="Layout">
          <WidgetConfigToggle
            label="Start week on Monday"
            description="Switch between Monday-first and Sunday-first week rows."
            checked={resolved.startWeekOnMonday}
            onChange={(checked) => updateConfig({ startWeekOnMonday: checked })}
          />
          <WidgetConfigToggle
            label="Show adjacent days"
            description="Display leading and trailing dates from neighboring months."
            checked={resolved.showAdjacentDays}
            onChange={(checked) => updateConfig({ showAdjacentDays: checked })}
          />
          <WidgetConfigToggle
            label="Show week numbers"
            description="Include ISO week numbers on the left side of each row."
            checked={resolved.showWeekNumbers}
            onChange={(checked) => updateConfig({ showWeekNumbers: checked })}
          />
          <WidgetConfigToggle
            label="Highlight today"
            description="Apply a stronger visual emphasis to the current day."
            checked={resolved.highlightToday}
            onChange={(checked) => updateConfig({ highlightToday: checked })}
          />
        </WidgetConfigSection>
      </WidgetConfigLayout>
    )
  }

  return (
    <div className="calendar-widget">
      <div className="calendar-toolbar">
        <button
          type="button"
          className="calendar-nav-btn"
          aria-label="Previous month"
          onClick={() =>
            setMonthCursor(
              (previous) => new Date(previous.getFullYear(), previous.getMonth() - 1, 1)
            )
          }
        >
          <ChevronLeft size={14} />
        </button>
        <div className="calendar-month-label">{monthLabel}</div>
        <button
          type="button"
          className="calendar-nav-btn"
          aria-label="Next month"
          onClick={() =>
            setMonthCursor(
              (previous) => new Date(previous.getFullYear(), previous.getMonth() + 1, 1)
            )
          }
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="calendar-grid">
        <div className="calendar-grid-head">
          {resolved.showWeekNumbers ? <span className="calendar-week-col">Wk</span> : null}
          {weekdayLabels.map((label) => (
            <span key={label} className="calendar-weekday">
              {label}
            </span>
          ))}
        </div>
        <div className="calendar-grid-body">
          {rows.map((week, rowIndex) => (
            <div key={`week-${rowIndex}`} className="calendar-row">
              {resolved.showWeekNumbers ? (
                <span className="calendar-week-col">{getIsoWeekNumber(week[0].date)}</span>
              ) : null}
              {week.map((cell) => {
                if (!resolved.showAdjacentDays && !cell.isCurrentMonth) {
                  return <span key={cell.key} className="calendar-day empty" />
                }

                return (
                  <span
                    key={cell.key}
                    className={[
                      'calendar-day',
                      cell.isCurrentMonth ? 'current-month' : 'adjacent-month',
                      resolved.highlightToday && cell.isToday ? 'today' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {cell.date.getDate()}
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export const CalendarWidgetDisplay = (props: CalendarWidgetProps) => {
  return <CalendarWidget {...props} variant="display" />
}

export const CalendarWidgetConfig = (props: CalendarWidgetProps) => {
  return <CalendarWidget {...props} variant="config" />
}

export default CalendarWidgetDisplay
