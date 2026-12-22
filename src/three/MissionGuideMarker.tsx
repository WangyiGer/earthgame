import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGame } from '../store/useStore'
import { missionView } from '../game/objectives'
import { BUILDING_MAP } from '../game/constants'
import { gridToWorld, heightAt } from './terrainMath'

/**
 * CH.1 任务目标 · 世界空间引导信标（C1 新手引导收尾）
 * ----------------------------------------------------------------
 * 背景：建造菜单已高亮推荐建筑（BuildMenu.tsx），但玩家在 3D 场景里
 * 不知道往哪放。本组件在当前任务推荐建筑的「建议放置区」上空立一根
 * 全息光柱 + 悬浮菱形 + 底面脉冲圈，让新手一眼看到该去哪建。
 *
 * 行为口径：
 *   · 只在战役模式 CH.1–2 且 missionView 的 next.step 带 highlightBuild
 *     时显示（条件组合保守，老玩家/沙盒/地球端一律不打扰）；
 *   · defId → 建议放置区映射见 GUIDE_SPOTS（读 BUILDING_MAP 的
 *     category/placement 特性推导，坐标均已避开四区已排布资产）；
 *   · 该 defId 的设施已开工/建成（facilities 里有且 phase>=1）→ 信标
 *     淡出（opacity 目标 0，保留节点避免闪挂闪卸）；
 *   · 纯装饰件：RAYCAST_OFF 全关、不注册碰撞，不参与任何拾取/交互。
 *   · DEV 下把当前显示状态写 window.__missionGuide 供 e2e 探针。
 */

/** 装饰件不参与拾取（与 StationInteriorFX 同款局部常量模式） */
const RAYCAST_OFF = () => null
/** 琥珀色：与 BuildMenu 推荐高亮（outline-[#ffb545]/bg-[#ffb545]）同色系 */
const AMBER = '#ffd9a0'
/** 光柱高度（米）：从 40m 外一眼可见，又不压过 80m 土星五号的天际线地位 */
const COLUMN_H = 26
const COLUMN_R = 1.1
/** 顶端菱形悬浮高度（相对地面）与半径 */
const DIAMOND_Y = COLUMN_H + 2.2
const DIAMOND_R = 1.6

/**
 * 全息光柱着色器（阶段 BA · 试玩修复）
 * ----------------------------------------------------------------
 * 旧版：开口圆筒 + meshBasicMaterial(AdditiveBlending, opacity 0.25, DoubleSide)。
 * 前后两层在屏幕空间线性叠加成一整片均匀米色，轮廓又是硬边 —— 试玩第一人称里
 * 读成一根立在基地中央的「实心方尖碑」（03 / 15 机位挡掉三分之一画面）。
 * 现在改成 fresnel 软边光管：
 *   · rim = (1 − |N·V|)^2.2 → 正对镜头处近乎透明，只有轮廓边缘发亮（全息光管感）；
 *   · 垂直包络 = 底部 12% 淡入 × 42% 之后淡出到顶端 0 → 上端自然消散，不再硬切；
 *   · 仍走 AdditiveBlending + depthWrite false，与既有琥珀色（AMBER）同色。
 * 不透明度的呼吸闪烁改由 uniform `uOpacity` 驱动（useFrame 写，与旧版同一曲线）。
 */
const COLUMN_VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDirW;
  varying float vY;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDirW = normalize(cameraPosition - worldPos.xyz);
    vY = uv.y;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`
const COLUMN_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormalW;
  varying vec3 vViewDirW;
  varying float vY;
  void main() {
    float facing = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
    float rim = pow(1.0 - facing, 2.2);
    float vertical = smoothstep(0.0, 0.12, vY) * (1.0 - smoothstep(0.42, 1.0, vY));
    float a = (0.10 + 0.90 * rim) * vertical * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }
`

/**
 * defId → 建议放置区映射表（月面）。
 * ----------------------------------------------------------------
 * 推导原则（对照 constants.ts BUILDING_MAP 的 category / placement）：
 *   · power / megastructure → 核心区外缘空地：发电贴着环道西南（world (-24,34)，距核心 46.6m
 *     刚好出净距圈）；巨构往地勤整备区东侧预留地（world (32,70)）沿发射轴排布；
 *   · industry / mining     → 工业加工区空场（world (60,20)，冶炼塔 B 西侧）；
 *   · habitat               → 生活居住区入口广场（world (-4,-60)，两排舱段夹出的通道北端）；
 *   · placement:'polar'     → 极区冰盖：luna_drill 只允许 |gy|>=26 建造
 *     （LUNA_POLAR_MIN_GY），信标必须落在真正可建的格点上。
 * 网格坐标 gx/gy 经 gridToWorld 转世界 XZ（1 格 = 2m，gy=0 → z=-6）；
 * 下列落点已按阶段 AZ 总平面（docs/月面基地总平面规划-v1.md §3.7）逐一避开
 * BASE_ASSETS 占位矩形、LUNA_LANDMARKS 散件、净距圈与 SDF 作业坑。
 * 地球端（CH.3+ 的 earth_*）暂不映射 → 查不到落点即隐藏。
 */
const GUIDE_SPOTS: Record<string, { zone: string; gx: number; gy: number }> = {
  // —— 能源类：环道西南、作业坑西侧空地（world (-24,34)） ——
  luna_solar: { zone: '环道西南', gx: -12, gy: 20 },
  luna_battery: { zone: '环道西南', gx: -12, gy: 20 },
  luna_substation: { zone: '环道西南', gx: -12, gy: 20 },
  luna_relay: { zone: '环道西南', gx: -12, gy: 20 },
  luna_shield: { zone: '环道西南', gx: -12, gy: 20 },
  luna_fusion: { zone: '环道西南', gx: -12, gy: 20 },
  // —— 工业/采矿类：工业加工区空场（world (60,20)，冶炼塔 B 西侧） ——
  luna_printer: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_storage: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_dampener: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_shipyard: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_turret: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_drone: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_excavator: { zone: '工业加工区', gx: 30, gy: 13 },
  luna_he3_refinery: { zone: '工业加工区', gx: 30, gy: 13 },
  // —— 居住类：生活居住区入口广场（world (-4,-60)） ——
  luna_habitat: { zone: '生活居住区', gx: -2, gy: -27 },
  luna_dome: { zone: '生活居住区', gx: -2, gy: -27 },
  // —— 巨构类：地勤整备区东侧预留地（world (32,70)） ——
  luna_massdriver: { zone: '地勤整备区', gx: 16, gy: 38 },
  luna_superconductor: { zone: '地勤整备区', gx: 16, gy: 38 },
  luna_engine: { zone: '地勤整备区', gx: 16, gy: 38 },
  // —— 极区限定（placement:'polar'，gy=39 ≥ 26 合法）：北极冠东缘 ——
  luna_drill: { zone: '极区冰盖', gx: 22, gy: 39 },
}

/** e2e 探针数据形态（DEV only） */
interface MissionGuideProbe {
  visible: boolean
  defId: string | null
  pos: [number, number, number] | null
}

/** 单个信标目标：任务推荐建筑 + 建议放置区世界坐标 + 是否该淡出 */
interface GuideTarget {
  /** step:defId —— 变化时才需要挪位/换色 */
  key: string
  defId: string
  zone: string
  /** 世界坐标（含 heightAt 贴地 y） */
  pos: [number, number, number]
  /** 该建筑已开工/建成（facilities 里有且 phase>=1）→ 信标淡出 */
  faded: boolean
}

export default function MissionGuideMarker() {
  const mode = useGame((s) => s.mode)
  const chapter = useGame((s) => s.chapter)
  const planet = useGame((s) => s.planet)
  const facilities = useGame((s) => s.facilities)
  const missions = useGame((s) => s.missions)

  const group = useRef<THREE.Group>(null)
  const diamond = useRef<THREE.Mesh>(null)
  const ring = useRef<THREE.Mesh>(null)
  const diamondMat = useRef<THREE.MeshBasicMaterial>(null)
  const ringMat = useRef<THREE.MeshBasicMaterial>(null)
  /** 全息光柱着色器材质（只建一次；卸载时 dispose） */
  const columnShader = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(AMBER) },
          uOpacity: { value: 0 },
        },
        vertexShader: COLUMN_VERT,
        fragmentShader: COLUMN_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )
  useEffect(() => () => columnShader.dispose(), [columnShader])
  /** 淡入淡出强度 0..1（目标 1 = 显示 / 0 = 隐藏或已建成） */
  const strength = useRef(0)
  /** DEV 探针去重：数据不变不重写 window */
  const probeKey = useRef('')

  /**
   * 求当前信标目标。missionView 是纯读函数（BuildMenu 同款用法），
   * 依赖切片覆盖其全部输入：chapter / missions.done / facilities。
   */
  const target = useMemo<GuideTarget | null>(() => {
    // 保守显示门：仅战役模式 CH.1–2、月面视角（地球端 CH.3+ 先不做）
    if (mode !== 'campaign' || chapter > 2 || planet !== 'luna') return null
    const view = missionView(useGame.getState())
    const step = view.next?.step
    if (!step?.highlightBuild?.length) return null
    for (const defId of step.highlightBuild ?? []) {
      const def = BUILDING_MAP[defId]
      const spot = GUIDE_SPOTS[defId]
      // 地球端（CH.3+ 的 earth_*）暂不映射 → 查不到落点即隐藏；月面建筑按表落点
      if (!def || def.planet !== 'luna' || !spot) continue
      const [wx, wz] = gridToWorld(spot.gx, spot.gy)
      const built = facilities.some((f) => f.defId === defId && f.phase >= 1)
      return {
        key: `${step.id}:${defId}`,
        defId,
        zone: spot.zone,
        pos: [wx, heightAt(wx, wz), wz],
        faded: built,
      }
    }
    return null
    // eslint-disable-next-line react-hooks/exhaustive-deps -- missions 只作重算触发器：memo 体内经 missionView(useGame.getState()) 读当前任务
  }, [mode, chapter, planet, facilities, missions])

  // DEV 探针：组件卸载（切地球/空间站）时清掉，避免残留脏数据
  useEffect(() => {
    if (!import.meta.env.DEV) return
    return () => {
      delete (window as unknown as { __missionGuide?: MissionGuideProbe }).__missionGuide
    }
  }, [])

  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    const t = state.clock.elapsedTime
    const want = target && !target.faded ? 1 : 0
    // 强度向目标值缓动（淡入/淡出都走同一条曲线，≈1s 收敛）
    strength.current += (want - strength.current) * Math.min(1, delta * 3.2)
    const k = strength.current
    // 挪位始终跟随目标（信标在强度 0 时不可见，挪位无跳变观感）
    if (target) g.position.set(target.pos[0], target.pos[1], target.pos[2])
    // 强度收敛到 ~0 后关渲染但保留节点（避免闪挂闪卸）
    g.visible = k > 0.02

    if (g.visible) {
      // 光柱：轻微呼吸闪烁，模拟全息投影的电源波动（uniform 驱动 fresnel 光管）
      columnShader.uniforms.uOpacity.value = 0.9 * k * (0.86 + 0.14 * Math.sin(t * 3.1))
      // 菱形：自转 + 上下悬浮
      if (diamond.current) {
        diamond.current.rotation.y += delta * 1.4
        diamond.current.position.y = DIAMOND_Y + Math.sin(t * 1.7) * 0.9
      }
      if (diamondMat.current) diamondMat.current.opacity = 0.9 * k
      // 底面脉冲圈：半径扩散 + 亮度同步呼吸
      if (ring.current) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.3)
        ring.current.scale.setScalar(1 + 0.3 * pulse)
      }
      if (ringMat.current) ringMat.current.opacity = k * (0.3 + 0.24 * (0.5 + 0.5 * Math.sin(t * 2.3)))
    }

    // DEV 探针：写显示状态供 e2e 断言（visible 为逻辑态，与淡出动画解耦）
    if (import.meta.env.DEV) {
      const visible = !!target && !target.faded
      const nextKey = `${target?.key ?? '-'}|${visible}`
      if (nextKey !== probeKey.current) {
        probeKey.current = nextKey
        ;(window as unknown as { __missionGuide?: MissionGuideProbe }).__missionGuide = {
          visible,
          defId: visible && target ? target.defId : null,
          pos: target ? [...target.pos] : null,
        }
      }
    }
  })

  return (
    <group ref={group} name="mission-guide-marker" visible={false}>
      {/* 竖直全息光柱：底粗顶细的锥管（开口无端盖）+ fresnel 软边着色器（BA） */}
      <mesh position={[0, COLUMN_H / 2, 0]} material={columnShader} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[COLUMN_R, COLUMN_R * 1.4, COLUMN_H, 32, 1, true]} />
      </mesh>
      {/* 顶端悬浮菱形（useFrame 自转 + 浮动） */}
      <mesh ref={diamond} position={[0, DIAMOND_Y, 0]} raycast={RAYCAST_OFF}>
        <octahedronGeometry args={[DIAMOND_R, 0]} />
        <meshBasicMaterial
          ref={diamondMat}
          color={AMBER}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* 底面脉冲圈：贴地 0.14 防 z-fighting（与 FacilityMarkers 施工环同口径） */}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]} raycast={RAYCAST_OFF}>
        <ringGeometry args={[2.1, 2.7, 48]} />
        <meshBasicMaterial
          ref={ringMat}
          color={AMBER}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}
