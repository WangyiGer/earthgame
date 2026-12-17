import { expect, test } from '@playwright/test'

/**
 * 阶段 7 冒烟：启动页可交互 → 进入远征 → 场景画布可见 → 控制台零报错。
 * 旧 debug-* / station-interior / elevator-earth-station 用例依赖已下线的地球地表 FPS
 * 与旧气闸坐标，已删除；当前玩家链路以本条 + 各视图无头截图脚本为准。
 */
test.use({
  launchOptions: {
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  },
})

test('启动页进入远征且控制台无报错', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) errors.push('console:' + m.text())
  })

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!(window as unknown as { __game?: unknown }).__game, null, {
    timeout: 90_000,
  })
  await expect(page.getByTestId('start-panel')).toBeVisible()

  await page.locator('button:has-text("开始远征")').first().click()
  await page.waitForFunction(
    () => (window as unknown as { __game: { getState: () => { started: boolean } } }).__game.getState().started,
    null,
    { timeout: 90_000 },
  )
  await expect(page.locator('canvas').first()).toBeVisible()
  expect(errors).toEqual([])
})