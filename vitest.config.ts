import { defineConfig } from 'vitest/config'

// §153 红牌12：核心纯函数单测门禁。只跑 src 下的测试，
// 排除「外部参考/」等第三方参考工程的无关 spec（它们缺依赖、不属于本项目）。
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/外部参考/**', '**/dist/**', '**/.tmp/**'],
    environment: 'node',
    // §175 工程DoD：src/game 核心纯函数单测覆盖 ≥80%
    coverage: {
      provider: 'v8',
      include: ['src/game/**'],
      exclude: ['src/game/__tests__/**', 'src/game/types.ts'],
      thresholds: { lines: 80 },
    },
  },
})