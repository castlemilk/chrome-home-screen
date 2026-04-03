import { test, expect } from './native-fixtures'

type LayoutEntry = {
  i: string
  x: number
  y: number
  w: number
  h: number
}

type LayoutSnapshot = Partial<Record<'xl' | 'lg' | 'md' | 'sm' | 'xs' | 'xxs', LayoutEntry[]>>

const TEST_WIDGETS = [
  { id: 'stocks-responsive-1', type: 'stocks', config: { symbols: ['AAPL', 'MSFT'], interval: '1d' } },
  { id: 'news-responsive-1', type: 'news', config: {} },
  { id: 'chat-responsive-1', type: 'chat', config: {} },
]

function getExpectedBreakpoint(width: number): 'xl' | 'lg' | 'md' | 'sm' | 'xs' | 'xxs' {
  if (width > 1400) {
    return 'xl'
  }

  if (width > 1200) {
    return 'lg'
  }

  if (width > 996) {
    return 'md'
  }

  if (width > 768) {
    return 'sm'
  }

  if (width > 480) {
    return 'xs'
  }

  return 'xxs'
}

test.describe('window resize responsiveness', () => {
  test('background fills resized viewport and widgets reflow across breakpoints', async ({
    appPage,
    resizeAppWindow,
  }) => {
    await appPage.evaluate(async (widgets) => {
      await Promise.all([
        new Promise<void>((resolve) => {
          chrome.storage.local.set({ widgets, layouts: {} }, () => resolve())
        }),
        new Promise<void>((resolve) => {
          chrome.storage.sync.set(
            {
              settings: {
                userName: 'E2E',
                background: 'tarantula-nebula',
                backgroundType: 'image',
                backgroundSource: 'gcs',
                backgroundUrl: 'images/jwst-optimized/tarantula-nebula.jpg',
                searchEngine: 'google',
              },
            },
            () => resolve()
          )
        }),
      ])
      window.location.reload()
    }, TEST_WIDGETS)

    await appPage.waitForSelector('[data-e2e="home-app"][data-e2e-ready="true"]')
    await expect(appPage.locator('.background-layer.loaded')).toHaveCount(1)
    const desktopViewport = await resizeAppWindow({ width: 1560, height: 980 })
    await expect(appPage.locator('[data-e2e="home-app"]')).toHaveAttribute(
      'data-e2e-breakpoint',
      getExpectedBreakpoint(desktopViewport.width)
    )

    const layoutSnapshot = await appPage.evaluate(() => {
      const bridge = window as Window & {
        __BHS_E2E__?: {
          getLayouts?: () => LayoutSnapshot
        }
      }

      return bridge.__BHS_E2E__?.getLayouts?.() ?? null
    })
    const desktopChatLayout = layoutSnapshot?.xl?.find((item) => item.i === 'chat-responsive-1')
    const mobileChatLayout = layoutSnapshot?.xxs?.find((item) => item.i === 'chat-responsive-1')

    expect(desktopChatLayout?.w).toBeGreaterThan(mobileChatLayout?.w ?? 0)

    const mobileViewport = await resizeAppWindow({ width: 420, height: 920 })
    await expect(appPage.locator('[data-e2e="home-app"]')).toHaveAttribute(
      'data-e2e-breakpoint',
      getExpectedBreakpoint(mobileViewport.width)
    )
    await appPage.waitForTimeout(400)
    const backgroundBox = await appPage.locator('.background-layer').boundingBox()

    expect(backgroundBox).not.toBeNull()
    expect(Math.abs((backgroundBox?.width ?? 0) - mobileViewport.width)).toBeLessThanOrEqual(2)
    expect(Math.abs((backgroundBox?.height ?? 0) - mobileViewport.height)).toBeLessThanOrEqual(2)

    await expect
      .poll(async () => {
        const boxes = await appPage.evaluate(() =>
          Array.from(
            document.querySelectorAll('.grid-layout > .react-grid-item.grid-item.widget-item[data-widget-type]')
          ).map((node) => {
            const rect = (node as HTMLElement).getBoundingClientRect()
            return { left: rect.left, right: rect.right }
          }),
        )

        return boxes.every((box) => box.left >= 0 && box.right <= mobileViewport.width + 1)
      })
      .toBeTruthy()

    const mobileBoxes = await appPage.evaluate(() =>
      Array.from(
        document.querySelectorAll('.grid-layout > .react-grid-item.grid-item.widget-item[data-widget-type]')
      ).map((node) => {
        const rect = (node as HTMLElement).getBoundingClientRect()
        return { left: rect.left, right: rect.right }
      }),
    )

    for (const box of mobileBoxes) {
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(mobileViewport.width + 1)
    }

    const alignedAsSingleColumn = mobileBoxes.every((box) => Math.abs(box.left - mobileBoxes[0].left) <= 12)
    expect(alignedAsSingleColumn).toBeTruthy()
  })
})
