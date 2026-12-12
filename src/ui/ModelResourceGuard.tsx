import { useEffect, useState } from 'react'

/**
 * 模型资源兜底检查（桌面成品专用，2026-11-05）
 * ----------------------------------------------------------
 * 桌面版采用「外壳内嵌 + 模型外置」架构：/models/* 由 exe 旁 models/ 目录经资源协议提供。
 * 若玩家误移走 models 文件夹，GLB 加载会 404 并导致场景黑屏/崩溃而无任何提示。
 * 这里在挂载时做一次轻量探测（Range 仅取首字节，不下载整文件）：
 * 若空间站内舱模型不可达，弹红框提示，避免用户面对无声黑屏不知所措。
 * 浏览器 / dev 模式下 /models 由 vite 直接服务，通常 200，不会误报。
 */
const PROBE_MODEL = '/models/SM_StationInterior.glb'

export default function ModelResourceGuard() {
  const [missing, setMissing] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetch(PROBE_MODEL, { method: 'GET', headers: { Range: 'bytes=0-0' } })
      .then((res) => {
        if (!alive) return
        // 206（部分内容）/ 200 视为存在；其余均视为缺失
        if (res.status !== 200 && res.status !== 206) {
          console.error(`[模型资源缺失] ${PROBE_MODEL} 返回 ${res.status}`)
          setMissing(PROBE_MODEL)
        }
      })
      .catch((err) => {
        if (!alive) return
        console.error(`[模型资源缺失] 无法访问 ${PROBE_MODEL}:`, err)
        setMissing(PROBE_MODEL)
      })
    return () => {
      alive = false
    }
  }, [])

  if (!missing) return null

  return (
    <div className="model-guard" role="alert">
      <div className="model-guard__title">⚠ 模型资源缺失</div>
      <div className="model-guard__body">
        找不到 <code>{missing}</code>。请确认 <b>models</b> 文件夹与游戏 exe 处于同一目录，未被移动、重命名或删除。
      </div>
    </div>
  )
}
