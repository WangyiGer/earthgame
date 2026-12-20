/**
 * CompileWindow —— 换景白幕期间的「同步链接等待」窗口（§BE-2）
 * ================================================================
 * 背景：DEV 下 three 的 `debug.checkShaderErrors` 默认 true，每个新 program 首次
 * 使用时会同步 `getProgramInfoLog()` 等驱动把链接做完 —— 实测单 program 120–480 ms。
 * 预热（StationPrewarm）已把站内 166 个 program 提前编好，但换景白幕那一帧仍会
 * 撞上零星「首次入画」的材质（例如坐火箭到站时的箭体外壳 / 基地近景 LOD），
 * 实测残余 9 个 program = 1.28 s 冻结。
 *
 * 做法：`gameState === 'SCENE_TRANSITION'` 期间（整屏白幕，玩家看不到任何 3D 内容）
 * 临时关掉错误检查，把这些残余编译摊平成几十毫秒；离开换景立刻恢复。
 * 编译产物与 cacheKey 不受影响，只是跳过了「读程序日志」这一步。
 * 真出错的材质在下一段正常渲染里仍会按默认路径报出来。
 */
import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'

export default function CompileWindow({ active }: { active: boolean }) {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    if (!active) return
    const debug = gl.debug as { checkShaderErrors?: boolean }
    const prev = debug.checkShaderErrors
    debug.checkShaderErrors = false
    return () => {
      debug.checkShaderErrors = prev
    }
  }, [active, gl])
  return null
}
