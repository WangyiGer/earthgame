import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5190,
    strictPort: true,
    watch: {
      // 这些目录是运行时资产/截图/外部缓存，单目录可达数百 MB～1GB+。
      // Vite 8 的 chokidar 会把整个项目根纳入监听，常驻扫描这些目录会把
      // 单核吃满，导致 5190 明明 ready 却每个请求都超时；它们不需要 HMR。
      ignored: [
        '**/public/models/**',
        '**/public/textures/**',
        '**/.tmp/**',
        '**/screenshots/**',
        '**/dist/**',
        '**/reference-models/**',
        '**/电影还原工坊/**',
        '**/外部资产/**',
        '**/发布/**',
        '**/release/**',
      ],
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // three.js 核心包（minified）原始体积天然高达 ~1.3MB（gzip ~385KB），
    // 这是 3D 引擎无法回避的事实，单块不可能压到 Vite 默认的 500KB 阈值以内。
    // 真正影响桌面端白屏时间的，是原本把全部业务代码 + 三个大库揉进同一个 2.17MB 巨块；
    // 拆成可独立缓存的 vendor 块后，首屏只需并行解析较小的 app 块，体验已大幅改善。
    // 此处将阈值上调到能容纳 three-core 真实体量的合理值，消除"虚假"的体积警告。
    chunkSizeWarningLimit: 1500,
    // 拆分大型依赖，避免单一 2MB+ chunk 拖慢 Tauri 桌面端首次解析/白屏时间
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          // ===== 场景级分包：与 App.tsx 的 React.lazy 对应，按视图切分业务 chunk =====
          if (!id.includes('node_modules')) {
            const p = id.replace(/\\/g, '/')
            if (/\/src\/three\/(LunaScene|LunaBaseExternal|LunarRocket)(\.tsx)?$/.test(p)) return 'scene-luna'
            if (/\/src\/three\/(EarthScene|ElevatorComplex|ElevatorPort|ElevatorGround|ElevatorTerrain|ElevatorRide|ElevatorArk|PortProps|ElevatorRideVisuals)(\.tsx)?$/.test(p)) return 'scene-earth'
            if (/\/src\/three\/(StationInterior|StationUI|StationResumeHint)(\.tsx)?$/.test(p)) return 'scene-station'
            if (/\/src\/three\/(NasaShowroom|ModelShowroom|NasaModel|HiresModel)(\.tsx)?$/.test(p)) return 'scene-showroom'
            if (/\/src\/three\/models\/.*Ark\.tsx$/.test(p)) return 'scene-arks'
            if (/\/src\/three\/rocket\//.test(p)) return 'scene-rocket'
            return
          }
          // three 核心（build/three.module.js）单独成块：更新频率低，利于长期缓存
          if (/[\\/]node_modules[\\/]three[\\/]build[\\/]/.test(id)) return 'three-core'
          // three 扩展生态（drei / fiber / postprocessing / troika / maath / stdlib）单独成块
          if (/[\\/]node_modules[\\/](three|three-stdlib|@react-three|postprocessing|troika|maath)[\\/]/.test(id))
            return 'three-addons'
          // 动画库单独成块
          if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils'))
            return 'motion-vendor'
          // React 运行时 + 状态库单独成块
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/.test(id))
            return 'react-vendor'
          return 'vendor'
        },
      },
    },
  },
})
