import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Stars, useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { GALLERY_ASSETS, type GalleryAsset } from './gallery-assets'
import StudioEnvironment from './studio/StudioEnvironment'
import LightCone from './studio/LightCone'
import { getDetailNormalTexture } from './studio/studioTextures'
import { isSceneClickAllowed } from './sceneGesture'
import { mergedBoxes, type BoxSpec } from './models/Greebles'

/**
 * 建模展示馆（Blender Atelier）3D 场景
 * ==================================================================
 * 区别于两个既有展示空间：
 *   · 建筑展示间（showroom）：游戏内 34 座工业巨构 + 分解视图
 *   · NASA 展示间（nasa）：外部下载的 NASA 公共领域模型，单件驻足
 *   · 本馆（gallery）：Blender 5.3 无头管线「亲手建模」的 5 件硬表面展品，
 *     环形展台阵列 – 每件一座独立展台 + 名称标签，选中展品自动转到正前方、
 *     亮起顶光光锥与聚光、缓慢自转；其余展品压暗待机。
 * 由 ModelGallery 的 props.assetId 驱动（App.tsx 的 galleryAssetId 状态）。
 *
 * 结构约束（AGENTS.md）：R3F 声明式 JSX；重复件（地标刻度 / 放射肋）走
 * mergedBoxes 合并几何；5 件展品共约 4.6 万三角面，全部 GLB 合计 < 0.8 MB。
 */

const COUNT = GALLERY_ASSETS.length
const STEP = (Math.PI * 2) / COUNT
/** 展台中心到场地圆心的半径 */
const RING_RADIUS = 5.5
/** 展台顶面高度 */
const PLINTH_TOP = 0.62
/** 展品头顶悬浮标签相对模型最高点的抬升 */
const TAG_LIFT = 0.82

/** 中英文名称标签（Canvas 纹理 sprite，始终面向相机；未选中半透明压暗） */
function NameTag({
  name,
  enName,
  color,
  active,
}: {
  name: string
  enName: string
  color: string
  active: boolean
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = active ? 'rgba(3,8,14,0.72)' : 'rgba(3,8,14,0.45)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = `${color}${active ? 'cc' : '55'}`
    ctx.lineWidth = active ? 4 : 2
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4)
    // 四角定位角标
    ctx.strokeStyle = color
    ctx.lineWidth = 5
    const c = 18
    for (const [sx, sy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const x = sx ? canvas.width - 2 : 2
      const y = sy ? canvas.height - 2 : 2
      const dx = sx ? -1 : 1
      const dy = sy ? -1 : 1
      ctx.beginPath()
      ctx.moveTo(x + dx * c, y)
      ctx.lineTo(x, y)
      ctx.lineTo(x, y + dy * c)
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = color
    ctx.shadowBlur = active ? 16 : 6
    ctx.fillStyle = '#ffffff'
    ctx.font = "600 42px 'Microsoft YaHei', 'PingFang SC', sans-serif"
    ctx.fillText(name, canvas.width / 2, 46)
    ctx.shadowBlur = 6
    ctx.fillStyle = color
    ctx.font = '600 19px Arial, sans-serif'
    ctx.fillText(enName, canvas.width / 2, 92)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [name, enName, color, active])

  return (
    <sprite scale={active ? [3.1, 0.775, 1] : [2.45, 0.6125, 1]} renderOrder={active ? 20 : 10}>
      <spriteMaterial
        map={texture}
        transparent
        opacity={active ? 1 : 0.45}
        depthWrite={false}
        depthTest={false}
        toneMapped={false}
      />
    </sprite>
  )
}

/**
 * 单件展品：加载 GLB → 独占克隆 → 归一化（最长边 targetSize、底部落在展台面）。
 * 与 NasaModel 同一套包围盒归一化方法（反变换到父级坐标系，剔除父级缩放影响）。
 */
function GalleryModel({
  asset,
  spin,
  onMeasure,
}: {
  asset: GalleryAsset
  spin: boolean
  onMeasure: (height: number) => void
}) {
  const spinRef = useRef<THREE.Group>(null)
  const innerRef = useRef<THREE.Group>(null)
  const { scene } = useGLTF(`/models/gallery/${asset.file}`)
  // 共享微表面细节法线（256² 无缝周期噪声）：给无贴图的 Blender 展品补拉丝/铸造微起伏
  const detailNormal = useMemo(() => getDetailNormalTexture(), [])

  const model = useMemo(() => {
    const cloned = skeletonClone(scene)
    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial
        if (std && std.isMeshStandardMaterial) {
          // 保留 Blender PBR 预设（金属度 / 粗糙度 / 清漆 / 自发光强度），
          // 只抬环境反射强度让金属在展台上吃满 RoomEnvironment。
          std.envMapIntensity = 1.25
          // 自发光灯芯（G_BeaconLamp）跳过；其余材质补微细节法线（不改金属度/粗糙度）
          const em = std.emissive
          const isEmissive = !!em && em.r + em.g + em.b > 0.01
          if (!isEmissive && !std.normalMap && mesh.geometry?.attributes?.uv) {
            const ns = asset.normalScale ?? 0.1
            std.normalMap = detailNormal
            std.normalScale = new THREE.Vector2(ns, ns)
          }
          std.needsUpdate = true
        }
      }
    })
    cloned.updateMatrixWorld(true)
    return cloned
  }, [scene, detailNormal, asset.normalScale])

  useLayoutEffect(() => {
    if (spinRef.current) spinRef.current.rotation.y = asset.initialSpinY ?? 0
  }, [asset.id, asset.initialSpinY])

  useLayoutEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    inner.scale.set(1, 1, 1)
    inner.position.set(0, 0, 0)
    inner.updateMatrixWorld(true)

    const worldBox = new THREE.Box3().setFromObject(inner)
    const box = worldBox.clone()
    if (inner.parent) {
      inner.parent.updateMatrixWorld(true)
      const parentInv = inner.parent.matrixWorld.clone().invert()
      box.applyMatrix4(parentInv)
    }
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const s = asset.targetSize / maxDim
    inner.scale.setScalar(s)
    // xz 居中，底部落在 y=0（展台面）
    inner.position.set(-center.x * s, -box.min.y * s, -center.z * s)
    onMeasure(size.y * s)
  }, [model, asset.targetSize, onMeasure])

  useFrame((_, delta) => {
    if (spin && spinRef.current) {
      spinRef.current.rotation.y += Math.min(delta, 0.05) * 0.32
    }
  })

  return (
    <group ref={spinRef}>
      <group ref={innerRef}>
        <primitive object={model} />
      </group>
    </group>
  )
}

/** 单座展台 + 展品 + 选中光效；整组可点击直接选中（hover 亮环 + 手型指针） */
function Exhibit({
  asset,
  index,
  selected,
  onSelect,
}: {
  asset: GalleryAsset
  index: number
  selected: boolean
  onSelect: () => void
}) {
  const angle = index * STEP
  const x = Math.sin(angle) * RING_RADIUS
  const z = Math.cos(angle) * RING_RADIUS
  const [modelH, setModelH] = useState(2.2)
  const onMeasure = useMemo(() => (h: number) => setModelH(h), [])
  const [hover, setHover] = useState(false)
  const tagY = PLINTH_TOP + modelH + TAG_LIFT

  // 离开场景时复位手型指针（防止组件卸载后光标残留）
  useEffect(() => {
    return () => {
      document.body.style.cursor = ''
    }
  }, [])

  return (
    <group
      position={[x, 0, z]}
      name={`gallery-exhibit-${asset.id}`}
      onClick={(e) => {
        e.stopPropagation()
        if (isSceneClickAllowed() && !selected) onSelect()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHover(false)
        document.body.style.cursor = ''
      }}
    >
      {/* 展台：深色金属圆台（上窄下宽）+ 台面嵌环 */}
      <mesh position={[0, PLINTH_TOP / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.16, 1.34, PLINTH_TOP, 40]} />
        <meshStandardMaterial color="#0c1520" metalness={0.78} roughness={0.42} />
      </mesh>
      {/* 展台中腰金属饰环 */}
      <mesh position={[0, PLINTH_TOP * 0.52, 0]}>
        <torusGeometry args={[1.235, 0.028, 10, 56]} />
        <meshStandardMaterial
          color={selected || hover ? asset.color : '#31465a'}
          metalness={0.9}
          roughness={0.28}
          emissive={asset.color}
          emissiveIntensity={selected ? 1.5 : hover ? 0.6 : 0.12}
          toneMapped={false}
        />
      </mesh>
      {/* 台面发光环（选中提亮 / 悬停半亮） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, PLINTH_TOP + 0.004, 0]}>
        <ringGeometry args={[0.9, 1.1, 56]} />
        <meshBasicMaterial
          color={asset.color}
          transparent
          opacity={selected ? 0.62 : hover ? 0.42 : 0.2}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {/* 台脚地面光晕环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[1.36, 1.62, 56]} />
        <meshBasicMaterial
          color={asset.color}
          transparent
          opacity={selected ? 0.46 : hover ? 0.28 : 0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* 展品本体：底部坐落在台面 y=PLINTH_TOP */}
      <group position={[0, PLINTH_TOP, 0]}>
        <GalleryModel asset={asset} spin={selected} onMeasure={onMeasure} />
      </group>

      {/* 选中态：顶光光锥 + 近距聚光 */}
      {selected && (
        <>
          <LightCone position={[0, 8.6, 0]} height={8.0} radius={2.05} color={asset.color} intensity={0.15} />
          <pointLight position={[0, 6.4, 0.8]} intensity={18} distance={9.5} decay={2} color="#fff3da" />
        </>
      )}

      {/* 名称标签 */}
      <group position={[0, tagY, 0]}>
        <NameTag name={asset.name} enName={asset.enName} color={asset.color} active={selected} />
      </group>
    </group>
  )
}

/** 大厅地面：深色圆盘 + 同心光环 + 合并几何的地标刻度 / 放射肋 */
function GalleryHall() {
  const marks = useMemo(() => {
    const specs: BoxSpec[] = []
    // 外圈地标刻度：48 根，每 6 根加长
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2
      const long = i % 6 === 0
      const len = long ? 0.95 : 0.48
      const rr = 11.75
      specs.push({
        p: [Math.sin(a) * rr, 0.016, Math.cos(a) * rr],
        s: [len, 0.022, long ? 0.1 : 0.06],
        r: [0, a - Math.PI / 2, 0],
      })
    }
    // 放射肋：中央枢纽 → 展台环内外两段（避开中间展台走廊）
    for (let i = 0; i < COUNT; i++) {
      const a = i * STEP
      const rad = (r0: number, r1: number) => {
        const mid = (r0 + r1) / 2
        specs.push({
          p: [Math.sin(a) * mid, 0.012, Math.cos(a) * mid],
          s: [r1 - r0, 0.018, 0.05],
          r: [0, a - Math.PI / 2, 0],
        })
      }
      rad(1.65, 4.25)
      rad(6.9, 8.6)
    }
    return mergedBoxes(specs)
  }, [])

  const scannerRef = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (scannerRef.current) scannerRef.current.rotation.z -= Math.min(delta, 0.05) * 0.45
  })

  return (
    <group>
      {/* 大厅圆盘地面 */}
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <cylinderGeometry args={[15.5, 15.5, 0.32, 80]} />
        <meshStandardMaterial color="#070d15" metalness={0.62} roughness={0.46} />
      </mesh>
      {/* 场地外缘暗金包边 */}
      <mesh position={[0, -0.02, 0]}>
        <torusGeometry args={[12.9, 0.09, 10, 120]} />
        <meshStandardMaterial color="#5a4526" metalness={0.9} roughness={0.3} />
      </mesh>

      {/* 同心全息环 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[4.55, 4.62, 120]} />
        <meshBasicMaterial color="#35e0ff" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[7.05, 7.13, 120]} />
        <meshBasicMaterial color="#35e0ff" transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[9.6, 9.7, 120]} />
        <meshBasicMaterial color="#ffcf7a" transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* 扫描弧：绕场旋转的加色弧段 */}
      <mesh ref={scannerRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[7.16, 7.32, 96, 1, 0, 0.9]} />
        <meshBasicMaterial color="#7fe9ff" transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {/* 合并几何：地标刻度 + 放射肋（单 draw call） */}
      <mesh geometry={marks} receiveShadow>
        <meshStandardMaterial color="#3a5a72" metalness={0.85} roughness={0.34} emissive="#0f3248" emissiveIntensity={0.55} />
      </mesh>

      {/* 中央枢纽：矮台 + 金色徽环 + 十字准星 */}
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.35, 1.55, 0.4, 48]} />
        <meshStandardMaterial color="#0b1420" metalness={0.8} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <torusGeometry args={[1.38, 0.035, 10, 64]} />
        <meshStandardMaterial color="#c9a25a" metalness={0.95} roughness={0.24} emissive="#7a5a22" emissiveIntensity={0.5} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.41, 0]}>
        <ringGeometry args={[0.62, 0.92, 48]} />
        <meshBasicMaterial color="#ffcf7a" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.405, 0]}>
        <ringGeometry args={[0.16, 0.3, 32]} />
        <meshBasicMaterial color="#35e0ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

export default function ModelGallery({
  assetId,
  onChange,
}: {
  assetId: string
  onChange?: (id: string) => void
}) {
  const idx = Math.max(
    0,
    GALLERY_ASSETS.findIndex((a) => a.id === assetId),
  )
  const ringRef = useRef<THREE.Group>(null)
  const targetRot = useRef(-idx * STEP)
  const mountedRef = useRef(false)

  // 首次挂载：按 URL 指定展品直接落位；之后目录切换取最近等效角（避免 4→0 时倒转 288°）。
  // 注意不能把 rotation 作为 JSX prop 传入——React 重渲染会用新数组把缓动中的 rotation.y 重置。
  useLayoutEffect(() => {
    const ring = ringRef.current
    if (ring && !mountedRef.current) {
      mountedRef.current = true
      ring.rotation.y = -idx * STEP
    }
    const base = -idx * STEP
    const cur = targetRot.current
    const delta = Math.atan2(Math.sin(base - cur), Math.cos(base - cur))
    targetRot.current = cur + delta
  }, [idx])

  useFrame((_, delta) => {
    const ring = ringRef.current
    if (!ring) return
    ring.rotation.y = THREE.MathUtils.damp(
      ring.rotation.y,
      targetRot.current,
      4.2,
      Math.min(delta, 0.05),
    )
  })

  return (
    <>
      {/* 影棚 IBL：RoomEnvironment 让金属 PBR 有环境反射（保留各材质自身金属度） */}
      <StudioEnvironment intensity={0.62} />

      <ambientLight intensity={0.28} color="#9fc6e8" />
      {/* 主光：右上前方暖白，带阴影把展台/展品压在地面上 */}
      <directionalLight
        castShadow
        position={[7.5, 13, 9]}
        intensity={2.3}
        color="#fff2dd"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* 冷青轮廓光：左后，勾金属边缘 */}
      <directionalLight position={[-8, 4.5, -6]} intensity={1.15} color="#35e0ff" />
      {/* 顶部青蓝环境点光 + 正面暖色补光 + 右后深蓝轮廓 */}
      <pointLight position={[0, 8.5, 0]} intensity={30} distance={22} decay={2} color="#35e0ff" />
      <pointLight position={[-6, 3.2, 7]} intensity={8} distance={16} decay={2} color="#ffd9a0" />
      <pointLight position={[7, 3, -6]} intensity={9} distance={16} decay={2} color="#2f8fff" />

      <Stars radius={150} depth={70} count={1600} factor={1.1} saturation={0} fade speed={0.25} />

      <GalleryHall />

      {/* 环形展台阵列：整体缓动旋转，把选中展品送到正前方 (+Z) */}
      <group ref={ringRef}>
        {GALLERY_ASSETS.map((asset, i) => (
          <Exhibit
            key={asset.id}
            asset={asset}
            index={i}
            selected={i === idx}
            onSelect={() => onChange?.(asset.id)}
          />
        ))}
      </group>
    </>
  )
}

// 进入展示馆 chunk 时预取 5 件展品（合计 < 0.8 MB），切换目录零等待
GALLERY_ASSETS.forEach((a) => useGLTF.preload(`/models/gallery/${a.file}`))