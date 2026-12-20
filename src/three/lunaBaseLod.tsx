/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 月面基地外部 · LOD 管理：LodSpec / LOD_TIERS / LodEntry / LunaLodManager / LodController / ExtGlbPlaceholder
 * 自 LunaBaseExternal.tsx 拆出（2026-12-18），对外经 LunaBaseExternal.tsx 统一再导出。
 */

import { Suspense, useCallback } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { walkGroundLuna } from './terrainMath'
import ModelWrapper from './ModelWrapper'
import { type PlacedAsset } from './lunaBaseLayout'
import { HabitatWarmSpill, applyFilmDesaturation, applyHabitatInteriorGlow, applyIndustrialSmelterDetail, applyLunarRegolithDust, stripExportTransmissionDirt } from './lunaBaseMaterials'
import { DishFoundation, lodOptUrl, modelKey, optUrl } from './lunaBaseProps'

/** 单个模型实例的距离规格 */
interface LodSpec {
  /** 超过该距离改用远景代理（合并 + 强简化版） */
  lodDist: number
  /** 超过该距离整体隐藏（Infinity = 永不隐藏，用于背景天际线） */
  hideDist: number
  /** 超过该距离不再投射阴影 */
  shadowDist: number
}

export /**
 * 三档距离规格（世界单位，1 单位 ≈ 1 米级建筑尺度）。
 * 2026-11-07 四区外扩后整体 ×1.8：原来 48m 就换代理，对 80m 的土星五号
 * 和 120m 外的厂区来说等于「一出门就糊」。隐藏距离也同步放宽到能看见天际线。
 */
const LOD_TIERS: Record<'skyline' | 'industry' | 'prop', LodSpec> = {
  // 背景天际线：月面视角永远可见（是月平线的一部分），远处换代理。
  // §257 试过收口到 2400 想在升空段省掉它，实测只把定格挪到收口那一帧、并未减少，已回退。
  skyline: { lodDist: 90, hideDist: Infinity, shadowDist: 150 },
  // 中型工业装置：近处精细，远处换代理
  industry: { lodDist: 62, hideDist: 280, shadowDist: 110 },
  // 小型道具 / 车辆：稍远就换代理，再远直接收起来
  prop: { lodDist: 34, hideDist: 90, shadowDist: 44 },
}

interface LodVariant {
  group: THREE.Object3D
  meshes: THREE.Mesh[]
}

interface LodEntry {
  spec: LodSpec
  /** 基地群局部坐标中的落点 */
  local: THREE.Vector3
  full?: LodVariant
  lod?: LodVariant
  visible: boolean
  usingLod: boolean
  casting: boolean
}

export /**
 * 距离 LOD 管理器：每帧算一次相机到各实例的距离，
 * 决定「显示合并版还是远景代理 / 是否隐藏 / 是否投影」。
 */
class LunaLodManager {
  readonly entries = new Map<string, LodEntry>()
  /** 基地群根节点：用于把相机世界坐标换算到基地群局部空间 */
  root: THREE.Object3D | null = null
  private tmp = new THREE.Vector3()

  register(id: string, spec: LodSpec, local: THREE.Vector3): void {
    if (this.entries.has(id)) return
    this.entries.set(id, {
      spec,
      local: local.clone(),
      visible: true,
      usingLod: false,
      casting: true,
    })
  }

  setVariant(id: string, variant: 'full' | 'lod', group: THREE.Object3D): void {
    const entry = this.entries.get(id)
    if (!entry) return
    const meshes: THREE.Mesh[] = []
    group.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) meshes.push(m)
    })
    entry[variant] = { group, meshes }
    this.syncMaterials(entry)
    this.apply(entry)
  }

  /**
   * 远景代理不携带贴图（离线管线剥掉了，避免显存翻倍导致 OOM），
   * 这里把「合并版」的材质顶到代理网格上。
   * 两份资产在离线阶段共用同一套材质序号（材质名 m0/m1/…），按名字对齐。
   */
  private syncMaterials(entry: LodEntry): void {
    const full = entry.full
    const lod = entry.lod
    if (!full || !lod) return
    const byName = new Map<string, THREE.Material>()
    for (const m of full.meshes) {
      const mat = m.material as THREE.Material | THREE.Material[]
      if (!mat || Array.isArray(mat)) continue
      if (!byName.has(mat.name)) byName.set(mat.name, mat)
    }
    if (!byName.size) return
    for (const m of lod.meshes) {
      const mat = m.material as THREE.Material | THREE.Material[]
      if (!mat || Array.isArray(mat)) continue
      const target = byName.get(mat.name)
      if (target && target !== mat) m.material = target
    }
  }

  private apply(entry: LodEntry): void {
    const { full, lod } = entry
    // 没有代理变体的模型（损坏件走原件，如 Isolation_Reactor）不能因为
    // 「超距要换代理」就整体消失 —— 只有代理真的到位了才切走。
    const useLod = entry.usingLod && !!lod
    if (full) full.group.visible = entry.visible && !useLod
    if (lod) lod.group.visible = entry.visible && useLod
    for (const variant of [full, lod]) {
      if (!variant) continue
      for (const m of variant.meshes) m.castShadow = entry.casting
    }
  }

  update(camera: THREE.Camera): void {
    // 注意：FPS 模式下相机被挂在 player 组下，camera.position 是**局部坐标**，
    // 必须取世界坐标，否则距离全算错（相机看起来永远在原点附近）。
    camera.getWorldPosition(this.tmp)
    if (this.root) this.root.worldToLocal(this.tmp)
    const cx = this.tmp.x
    const cy = this.tmp.y
    const cz = this.tmp.z
    for (const entry of this.entries.values()) {
      const dx = cx - entry.local.x
      const dy = cy - entry.local.y
      const dz = cz - entry.local.z
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const visible = d <= entry.spec.hideDist
      const usingLod = d > entry.spec.lodDist
      const casting = d <= entry.spec.shadowDist
      if (visible === entry.visible && usingLod === entry.usingLod && casting === entry.casting) continue
      entry.visible = visible
      entry.usingLod = usingLod
      entry.casting = casting
      this.apply(entry)
    }
  }
}

export /** 每帧驱动 LOD 判定 */
function LodController({ manager }: { manager: LunaLodManager }) {
  const camera = useThree((s) => s.camera)
  useFrame(() => manager.update(camera))
  return null
}

/* ============ 外部模型加载器 ============ */

/**
 * N-15：下方模型加载/归一化逻辑已统一收进 `ModelWrapper`（见 ./ModelWrapper.tsx），
 * 本文件不再保留 ExtGlb —— BaseModel 与试点资产均通过 <ModelWrapper> 接入，
 * 自动获得 Box3 归一化 + 圆形碰撞足迹 + userData.interactLabel 三件套。
 */

/** GLB 占位（加载中的低多边形剪影，避免闪空） */
function ExtGlbPlaceholder({ position, targetSize }: { position: [number, number]; targetSize: number }) {
  const y = walkGroundLuna(position[0], position[1])
  return (
    <mesh position={[position[0], y + targetSize * 0.4, position[1]]}>
      <boxGeometry args={[targetSize * 0.5, targetSize * 0.8, targetSize * 0.5]} />
      <meshStandardMaterial color="#39454f" metalness={0.6} roughness={0.5} transparent opacity={0.35} />
    </mesh>
  )
}

export /**
 * 一个基地模型实例：同时挂「合并版」与「远景代理」，
 * 由 LOD 管理器按距离决定显示哪个。
 */
function BaseModel({
  spec,
  index,
  manager,
}: {
  spec: PlacedAsset
  index: number
  manager: LunaLodManager
}) {
  const id = modelKey(spec, index)
  const fullUrl = optUrl(spec.path)
  const lodUrl = lodOptUrl(spec.path)
  const isHabitat = spec.path.includes('SM_HabitatModule')
  // 外围防御环/东缘设备可能落在精细地形之外：统一用 walkGroundLuna，
  // 基地内它与 heightAt 完全同值，基地外则贴合新的连续月面。
  const groundY = walkGroundLuna(spec.position[0], spec.position[1])
  // 居住舱自带一块黑色着陆垫/系留轨。放到 30m 级后，垫层在近距离读作
  // 「列车底板」；这里把舱体整体下沉 2% targetSize（约 0.6m），让垫层埋入
  // 月壤，只留舱体与支腿，同时不改变碰撞足迹。
  const modelY = groundY - (isHabitat ? Math.min(0.85, spec.targetSize * 0.02) : 0)

  /**
   * C5 去饱和已提升为模块级 `applyFilmDesaturation`（见文件上方），
   * onFull / onLod 直接复用同一函数与同一 `c5-film-desat-0.720` 程序缓存键，
   * 既有 22 件 BASE_MODELS 的渲染行为完全不变。
   */
  const onFull = useCallback(
    (_variant: 'full' | 'lod', g: THREE.Object3D) => {
      stripExportTransmissionDirt(g)
      applyLunarRegolithDust(g, groundY, Math.min(9, Math.max(2.5, spec.targetSize * 0.18)))
      applyFilmDesaturation(g, 0.72)
      if (isHabitat) applyHabitatInteriorGlow(g)
      if (spec.path.includes('OreSmeltingTower')) applyIndustrialSmelterDetail(g)
      manager.setVariant(id, 'full', g)
    },
    [manager, id, isHabitat, spec.path, groundY, spec.targetSize],
  )
  const onLod = useCallback(
    (_variant: 'full' | 'lod', g: THREE.Object3D) => {
      stripExportTransmissionDirt(g)
      applyLunarRegolithDust(g, groundY, Math.min(9, Math.max(2.5, spec.targetSize * 0.18)))
      applyFilmDesaturation(g, 0.72)
      if (isHabitat) applyHabitatInteriorGlow(g)
      if (spec.path.includes('OreSmeltingTower')) applyIndustrialSmelterDetail(g)
      manager.setVariant(id, 'lod', g)
    },
    [manager, id, isHabitat, spec.path, groundY, spec.targetSize],
  )

  return (
    <>
      {isHabitat && (
        <HabitatWarmSpill position={spec.position} targetSize={spec.targetSize} rotY={spec.rotY ?? 0} />
      )}
      {spec.path.includes('dish70m') && (
        <DishFoundation
          position={spec.position}
          radius={spec.footprint ? Math.max(...spec.footprint) * 0.5 + 1 : 36}
        />
      )}
      <Suspense fallback={<ExtGlbPlaceholder position={spec.position} targetSize={spec.targetSize} />}>
        <ModelWrapper
          url={fullUrl}
          variant="full"
          targetSize={spec.targetSize}
          fit={spec.fit}
          position={spec.position}
          yOverride={modelY}
          rotY={spec.rotY}
          rotX={spec.rotX}
          anchor={spec.anchor}
          assetId={spec.id}
          collision={spec.collision}
          onReady={onFull}
        />
      </Suspense>
      {lodUrl && (
        <Suspense fallback={null}>
          <ModelWrapper
            url={lodUrl}
            variant="lod"
            targetSize={spec.targetSize}
            fit={spec.fit}
            position={spec.position}
            yOverride={modelY}
            rotY={spec.rotY}
            rotX={spec.rotX}
            anchor={spec.anchor}
            assetId={spec.id}
            collision={spec.collision}
            onReady={onLod}
          />
        </Suspense>
      )}
    </>
  )
}

/* ============ 连接通道（管状走廊 + 舷窗带） ============ */
