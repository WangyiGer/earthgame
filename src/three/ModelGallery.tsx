import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars, useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { GALLERY_ASSETS, GALLERY_CAM_HOME, GALLERY_LOOK_HOME, type GalleryAsset } from './gallery-assets'
import { GALLERY_ACCENT_AZ_DEFAULT, GALLERY_ACCENT_DEFAULT, GALLERY_ACCENT_TEMP_DEFAULT, GALLERY_CONTACT_DEFAULT, GALLERY_CONTACT_SHADOW_MAPSIZE, GALLERY_CONTACT_SHADOW_RADIUS, GALLERY_EXPOSURE_DEFAULT, GALLERY_DOF_DEFAULT, GALLERY_FOV_DEFAULT, GALLERY_KEY_AZ_DEFAULT, GALLERY_LIGHTS, GALLERY_LIGHT_DEFAULT, GALLERY_KEY_ELEV_DEFAULT, GALLERY_SHADOW_SOFT_DEFAULT, GALLERY_WB_DEFAULT, accentAzimuthPosition, accentConeIntensity, accentEffectiveColor, accentPointIntensity, applyWhiteBalance, defaultGalleryShapers, galleryShadowRadius, galleryToneMappingExposure, keyLightAzPosition, normalizeShadowContact, shaperEffectiveColor, shaperEffectiveIntensity, shaperLightPosition, shadowContactIntensity, type GalleryLightId, type GalleryShaperId, type GalleryShaperTweaks } from './gallery-lights'
import { galleryDofBridge, setGalleryDofEnabled } from './gallery-dof'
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

/**
 * 阶段 AU：选中展品专属聚光 —— 顶光光锥 + 近距暖白点光。
 * 强度倍率 power（0–200%，默认 100%）同时缩放两者：点光强度 = 18 × power/100、光锥不透明度 = 0.15 × power/100；
 * 100% 与阶段 AT 逐位一致；0% 即关闭（强度 0 / 光锥不可见）。
 * 点光名 gal-accent 供无头探针读取；色 #fff3da 同受全局白平衡染色（6500K 恒等，4500K → #ffedba）。
 * 挂在选中展品本地坐标系内 → 自动跟随展品（不随方位环旋转），场景中同一时刻只有 1 个 gal-accent。
 * 阶段 AV：再加独立色温 temp（0 = 预设 #fff3da；> 0 取 2500–10000K → kelvinToHex 后再叠白平衡，accentEffectiveColor）
 * 与独立方位 az（点光绕展品本地 Y 轴旋转：accentAzimuthPosition(az)，0° = 阶段 AU 灯位 [0, 6.4, 0.8]）；
 * 顶光光锥保持展品主题色与轴心位置不变。
 */
function ExhibitAccent({ power, wb, color, temp, az }: { power: number; wb: number; color: string; temp: number; az: number }) {
  return (
    <>
      <LightCone position={[0, 8.6, 0]} height={8.0} radius={2.05} color={color} intensity={accentConeIntensity(power)} />
      <pointLight
        name="gal-accent"
        position={accentAzimuthPosition(az)}
        intensity={accentPointIntensity(power)}
        distance={9.5}
        decay={2}
        color={accentEffectiveColor(temp, wb)}
      />
    </>
  )
}

/** 单座展台 + 展品 + 选中光效；整组可点击直接选中（hover 亮环 + 手型指针） */
function Exhibit({
  asset,
  index,
  selected,
  onSelect,
  hideTag = false,
  accentPower = GALLERY_ACCENT_DEFAULT,
  accentWb = GALLERY_WB_DEFAULT,
  accentTemp = GALLERY_ACCENT_TEMP_DEFAULT,
  accentAz = GALLERY_ACCENT_AZ_DEFAULT,
}: {
  asset: GalleryAsset
  index: number
  selected: boolean
  onSelect: () => void
  /** 阶段 AG：特写巡检时隐藏选中展品的悬浮名称标签（近景下 sprite 会放大到顶出画面，且 UI 已有展品名） */
  hideTag?: boolean
  /** 阶段 AU：选中展品聚光强度倍率（0–200%，默认 100% = 阶段 AT 原强度） */
  accentPower?: number
  /** 阶段 AU：全局白平衡（K，用于给聚光点光 gal-accent 染色，与 6 盏全局灯同源） */
  accentWb?: number
  /** 阶段 AV：聚光点光独立色温（0 = 预设暖白 #fff3da；> 0 为 2500–10000K，再叠全局白平衡） */
  accentTemp?: number
  /** 阶段 AV：聚光点光独立方位（度，0 = 阶段 AU 灯位 [0, 6.4, 0.8]；绕展品本地 Y 轴 ±180°） */
  accentAz?: number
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

      {/* 展品本体：底部坐落在台面 y=PLINTH_TOP；命名供特写巡检量取包围盒（不含展台与名称标签） */}
      <group position={[0, PLINTH_TOP, 0]} name={`gallery-model-${asset.id}`}>
        <GalleryModel asset={asset} spin={selected} onMeasure={onMeasure} />
      </group>

      {/* 选中态：顶光光锥 + 近距聚光（阶段 AU：强度倍率 0–200% 统一缩放两者，点光名 gal-accent；阶段 AV：再叠独立色温 + 独立方位） */}
      {selected && <ExhibitAccent power={accentPower} wb={accentWb} temp={accentTemp} az={accentAz} color={asset.color} />}

      {/* 名称标签（特写巡检时隐藏选中展品自己的标签：近景下 sprite 放大顶出画面，UI 铭牌已有名称） */}
      {!hideTag && (
        <group position={[0, tagY, 0]}>
          <NameTag name={asset.name} enName={asset.enName} color={asset.color} active={selected} />
        </group>
      )}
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

/* ==========================================================================
 * 阶段 AG · 展示馆「特写巡检」相机 rig
 * --------------------------------------------------------------------------
 * 让 1024² PBR 贴图组与顶点烘焙 AO / 凸棱磨损 / 凹缝积垢能被近距离检查：
 *   · 进入：相机从全景机位平滑飞向选中展品的 3/4 前侧近景（距离按实测模型
 *     高度反推，模型占画面高度约 72%），OrbitControls 让位（enabled=false）；
 *   · 巡检中：自带绕展品轨道（拖拽旋转 + 滚轮缩放），目标点取展台的实时世界
 *     坐标 —— 环形展台还在把新选中的展品转到正前方时，镜头会跟着展品走；
 *   · 切换展品（1–5 / ← →）：实测新展品高度并重新飞入；
 *   · 退出：平滑回到全景机位，清理 OrbitControls 残留阻尼后交还控制权。
 * 不改 OrbitControls 的 target（始终是全景点 [0,2.1,0]），避免与 React 下发的
 * props 打架 —— 特写轨道完全由本 rig 用球坐标驱动相机。
 * ========================================================================== */

/** 拿到 OrbitControls 实例后实际用到的字段（drei makeDefault 注入到 useThree.controls） */
interface GalleryOrbitControlsLike {
  enabled: boolean
  target: THREE.Vector3
  enableDamping: boolean
  update: () => void
}

/** 特写默认机位：向右前方偏 27.5°、俯 13.8°（3/4 视角能同时看到顶面与正面） */
const INSPECT_AZ = 0.48
const INSPECT_EL = 0.24
/** 展品最大边（宽或高）占对应画面方向的比例（其余留给展台 / 光晕 / 呼吸空间） */
const INSPECT_FILL = 0.68
const INSPECT_MIN_DIST = 1.75
/** 阶段 AO：上限 8 → 14 m —— 长焦（FOV 24°）下按 68% 占画面反推的取景距离可达 ≈12.1 m，需给足后退空间 */
const INSPECT_MAX_DIST = 14
const INSPECT_ENTER_S = 1.05
const INSPECT_EXIT_S = 0.9
/** 特写中切换展品：重新飞入稍快一些 */
const INSPECT_SWITCH_S = 0.8
/** 阶段 AH：特写「自动环绕」镜头角速度（rad/s，绕展品中心） */
const AUTO_ORBIT_SPEED = 0.34
/** 阶段 AI：灯光「自动旋光」角速度（rad/s，灯组绕场地 Y 轴） */
const LIGHT_SWEEP_SPEED = 0.35

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

type GalleryCamPhase = 'wide' | 'enter' | 'inspect' | 'exit'

function GalleryFocusRig({
  active,
  assetId,
  autoOrbit = false,
  fov = GALLERY_FOV_DEFAULT,
  centerRef,
}: {
  active: boolean
  assetId: string
  /** 阶段 AH：特写巡检中相机绕展品自动缓慢环绕（拖拽 / 滚轮仍可随时接管） */
  autoOrbit?: boolean
  /** 阶段 AO：镜头视场角目标值（度）—— 取景距离按目标 FOV 反推，深链 closeup + fov 首帧不失准 */
  fov?: number
  /** 阶段 AP：焦点中心（选中展品中心，世界坐标）—— 与 GalleryDofDriver 共享，用作景深焦平面 */
  centerRef: { current: THREE.Vector3 }
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as GalleryOrbitControlsLike | null

  const phase = useRef<GalleryCamPhase>('wide')
  const phaseAt = useRef(0)
  const duration = useRef(INSPECT_ENTER_S)
  const prevAsset = useRef(assetId)
  const fromPos = useRef(new THREE.Vector3())
  const fromLook = useRef(new THREE.Vector3(...GALLERY_LOOK_HOME))
  const curLook = useRef(new THREE.Vector3(...GALLERY_LOOK_HOME))
  const center = centerRef
  /** 阶段 AP：全景态已量过焦点中心高度的展品 id（切换展品后下一帧重测 center.y） */
  const centerAsset = useRef<string | null>(null)
  const exhibitObj = useRef<THREE.Object3D | null>(null)
  const orbit = useRef({
    az: INSPECT_AZ,
    el: INSPECT_EL,
    dist: 4.2,
    tAz: INSPECT_AZ,
    tEl: INSPECT_EL,
    tDist: 4.2,
  })
  /** 双击复位用的默认取景距离（由 resetOrbit 在每次飞入时写入） */
  const baseDist = useRef(0)
  /** 待执行的飞入（延迟到下一帧量取：首次挂载时子组件 GalleryModel 的归一化 layout effect 尚未运行） */
  const pending = useRef<{ id: string; dur: number } | null>(null)

  /** 量取展品（不含展台 / 标签）：高度、水平最大径与中心 y 不受展台环 Y 轴旋转影响 */
  const measure = (id: string) => {
    const fallbackTs = GALLERY_ASSETS.find((a) => a.id === id)?.targetSize ?? 3.4
    const obj = scene.getObjectByName(`gallery-model-${id}`)
    if (obj) {
      const box = new THREE.Box3().setFromObject(obj)
      const size = box.getSize(new THREE.Vector3())
      const c = box.getCenter(new THREE.Vector3())
      if (Number.isFinite(size.y) && size.y > 0.2) {
        return { h: size.y, cy: c.y, w: Math.max(size.x, size.z) }
      }
    }
    return { h: fallbackTs * 0.86, cy: PLINTH_TOP + fallbackTs * 0.43, w: fallbackTs }
  }

  /**
   * 按实测模型尺寸与当前相机 fov 反推取景距离：竖直方向按高度、水平方向按最大径
   * （横卧 / 扁平展品如主引擎喷口、对接环以宽度为准；立式储罐 / 信标塔以高度为准），
   * 取两者较大值，保证最大边约占画面 68%。
   */
  const fitDistance = (h: number, w: number) => {
    // 阶段 AO：用目标 FOV（prop）而非相机当前 fov —— 深链 ?closeup=1&fov=30 时相机 fov 可能尚未由 rig 落位
    const halfFov = THREE.MathUtils.degToRad((fov || GALLERY_FOV_DEFAULT) / 2)
    const tanV = Math.tan(halfFov)
    const tanH = tanV * (camera.aspect || 16 / 9)
    const dV = h / (2 * INSPECT_FILL * tanV)
    const dH = w / (2 * INSPECT_FILL * tanH)
    return THREE.MathUtils.clamp(Math.max(dV, dH), INSPECT_MIN_DIST + 0.5, INSPECT_MAX_DIST - 1)
  }

  const resetOrbit = (h: number, w: number) => {
    const dist = fitDistance(h, w)
    baseDist.current = dist
    orbit.current = {
      az: INSPECT_AZ,
      el: INSPECT_EL,
      dist,
      tAz: INSPECT_AZ,
      tEl: INSPECT_EL,
      tDist: dist,
    }
  }

  /** 开始（或重新开始）飞入：记录当前位姿 → 量测目标展品 → 进入 enter 阶段 */
  const beginFlyIn = (id: string, dur: number) => {
    const m = measure(id)
    center.current.set(0, m.cy, RING_RADIUS)
    centerAsset.current = id
    exhibitObj.current = scene.getObjectByName(`gallery-exhibit-${id}`) ?? null
    resetOrbit(m.h, m.w)
    fromPos.current.copy(camera.position)
    fromLook.current.copy(curLook.current)
    phase.current = 'enter'
    phaseAt.current = performance.now()
    duration.current = dur
  }

  // 进入 / 切换展品 / 退出：全部由 props 驱动（closeup 状态与展品 id）
  useLayoutEffect(() => {
    const switched = prevAsset.current !== assetId
    prevAsset.current = assetId
    if (active) {
      if (controls) controls.enabled = false
      if (phase.current === 'inspect' || phase.current === 'enter') {
        // 特写中切换展品：重新量测并飞入（从当前特写位姿出发）
        if (switched) pending.current = { id: assetId, dur: INSPECT_SWITCH_S }
      } else {
        // 从全景（或退出途中）进入特写；量测推迟到下一帧 useFrame 执行
        pending.current = { id: assetId, dur: INSPECT_ENTER_S }
        gl.domElement.style.cursor = 'grab'
      }
    } else if (phase.current === 'enter' || phase.current === 'inspect') {
      pending.current = null
      fromPos.current.copy(camera.position)
      fromLook.current.copy(curLook.current)
      phase.current = 'exit'
      phaseAt.current = performance.now()
      gl.domElement.style.cursor = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, assetId, controls])

  // 巡检中的拖拽旋转 + 滚轮缩放 + 触屏双指（捏合缩放 / 双指扭动旋转）+ 双击复位
  // （OrbitControls 此时已停手，canvas 的指针事件归本 rig）
  useEffect(() => {
    if (!active) return
    const dom = gl.domElement
    const prevTouchAction = dom.style.touchAction
    dom.style.touchAction = 'none' // 触屏双指手势期间禁止浏览器滚动 / 缩放页面
    const pointers = new Map<number, { x: number; y: number }>()
    let pinch: { dist: number; angle: number } | null = null

    /** 双指距离与连线夹角（以第一根手指为原点） */
    const pairMetrics = () => {
      const pts = [...pointers.values()]
      if (pts.length < 2) return null
      const a = pts[0]
      const b = pts[1]
      const dx = b.x - a.x
      const dy = b.y - a.y
      return { dist: Math.hypot(dx, dy) || 1, angle: Math.atan2(dy, dx) }
    }

    const onWheel = (e: WheelEvent) => {
      if (phase.current !== 'inspect') return
      e.preventDefault()
      e.stopPropagation()
      const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
      const o = orbit.current
      o.tDist = THREE.MathUtils.clamp(o.tDist * Math.exp(dy * 0.0016), INSPECT_MIN_DIST, INSPECT_MAX_DIST)
    }
    const onDown = (e: PointerEvent) => {
      if (phase.current !== 'inspect') return
      // 鼠标仅左键参与；触屏 / 触控笔任意指针都计入
      if (e.pointerType === 'mouse' && e.button !== 0) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 1) {
        dom.style.cursor = 'grabbing'
        pinch = null
      } else if (pointers.size === 2) {
        // 第二根手指落下：进入双指模式（暂停单指旋转）
        pinch = pairMetrics()
      }
    }
    const onMove = (e: PointerEvent) => {
      if (phase.current !== 'inspect') return
      const p = pointers.get(e.pointerId)
      if (!p) return
      // 双指：捏合缩放（两指距离比反比于取景距离）+ 双指连线转角 → 绕展品旋转
      if (pointers.size >= 2 && pinch) {
        p.x = e.clientX
        p.y = e.clientY
        const cur = pairMetrics()
        if (cur) {
          const o = orbit.current
          if (cur.dist > 0 && pinch.dist > 0) {
            o.tDist = THREE.MathUtils.clamp(
              o.tDist * (pinch.dist / cur.dist),
              INSPECT_MIN_DIST,
              INSPECT_MAX_DIST,
            )
          }
          let dAng = cur.angle - pinch.angle
          if (dAng > Math.PI) dAng -= Math.PI * 2
          else if (dAng < -Math.PI) dAng += Math.PI * 2
          o.tAz -= dAng
          pinch = cur
        }
        return
      }
      // 单指 / 鼠标拖拽旋转
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      p.x = e.clientX
      p.y = e.clientY
      const o = orbit.current
      o.tAz -= dx * 0.0055
      // 向下拖 = 抬高机位俯视展品顶面，向上拖 = 压低机位平视 / 略仰视
      o.tEl = THREE.MathUtils.clamp(o.tEl + dy * 0.0042, -0.08, 1.12)
    }
    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return
      if (pointers.size < 2) pinch = null
      if (pointers.size === 0 && phase.current === 'inspect') dom.style.cursor = 'grab'
    }
    /** 双击复位：平滑回到当前展品的默认 3/4 机位与默认取景距离 */
    const onDblClick = () => {
      if (phase.current !== 'inspect') return
      const o = orbit.current
      o.tAz = INSPECT_AZ
      o.tEl = INSPECT_EL
      o.tDist = baseDist.current > 0 ? baseDist.current : o.tDist
    }
    dom.addEventListener('wheel', onWheel, { passive: false })
    dom.addEventListener('pointerdown', onDown)
    dom.addEventListener('dblclick', onDblClick)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      dom.removeEventListener('wheel', onWheel)
      dom.removeEventListener('pointerdown', onDown)
      dom.removeEventListener('dblclick', onDblClick)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      pointers.clear()
      pinch = null
      dom.style.touchAction = prevTouchAction
      dom.style.cursor = ''
    }
  }, [active, gl])

  // 卸载（离开展示馆视图）时复位光标
  useEffect(() => {
    return () => {
      gl.domElement.style.cursor = ''
    }
  }, [gl])

  const tmpA = useMemo(() => new THREE.Vector3(), [])
  const tmpB = useMemo(() => new THREE.Vector3(), [])
  const homePos = useMemo(() => new THREE.Vector3(...GALLERY_CAM_HOME), [])
  const homeLook = useMemo(() => new THREE.Vector3(...GALLERY_LOOK_HOME), [])

  /** 目标点：展台组实时世界坐标（环旋转时镜头跟着展品走），y 用实测中心 */
  const liveCenter = () => {
    const c = center.current
    if (exhibitObj.current) {
      exhibitObj.current.getWorldPosition(tmpA)
      c.x = tmpA.x
      c.z = tmpA.z
    }
    return c
  }
  const orbitPos = (c: THREE.Vector3, o: typeof orbit.current, out: THREE.Vector3) => {
    const ce = Math.cos(o.el)
    out.set(
      c.x + Math.sin(o.az) * ce * o.dist,
      c.y + Math.sin(o.el) * o.dist,
      c.z + Math.cos(o.az) * ce * o.dist,
    )
    return out
  }

  useFrame((_, delta) => {
    if (pending.current) {
      const { id, dur } = pending.current
      pending.current = null
      beginFlyIn(id, dur)
    }
    const ph = phase.current
    if (ph === 'wide') {
      // 阶段 AP：全景下随展品切换更新焦点中心（y 取实测模型中心；环 Y 轴旋转只改 x/z，最终落位都在正前方 [0, cy, RING_RADIUS]）
      if (centerAsset.current !== assetId) {
        centerAsset.current = assetId
        const m = measure(assetId)
        center.current.set(0, m.cy, RING_RADIUS)
      }
      curLook.current.copy(homeLook)
      return
    }
    // 特写及其进出过渡期间，OrbitControls 一律停手
    if (controls && controls.enabled) controls.enabled = false
    if (ph === 'enter') {
      const t = Math.min(1, (performance.now() - phaseAt.current) / 1000 / duration.current)
      const e = easeInOutCubic(t)
      const c = liveCenter()
      const dest = orbitPos(c, orbit.current, tmpB)
      camera.position.lerpVectors(fromPos.current, dest, e)
      curLook.current.lerpVectors(fromLook.current, c, e)
      camera.lookAt(curLook.current)
      camera.updateMatrixWorld(true)
      if (t >= 1) phase.current = 'inspect'
      return
    }
    if (ph === 'inspect') {
      const o = orbit.current
      // 阻尼用放宽到 0.25 s 的真实帧间隔：低帧率（无头 SwiftShader）下也能紧跟目标角 / 距离
      const dtCam = Math.min(delta, 0.25)
      if (autoOrbit) o.tAz += dtCam * AUTO_ORBIT_SPEED
      o.az = THREE.MathUtils.damp(o.az, o.tAz, 10, dtCam)
      o.el = THREE.MathUtils.damp(o.el, o.tEl, 10, dtCam)
      o.dist = THREE.MathUtils.damp(o.dist, o.tDist, 8, dtCam)
      const c = liveCenter()
      orbitPos(c, o, camera.position)
      curLook.current.copy(c)
      camera.lookAt(c)
      camera.updateMatrixWorld(true)
      return
    }
    if (ph === 'exit') {
      const t = Math.min(1, (performance.now() - phaseAt.current) / 1000 / INSPECT_EXIT_S)
      const e = easeInOutCubic(t)
      camera.position.lerpVectors(fromPos.current, homePos, e)
      curLook.current.lerpVectors(fromLook.current, homeLook, e)
      camera.lookAt(curLook.current)
      camera.updateMatrixWorld(true)
      if (t >= 1) {
        camera.position.copy(homePos)
        curLook.current.copy(homeLook)
        camera.lookAt(homeLook)
        phase.current = 'wide'
        if (controls) {
          // 清掉 OrbitControls 内部可能残留的阻尼增量，再把控制权交还
          controls.enableDamping = false
          controls.target.set(homeLook.x, homeLook.y, homeLook.z)
          controls.update()
          controls.enableDamping = true
          controls.enabled = true
        }
        camera.updateMatrixWorld(true)
      }
    }
  })
  return null
}

/**
 * 阶段 AP：景深虚化驱动 —— 每帧把「目标强度」与「相机到焦平面（选中展品中心）的距离」写入 galleryDofBridge，
 * 由 PostFX 的 GalleryDepthOfField 读取（走模块级运行时桥，不在 React 层逐帧传值，避免 60 fps 重渲染）。
 * dof > 0 时通过 setGalleryDofEnabled(true) 让 PostFX 挂载 DepthOfField；离开展示馆（卸载）复位关闭。
 */
function GalleryDofDriver({ dof, centerRef }: { dof: number; centerRef: { current: THREE.Vector3 } }) {
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    setGalleryDofEnabled(dof > 0)
  }, [dof])
  useEffect(
    () => () => {
      setGalleryDofEnabled(false)
    },
    [],
  )
  useFrame(() => {
    galleryDofBridge.dof = dof
    galleryDofBridge.focusDistance = camera.position.distanceTo(centerRef.current)
  })
  return null
}

/**
 * 阶段 AH：灯光预设平滑切换 rig
 * 6 盏灯的强度 / 颜色 + scene.environmentIntensity 在 useFrame 里阻尼到目标预设。
 * 阻尼按真实帧间隔（上限 0.6 s）：60 fps 下约 0.5 s 平滑过渡，低帧率下也能在 1–2 帧内落位；
 * 首次帧直接取预设精确值，避免进馆时从默认值渐变 / ?light= 深链闪一下。
 * 灯位（position / shadow 参数）保持固定，只有强度与颜色随预设变化。
 */
/** 阶段 AQ：3 盏造型灯默认参数单例（作为 prop 默认值，避免每次渲染新建对象） */
const DEFAULT_GALLERY_SHAPERS: GalleryShaperTweaks = defaultGalleryShapers()

function GalleryLightRig({
  preset,
  azimuth = 0,
  sweep = false,
  keyElev = GALLERY_KEY_ELEV_DEFAULT,
  keyAz = GALLERY_KEY_AZ_DEFAULT,
  shapers = DEFAULT_GALLERY_SHAPERS,
  exposure = GALLERY_EXPOSURE_DEFAULT,
  fov = GALLERY_FOV_DEFAULT,
  wb = GALLERY_WB_DEFAULT,
  shadowSoft = GALLERY_SHADOW_SOFT_DEFAULT,
  shadowContact = GALLERY_CONTACT_DEFAULT,
}: {
  preset: GalleryLightId
  /** 阶段 AI：灯组绕 Y 轴旋转角度（度，0 = 阶段 AH 的原灯位） */
  azimuth?: number
  /** 阶段 AI：自动旋光（灯组持续缓慢旋转，关掉后平滑回到 azimuth） */
  sweep?: boolean
  /** 阶段 AL：主光仰角（度，15–80；48 = 阶段 AH/AI 原灯位） */
  keyElev?: number
  /** 阶段 AN：主光独立方位偏移（度，-180…180；0 = 跟随方位环，仅主光绕 Y 旋转） */
  keyAz?: number
  /** 阶段 AQ / AR：其余 3 盏造型灯（rim / warm / back）各自的独立方位 / 仰角偏移 / 强度倍率 / 色温 */
  shapers?: GalleryShaperTweaks
  /** 阶段 AM：曝光补偿（EV，−2…+2；0 = 基准曝光 0.78） */
  exposure?: number
  /** 阶段 AO：镜头视场角（垂直 FOV，度，24–72；50 = SceneCanvas 默认相机） */
  fov?: number
  /** 阶段 AT：全局白平衡（K，2500–10000 步长 500；6500 = 中性不改色）—— 6 盏灯整体色温偏移 */
  wb?: number
  /** 阶段 AW：主光阴影柔化（%，0–800 步长 25；100 = PCF radius 1.00 = three 默认 = 阶段 AV 观感） */
  shadowSoft?: number
  /** 阶段 AW：接触硬化（%，0–100 步长 10；0 = gal-top 不投影 = 阶段 AV 逐位一致；> 0 顶光投影 + shadow.intensity = pct/100） */
  shadowContact?: number
}) {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const rigRef = useRef<THREE.Group>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const key = useRef<THREE.DirectionalLight>(null)
  const rim = useRef<THREE.DirectionalLight>(null)
  const top = useRef<THREE.PointLight>(null)
  const warm = useRef<THREE.PointLight>(null)
  const back = useRef<THREE.PointLight>(null)
  const first = useRef(true)
  /** 阶段 AI：灯组当前方位角 / 目标方位角（弧度）与上一帧是否在自动旋光 */
  const azCur = useRef(THREE.MathUtils.degToRad(azimuth))
  const azTarget = useRef(THREE.MathUtils.degToRad(azimuth))
  const prevSweep = useRef(sweep)
  /** 阶段 AL：主光当前仰角（度），逐帧阻尼到 keyElev */
  const keyElevCur = useRef(keyElev)
  /** 阶段 AM：当前曝光补偿（EV），逐帧阻尼到 exposure */
  const evCur = useRef(exposure)
  /** 阶段 AN：主光当前独立方位偏移（度），逐帧阻尼到 keyAz */
  const keyAzCur = useRef(keyAz)
  /** 阶段 AQ：3 盏造型灯当前独立方位偏移（度），逐帧阻尼到各自 tweak.az */
  const shaperAzCur = useRef<Record<GalleryShaperId, number>>({ rim: 0, warm: 0, back: 0 })
  /** 阶段 AR：3 盏造型灯当前仰角偏移（度），逐帧阻尼到各自 tweak.elev */
  const shaperElevCur = useRef<Record<GalleryShaperId, number>>({ rim: 0, warm: 0, back: 0 })
  /** 阶段 AS：3 盏造型灯当前灯位距离倍率（%），逐帧阻尼到各自 tweak.dist */
  const shaperDistCur = useRef<Record<GalleryShaperId, number>>({ rim: 100, warm: 100, back: 100 })
  /** 阶段 AO：镜头当前视场角（度），逐帧阻尼到 fov */
  const fovCur = useRef(fov)

  // 阶段 AO：离开展示馆（组件卸载）时把相机 FOV 还原为 SceneCanvas 默认 50°，
  // 避免 NASA 展示间等不自设 fov 的视图继承展示馆镜头
  useEffect(() => {
    return () => {
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = GALLERY_FOV_DEFAULT
        camera.updateProjectionMatrix()
      }
    }
  }, [camera])

  // 目标颜色（THREE.Color）随预设 / 造型灯参数 / 全局白平衡变化重算，避免每帧解析 hex 字符串；
  // 阶段 AT：6 盏灯统一经 applyWhiteBalance 染色（6500K 原样返回，与阶段 AS 逐位一致）
  const target = useMemo(() => {
    const p = GALLERY_LIGHTS[preset]
    return {
      ambient: new THREE.Color(applyWhiteBalance(p.ambient.color, wb)),
      key: new THREE.Color(applyWhiteBalance(p.key.color, wb)),
      rim: new THREE.Color(applyWhiteBalance(shaperEffectiveColor(preset, 'rim', shapers.rim.temp), wb)),
      top: new THREE.Color(applyWhiteBalance(p.top.color, wb)),
      warm: new THREE.Color(applyWhiteBalance(shaperEffectiveColor(preset, 'warm', shapers.warm.temp), wb)),
      back: new THREE.Color(applyWhiteBalance(shaperEffectiveColor(preset, 'back', shapers.back.temp), wb)),
    }
  }, [preset, shapers, wb])

  useFrame((_, delta) => {
    const p = GALLERY_LIGHTS[preset]
    const snap = first.current
    const k = snap ? 1 : 1 - Math.exp(-6 * Math.min(delta, 0.6))
    const apply = (light: THREE.Light | null, intensity: number, color: THREE.Color) => {
      if (!light) return
      light.intensity = snap ? intensity : THREE.MathUtils.lerp(light.intensity, intensity, k)
      light.color.lerp(color, k)
    }
    apply(ambient.current, p.ambient.intensity, target.ambient)
    apply(key.current, p.key.intensity, target.key)
    // 阶段 AQ：3 盏造型灯强度 = 预设强度 × 倍率（%），颜色 = 色温换算色（temp > 0）或预设原色（temp = 0）
    apply(rim.current, shaperEffectiveIntensity(preset, 'rim', shapers.rim.power), target.rim)
    apply(top.current, p.top.intensity, target.top)
    apply(warm.current, shaperEffectiveIntensity(preset, 'warm', shapers.warm.power), target.warm)
    apply(back.current, shaperEffectiveIntensity(preset, 'back', shapers.back.power), target.back)
    scene.environmentIntensity = snap
      ? p.env
      : THREE.MathUtils.lerp(scene.environmentIntensity ?? 1, p.env, k)
    first.current = false

    // 阶段 AI：灯组方位环 —— 自动旋光时目标持续累加，否则阻尼回落到 azimuth（度 → 弧度）
    // 阻尼用上限 0.6 s 的真实帧间隔（低帧率下 1–2 帧落位）；旋光步进上限 0.35 s，保证低速帧下转速仍接近实时
    const dtAz = Math.min(delta, 0.6)
    if (sweep) {
      if (!prevSweep.current) azTarget.current = azCur.current
      azTarget.current += Math.min(delta, 0.35) * LIGHT_SWEEP_SPEED
      prevSweep.current = true
    } else {
      azTarget.current = THREE.MathUtils.degToRad(azimuth)
      prevSweep.current = false
    }
    azCur.current = THREE.MathUtils.damp(azCur.current, azTarget.current, 8, dtAz)
    if (rigRef.current) rigRef.current.rotation.y = azCur.current

    // 阶段 AL：主光仰角 —— 沿 17.5 m 半径球面调整 gal-key 在方位环 group 内的本地位置；
    // 与方位环正交（group 的 rotation.y 管方位，本地坐标管高度）；首帧 snap 直接落位（含 ?keyElev= 深链）
    keyElevCur.current = snap ? keyElev : THREE.MathUtils.damp(keyElevCur.current, keyElev, 8, dtAz)
    if (key.current) {
      // 阶段 AN：独立方位偏移与仰角合成（group 的 rotation.y 管整组方位环；这里只管主光自身）
      keyAzCur.current = snap ? keyAz : THREE.MathUtils.damp(keyAzCur.current, keyAz, 8, dtAz)
      const [kx, ky, kz] = keyLightAzPosition(keyElevCur.current, keyAzCur.current)
      key.current.position.set(kx, ky, kz)
    }

    // 阶段 AQ：3 盏造型灯各自在方位环 group 本地坐标内绕 Y 偏移（0° = 阶段 AH 原灯位，与 ?shaperAz= 深链首帧 snap 落位）
    const shaperLights: Array<[GalleryShaperId, THREE.Object3D | null]> = [
      ['rim', rim.current],
      ['warm', warm.current],
      ['back', back.current],
    ]
    for (const [id, light] of shaperLights) {
      const azTargetDeg = shapers[id].az
      shaperAzCur.current[id] = snap ? azTargetDeg : THREE.MathUtils.damp(shaperAzCur.current[id], azTargetDeg, 8, dtAz)
      // 阶段 AR：仰角偏移独立阻尼到 tweak.elev（0° = 阶段 AH 原灯位仰角；等半径球面抬升 / 压低）
      const elevTargetDeg = shapers[id].elev
      shaperElevCur.current[id] = snap ? elevTargetDeg : THREE.MathUtils.damp(shaperElevCur.current[id], elevTargetDeg, 8, dtAz)
      // 阶段 AS：灯位距离倍率独立阻尼到 tweak.dist（100% = 阶段 AH 原灯位半径；沿当前方向收近 / 推远）
      const distTargetPct = shapers[id].dist
      shaperDistCur.current[id] = snap ? distTargetPct : THREE.MathUtils.damp(shaperDistCur.current[id], distTargetPct, 8, dtAz)
      if (!light) continue
      const [sx, sy, sz] = shaperLightPosition(id, shaperAzCur.current[id], shaperElevCur.current[id], shaperDistCur.current[id])
      light.position.set(sx, sy, sz)
    }

    // 阶段 AM：曝光补偿 —— 渲染器曝光 = 0.78 × 2^EV（展示间基准与 StudioEnvironment 对齐）；首帧 snap 落位（含 ?ev= 深链）
    evCur.current = snap ? exposure : THREE.MathUtils.damp(evCur.current, exposure, 8, dtAz)
    gl.toneMappingExposure = galleryToneMappingExposure(evCur.current)

    // 阶段 AO：镜头视场角 —— 阻尼写入透视相机垂直 FOV（度），只在变化时更新投影矩阵；首帧 snap 直接落位（含 ?fov= 深链）
    fovCur.current = snap ? fov : THREE.MathUtils.damp(fovCur.current, fov, 8, dtAz)
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - fovCur.current) > 1e-3) {
      camera.fov = fovCur.current
      camera.updateProjectionMatrix()
    }

    // 阶段 AW：主光阴影柔化 —— PCF 采样半径 radius = 1 × soft / 100（0 → 硬边；100 → 1.00 = three 默认；800 → 8.00）；
    // WebGLLights 每帧读取 shadow.radius → shadowRadius uniform，无阻尼直写（不重建 shadow map、不重编译材质）
    if (key.current) key.current.shadow.radius = galleryShadowRadius(shadowSoft)
    // 阶段 AW：接触硬化 —— 顶光 gal-top 作为第二投影源：contact > 0 时 castShadow（JSX 上绑定），
    // 阴影浓度 shadow.intensity = contact / 100 每帧直写（0 → 关；100 → 1 全浓）；contact = 0 时 castShadow=false（阶段 AV 逐位一致）
    if (top.current) top.current.shadow.intensity = shadowContactIntensity(shadowContact)
  })

  // 初始 JSX 属性取默认预设；首帧 useFrame 会直接对齐到当前 preset（含 ?light= 深链）
  const p0 = GALLERY_LIGHTS[GALLERY_LIGHT_DEFAULT]
  return (
    <>
      {/* 影棚 IBL：RoomEnvironment 让金属 PBR 有环境反射（强度交由上面的 useFrame 按预设调节） */}
      <StudioEnvironment intensity={p0.env} />

      <ambientLight ref={ambient} name="gal-ambient" intensity={p0.ambient.intensity} color={p0.ambient.color} />
      {/* 顶部青蓝环境点光（位于 Y 轴上，不随方位环旋转）；阶段 AW：兼作接触硬化第二投影源 —— contact > 0 才 castShadow（Cube 1024²、PCF radius 2、bias −0.002 / normalBias 0.03），contact = 0 不分配阴影（阶段 AV 逐位一致） */}
      <pointLight
        ref={top}
        name="gal-top"
        position={[0, 8.5, 0]}
        intensity={p0.top.intensity}
        distance={22}
        decay={2}
        color={p0.top.color}
        castShadow={normalizeShadowContact(shadowContact) > 0}
        shadow-mapSize-width={GALLERY_CONTACT_SHADOW_MAPSIZE}
        shadow-mapSize-height={GALLERY_CONTACT_SHADOW_MAPSIZE}
        shadow-camera-near={0.5}
        shadow-camera-far={22}
        shadow-radius={GALLERY_CONTACT_SHADOW_RADIUS}
        shadow-bias={-0.002}
        shadow-normalBias={0.03}
      />
      {/* 阶段 AI：布光方位环 —— 主光 / 轮廓光 / 正面暖补光 / 右后轮廓 4 盏灯整体绕场地 Y 轴旋转（模拟转动反光板） */}
      <group ref={rigRef}>
        {/* 主光：右上前方暖白，带阴影把展台/展品压在地面上 */}
        <directionalLight
          ref={key}
          name="gal-key"
          castShadow
          position={[7.5, 13, 9]}
          intensity={p0.key.intensity}
          color={p0.key.color}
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
        <directionalLight
          ref={rim}
          name="gal-rim"
          position={[-8, 4.5, -6]}
          intensity={p0.rim.intensity}
          color={p0.rim.color}
        />
        {/* 正面暖色补光 + 右后深蓝轮廓 */}
        <pointLight
          ref={warm}
          name="gal-warm"
          position={[-6, 3.2, 7]}
          intensity={p0.warm.intensity}
          distance={16}
          decay={2}
          color={p0.warm.color}
        />
        <pointLight
          ref={back}
          name="gal-back"
          position={[7, 3, -6]}
          intensity={p0.back.intensity}
          distance={16}
          decay={2}
          color={p0.back.color}
        />
      </group>
    </>
  )
}

export default function ModelGallery({
  assetId,
  onChange,
  closeup = false,
  lightPreset = GALLERY_LIGHT_DEFAULT,
  autoOrbit = false,
  lightAz = 0,
  lightSweep = false,
  keyElev = GALLERY_KEY_ELEV_DEFAULT,
  keyAz = GALLERY_KEY_AZ_DEFAULT,
  shapers = DEFAULT_GALLERY_SHAPERS,
  exposure = GALLERY_EXPOSURE_DEFAULT,
  fov = GALLERY_FOV_DEFAULT,
  dof = GALLERY_DOF_DEFAULT,
  wb = GALLERY_WB_DEFAULT,
  accent = GALLERY_ACCENT_DEFAULT,
  accentTemp = GALLERY_ACCENT_TEMP_DEFAULT,
  accentAz = GALLERY_ACCENT_AZ_DEFAULT,
  shadowSoft = GALLERY_SHADOW_SOFT_DEFAULT,
  shadowContact = GALLERY_CONTACT_DEFAULT,
  photo = false,
}: {
  assetId: string
  onChange?: (id: string) => void
  /** 阶段 AG：特写巡检模式（相机飞入选中展品，拖拽绕展品旋转 / 滚轮缩放） */
  closeup?: boolean
  /** 阶段 AH：灯光预设（4 套布光方案平滑过渡） */
  lightPreset?: GalleryLightId
  /** 阶段 AH：特写巡检中相机绕展品自动缓慢环绕 */
  autoOrbit?: boolean
  /** 阶段 AI：布光方位环角度（度，0 = 阶段 AH 原灯位） */
  lightAz?: number
  /** 阶段 AI：自动旋光（灯组持续绕 Y 轴旋转） */
  lightSweep?: boolean
  /** 阶段 AL：主光仰角（度，15–80，默认 48 = 原灯位） */
  keyElev?: number
  /** 阶段 AN：主光独立方位偏移（度，-180…180，默认 0 = 跟随方位环） */
  keyAz?: number
  /** 阶段 AQ / AR：3 盏造型灯（rim / warm / back）各自独立方位 / 仰角偏移 / 强度倍率 / 色温（默认 0° / 0° / 100% / 预设原色） */
  shapers?: GalleryShaperTweaks
  /** 阶段 AM：曝光补偿（EV，−2…+2，默认 0 = 基准曝光 0.78） */
  exposure?: number
  /** 阶段 AO：镜头视场角（垂直 FOV，度，24–72，默认 50 = SceneCanvas 默认相机） */
  fov?: number
  /** 阶段 AT：全局白平衡（K，2500–10000 步长 500，默认 6500 = 中性） */
  wb?: number
  /** 阶段 AU：展品聚光强度倍率（%，0–200 步长 10，默认 100 = 阶段 AT 原强度；作用于选中展品的顶光光锥 + 近距点光 gal-accent） */
  accent?: number
  /** 阶段 AV：展品聚光独立色温（0 = 预设暖白 #fff3da；> 0 为 2500–10000K，再叠全局白平衡） */
  accentTemp?: number
  /** 阶段 AV：展品聚光独立方位（度，0 = 阶段 AU 灯位 [0, 6.4, 0.8]；绕展品本地 Y 轴 ±180° 步长 15°） */
  accentAz?: number
  /** 阶段 AW：主光阴影柔化（%，0–800 步长 25，默认 100 = PCF radius 1.00 = three 默认；映射主光 gal-key.shadow.radius = pct / 100） */
  shadowSoft?: number
  /** 阶段 AW：接触硬化（%，0–100 步长 10，默认 0 = 关；> 0 时顶光 gal-top 开启 Cube 接触阴影，shadow.intensity = pct / 100） */
  shadowContact?: number
  /** 阶段 AP：景深虚化强度（0–1，默认 0 = 关闭；> 0 时 PostFX 挂载 DepthOfField，焦平面 = 选中展品中心） */
  dof?: number
  /** 阶段 AJ：拍照模式（隐藏全部展品悬浮名称标签，导出干净的无界面画面） */
  photo?: boolean
}) {
  const idx = Math.max(
    0,
    GALLERY_ASSETS.findIndex((a) => a.id === assetId),
  )
  const ringRef = useRef<THREE.Group>(null)
  const targetRot = useRef(-idx * STEP)
  const mountedRef = useRef(false)
  /** 阶段 AP：焦点中心（选中展品中心；GalleryFocusRig 更新，GalleryDofDriver 每帧读取算焦平面距离） */
  const focusCenter = useRef(new THREE.Vector3(0, 1.75, RING_RADIUS))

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
      {/* 阶段 AH：6 盏灯 + IBL 由灯光预设驱动（影棚 / 暖金 / 冷峻 / 月面，平滑过渡）；阶段 AI：方位环 + 自动旋光；阶段 AT：全局白平衡；阶段 AW：主光阴影柔化 + 顶光接触硬化 */}
      <GalleryLightRig preset={lightPreset} azimuth={lightAz} sweep={lightSweep} keyElev={keyElev} keyAz={keyAz} shapers={shapers} exposure={exposure} fov={fov} wb={wb} shadowSoft={shadowSoft} shadowContact={shadowContact} />

      <Stars radius={150} depth={70} count={1600} factor={1.1} saturation={0} fade speed={0.25} />

      {/* 阶段 AG：特写巡检相机 rig（closeup=false 时不接管相机，由 OrbitControls 负责全景）；阶段 AO：取景距离按目标 FOV 反推；阶段 AP：共享焦点中心 */}
      <GalleryFocusRig active={closeup} assetId={assetId} autoOrbit={autoOrbit} fov={fov} centerRef={focusCenter} />

      {/* 阶段 AP：景深虚化驱动（每帧写桥：目标强度 + 相机到焦平面距离；dof > 0 时让 PostFX 挂载 DepthOfField） */}
      <GalleryDofDriver dof={dof} centerRef={focusCenter} />

      <GalleryHall />

      {/* 环形展台阵列：整体缓动旋转，把选中展品送到正前方 (+Z) */}
      <group ref={ringRef}>
        {GALLERY_ASSETS.map((asset, i) => (
          <Exhibit
            key={asset.id}
            asset={asset}
            index={i}
            selected={i === idx}
            hideTag={photo || (closeup && i === idx)}
            onSelect={() => onChange?.(asset.id)}
            accentPower={accent}
            accentWb={wb}
            accentTemp={accentTemp}
            accentAz={accentAz}
          />
        ))}
      </group>
    </>
  )
}

// 进入展示馆 chunk 时预取 5 件展品（合计 < 0.8 MB），切换目录零等待
GALLERY_ASSETS.forEach((a) => useGLTF.preload(`/models/gallery/${a.file}`))