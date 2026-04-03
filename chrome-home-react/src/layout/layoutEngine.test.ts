import { describe, expect, it } from 'vitest'
import {
  preserveReportedLayoutsForActiveBreakpoint,
  type LayoutsMap,
  type LayoutItem,
} from './layoutEngine'

function makeItem(overrides: Partial<LayoutItem> & Pick<LayoutItem, 'i'>): LayoutItem {
  return {
    i: overrides.i,
    x: overrides.x ?? 0,
    y: overrides.y ?? 4,
    w: overrides.w ?? 2,
    h: overrides.h ?? 3,
  }
}

describe('preserveReportedLayoutsForActiveBreakpoint', () => {
  it('keeps the saved desktop layout when a smaller breakpoint reports synthesized layouts', () => {
    const savedLayouts: Partial<LayoutsMap> = {
      xl: [makeItem({ i: 'stocks-1', x: 8, y: 10, w: 4, h: 5 })],
      sm: [makeItem({ i: 'stocks-1', x: 0, y: 4, w: 3, h: 5 })],
    }

    const reportedLayouts: Partial<LayoutsMap> = {
      xl: [makeItem({ i: 'stocks-1', x: 0, y: 4, w: 4, h: 5 })],
      sm: [makeItem({ i: 'stocks-1', x: 2, y: 12, w: 3, h: 5 })],
    }

    const currentSmLayout = [makeItem({ i: 'stocks-1', x: 2, y: 12, w: 3, h: 5 })]

    const merged = preserveReportedLayoutsForActiveBreakpoint({
      savedLayouts,
      reportedLayouts,
      currentLayout: currentSmLayout,
      activeBreakpoint: 'sm',
    })

    expect(merged.xl).toEqual(savedLayouts.xl)
    expect(merged.sm).toEqual(currentSmLayout)
  })

  it('falls back to the reported layout for untouched breakpoints that were never stored', () => {
    const reportedLayouts: Partial<LayoutsMap> = {
      xl: [makeItem({ i: 'stocks-1', x: 4, y: 6, w: 4, h: 5 })],
    }

    const currentXlLayout = [makeItem({ i: 'stocks-1', x: 4, y: 6, w: 4, h: 5 })]

    const merged = preserveReportedLayoutsForActiveBreakpoint({
      savedLayouts: {},
      reportedLayouts,
      currentLayout: currentXlLayout,
      activeBreakpoint: 'xl',
    })

    expect(merged.xl).toEqual(currentXlLayout)
  })
})
