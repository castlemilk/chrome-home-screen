export type Breakpoint = 'xl' | 'lg' | 'md' | 'sm' | 'xs' | 'xxs'

export type LayoutItem = {
  i: string
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
  maxW?: number
  static?: boolean
}

export type LayoutsMap = Record<Breakpoint, LayoutItem[]>

export type WidgetTypeDefinition = {
  id: string
  defaultSize?: { w: number; h: number }
  minSize?: { w: number; h: number }
  responsiveMinSize?: Partial<Record<Breakpoint, { w: number; h: number }>>
}

export const BREAKPOINTS: Breakpoint[] = ['xl', 'lg', 'md', 'sm', 'xs', 'xxs']

export const GRID_COLUMNS: Record<Breakpoint, number> = {
  xl: 12,
  lg: 12,
  md: 8,
  sm: 6,
  xs: 4,
  xxs: 2,
}

export const CORE_GRID_START_Y = 4

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function getWidgetTypeById(widgetId: string, widgetTypes: WidgetTypeDefinition[]): WidgetTypeDefinition | undefined {
  return widgetTypes.find((type) => widgetId.startsWith(`${type.id}-`))
}

function resolveWidgetSize(widgetType: WidgetTypeDefinition, breakpoint: Breakpoint): { w: number; h: number } {
  const cols = GRID_COLUMNS[breakpoint]
  const baseHeight = widgetType.defaultSize?.h ?? 5

  let w: number
  let h: number

  if (breakpoint === 'xxs') {
    w = 2
    h = Math.ceil(baseHeight * 1.2)
  } else if (breakpoint === 'xs') {
    w = 4
    h = Math.ceil(baseHeight * 1.1)
  } else if (breakpoint === 'sm') {
    w = Math.min(widgetType.defaultSize?.w ?? 3, 3)
    h = baseHeight
  } else if (breakpoint === 'md') {
    w = Math.min(widgetType.defaultSize?.w ?? 4, 4)
    h = baseHeight
  } else {
    w = Math.min(widgetType.defaultSize?.w ?? 4, 4)
    h = baseHeight
  }

  const minHeight = widgetType.responsiveMinSize?.[breakpoint]?.h ?? widgetType.minSize?.h ?? 3
  const minWidth = widgetType.responsiveMinSize?.[breakpoint]?.w ?? widgetType.minSize?.w ?? 2

  return {
    w: clamp(w, minWidth, cols),
    h: Math.max(h, minHeight),
  }
}

function collides(a: LayoutItem, b: LayoutItem): boolean {
  return !(
    a.x + a.w <= b.x ||
    a.x >= b.x + b.w ||
    a.y + a.h <= b.y ||
    a.y >= b.y + b.h
  )
}

function findFirstFit(
  occupied: LayoutItem[],
  size: { w: number; h: number },
  cols: number,
  minY = CORE_GRID_START_Y,
): { x: number; y: number } {
  for (let y = minY; y < minY + 200; y += 1) {
    for (let x = 0; x <= cols - size.w; x += 1) {
      const candidate: LayoutItem = { i: '__candidate__', x, y, w: size.w, h: size.h }
      const hasCollision = occupied.some((item) => collides(candidate, item))
      if (!hasCollision) {
        return { x, y }
      }
    }
  }

  const maxY = occupied.reduce((max, item) => Math.max(max, item.y + item.h), minY)
  return { x: 0, y: maxY }
}

function withItemConstraints(item: LayoutItem, widgetType: WidgetTypeDefinition, breakpoint: Breakpoint): LayoutItem {
  const cols = GRID_COLUMNS[breakpoint]
  const minW = widgetType.responsiveMinSize?.[breakpoint]?.w ?? widgetType.minSize?.w ?? 2
  const minH = widgetType.responsiveMinSize?.[breakpoint]?.h ?? widgetType.minSize?.h ?? 3

  return {
    ...item,
    minW,
    minH,
    maxW: cols,
  }
}

function normalizeItemBounds(item: LayoutItem, widgetType: WidgetTypeDefinition, breakpoint: Breakpoint): LayoutItem {
  const cols = GRID_COLUMNS[breakpoint]
  const minW = widgetType.responsiveMinSize?.[breakpoint]?.w ?? widgetType.minSize?.w ?? 2
  const minH = widgetType.responsiveMinSize?.[breakpoint]?.h ?? widgetType.minSize?.h ?? 3

  const normalizedW = clamp(item.w, minW, cols)
  const normalizedH = Math.max(item.h, minH)

  const maxX = Math.max(0, cols - normalizedW)
  const normalizedX = clamp(item.x, 0, maxX)
  const normalizedY = Math.max(item.y, CORE_GRID_START_Y)

  return {
    ...item,
    x: normalizedX,
    y: normalizedY,
    w: normalizedW,
    h: normalizedH,
    minW,
    minH,
    maxW: cols,
  }
}

export function autoArrangeWidgetsForBreakpoint(options: {
  widgetIds: string[]
  breakpoint: Breakpoint
  widgetTypes: WidgetTypeDefinition[]
  coreItems: LayoutItem[]
}): LayoutItem[] {
  const { widgetIds, breakpoint, widgetTypes, coreItems } = options
  const cols = GRID_COLUMNS[breakpoint]

  const occupied: LayoutItem[] = [...coreItems]
  const arranged: LayoutItem[] = [...coreItems]

  for (const widgetId of widgetIds) {
    const widgetType = getWidgetTypeById(widgetId, widgetTypes)
    if (!widgetType) {
      continue
    }

    const size = resolveWidgetSize(widgetType, breakpoint)
    const position = findFirstFit(occupied, size, cols, CORE_GRID_START_Y)

    const item = withItemConstraints(
      {
        i: widgetId,
        x: position.x,
        y: position.y,
        w: size.w,
        h: size.h,
      },
      widgetType,
      breakpoint,
    )

    arranged.push(item)
    occupied.push(item)
  }

  return arranged
}

export function rebuildLayouts(options: {
  widgetIds: string[]
  widgetTypes: WidgetTypeDefinition[]
  coreLayouts: LayoutsMap
}): LayoutsMap {
  const { widgetIds, widgetTypes, coreLayouts } = options

  return BREAKPOINTS.reduce((acc, breakpoint) => {
    acc[breakpoint] = autoArrangeWidgetsForBreakpoint({
      widgetIds,
      breakpoint,
      widgetTypes,
      coreItems: coreLayouts[breakpoint] ?? [],
    })
    return acc
  }, {} as LayoutsMap)
}

export function normalizeAndReflowLayouts(options: {
  layouts: Partial<LayoutsMap>
  widgetIdsInOrder: string[]
  widgetTypes: WidgetTypeDefinition[]
  coreLayouts: LayoutsMap
}): LayoutsMap {
  const { layouts, widgetIdsInOrder, widgetTypes, coreLayouts } = options

  return BREAKPOINTS.reduce((acc, breakpoint) => {
    const cols = GRID_COLUMNS[breakpoint]
    const baseCore = coreLayouts[breakpoint] ?? []
    const source = layouts[breakpoint] ?? []

    const occupied: LayoutItem[] = [...baseCore]
    const normalized: LayoutItem[] = [...baseCore]

    for (const widgetId of widgetIdsInOrder) {
      const widgetType = getWidgetTypeById(widgetId, widgetTypes)
      if (!widgetType) {
        continue
      }

      const existing = source.find((item) => item.i === widgetId)

      const fallbackSize = resolveWidgetSize(widgetType, breakpoint)
      const candidate = existing
        ? normalizeItemBounds(existing, widgetType, breakpoint)
        : withItemConstraints(
            {
              i: widgetId,
              x: 0,
              y: CORE_GRID_START_Y,
              w: fallbackSize.w,
              h: fallbackSize.h,
            },
            widgetType,
            breakpoint,
          )

      const maxX = Math.max(0, cols - candidate.w)
      candidate.x = clamp(candidate.x, 0, maxX)

      const hasCollision = occupied.some((item) => collides(candidate, item))
      if (hasCollision) {
        const position = findFirstFit(occupied, { w: candidate.w, h: candidate.h }, cols, CORE_GRID_START_Y)
        candidate.x = position.x
        candidate.y = position.y
      }

      normalized.push(candidate)
      occupied.push(candidate)
    }

    acc[breakpoint] = normalized
    return acc
  }, {} as LayoutsMap)
}

export function preserveReportedLayoutsForActiveBreakpoint(options: {
  savedLayouts: Partial<LayoutsMap>
  reportedLayouts: Partial<LayoutsMap>
  currentLayout: LayoutItem[]
  activeBreakpoint: Breakpoint
}): Partial<LayoutsMap> {
  const { savedLayouts, reportedLayouts, currentLayout, activeBreakpoint } = options

  return BREAKPOINTS.reduce((acc, breakpoint) => {
    if (breakpoint === activeBreakpoint) {
      acc[breakpoint] = currentLayout
      return acc
    }

    acc[breakpoint] = savedLayouts[breakpoint] ?? reportedLayouts[breakpoint] ?? []
    return acc
  }, {} as Partial<LayoutsMap>)
}

export function appendWidgetToLayouts(options: {
  layouts: Partial<LayoutsMap>
  widgetId: string
  widgetType: WidgetTypeDefinition
  coreLayouts: LayoutsMap
  allWidgetTypes: WidgetTypeDefinition[]
  widgetIdsInOrder: string[]
}): LayoutsMap {
  const { layouts, widgetId, widgetType, coreLayouts, allWidgetTypes, widgetIdsInOrder } = options

  const mergedTypes = allWidgetTypes.some((type) => type.id === widgetType.id)
    ? allWidgetTypes
    : [...allWidgetTypes, widgetType]

  const normalized = normalizeAndReflowLayouts({
    layouts,
    widgetIdsInOrder,
    widgetTypes: mergedTypes,
    coreLayouts,
  })

  return BREAKPOINTS.reduce((acc, breakpoint) => {
    const existing = normalized[breakpoint]
    if (existing.some((item) => item.i === widgetId)) {
      acc[breakpoint] = existing
      return acc
    }

    const cols = GRID_COLUMNS[breakpoint]
    const size = resolveWidgetSize(widgetType, breakpoint)
    const occupied = [...existing]
    const position = findFirstFit(occupied, size, cols, CORE_GRID_START_Y)
    const appended = withItemConstraints(
      {
        i: widgetId,
        x: position.x,
        y: position.y,
        w: size.w,
        h: size.h,
      },
      widgetType,
      breakpoint,
    )

    acc[breakpoint] = [...existing, appended]
    return acc
  }, {} as LayoutsMap)
}

export function removeWidgetFromLayouts(options: {
  layouts: Partial<LayoutsMap>
  widgetId: string
  coreLayouts: LayoutsMap
}): LayoutsMap {
  const { layouts, widgetId, coreLayouts } = options

  return BREAKPOINTS.reduce((acc, breakpoint) => {
    const source = layouts[breakpoint] ?? coreLayouts[breakpoint] ?? []
    acc[breakpoint] = source.filter((item) => item.i !== widgetId)
    return acc
  }, {} as LayoutsMap)
}
