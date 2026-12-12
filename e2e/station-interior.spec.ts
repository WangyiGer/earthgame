import { test, expect } from '@playwright/test'

/**
 * H1 · 空间站内部舱段与 FPS 探索
 * ----------------------------------------------------------------
 * 驱动方式：dev 构建 window.__game（zustand 调试钩子）切 view=station，
 * window.__playerTeleport / __playerSetView 定位与朝向（FirstPersonController 挂载）。
 * 断言：
 *   1. 气闸门未开时为碰撞墙（按 W 冲门被挡在门东侧）
 *   2. 按 E 开门（doors['station-airlock']=true）→ 碰撞带失效，可穿门西行
 *   3. 站厅北墙 AABB（按 W 冲墙不穿模）
 * 截图（高清 3200×1800，?capture 开 preserveDrawingBuffer 防白屏）：
 *   01-corridor（出生看八角走廊纵深）、02-airlock（气闸门开启）、03-holo（控制室全息台）
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function enterStation(page: import('@playwright/test').Page) {
  await page.goto('/?capture')
  await page.waitForSelector('canvas', { timeout: 60000 })
  // 等场景首帧编译完成（dev 冷启动转译）
  await sleep(2500)
  await page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    if (!g.started) g.startNewGame('sandbox')
    g.setView('station')
  })
  // FirstPersonController 挂载 + 首帧 useFrame（nearest/__playerPosition 就绪）
  await sleep(2000)
}

async function teleport(page: import('@playwright/test').Page, x: number, z: number, yaw: number, pitch = 0) {
  await page.evaluate(
    ([px, pz, py, pp]) => {
      const w = window as unknown as {
        __playerTeleport?: (x: number, z: number) => void
        __playerSetView?: (yaw: number, pitch: number) => void
      }
      w.__playerTeleport?.(px as number, pz as number)
      w.__playerSetView?.(py as number, pp as number)
    },
    [x, z, yaw, pitch],
  )
  await sleep(450)
}

async function playerPos(page: import('@playwright/test').Page): Promise<[number, number, number]> {
  return page.evaluate(() => {
    const p = (window as unknown as { __playerPosition?: number[] }).__playerPosition
    return [p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0]
  })
}

test('H1 站内探索：AABB 滑墙 / 气闸门碰撞联动 / 三视角截图', async ({ page }) => {
  await enterStation(page)

  // ---- 断言 1：气闸门未开 = 碰撞墙（x = -9.3，带半厚 0.42）----
  await teleport(page, -8.55, 0, Math.PI / 2) // 朝 -X 正对门
  await page.keyboard.down('KeyW')
  await sleep(2600)
  await page.keyboard.up('KeyW')
  const [xBlocked] = await playerPos(page)
  expect(xBlocked).toBeGreaterThan(-9.0) // 被挡在门东侧，未穿门

  // ---- 截图 01：门前景深（走廊 + 灯带 + 警示带）----
  await page.screenshot({ path: 'e2e/screenshots/01-corridor.png' })

  // ---- 断言 2：按 E 开门 → doors 联动 → 碰撞带失效 ----
  await teleport(page, -8.55, 0, Math.PI / 2)
  await page.keyboard.press('KeyE')
  await sleep(300)
  const doorOpen = await page.evaluate(() => {
    const g = (window as unknown as { __game: { getState: () => any } }).__game.getState()
    return !!g.doors['station-airlock']
  })
  expect(doorOpen).toBe(true)

  // ---- 截图 02：气闸门开启（状态灯变绿 + 双叶滑开）----
  await sleep(900)
  await page.screenshot({ path: 'e2e/screenshots/02-airlock.png' })

  // 门开后穿门西行
  await page.keyboard.down('KeyW')
  await sleep(2600)
  await page.keyboard.up('KeyW')
  const [xPassed] = await playerPos(page)
  expect(xPassed).toBeLessThan(-10.5) // 已过门（碰撞带随 doors 失效）

  // ---- 断言 3：站厅北墙 AABB（冲墙不穿模）----
  await teleport(page, 0, -2.4, 0) // 朝 -Z 北墙
  await page.keyboard.down('KeyW')
  await sleep(2200)
  await page.keyboard.up('KeyW')
  const [, , zWall] = await playerPos(page)
  expect(zWall).toBeGreaterThan(-3.62)
  expect(zWall).toBeLessThan(-3.4)

  // ---- 截图 03：中央控制室全息台 ----
  await teleport(page, -15.45, 0, Math.PI / 2) // 台在 x=-17 正前方
  await sleep(1600) // 全息旋转 / 扫描环走几帧
  await page.screenshot({ path: 'e2e/screenshots/03-holo.png' })

  // ---- 断言 4：站内渲染健康（Draw Call 有限，说明场景真实渲染而非黑屏）----
  const info = await page.evaluate(() => {
    const w = window as unknown as {
      __r3info?: () => { calls: number; triangles: number; geometries: number }
    }
    return w.__r3info?.() ?? null
  })
  expect(info).not.toBeNull()
  // GLB 替换程序化几何后 draw call 大幅降低（8 mesh GLB + 门 + 灯 ≈ 25）
  expect(info!.calls).toBeGreaterThan(15)
})