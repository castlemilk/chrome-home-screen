import { createContext, useContext, type ReactNode } from 'react'
import type { WidgetCatalogEntry, WidgetInstance } from '../widgets/catalog'

export type WidgetContextValue = {
  widgets: WidgetInstance[]
  addWidget: (widgetType: WidgetCatalogEntry) => void
  removeWidget: (widgetId: string) => void
  updateWidgetConfig: (widgetId: string, newConfig: Record<string, unknown>) => void
}

const WidgetContext = createContext<WidgetContextValue | undefined>(undefined)

export const useWidgets = (): WidgetContextValue => {
  const context = useContext(WidgetContext)
  if (!context) {
    throw new Error('useWidgets must be used within a WidgetProvider')
  }

  return context
}

type WidgetProviderProps = {
  children: ReactNode
  value: WidgetContextValue
}

export const WidgetProvider = ({ children, value }: WidgetProviderProps) => {
  return <WidgetContext.Provider value={value}>{children}</WidgetContext.Provider>
}
