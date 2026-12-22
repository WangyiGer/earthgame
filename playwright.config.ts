import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 180000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    /** dev server（import.meta.env.DEV → __game / __playerTeleport / __r3info 调试钩子可用） */
    baseURL: 'http://127.0.0.1:5190',
    /** 用系统已装 Edge，跳过 playwright CDN 浏览器下载（网络不稳定时必挂） */
    channel: 'msedge',
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 2,
    // 失败时保留完整操作与网络轨迹，避免重场景偶发失败无法定位。
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5190',
    reuseExistingServer: true,
    timeout: 180000,
  },
})