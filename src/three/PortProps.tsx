import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'

/**
 * 港区成品道具接入（2026-10-31 下载批次，Poly Haven CC0 + OGA 免费商用）
 * ----------------------------------------------------------------
 * 集装箱堆场（4 色 InstancedMesh × 堆 2 层）/ 船厂龙门吊（成品替换位：泊位侧）
 * / 卡车 ×2 / 防撞墩 / 军用货箱 / 油桶簇 / 电箱。
 * 缩放口径：港区 1 单位 ≈ 25m（程序化 Container h=0.105 ↔ 真箱 2.6m 高）。
 * 全部 Box3 归一化 + 落底，按目标尺寸缩放。
 */

const P = '/models/props'

/** 加载 GLB 并归一化：target 沿 axis 的目标尺寸，落底 + 居中 */
function useNormalized(url: string, target: number, axis: 'x' | 'y' | 'z' = 'x') {
  const { scene } = useGLTF(url)
  return useMemo(() => {
    const c = skeletonClone(scene)
    // 静态化 skinned mesh：骨骼动画在港区静态道具无用，且骨骼 scale 会破坏 Box3 归一化
    c.traverse((o) => {
      const s = o as THREE.SkinnedMesh
      if (s.isSkinnedMesh) {
        const m = new THREE.Mesh(s.geometry, s.material)
        m.position.copy(s.position)
        m.rotation.copy(s.rotation)
        m.scale.copy(s.scale)
        m.name = s.name
        m.castShadow = true
        m.receiveShadow = true
        s.parent!.add(m)
        s.parent!.remove(s)
      }
    })
    c.updateMatrixWorld(true)
    // precise：逐顶点算包围盒（对带 node 旋转/骨骼的 GLB 更准，避免 boundingBox 偏差）
    const box = new THREE.Box3().setFromObject(c, true)
    const size = new THREE.Vector3()
    box.getSize(size)
    // 长轴自动：GLB 朝向不可控，按最长边归一化（轴参数仅作显式覆盖）
    const ref = axis === 'x' && size.x >= Math.max(size.y, size.z) ? size.x
      : axis === 'y' && size.y >= Math.max(size.x, size.z) ? size.y
      : axis === 'z' && size.z >= Math.max(size.x, size.y) ? size.z
      : Math.max(size.x, size.y, size.z)
    const s = target / (ref || 1)
    c.scale.setScalar(s)
    const box2 = new THREE.Box3().setFromObject(c, true)
    const center = new THREE.Vector3()
    box2.getCenter(center)
    c.position.set(-center.x, -box2.min.y, -center.z)
    const wrap = new THREE.Group()
    wrap.add(c)
    wrap.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = target > 0.2
        m.receiveShadow = true
        m.raycast = () => {}
      }
    })
    return wrap
  }, [scene, target, axis])
}

/** 从 GLB 取第一个 mesh 的 geometry + material（供 InstancedMesh） */
function useGlbParts(url: string) {
  const { scene } = useGLTF(url)
  return useMemo(() => {
    let geometry: THREE.BufferGeometry | null = null
    let material: THREE.Material | null = null
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!geometry && m.isMesh) {
        geometry = m.geometry.clone()
        material = Array.isArray(m.material) ? m.material[0] : m.material
      }
    })
    if (!geometry || !material) return null
    // geometry 已是原始尺寸（米），实例化时按 scale 矩阵统一缩放
    return { geometry, material }
  }, [scene])
}

const CONT_S = 0.0525 // 集装箱：2m 高 → 0.105u（与程序化 h=0.105 对齐）
const CONT_H = 0.105

/** 集装箱堆场：4 色 × 各 6 台，4 列 × 3 深位 × 2 层（确定性缺位） */
function ContainerYard() {
  const colors = [
    { url: `${P}/container_blue.glb`, key: 'blue' },
    { url: `${P}/container_red.glb`, key: 'red' },
    { url: `${P}/container_green.glb`, key: 'green' },
    { url: `${P}/container_orange.glb`, key: 'orange' },
  ]
  // 堆位：4 列 × 3 深，每格 0-2 层（伪随机缺位 + 变色）
  const slots = useMemo(() => {
    let seed = 77
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const out: { p: [number, number, number]; colorIdx: number }[] = []
    const cols = [-0.52, -0.16, 0.2, 0.56]
    const rows = [0.6, 0.77, 0.94]
    let ci = 0
    for (const cx of cols) {
      for (const rz of rows) {
        const layers = rnd() > 0.72 ? 2 : rnd() > 0.15 ? 1 : 0
        for (let L = 0; L < layers; L++) {
          out.push({ p: [cx, 0.017 + L * (CONT_H + 0.004), rz], colorIdx: ci % 4 })
          ci++
        }
      }
    }
    return out
  }, [])

  return (
    <group>
      {colors.map((c, ci) => (
        <ContainerRow key={c.key} url={c.url} slots={slots.filter((s) => s.colorIdx === ci)} />
      ))}
    </group>
  )
}

function ContainerRow({ url, slots }: { url: string; slots: { p: [number, number, number] }[] }) {
  const parts = useGlbParts(url)
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im || !parts) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3(CONT_S, CONT_S, CONT_S)
    const pos = new THREE.Vector3()
    slots.forEach((sl, i) => {
      pos.set(sl.p[0], sl.p[1], sl.p[2])
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i % 2) * 0.02 - 0.01)
      m.compose(pos, q, s)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [parts, slots])
  if (!parts) return null
  return (
    <instancedMesh
      ref={ref}
      args={[parts.geometry, parts.material, Math.max(slots.length, 1)]}
      raycast={() => {}}
    />
  )
}

/** 单件成品放置（归一化 + 落底；scale 为 Box3 实测校准的二次缩放，解决个别 GLB 归一化不收敛） */
function Prop({
  url,
  target,
  axis = 'x',
  position,
  rotY = 0,
  scale = 1,
  name,
}: {
  url: string
  target: number
  axis?: 'x' | 'y' | 'z'
  position: [number, number, number]
  rotY?: number
  scale?: number
  name?: string
}) {
  const wrap = useNormalized(url, target, axis)
  if (scale !== 1) wrap.scale.setScalar(scale)
  return <primitive object={wrap} name={name} position={position} rotation={[0, rotY, 0]} />
}

/** 港区成品道具总成（挂 ElevatorPort 本地系） */
export default function PortProps() {
  return (
    <group name="port-props">
      {/* 港区工地泛光（实用主义照明：夜半球灯火通明） */}
      <pointLight position={[0.2, 0.42, 0.25]} intensity={9} distance={1.7} decay={2} color="#fff2dd" />
      <pointLight position={[0.85, 0.38, -0.35]} intensity={6.5} distance={1.5} decay={2} color="#ffe9c8" />
      <pointLight position={[-0.55, 0.38, 0.55]} intensity={6.5} distance={1.5} decay={2} color="#fff2dd" />
      <pointLight position={[1.35, 0.45, 0.1]} intensity={5.5} distance={1.3} decay={2} color="#cfe4ff" />

      {/* 集装箱堆场（南侧空地） */}
      <ContainerYard />

      {/* 成品船厂龙门吊：泊位侧（跨向 +X） */}
      <Prop url={`${P}/overhead_crane.glb`} target={0.95} axis="x" position={[1.58, 0.016, -0.1]} rotY={Math.PI / 2} />

      {/* 卡车 ×2：滑行道 + 场地 */}
      <Prop url={`${P}/truck.glb`} target={0.3} axis="x" position={[0.34, 0.016, 0.06]} rotY={Math.PI / 2 + 0.12} />
      <Prop url={`${P}/truck.glb`} target={0.3} axis="x" position={[-0.66, 0.016, 0.88]} rotY={0.65} />

      {/* 防撞墩 ×4（滑行道边） */}
      {[
        [0.62, 0.016, -0.02, 0.1],
        [0.62, 0.016, 0.16, -0.05],
        [-0.3, 0.016, -0.06, 0.2],
        [-0.3, 0.016, 0.12, -0.15],
      ].map(([px, py, pz, ry], i) => (
        <Prop key={i} url={`${P}/concrete_road_barrier_02.glb`} target={0.085} axis="x" position={[px, py, pz]} rotY={ry} />
      ))}

      {/* 军用货箱堆（堆场东侧） */}
      {[
        [0.85, 0.016, 0.62, 0.3],
        [0.9, 0.016, 0.71, -0.2],
        [0.87, 0.062, 0.66, 0.8],
      ].map(([px, py, pz, ry], i) => (
        <Prop key={i} url={`${P}/old_military_crate.glb`} target={0.07} axis="x" position={[px, py, pz]} rotY={ry} />
      ))}

      {/* 油桶簇 ×6（罐区边） */}
      {[
        [-1.06, 0.016, -0.42], [-1.12, 0.016, -0.36], [-1.0, 0.016, -0.34],
        [-1.15, 0.016, -0.46], [-1.03, 0.06, -0.42], [-1.09, 0.016, -0.5],
      ].map(([px, py, pz], i) => (
        <Prop key={i} url={`${P}/barrel_03.glb`} target={0.036} axis="y" position={[px, py, pz]} rotY={i * 1.3} />
      ))}

      {/* 电箱 ×2（仓库墙边） */}
      <Prop url={`${P}/power_box_01.glb`} target={0.06} axis="y" position={[0.98, 0.016, -0.34]} rotY={-0.12} />
      <Prop url={`${P}/power_box_01.glb`} target={0.05} axis="y" position={[0.5, 0.016, -0.58]} rotY={0.4} />

      {/* ===== 2026-11-02 补接批次（CC0，见 reference-models/incoming/） ===== */}

      {/* 岸桥：cg_world Crane（泊位侧，与船厂龙门吊错位；港区 1u≈25m；target 归一化对高模不收敛，用实测 scale 校准） */}
      <Prop name="pp-crane" url={`${P}/crane.glb`} target={0.545} axis="x" position={[1.55, 0.016, 0.5]} rotY={Math.PI / 2} scale={1.54} />

      {/* 货轮：Quaternius Ship（泊位外水域，长轴 1.4u≈35m 中型货轮） */}
      <Prop name="pp-ship" url={`${P}/ship.glb`} target={1.443} axis="x" position={[2.35, 0.02, 0.1]} rotY={0} />

      {/* 货运列车：Kenney Train Kit（车头 + 2 节集装箱车厢，南侧滑行道排） */}
      <Prop name="pp-train-loco" url={`${P}/train_locomotive.glb`} target={0.49} axis="x" position={[-0.55, 0.016, 0.62]} rotY={Math.PI / 2 + 0.08} />
      <Prop name="pp-train-car1" url={`${P}/train_carriage.glb`} target={0.332} axis="x" position={[-0.05, 0.016, 0.62]} rotY={Math.PI / 2 + 0.08} />
      <Prop name="pp-train-car2" url={`${P}/train_carriage.glb`} target={0.332} axis="x" position={[0.4, 0.016, 0.62]} rotY={Math.PI / 2 + 0.08} />

      {/* 工人 ×2：Quaternius Worker（1.75m≈0.07u，设施旁作尺度参照；skinned 骨骼归一化不准，target 已按实测校准） */}
      <Prop name="pp-worker1" url={`${P}/worker.glb`} target={0.0719} axis="y" position={[0.4, 0.016, 0.3]} rotY={0.5} />
      <Prop name="pp-worker2" url={`${P}/worker.glb`} target={0.0719} axis="y" position={[-0.55, 0.016, 0.1]} rotY={-1.2} />
    </group>
  )
}

