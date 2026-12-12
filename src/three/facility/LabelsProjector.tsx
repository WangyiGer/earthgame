import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { BUILDING_MAP } from '../../game/constants'
import { TIER_COLOR } from '../FacilityMarkers'
import type { PlanetId } from '../../game/types'
import { facilityRefs, labelBus, pruneBusPlanet, type LabelEntry } from './facilityRegistry'
import { mountFacilityLabelLayer } from '../../ui/FacilityLabelLayer'

/** 同屏标签上限：超出按相机距离由近到远截断，避免巨构近景糊屏 */
const MAX_LABELS = 24

interface DistanceCurve {
  /** 近于此距离：满尺寸满不透明 */
  near: number
  /** 近—远之间线性衰减 */
  far: number
  /** 远于此距离：隐藏 */
  hide: number
}

interface LabelsProjectorProps {
  planet: PlanetId
  curve: DistanceCurve
}

/**
 * 设施标签投影仪（G5）
 * ---------------------------------------------------------------------------
 * 在 R3F 每帧把当前星球设施的世界坐标投影到 NDC → 屏幕像素，写入 `labelBus`
 * 供 DOM 层直读。背面剔除（地球球面背侧）+ 距离衰减 + 视口外剔除 + 数量截断。
 *
 * 遮挡近似：本轮采用「距离 + 球面背面」保守淡出，不做逐帧 raycast
 * （场景图遍历成本高）；被近景建筑/地形完全挡住的标签可能仍淡显，见进度记录
 * 已知风险。
 */
export default function LabelsProjector({ planet, curve }: LabelsProjectorProps) {
  const camera = useThree((s) => s.camera)

  const labelsEnabled = useGame((s) => s.labelsEnabled)
  const facilities = useGame((s) => s.facilities)
  const playerMode = useGame((s) => s.playerMode)
  const travel = useGame((s) => s.travel)
  const moonFlight = useGame((s) => s.moonFlight)
  const elevatorRide = useGame((s) => s.elevatorRide)
  const cinematicCamera = useGame((s) => s.cinematicCamera)
  const view = useGame((s) => s.view)

  const disposerRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    disposerRef.current = mountFacilityLabelLayer()
    return () => {
      disposerRef.current?.()
      pruneBusPlanet(planet)
    }
  }, [planet])

  const tmpPos = useRef(new THREE.Vector3())
  const tmpCam = useRef(new THREE.Vector3())
  const tmpView = useRef(new THREE.Vector3())
  const tmpN = useRef(new THREE.Vector3())

  useFrame(() => {
    const active =
      labelsEnabled &&
      !playerMode &&
      !travel &&
      !moonFlight &&
      !elevatorRide &&
      !cinematicCamera &&
      view === 'game'

    if (!active) {
      pruneBusPlanet(planet)
      return
    }

    const camPos = camera.getWorldPosition(tmpCam.current)
    const { near, far, hide } = curve
    const candidates: Array<{ entry: LabelEntry; d: number }> = []

    for (const f of facilities) {
      if (f.planet !== planet) continue
      const obj = facilityRefs.get(f.uid)
      if (!obj) continue

      obj.getWorldPosition(tmpPos.current)

      // 相机背面剔除：相机空间 z > 0 表示在相机后方
      tmpView.current.copy(tmpPos.current).applyMatrix4(camera.matrixWorldInverse)
      if (tmpView.current.z > 0) continue

      // 地球球面背面剔除：径向法线 · 视线方向 < 0 → 在地背侧
      if (planet === 'earth') {
        tmpN.current.copy(tmpPos.current).normalize()
        tmpView.current.copy(camPos).sub(tmpPos.current)
        if (tmpN.current.dot(tmpView.current) < 0) continue
      }

      const d = camPos.distanceTo(tmpPos.current)
      if (d >= hide) continue

      const proj = tmpPos.current.clone().project(camera)
      if (proj.z > 1 || proj.z < -1) continue
      const x = (proj.x * 0.5 + 0.5) * window.innerWidth
      const y = (-proj.y * 0.5 + 0.5) * window.innerHeight
      if (x < -60 || x > window.innerWidth + 60 || y < -60 || y > window.innerHeight + 60) continue

      // 距离衰减：near 内满值；near→far 缓降；far→hide 继续压到近透明
      let scale = 1
      let opacity = 1
      if (d > near) {
        if (d < far) {
          const k = (d - near) / (far - near)
          scale = THREE.MathUtils.lerp(1, 0.8, k)
          opacity = THREE.MathUtils.lerp(1, 0.6, k)
        } else {
          const k = Math.min(1, (d - far) / (hide - far))
          scale = THREE.MathUtils.lerp(0.8, 0.6, k)
          opacity = THREE.MathUtils.lerp(0.6, 0.15, k)
        }
      }

      const def = BUILDING_MAP[f.defId]
      const tier = def?.tier ?? 0
      candidates.push({
        d,
        entry: {
          uid: f.uid,
          planet,
          name: def?.name ?? f.defId,
          color: TIER_COLOR[tier] ?? TIER_COLOR[0],
          tier,
          x,
          y,
          scale,
          opacity,
        },
      })
    }

    candidates.sort((a, b) => a.d - b.d)
    const top = candidates.slice(0, MAX_LABELS)

    pruneBusPlanet(planet)
    for (const c of top) labelBus.entries.push(c.entry)
  })

  return null
}
