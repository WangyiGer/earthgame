import { test, expect } from '@playwright/test'

/**
 * H1.5 · 地球基地 → 太空电梯 → 空间站（完整过渡链路）
 * ----------------------------------------------------------------
 * 驱动：window.__game 切 planet=earth + view=game（FPS），
 *       __playerTeleport + __elevatorDoorPos 传送到电梯门前。
 * 断言：
 *   1. FPS 玩家在电梯门附近 → playerPrompt 含'电梯'
 *   2. 按 E → doors['earth-elevator']=true（气闸开启）
 *   3. 再按 E → elevatorRide=true（过场接管相机）
 *   4. 过场结束 → view==='station' + playerMode=true（到达空间站）
 * 截图（3200×1800 HD）：
 *   01-earth-elevator  地球电梯基地 FPS 视角
 *   02-ride-mid        乘梯中段（缆绳 + 地球弧线）
 *   03-station-arrive  到站后空间站走廊
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function enterEarthFps(page: import('@playwright/test').Page) {
  await page.goto('/?capture')
  await page.waitForSelector('canvas', { timeout: 60000 })
  await sleep(2500)
  await page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    if (!g.started) g.startNewGame('sandbox')
    g.setPlanet('earth')
    g.setView('game')
  })
  await sleep(4000)
}

/** 传送到电梯门前（用 __elevatorDoorPos + __playerTeleport） */
async function teleportToElevator(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      __elevatorDoorPos?: number[]
      __playerTeleport?: (x: number, y: number, z: number) => void
    }
    const pos = w.__elevatorDoorPos
    if (!pos) throw new Error('__elevatorDoorPos not set — PlayerController not mounted?')
    // 传送到门前 0.3 单位（沿 -Z 方向，即朝门走一小步）
    w.__playerTeleport?.(pos[0], pos[1], pos[2] + 0.3)
  })
  await sleep(600)
}

async function gameSnapshot(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    return {
      view: g.view,
      planet: g.planet,
      playerMode: g.playerMode,
      elevatorRide: g.elevatorRide,
      doorOpen: !!g.doors['earth-elevator'],
      prompt: g.playerPrompt as string | null,
    }
  })
}

test('H1.5 地球→太空电梯→空间站：交互门 / 乘梯过场 / 到站切换', async ({ page }) => {
  await enterEarthFps(page)

  // ---- 断言 1：FPS 玩家靠近电梯门 → prompt 含'电梯' ----
  await teleportToElevator(page)
  const snap1 = await gameSnapshot(page)
  expect(snap1.prompt).toBeTruthy()
  expect(snap1.prompt!).toContain('电梯')

  // ---- 截图 01：地球电梯基地 FPS 视角（门关闭，青色状态灯）----
  await page.screenshot({ path: 'e2e/screenshots/01-earth-elevator.png' })

  // ---- 断言 2：按 E 开启电梯气闸门 ----
  await page.keyboard.press('KeyE')
  await sleep(400)
  const snap2 = await gameSnapshot(page)
  expect(snap2.doorOpen).toBe(true)

  // 等门动画完成
  await sleep(900)
  await page.screenshot({ path: 'e2e/screenshots/01b-earth-elevator-open.png' })

  // ---- 断言 3：再次按 E → 启动乘梯过场 ----
  await page.keyboard.press('KeyE')
  await sleep(600)
  const snap3 = await gameSnapshot(page)
  expect(snap3.elevatorRide).toBe(true)

  // ---- 截图 02：乘梯中段（缆绳 + 地球弧线）----
  await sleep(5000)
  await page.screenshot({ path: 'e2e/screenshots/02-ride-mid.png' })

  // ---- 断言 4：过场结束 → 自动切入空间站 ----
  await page.waitForFunction(
    () => {
      const g = (window as unknown as { __game?: { getState: () => any } }).__game?.getState()
      return g?.view === 'station'
    },
    { timeout: 25000 },
  )
  await sleep(2000)
  const snap5 = await gameSnapshot(page)
  expect(snap5.view).toBe('station')
  expect(snap5.playerMode).toBe(true)

  // ---- 截图 03：到站后空间站走廊 ----
  await page.screenshot({ path: 'e2e/screenshots/03-station-arrive.png' })
})
