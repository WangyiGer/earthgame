/* eslint-disable react-refresh/only-export-components -- 拆分入口：保留默认导出并统一再导出拆出模块 */
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { heightAt, colorAt } from './terrainMath'
import { useGame } from '../store/useStore'
import { lunaNightFactor, damp } from './luna/lunaPhaseLight'
import { GlowRing, mergedBoxes, mergedRods, type BoxSpec } from './models/Greebles'
import LunaMiningDistrict from './LunaMiningDistrict'
import LunaHighArchive, { ArchiveLights } from './LunaHighArchive'
import FarCull from './luna/FarCull'
import IdleDeferred from './luna/IdleDeferred'
import ArchiveProxy from './luna/ArchiveProxy'
import ModuleProxy from './luna/ModuleProxy'
import { lunaFarOn, lunaStaggerOn } from './luna/lunaFlags'
import { publishLayoutDebug, LUNA_LANDMARKS, LUNA_OUTPOSTS, LUNA_PIPES, lunaPipePiers } from './lunaBaseLayout'
import { BaseModel, LOD_TIERS, LodController, LunaLodManager } from './lunaBaseLod'
import { ARCHIVE_FAR_HIDE, BASE_MODELS, Corridor, CrewFigures, G9G10Assets, HexapodCargoVehicle, LightPole, LunaModulesCluster, MODULES_FAR_HIDE, MyScifiAssets, SHOW_STATIC_CREW, modelKey } from './lunaBaseProps'
import LunaGalleryExhibits from './LunaGalleryExhibits'

/**
 * 月壤堆脚（月尘沉积）：沿基地 22 件模型的占位矩形外缘，用 InstancedMesh 摆一圈压扁的月壤小丘，
 * 颜色直接采样 `colorAt(x,z,h)` 与月面地形一致，让舱体/储罐/塔架脚下不再「干净悬浮」。
 * 纯视觉装饰：无碰撞、不参与射线拾取，不挡行走通道。
 */
function RegolithDrifts() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => {
    const out: { pos: [number, number, number]; scale: [number, number, number]; rot: number; col: [number, number, number] }[] = []
    let s = 0x1f3d5b79
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
    for (const m of BASE_MODELS) {
      const area = m.footprint[0] * m.footprint[1]
      // 超大型发射件（土星五号/发射平台）周边留空，避免在起降轴线撒小土包
      if (m.zone === 'launch' && area > 260) continue
      const count = area > 180 ? 4 : area > 60 ? 3 : 2
      const { x0, x1, z0, z1 } = m.rect
      for (let i = 0; i < count; i++) {
        const edge = Math.floor(rnd() * 4)
        const along = rnd()
        let x: number
        let z: number
        if (edge === 0) { x = x0 + along * (x1 - x0); z = z0 - 0.5 - rnd() * 1.2 }
        else if (edge === 1) { x = x0 + along * (x1 - x0); z = z1 + 0.5 + rnd() * 1.2 }
        else if (edge === 2) { x = x0 - 0.5 - rnd() * 1.2; z = z0 + along * (z1 - z0) }
        else { x = x1 + 0.5 + rnd() * 1.2; z = z0 + along * (z1 - z0) }
        const h = heightAt(x, z)
        const ry = 0.14 + rnd() * 0.26
        const rx = 1.3 + rnd() * 2.1
        const rz = 0.8 + rnd() * 1.2
        const [cr, cg, cb] = colorAt(x, z, h)
        const lift = 1.04 + rnd() * 0.04
        out.push({
          pos: [x, h + ry * 0.36, z],
          scale: [rx, ry, rz],
          rot: rnd() * Math.PI,
          col: [Math.min(1, cr * lift), Math.min(1, cg * lift), Math.min(1, cb * lift)],
        })
      }
    }
    return out
  }, [])

  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    items.forEach((it, i) => {
      dummy.position.set(it.pos[0], it.pos[1], it.pos[2])
      dummy.rotation.set(0, it.rot, 0)
      dummy.scale.set(it.scale[0], it.scale[1], it.scale[2])
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      color.setRGB(it.col[0], it.col[1], it.col[2])
      mesh.setColorAt(i, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])

  return (
    <instancedMesh
      ref={ref}
      name="luna-regolith-drifts"
      args={[undefined, undefined, items.length]}
      frustumCulled={false}
      raycast={() => null}
      receiveShadow
    >
      <sphereGeometry args={[1, 12, 8]} />
      <meshStandardMaterial color="#ffffff" roughness={1} metalness={0} />
    </instancedMesh>
  )
}

export default function LunaBaseExternal() {
  const manager = useMemo(() => new LunaLodManager(), [])
  const groupRef = useRef<THREE.Group>(null)

  // G12：基地静态补光随月相衰减（只读 phases.luna，不改 engine 相位推进）
  const basePhase = useGame((s) => s.phases.luna)
  const hemiRef = useRef<THREE.HemisphereLight>(null)
  const dirARef = useRef<THREE.DirectionalLight>(null)
  const dirBRef = useRef<THREE.DirectionalLight>(null)
  useFrame((_, dt) => {
    const night = lunaNightFactor(basePhase)
    // 月夜压到昼间的 45%（保留一点方向性维持形体），昼间保持原值
    const keep = 1 - night * 0.55
    if (hemiRef.current) hemiRef.current.intensity = damp(hemiRef.current.intensity, 0.42 * keep, 5, dt)
    if (dirARef.current) dirARef.current.intensity = damp(dirARef.current.intensity, 0.34 * keep, 5, dt)
    // BA 试玩：北侧背光补光 0.2 → 0.26（22% 相位下整备区机甲 / 发射区 / 居住区背光面过黑）
    if (dirBRef.current) dirBRef.current.intensity = damp(dirBRef.current.intensity, 0.26 * keep, 5, dt)
  })

  // 注册每个实例的距离规格（幂等，重复调用无副作用）
  useMemo(() => {
    BASE_MODELS.forEach((m, i) => {
      manager.register(
        modelKey(m, i),
        LOD_TIERS[m.tier],
        new THREE.Vector3(m.position[0], heightAt(m.position[0], m.position[1]), m.position[1]),
      )
    })
  }, [manager])

  // 把根节点交给管理器（相机位置换算到基地群局部空间）
  useEffect(() => {
    manager.root = groupRef.current
    ;(window as unknown as { __lunaLod?: LunaLodManager }).__lunaLod = manager
    // DEV：把四区布局与校验结果挂 window.__lunaLayout（e2e 探针 / 人工核对）
    publishLayoutDebug()
    return () => {
      manager.root = null
    }
  }, [manager])

  return (
    <group name="luna-base-external" ref={groupRef}>
      <LodController manager={manager} />
      {/* 基地补光（冷调半球光 + 低位补光）：G12 随月相衰减，月夜压到昼间 45% */}
      <hemisphereLight ref={hemiRef} args={['#8ab4d8', '#2a2218', 0.42]} />
        {/* C5 电影还原：参考图 08/09 是近乎黑白灰的月面，原两盏偏蓝补光
            (#cfe0ee / #9ab8d4) 会把舱段、集装箱、储罐整体染成蓝青色，
            与「重工业灰调 + 锈蚀」口径打架。改为中性灰白，只保留明暗塑形，
            彩色留给用户圆形场坪标线与警示件，避免整片基地像塑料模型。 */}
        {/* C5 补光压低：主太阳降到 18–32° 后由它独家塑造长投影，
            两盏中性补光只负责把背光面从纯黑里抬出来，不能冲淡阴影对比。 */}
        <directionalLight ref={dirARef} position={[20, 25, 30]} intensity={0.34} color="#d9dadb" />
        <directionalLight ref={dirBRef} position={[-25, 15, -20]} intensity={0.2} color="#b6b8ba" />

      {/* ================= 全部基地模型实例（合并版 + 远景代理） ================= */}
      {BASE_MODELS.map((m, i) => (
        <BaseModel key={modelKey(m, i)} spec={m} index={i} manager={manager} />
      ))}

      {/* 月壤堆脚：22 件外部资产脚下的月尘沉积（InstancedMesh 单 draw call） */}
      <RegolithDrifts />

      {/* ================= 外围前哨 · 合并模块群（单 Draw Call，AZ：三簇迁入「外围警戒带」并贴外圈月面） ================= */}
      {/* 错峰：idle 窗口再挂载；远距整组剔除（阈值见上方常量） */}
      <IdleDeferred enabled={lunaStaggerOn}>
        <Suspense fallback={null}>
          {LUNA_OUTPOSTS.map((o) => (
            <FarCull
              key={o.id}
              center={o.at}
              hideDist={MODULES_FAR_HIDE}
              enabled={lunaFarOn}
              name={`luna-${o.id}`}
              proxy={<ModuleProxy position={o.at} rotY={o.rotY} scale={o.scale} />}
            >
              <LunaModulesCluster position={o.at} rotY={o.rotY} scale={o.scale} />
            </FarCull>
          ))}
        </Suspense>
      </IdleDeferred>

      {/* ================= 试点资产：月面六足货运底盘（D-E 图 2，[12,15]） ================= */}
      <Suspense fallback={null}>
        <HexapodCargoVehicle position={LUNA_LANDMARKS.hexapod} rotY={0.4} />
      </Suspense>

      {/* UEG 人员（T7-05）：SHOW_STATIC_CREW=false 时不挂载，月面不留站桩人形 */}
      {SHOW_STATIC_CREW && (
        <Suspense fallback={null}>
          <CrewFigures />
        </Suspense>
      )}

      {/* ================= my-scifi 外部下载件（路径 A：轿厢/运输车/管道组件） ================= */}
      <Suspense fallback={null}>
        <MyScifiAssets />
      </Suspense>

      {/* ================= G9 工业维修机甲 / G10 救援飞行器（2026-11-07，规格 v1） ================= */}
      <Suspense fallback={null}>
        <G9G10Assets />
      </Suspense>

      {/* ================= 展示馆 5 件展品入世（阶段 AE，2026-12-19） ================= */}
      <LunaGalleryExhibits />

      {/* ================= 自动化采矿与矿石储运区（2026-11-11） ================= */}
      <Suspense fallback={null}>
        <LunaMiningDistrict />
      </Suspense>

      {/* §258：档案馆 4 盏点光常驻在 FarCull 之外，灯数恒定（馆体本身仍随距离剔除） */}
      <ArchiveLights />
      {/* ================= 高模档案馆（2026-11-27，7 座用户补充高模 + 离线低模代理） ================= */}
      {/* 错峰：idle 窗口再挂载 7 座低模代理；远距整组剔除（阈值见上方常量） */}
      <IdleDeferred enabled={lunaStaggerOn}>
        <FarCull
          center={[72, -112]}
          hideDist={ARCHIVE_FAR_HIDE}
          enabled={lunaFarOn}
          name="luna-archive-far"
          proxy={<ArchiveProxy />}
        >
          <Suspense fallback={null}>
            <LunaHighArchive />
          </Suspense>
        </FarCull>
      </IdleDeferred>

      {/* ================= 居住区舱间连廊（AZ：3 条，全部 r0.85 观景连廊） ================= */}
      {LUNA_LANDMARKS.corridors.map((c, i) => (
        <Corridor key={`corridor-${i}`} from={c.from} to={c.to} radius={0.85} windowColor="#7fe9ff" />
      ))}

      {/* ================= 环境 · 灯柱与管网 ================= */}
      {/* 基地环形灯柱（照明 + 天际线节奏） */}
      {LUNA_LANDMARKS.lightPoles.map(([x, z], i) => (
        <LightPole key={`pole-${i}`} position={[x, z]} light={i < 4} />
      ))}
      {/* 四向干管（AZ：N 居住 / E 工业 / SE 正对作业坑东侧绕行道 / W 测控；贴地分段 4m 跟随地形起伏） */}
      <mesh
        geometry={useMemo(() => {
          const segs: { from: [number, number, number]; to: [number, number, number]; radius: number }[] = []
          const LIFT = 0.35
          for (const p of LUNA_PIPES) {
            const dx = p.to[0] - p.from[0]
            const dz = p.to[1] - p.from[1]
            const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 4))
            for (let i = 0; i < n; i++) {
              const ax = p.from[0] + (dx * i) / n
              const az = p.from[1] + (dz * i) / n
              const bx = p.from[0] + (dx * (i + 1)) / n
              const bz = p.from[1] + (dz * (i + 1)) / n
              segs.push({
                from: [ax, heightAt(ax, az) + LIFT, az],
                to: [bx, heightAt(bx, bz) + LIFT, bz],
                radius: p.radius,
              })
            }
          }
          return mergedRods(segs)
        }, [])}
        raycast={() => null}
      >
        <meshStandardMaterial color="#3d4d58" metalness={0.75} roughness={0.4} />
      </mesh>
      {/* 管道支撑墩（AZ：按 lunaPipePiers() 自动避让 berm / 环道环带） */}
      <mesh
        geometry={useMemo(() => {
          const s: BoxSpec[] = []
          for (const [x, z] of lunaPipePiers()) {
            s.push({ p: [x, heightAt(x, z) + 0.3, z], s: [0.45, 0.6, 0.45] })
          }
          return mergedBoxes(s)
        }, [])}
        raycast={() => null}
      >
        <meshStandardMaterial color="#2a3540" metalness={0.7} roughness={0.45} />
      </mesh>
      {/* 场坪脚线警示灯环（AZ：r=35.5 紧贴 berm 外缘；组位置 [0,0,-6] 使圆心 = LUNA_HUB.center） */}
      <group position={[LUNA_LANDMARKS.glowRingCenter[0], 0, LUNA_LANDMARKS.glowRingCenter[1]]}>
        <GlowRing radius={LUNA_LANDMARKS.glowRingRadius} tube={0.1} color="#ff6a1a" y={heightAt(0, -6) + 0.15} opacity={0.16} />
      </group>
    </group>
  )
}

/* ---- 拆出模块统一再导出（外部 from './LunaBaseExternal' 导入不变） ---- */
export { LOD_TIERS, LunaLodManager, LodController, BaseModel } from './lunaBaseLod'
export { applyFilmDesaturation, applyHabitatInteriorGlow, HabitatWarmSpill, applyIndustrialSmelterDetail, applyLunarRegolithDust, onG9G10Ready } from './lunaBaseMaterials'
export { SHOW_STATIC_CREW, DishFoundation, BASE_MODELS, optUrl, lodOptUrl, modelKey, Corridor, LightPole, ARCHIVE_FAR_HIDE, MODULES_FAR_HIDE, LunaModulesCluster, HexapodCargoVehicle, CrewFigures, MyScifiAssets, G9G10Assets } from './lunaBaseProps'
