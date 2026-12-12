/**
 * DigTool —— F 键挖掘（准星射线 + 首镐/连镐两级半径 + 尘土）
 * =================================================================
 * 原文件丢失。本版按打包产物里残留的组件逻辑重建：
 *   - 仅在 WALK + FPS_ACTIVE + luna 下挂监听；
 *   - 射线从相机中心出发，只打名为 `dig-chunk` 的网格，far = 12 m；
 *   - 首镐半径 1.7 / 前移 0.9 m，之后按住 F 每 0.3 s 续挖半径 1.2 / 前移 0.5 m；
 *   - 每次成功挖动都在岩面法线方向喷 12–22 粒尘土。
 */
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../store/useStore'
import { DIG_SITE, getDigApi } from './digSite'
import { spawnDigDust } from './DigDust'

/** 指针锁 / 演示截图 / 交互提示拦截 —— 与原始实现同口径 */
function digAllowed(gl: THREE.WebGLRenderer): boolean {
  const prompt = useGame.getState().playerPrompt
  if (prompt?.startsWith('[E]')) return false
  if (new URLSearchParams(window.location.search).has('capture')) return true
  return document.pointerLockElement === gl.domElement
}

export default function DigTool() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const cameraMode = useGame((s) => s.cameraMode)
  const gameState = useGame((s) => s.gameState)
  const planet = useGame((s) => s.planet)

  const holding = useRef(false)
  const nextAt = useRef(0)
  const holdFn = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (cameraMode !== 'WALK' || gameState !== 'FPS_ACTIVE' || planet !== 'luna') return

    const raycaster = new THREE.Raycaster()
    const center = new THREE.Vector2(0, 0)
    const normalMatrix = new THREE.Matrix3()
    const normal = new THREE.Vector3()

    const tryDig = (radius: number, bias: number, dust: number): boolean => {
      if (!digAllowed(gl)) return false
      const target = scene.getObjectByName('dig-chunk')
      if (!target) return false
      camera.updateMatrixWorld()
      raycaster.setFromCamera(center, camera)
      raycaster.far = DIG_SITE.digReach
      const hit = raycaster.intersectObject(target, true)[0]
      if (!hit) return false

      const point = hit.point.clone()
      if (bias > 0) point.addScaledVector(raycaster.ray.direction, bias)
      const api = getDigApi()
      if (!api) return false
      const changed = api.digAtWorld(point, radius, 0)
      if (!changed) return false

      if (hit.face) {
        normal.copy(hit.face.normal).applyMatrix3(normalMatrix.getNormalMatrix(hit.object.matrixWorld)).normalize()
        if (normal.dot(raycaster.ray.direction) > 0) normal.negate()
      } else {
        normal.copy(raycaster.ray.direction).negate()
      }
      spawnDigDust(
        hit.point.x + normal.x * 0.05,
        hit.point.y + normal.y * 0.05,
        hit.point.z + normal.z * 0.05,
        normal.x,
        normal.y,
        normal.z,
        dust,
      )
      return true
    }

    const firstSwing = (): boolean => {
      const changed = tryDig(DIG_SITE.digFirstRadius, 0.9, 22)
      if (changed) nextAt.current = performance.now() + DIG_SITE.digInterval * 1000
      return changed
    }
    holdFn.current = () => {
      tryDig(DIG_SITE.digHoldRadius, DIG_SITE.digHoldBias, 12)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'KeyF') return
      if (e.repeat) {
        e.preventDefault()
        return
      }
      if (!digAllowed(gl)) return
      holding.current = true
      nextAt.current = 0
      firstSwing()
      e.preventDefault()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyF') holding.current = false
    }
    const stop = () => {
      holding.current = false
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    document.addEventListener('pointerlockchange', stop)
    return () => {
      holding.current = false
      holdFn.current = null
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
      document.removeEventListener('pointerlockchange', stop)
    }
  }, [camera, cameraMode, gameState, planet, gl, scene])

  useFrame(() => {
    if (!holding.current) return
    const st = useGame.getState()
    if (st.cameraMode !== 'WALK' || st.gameState !== 'FPS_ACTIVE' || st.planet !== 'luna') {
      holding.current = false
      return
    }
    const now = performance.now()
    if (now < nextAt.current) return
    nextAt.current = now + DIG_SITE.digInterval * 1000
    holdFn.current?.()
  })

  return null
}
