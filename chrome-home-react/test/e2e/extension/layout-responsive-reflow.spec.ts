import { test, expect } from './fixtures'
import { getLocalStorage } from './helpers'

type LayoutItem = {
  i: string
  x: number
  y: number
  w: number
  h: number
}

type LayoutSnapshot = Record<string, LayoutItem[]>

const TEST_WIDGETS = [
  { id: 'stocks-static-1', type: 'stocks', config: { symbols: ['AAPL', 'MSFT'], interval: '1d' } },
  { id: 'news-static-1', type: 'news', config: {} },
  { id: 'chat-static-1', type: 'chat', config: {} },
  { id: 'todo-static-1', type: 'todo', config: {} },
]

const BREAKPOINT_CASES = [
  { breakpoint: 'xl', cols: 12 },
  { breakpoint: 'lg', cols: 12 },
  { breakpoint: 'md', cols: 8 },
  { breakpoint: 'sm', cols: 6 },
  { breakpoint: 'xs', cols: 4 },
  { breakpoint: 'xxs', cols: 2 },
] as const

function collides(a: LayoutItem, b: LayoutItem): boolean {
  return !(a.x + a.w <= b.x || a.x >= b.x + b.w || a.y + a.h <= b.y || a.y >= b.y + b.h)
}

test.describe('layout responsive reflow', () => {
  test('normalizes invalid layouts with stable order and no collisions', async ({ appPage }) => {
    test.setTimeout(180_000)

    const badLayouts: LayoutSnapshot = {
      xl: [
        { i: 'todo-static-1', x: 18, y: -3, w: 20, h: 2 },
        { i: 'stocks-static-1', x: 0, y: 4, w: 12, h: 4 },
        { i: 'news-static-1', x: 0, y: 4, w: 12, h: 4 },
        { i: 'chat-static-1', x: 0, y: 4, w: 12, h: 4 },
      ],
      lg: [
        { i: 'todo-static-1', x: -4, y: -12, w: 15, h: 2 },
        { i: 'stocks-static-1', x: 0, y: 4, w: 10, h: 4 },
        { i: 'news-static-1', x: 0, y: 4, w: 9, h: 4 },
        { i: 'chat-static-1', x: 0, y: 4, w: 8, h: 4 },
      ],
      md: [
        { i: 'todo-static-1', x: 50, y: 1, w: 99, h: 1 },
        { i: 'stocks-static-1', x: 0, y: 4, w: 8, h: 4 },
        { i: 'news-static-1', x: 0, y: 4, w: 8, h: 4 },
        { i: 'chat-static-1', x: 0, y: 4, w: 8, h: 4 },
      ],
      sm: [
        { i: 'todo-static-1', x: 9, y: 0, w: 10, h: 1 },
        { i: 'stocks-static-1', x: 0, y: 4, w: 6, h: 3 },
        { i: 'news-static-1', x: 0, y: 4, w: 6, h: 3 },
        { i: 'chat-static-1', x: 0, y: 4, w: 6, h: 3 },
      ],
      xs: [
        { i: 'todo-static-1', x: 9, y: -2, w: 10, h: 1 },
        { i: 'stocks-static-1', x: 0, y: 4, w: 4, h: 3 },
        { i: 'news-static-1', x: 0, y: 4, w: 4, h: 3 },
        { i: 'chat-static-1', x: 0, y: 4, w: 4, h: 3 },
      ],
      xxs: [
        { i: 'todo-static-1', x: 5, y: -5, w: 9, h: 1 },
        { i: 'stocks-static-1', x: 0, y: 4, w: 2, h: 3 },
        { i: 'news-static-1', x: 0, y: 4, w: 2, h: 3 },
        { i: 'chat-static-1', x: 0, y: 4, w: 2, h: 3 },
      ],
    }

    await appPage.evaluate(
      async (payload) => {
        await new Promise<void>((resolve) => {
          chrome.storage.local.set(payload, () => resolve())
        })
        window.location.reload()
      },
      {
        widgets: TEST_WIDGETS,
        layouts: badLayouts,
      },
    )
    await appPage.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')

    await expect
      .poll(
        async () => {
          const snapshot = await getLocalStorage<{ widgets?: Array<{ id: string }> }>(appPage, 'widgets')
          return snapshot.widgets?.map((widget) => widget.id) ?? []
        },
        { timeout: 5000 },
      )
      .toEqual(TEST_WIDGETS.map((widget) => widget.id))

    const snapshot = await getLocalStorage<{ layouts?: LayoutSnapshot }>(appPage, 'layouts')

    for (const item of BREAKPOINT_CASES) {
      const layout = snapshot.layouts?.[item.breakpoint] ?? []

      const widgetsOnly = layout.filter((entry) => TEST_WIDGETS.some((widget) => widget.id === entry.i))
      const order = widgetsOnly.map((entry) => entry.i)

      expect(order).toEqual(TEST_WIDGETS.map((widget) => widget.id))

      for (const entry of widgetsOnly) {
        expect(entry.x).toBeGreaterThanOrEqual(0)
        expect(entry.y).toBeGreaterThanOrEqual(4)
        expect(entry.w).toBeGreaterThanOrEqual(1)
        expect(entry.h).toBeGreaterThanOrEqual(1)
        expect(entry.x + entry.w).toBeLessThanOrEqual(item.cols)
      }

      for (let index = 0; index < widgetsOnly.length; index += 1) {
        for (let inner = index + 1; inner < widgetsOnly.length; inner += 1) {
          expect(collides(widgetsOnly[index], widgetsOnly[inner])).toBeFalsy()
        }
      }
    }
  })
})
