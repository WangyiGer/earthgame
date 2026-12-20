/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 领航员号空间站内部 · 站内陈设与中庭：StationCrew / StationEmuAlcove / StationJunctionIdentities / StationWindowISS / StationDressing / HallDressing / AtriumRailing / AtriumCoreDressing
 * 自 StationInterior.tsx 拆出（2026-12-18），对外经 StationInterior.tsx 统一再导出。
 */

import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import ArkUpgrade from './rocket/ArkUpgrade'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'
import { STATION_RING } from '../game/stationLayout'
import ModelWrapper from './ModelWrapper'
import { ASTRO, RBox, frosted, mergedRBoxes, resin } from './station/StationAstroneerKit'
import { collisionRegistry } from './collisionRegistry'
import { RAYCAST_OFF, makeSignTexture } from './stationInteriorCore'

export /**
 * 站内 UEG 工作人员 ×2：全息台旁 1 名 + 月球飞船舱门旁 1 名。
 * 站内微缩比例：眼高 0.26 ≈ 真实 1.65m → 1 单位 ≈ 6.35m，
 * 人高 1.7m ≈ 0.27 单位 → targetSize=0.27；地面 y=0 → yOverride={0}
 * （heightAt 是月面地形函数，站内必须覆盖）。
 * collision='none'：走廊/舱室本就狭窄，人形不额外挡路；准星可识别。
 */
function StationCrew() {
  return (
    <Suspense fallback={null}>
      {/* 工作人员 A：到站厅 · 气闸门前引导（面向气闸） */}
      <ModelWrapper
        url="/models/props/worker.glb"
        targetSize={0.27}
        position={[1.9, 0.9]}
        rotY={Math.atan2(0.62 - 1.9, 0 - 0.9)}
        assetId="crew-station-airlock"
        interactLabel="UEG 工作人员"
        collision="none"
        yOverride={0}
      />
      {/* 工作人员 B：环形回廊西段 · 登月舱门（西外墙）旁 */}
      <ModelWrapper
        url="/models/props/worker.glb"
        targetSize={0.27}
        position={[-13.75, 0.75]}
        rotY={Math.atan2(-14.72 - -13.75, 0 - 0.75)}
        assetId="crew-station-luna-door"
        interactLabel="UEG 工作人员"
        collision="none"
        yOverride={0}
      />
    </Suspense>
  )
}

/**
 * EMU 宇航服陈列龛（qq-elev-54 签名元素）。
 * 用透明底官方渲染图（astronaut.png，NASA-3D-Resources 公共领域）做背光展示面板：
 * 暗龛 + 自发光面板 + 下方 UEG 铭牌，视觉稳定且零 GLB 层级坑
 *（astronaut.glb 内含 ±37 巨幅底板网格，3D 直陈列存在归一化/锚定坑，见 §124）。
 * 碰撞：龛体圆形足迹注册（r 0.5，含玩家身体余量在 registry 判定侧叠加）。
 */
function StationEmuAlcove({ angleDeg, r }: { angleDeg: number; r: number }) {
  const texture = useMemo(() => {
    const tex = new THREE.TextureLoader().load('/models/nasa/astronaut.png')
    tex.colorSpace = THREE.SRGBColorSpace
    // 裁出服体（原图 16:9，服体位于 x 0.25…0.75）
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
    tex.repeat.set(0.5, 1)
    tex.offset.set(0.25, 0)
    return tex
  }, [])
  useDisposeOnUnmount(texture)
  const [x, z] = [
    STATION_RING.cx + r * Math.cos((angleDeg * Math.PI) / 180),
    STATION_RING.cz + r * Math.sin((angleDeg * Math.PI) / 180),
  ]
  // 面板朝向环心：plane 默认法线 +Z
  const rotY = Math.atan2(
    STATION_RING.cx - x,
    STATION_RING.cz - z,
  )
  useEffect(() => {
    const id = 'station-emu-' + angleDeg
    collisionRegistry.register({ id, x, z, r: 0.5 })
    return () => collisionRegistry.unregister(id)
  }, [angleDeg, x, z])
  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* 龛体：暖白圆角 + 青绿描边（贴外筒白甲内面） */}
      <RBox size={[0.66, 0.94, 0.1]} radius={0.04} position={[0, 0.52, 0.04]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
      </RBox>
      <RBox size={[0.58, 0.84, 0.02]} radius={0.03} position={[0, 0.53, 0.095]}>
        <meshStandardMaterial {...frosted(ASTRO.navy, { metalness: 0.1, roughness: 0.7 })} />
      </RBox>
      {/* 背光服体面板（自发光，movie 陈列位） */}
      <mesh position={[0, 0.54, 0.1]} userData={{ interactLabel: 'UEG 舱外宇航服' }}>
        <planeGeometry args={[0.44, 0.78]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
      {/* UEG 铭牌（亮橙） */}
      <mesh position={[0, 0.08, 0.1]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[0.3, 0.055]} />
        <meshBasicMaterial color={ASTRO.orange} toneMapped={false} />
      </mesh>
      {/* 陈列背光（蜜黄） */}
      <pointLight position={[0, 0.6, 0.5]} color="#ffe9c8" intensity={1.1} distance={1.8} decay={1.8} />
    </group>
  )
}

export /**
 * §198 站内空间优化（用户「优化内部空间」）：
 *   1) 走廊交叉段差异化：连廊/气闸（0°）与月面门（180°）两个交叉段铺装识别环 +
 *      UNITY/ZARYA 模块铭牌——环形长廊不再"到处长一样"，交叉段成为可识别地标。
 *   2) 舷窗外 ISS：官方国际空间站模型在舷窗带外侧缓慢轨道漂移（与交会站体同源
 *      GLB 缓存共享，零额外下载），透过舷窗带周期性可见——窗外有了"这就是太空站"的实感。
 *   3) ISS 模块命名映射：交叉段铭牌采用 ISS 模块命名（UNITY 连接节点 / ZARYA 货运舱段）。
 * 暗舱口径：新增自发光均为小面积暖橙（#ffb066），签名门限（lum<120/cyn<3.0/gry<45）不受影响；
 * 落位避开立柱（30°k）与既有道具龛（EMU 90°/270°、dressing 150°/210°），识别环放 15°/165°。
 */
function StationJunctionIdentities() {
  const junctions = [
    { angle: 15, title: 'UNITY', subtitle: '连接节点 · NODE 1' },
    { angle: 165, title: 'ZARYA', subtitle: '货运对接舱段 · CARGO' },
  ]
  return (
    <group>
      {junctions.map((j) => {
        const px = STATION_RING.cx + 5.515 * Math.cos((j.angle * Math.PI) / 180)
        const pz = STATION_RING.cz + 5.515 * Math.sin((j.angle * Math.PI) / 180)
        // 铭牌偏出径向视线 6°（斜角导视牌）：舷窗径向视线留给舷窗外 ISS，不挡窗
        const signAngle = j.angle + 6
        const sx = STATION_RING.cx + 7.35 * Math.cos((signAngle * Math.PI) / 180)
        const sz = STATION_RING.cz + 7.35 * Math.sin((signAngle * Math.PI) / 180)
        const rotY = Math.atan2(STATION_RING.cx - sx, STATION_RING.cz - sz)
        return (
          <group key={j.title}>
            {/* 地面识别环：交叉段地标（y 0.035 高于 GLB 地贴花） */}
            <group position={[px, 0, pz]}>
              <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
                <torusGeometry args={[0.85, 0.02, 8, 48]} />
                <meshBasicMaterial color="#ffb066" transparent opacity={0.55} toneMapped={false} />
              </mesh>
            </group>
            {/* 模块铭牌（ISS 模块命名映射，挂外筒壁内面朝环心）+ 两条竖向暖光带 */}
            <group position={[sx, 0, sz]} rotation={[0, rotY, 0]}>
              <mesh position={[0, 0.62, 0.09]} raycast={RAYCAST_OFF}>
                <planeGeometry args={[0.42, 0.315]} />
                <meshBasicMaterial map={makeSignTexture(j.title, j.subtitle, '#ffb066')} toneMapped={false} />
              </mesh>
              <mesh position={[-0.34, 0.42, 0.06]} raycast={RAYCAST_OFF}>
                <boxGeometry args={[0.018, 0.5, 0.02]} />
                <meshBasicMaterial color="#ffb066" toneMapped={false} />
              </mesh>
              <mesh position={[0.34, 0.42, 0.06]} raycast={RAYCAST_OFF}>
                <boxGeometry args={[0.018, 0.5, 0.02]} />
                <meshBasicMaterial color="#ffb066" toneMapped={false} />
              </mesh>
            </group>
          </group>
        )
      })}
    </group>
  )
}

export /**
 * §245 舷窗外邻站：官方模型实例（与交会站体共享 useGLTF 缓存，零额外下载）。
 * 旧版把 0.5×（显示半径 75.4 世界单位 ≈ 251 m）的站体放在离环心仅 18 单位处，
 * 在 15 单位见方的站内房间外形成「200 单位宽的巨壳」，直接穿过窗带与部分房间 ——
 * 玩家看到的白色无贴图大面就是它，同时也把窗外地球挤成一颗小球。
 * 现口径：按「同轨道姊妹站」处理 —— 显示半径 16.6 单位（≈55 m，ISS 量级），
 * 轨道半径 110 单位（≈370 m）、抬高 9 单位（舷窗带仰角 4° 左右才看得见；
 * 窗带下沿 y=0.40 在 2.9 单位处已经要 3° 仰角）。
 * 透过舷窗看到的是有贴图的完整站体轮廓与航行灯。
 * 不注册碰撞（域外即墙，玩家不可达）；不 castShadow（暗舱签名保护）。
 */
function StationWindowISS() {
  const { scene } = useGLTF('/models/SM_NavigatorStation.glb')
  // §本轮站内精修：scale 0.11→0.072、轨道 110→150、y 9→10.5 —— 之前姊妹站在 45° 舷窗里
  // 张角约 8.6°、叠加 ArkUpgrade 的橙红件，整体读作“窗外一颗红色熔岩星球”。现在显示半径
  // ≈10.9 单位、轨道 150 单位，张角约 4°，读作远处一艘有航行灯的姊妹站轮廓。
  const model = useMemo(() => {
    const wrap = new THREE.Group()
    wrap.scale.setScalar(0.072)
    wrap.add(skeletonClone(scene))
    return wrap
  }, [scene])
  const ref = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (!ref.current) return
    const a = state.clock.elapsedTime * 0.006
    ref.current.position.set(
      STATION_RING.cx + Math.cos(a) * 150,
      10.5,
      STATION_RING.cz + Math.sin(a) * 150,
    )
    ref.current.rotation.y = -a + Math.PI / 2
    // §198 DEV 探针：舷窗取证脚本按此方位对机位
    if (import.meta.env.DEV) {
      ;(window as unknown as Record<string, unknown>).__issAz = {
        a: +a.toFixed(3),
        x: +ref.current.position.x.toFixed(2),
        z: +ref.current.position.z.toFixed(2),
      }
    }
  })
  return (
    <group ref={ref}>
      <primitive object={model} />
      {/* §200 方舟化加装（与交会站体同款）：模型空间（主环 XZ、塔 +Y）→ rotation.x=-90° 对齐轴向 */}
      {/* §245 scale 5 → 1.1：基准半径 15.08×1.1=16.6 = 站体显示半径（150.8×0.11） */}
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <ArkUpgrade scale={0.72} />
      </group>
    </group>
  )
}

export /**
 * 电影化道具层（qq-elev-54 设备舱参考）：EMU 宇航服陈列 ×2 + 工业道具 ×4，
 * 全部经 ModelWrapper 默认 collision='circle' 自动注册碰撞 —— 玩家不穿模。
 * 落位避开 0° 门洞动线与立柱，贴设备龛（60°k+30°）摆放。
 */
function StationDressing() {
  const at = (angleDeg: number, r: number): [number, number] => [
    STATION_RING.cx + r * Math.cos((angleDeg * Math.PI) / 180),
    STATION_RING.cz + r * Math.sin((angleDeg * Math.PI) / 180),
  ]
  const faceCenter = (angleDeg: number) =>
    Math.atan2(-Math.cos((angleDeg * Math.PI) / 180), -Math.sin((angleDeg * Math.PI) / 180))
  return (
    <Suspense fallback={null}>
      {/* EMU 宇航服 ×2：90° / 270° 设备龛前（电影 qq-elev-54 陈列位） */}
      {[90, 270].map((a) => (
        <StationEmuAlcove key={'emu' + a} angleDeg={a} r={7.05} />
      ))}
      {/* 工业道具：油桶 ×2 / 集装箱 / 电控箱，贴其余设备龛 */}
      <ModelWrapper url="/models/props/barrel_03.glb" targetSize={0.14} position={at(150, 6.85)} rotY={faceCenter(150)} assetId="station-prop-barrel-a" yOverride={0} />
      <ModelWrapper url="/models/props/barrel_03.glb" targetSize={0.14} position={at(158, 6.55)} rotY={faceCenter(158)} assetId="station-prop-barrel-b" yOverride={0} />
      <ModelWrapper url="/models/props/container_blue.glb" targetSize={0.24} position={at(210, 6.7)} rotY={faceCenter(210)} assetId="station-prop-container" yOverride={0} />
      <ModelWrapper url="/models/props/power_box_01.glb" targetSize={0.2} position={at(330, 6.8)} rotY={faceCenter(330)} assetId="station-prop-powerbox" yOverride={0} />
    </Suspense>
  )
}

export /**
 * §150 / §245 到站厅生活气息：座椅 / 储物柜 / 灭火器 / 顶灯 / 地面导视。
 * 贴 ±Z 墙摆放（HALL |z|≤1.56），座面高度按 1 世界单位 = 3.33 m 的人体尺度重算
 * （旧座椅座面 0.082 ≈ 0.27 m，膝高；改为 0.135 ≈ 0.45 m）。
 * 家具的矩形碰撞在 `stationLayout.STATION_HALL_FURNITURE`，与这里的尺寸一一对应。
 */
function HallDressing() {
  // 站内地板面在 y=0.15（StationAstroneerKit.FLOOR_TOP），家具必须从地板面起算 ——
  // 旧座椅座面 0.082 直接埋进地板，等于「隐形」。
  const FLOOR = 0.15
  const SEAT_Y = FLOOR + 0.135
  const bench = (x: number, z: number, width: number, dir: 1 | -1) => (
    <group name={`station-hall-bench`} position={[x, 0, z]}>
      {/* 底座（落地实体）+ 座面 + 靠背板：不做细腿 —— 细腿在 0.54 眼高、强曝光下会读成「悬空」 */}
      <RBox size={[width - 0.04, SEAT_Y - FLOOR - 0.02, 0.13]} radius={0.012} position={[0, FLOOR + (SEAT_Y - FLOOR - 0.02) / 2, 0.01]}>
        <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.35, roughness: 0.55 })} />
      </RBox>
      {/* 座面冷灰、靠背深一档软灰（旧版蜜黄座 + 青绿靠背是「游乐场长椅」观感） */}
      <RBox size={[width, 0.04, 0.17]} radius={0.014} position={[0, SEAT_Y, 0]}>
        <meshStandardMaterial {...frosted(ASTRO.warmWhite, { roughness: 0.62 })} />
      </RBox>
      <RBox size={[width, 0.22, 0.03]} radius={0.012} position={[0, SEAT_Y + 0.12, dir * 0.085]}>
        <meshStandardMaterial {...frosted('#6f7a84', { roughness: 0.6 })} />
      </RBox>
    </group>
  )
  // 阶段 CC：储物柜双门（#d3d8dd rough 0.5）2→1；双橙把手（orange metal 0.2 rough 0.5）2→1
  const lockerGeos = useMemo(() => {
    const doors = [-0.148, 0.148].map((dx) => ({ p: [dx, 0.31, 0.058] as [number, number, number], s: [0.27, 0.54, 0.012] as [number, number, number], rad: 0.008 }))
    const handles = [-0.03, 0.03].map((dx) => ({ p: [dx, 0.36, 0.068] as [number, number, number], s: [0.012, 0.06, 0.014] as [number, number, number], rad: 0.005 }))
    return { doors: mergedRBoxes(doors), handles: mergedRBoxes(handles) }
  }, [])
  useDisposeOnUnmount(lockerGeos.doors, lockerGeos.handles)
  return (
    <group>
      {/* +Z 侧候乘座椅：面向厅内（-Z），落在装具层为座椅预留的 2.5~2.78 空档 */}
      {bench(2.63, 1.09, 0.3, 1)}
      {/* -Z 侧储物柜：双门 + 亮橙把手（暖白柜体），落在厅远端电梯墙角（装具层预留的 3.2~3.8 空档） */}
      <group name="station-hall-locker" position={[3.3, FLOOR, -1.72]}>
        <RBox size={[0.6, 0.62, 0.11]} radius={0.02} position={[0, 0.31, 0]}>
          <meshStandardMaterial {...frosted(ASTRO.warmWhite)} />
        </RBox>
        {/* 两片柜门（比柜体略浅，合 1 mesh）+ 门把手（合 1 mesh）：否则整块白板读成「冰箱」 */}
        <mesh name="station-hall-locker-doors" geometry={lockerGeos.doors} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted('#d3d8dd', { roughness: 0.5 })} />
        </mesh>
        <mesh name="station-hall-locker-handles" geometry={lockerGeos.handles} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.2, roughness: 0.5 })} />
        </mesh>
        <mesh position={[0, 0.58, 0.061]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.3, 0.024]} />
          <meshStandardMaterial {...resin(ASTRO.honey, 0.8)} />
        </mesh>
      </group>
      {/* 顶灯 ×2：到站厅太暗，补两块发光天花（pointLight 已有，缺可见灯面） */}
      {[2.05, 3.05].map((x) => (
        <mesh key={x} name={`station-hall-lamp-${x}`} position={[x, 2.46, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.62, 0.34]} />
          <meshBasicMaterial color="#fff4e2" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* 地面导视：电梯 → 气闸的青色引导线（偏 -Z 走，不压在出生轴线上）；贴在 y=0.152 地板面上 */}
      <mesh name="station-hall-guide" position={[2.05, FLOOR + 0.002, -0.62]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <planeGeometry args={[2.5, 0.035]} />
        <meshBasicMaterial color={ASTRO.teal} transparent opacity={0.32} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 灭火器：连廊侧壁（亮橙瓶+柔灰管） */}
      <group name="station-link-extinguisher" position={[0.3, 0, -0.85]}>
        <mesh position={[0, 0.2, 0]} raycast={RAYCAST_OFF}>
          <cylinderGeometry args={[0.024, 0.024, 0.13, 12]} />
          <meshStandardMaterial {...frosted(ASTRO.orange, { metalness: 0.2, roughness: 0.5 })} />
        </mesh>
        <mesh position={[0, 0.275, 0]} raycast={RAYCAST_OFF}>
          <boxGeometry args={[0.02, 0.024, 0.02]} />
          <meshStandardMaterial {...frosted(ASTRO.softGrey, { metalness: 0.5, roughness: 0.4 })} />
        </mesh>
        <mesh position={[0.02, 0.24, 0]} rotation={[0, 0, -0.5]} raycast={RAYCAST_OFF}>
          <cylinderGeometry args={[0.005, 0.005, 0.07, 6]} />
          <meshStandardMaterial color={ASTRO.navy} roughness={0.6} />
        </mesh>
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// 根组件
// ---------------------------------------------------------------------------

// 白甲内衬是一层 3.53…3.60 的薄壳：环廊一侧看到的是 3.60 面。
// 玻璃/立柱压在 3.585（比墙面退 5 cm，像嵌在窗口里），
// 扶手与踢脚压在 3.605（略凸出墙面，读成能扶的实心件）。
const RAIL_R = 3.585
const RAIL_RO = 3.605
const RAIL_Y0 = 0.42
const RAIL_Y1 = 0.70
const RAIL_H = RAIL_Y1 - RAIL_Y0
const RAIL_YM = (RAIL_Y0 + RAIL_Y1) / 2
const RAIL_MAT = { color: '#c3ccd6', metalness: 0.28, roughness: 0.55, emissive: '#5d6875', emissiveIntensity: 0.35 }

/** 护栏金属件合并几何：2 道扶手环 + 腰线环 + 24 立柱 + 24 分格肋（阶段 CA：52 mesh → 2） */
function buildAtriumRailGeo(): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  const addRing = (radius: number, tube: number, seg: number, y: number) => {
    const g = new THREE.TorusGeometry(radius, tube, seg, 120)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y, 0)
    geos.push(g)
  }
  addRing(RAIL_RO, 0.021, 6, RAIL_Y0 + 0.012) // rail-cap
  addRing(RAIL_R + 0.006, 0.013, 6, RAIL_Y1) // rail-top
  addRing(RAIL_RO, 0.009, 5, 0.285) // belt
  const m = new THREE.Matrix4()
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * 2 * i) / 24
    const post = new THREE.BoxGeometry(0.02, RAIL_H, 0.05)
    m.makeRotationY(-a).setPosition(Math.cos(a) * RAIL_R, RAIL_YM, Math.sin(a) * RAIL_R)
    post.applyMatrix4(m)
    geos.push(post)
    const b = a + Math.PI / 24
    const rib = new THREE.BoxGeometry(0.028, 0.23, 0.012)
    m.makeRotationY(-b).setPosition(Math.cos(b) * RAIL_RO, 0.285, Math.sin(b) * RAIL_RO)
    rib.applyMatrix4(m)
    geos.push(rib)
  }
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

export /**
 * §245 中庭护栏：内筒白甲在 y 0.42 以上被着色器切开（见 StationModel.innerOpen），
 * 这里补 0.42…0.70 的一段玻璃 + 顶部扶手 + 竖向分格，让切口读成「设计好的栏杆」，
 * 与 GLB 自带的内筒玻璃带（0.68 起）对接。行走域 r≥4.05，够不到，无需碰撞。
 */
function AtriumRailing() {
  // 阶段 CA：49 根扶手/立柱/分格肋/腰线（原先每根各自内联材质 = 52 材质 / 52 几何）合并为 1 个几何 + 1 材质
  const railGeo = useMemo(buildAtriumRailGeo, [])
  useDisposeOnUnmount(railGeo)
  return (
    <group name="station-atrium-railing" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      <mesh name="station-atrium-glass" position={[0, RAIL_YM, 0]} raycast={RAYCAST_OFF}>
        <cylinderGeometry args={[RAIL_R, RAIL_R, RAIL_H, 96, 1, true]} />
        <meshPhysicalMaterial
          color="#d7ecff"
          roughness={0.06}
          metalness={0}
          transparent
          opacity={0.08}
          emissive="#d7ecff"
          emissiveIntensity={0.03}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh name="station-atrium-rail" geometry={railGeo} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...RAIL_MAT} />
      </mesh>
    </group>
  )
}

/**
 * §269 中庭内筒立面：把「一整圈白墙」升级为可读的舱段立面。
 * 24 道竖向结构肋 + 三道水平缝 + 六块环形舱段信息屏，全部贴在 r≈3.6 的内筒外侧，
 * 不参与碰撞、不改变行走域；屏幕用自发光贴图，站在环廊正对时不再是一面空白。
 */
const PANEL_W = 320
const PANEL_H = 480
const ATLAS_COLS = 4
const ATLAS_ROWS = 2

/** 单块舱段屏画法（320×480 用户坐标；图集里通过 translate 平移后逐格调用） */
function drawAtriumPanel(ctx: CanvasRenderingContext2D, index: number) {
  const bg = ctx.createLinearGradient(0, 0, 0, 480)
  bg.addColorStop(0, '#0a1824')
  bg.addColorStop(1, '#040b12')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 320, 480)
  // 细网格
  ctx.strokeStyle = 'rgba(84,190,220,0.12)'
  ctx.lineWidth = 1
  for (let x = 0; x <= 320; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 480); ctx.stroke() }
  for (let y = 0; y <= 480; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(320, y); ctx.stroke() }
  // 地球弧：每块屏都带一点「窗外地球」，六块连起来像环幕
  const ex = 160 + Math.sin(index * 1.7) * 74
  const ey = 372
  const er = 112
  const atm = ctx.createRadialGradient(ex, ey, er * 0.78, ex, ey, er * 1.28)
  atm.addColorStop(0, 'rgba(82,190,255,0)')
  atm.addColorStop(0.62, 'rgba(82,190,255,0.34)')
  atm.addColorStop(1, 'rgba(82,190,255,0)')
  ctx.fillStyle = atm
  ctx.beginPath(); ctx.arc(ex, ey, er * 1.28, 0, Math.PI * 2); ctx.fill()
  const globe = ctx.createRadialGradient(ex - 38, ey - 44, 12, ex, ey, er)
  globe.addColorStop(0, '#2d7fba')
  globe.addColorStop(0.55, '#14496f')
  globe.addColorStop(1, '#061a2c')
  ctx.fillStyle = globe
  ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = 'rgba(146,228,255,0.6)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.arc(ex, ey, er, 0, Math.PI * 2); ctx.stroke()
  // 顶部标题条
  ctx.fillStyle = 'rgba(127,216,255,0.9)'
  ctx.fillRect(24, 28, 4, 42)
  ctx.fillStyle = '#cfefff'
  ctx.font = '600 22px "Microsoft YaHei", sans-serif'
  ctx.fillText('领航员方舟', 42, 46)
  ctx.fillStyle = '#6fd0e8'
  ctx.font = '11px "Consolas", monospace'
  ctx.fillText(`RING HABITAT 0${(index % 3) + 1} · SECTOR ${String.fromCharCode(65 + index)}`, 42, 66)
  // 中部数据
  const rows = [
    ['O2', '20.9 %'],
    ['PWR', '96.4 %'],
    ['CREW', '12 / 18'],
    ['SPIN', '0.28 RPM'],
  ]
  rows.forEach(([k, v], i) => {
    const y = 108 + i * 36
    ctx.fillStyle = '#5d8fa6'
    ctx.font = '11px "Consolas", monospace'
    ctx.fillText(k, 28, y)
    ctx.fillStyle = i === 0 ? '#9fe8ff' : '#d7e9f2'
    ctx.font = '600 20px "Consolas", monospace'
    ctx.fillText(v, 92, y + 2)
  })
  // 右侧状态柱
  ctx.fillStyle = 'rgba(217,98,44,0.85)'
  ctx.fillRect(276, 96, 3, 130)
  ctx.fillStyle = 'rgba(127,216,255,0.55)'
  for (let i = 0; i < 8; i++) {
    const h = 8 + ((index * 7 + i * 13) % 20)
    ctx.fillRect(288, 214 - i * 15 - h, 10, h)
  }
  // 底部滚动条
  ctx.fillStyle = 'rgba(127,216,255,0.1)'
  ctx.fillRect(24, 434, 272, 18)
  ctx.fillStyle = '#6fd0e8'
  ctx.font = '10px "Consolas", monospace'
  ctx.fillText('DOCK A SECURED · GRAV 0.38G · T+1D · UEG NAVIGATOR ARK', 30, 447)
}

/** 阶段 CA：8 块舱段屏贴图合成 1 张 4×2 图集（每格 320×480），屏面 8 mesh / 8 材质 / 8 贴图 → 1 套 */
function makeAtriumPanelAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = PANEL_W * ATLAS_COLS
  c.height = PANEL_H * ATLAS_ROWS
  const ctx = c.getContext('2d')!
  for (let i = 0; i < ATLAS_COLS * ATLAS_ROWS; i++) {
    ctx.save()
    ctx.translate((i % ATLAS_COLS) * PANEL_W, Math.floor(i / ATLAS_COLS) * PANEL_H)
    drawAtriumPanel(ctx, i)
    ctx.restore()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** §274 核心数据脊：0°/22.5° 两块端屏之间原本露出一条暗缝，
 *  把这条缝做成有框的核心舱，中间插一根竖向数据脊，暗柱不再像被劈开的墙。 */
function makeAtriumSpineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 640
  const ctx = c.getContext('2d')!
  const bg = ctx.createLinearGradient(0, 0, 0, 640)
  bg.addColorStop(0, '#07151f')
  bg.addColorStop(0.5, '#0a1c28')
  bg.addColorStop(1, '#050d14')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 160, 640)

  // 上下橙色端帽
  ctx.fillStyle = 'rgba(217,98,44,0.9)'
  ctx.fillRect(10, 8, 140, 5)
  ctx.fillRect(10, 627, 140, 5)
  // 竖向母线
  ctx.fillStyle = 'rgba(127,216,255,0.5)'
  ctx.fillRect(14, 20, 2, 600)
  ctx.fillRect(144, 20, 2, 600)
  ctx.fillStyle = 'rgba(127,216,255,0.16)'
  for (let y = 24; y < 616; y += 8) ctx.fillRect(18, y, 124, 1)
  // 侧边刻度
  ctx.fillStyle = 'rgba(127,216,255,0.55)'
  for (let i = 0; i < 22; i += 1) {
    const y = 34 + i * 26
    ctx.fillRect(18, y, i % 5 === 0 ? 14 : 8, 2)
    ctx.fillRect(142 - (i % 5 === 0 ? 14 : 8), y, i % 5 === 0 ? 14 : 8, 2)
  }
  // 竖向标题
  ctx.save()
  ctx.translate(80, 320)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#dff7ff'
  ctx.font = '700 22px "Consolas", monospace'
  ctx.fillText('CORE SPINE', 0, -14)
  ctx.fillStyle = 'rgba(127,216,255,0.9)'
  ctx.font = '600 12px "Consolas", monospace'
  ctx.fillText('DATA BUS A/B  ·  UEG NAVIGATOR ARK', 0, 12)
  ctx.fillStyle = 'rgba(217,98,44,0.85)'
  ctx.font = '600 11px "Consolas", monospace'
  ctx.fillText('MAGLEV SYNC  ·  0.28 RPM', 0, 32)
  ctx.restore()

  // 中央能量槽与状态块
  ctx.fillStyle = 'rgba(127,216,255,0.8)'
  ctx.fillRect(76, 48, 8, 210)
  ctx.fillStyle = 'rgba(127,216,255,0.25)'
  ctx.fillRect(73, 48, 14, 210)
  ctx.fillStyle = 'rgba(217,98,44,0.8)'
  ctx.fillRect(76, 300, 8, 84)
  ctx.fillStyle = 'rgba(127,216,255,0.9)'
  for (let i = 0; i < 6; i += 1) ctx.fillRect(28, 430 + i * 22, 14 + (i % 3) * 8, 4)
  for (let i = 0; i < 6; i += 1) ctx.fillRect(118 - (i % 3) * 8, 430 + i * 22, 14 + (i % 3) * 8, 4)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const ATRIUM_METAL = { color: '#aab6c2', metalness: 0.45, roughness: 0.42 }
const ATRIUM_DARK = { color: '#2c3844', metalness: 0.55, roughness: 0.36 }
const ATRIUM_SCREEN_ANGLES = [0, 180, 22.5, 82.5, 142.5, 202.5, 262.5, 322.5]
const ATRIUM_SPINE_A = (11.25 * Math.PI) / 180

function mergeAndDispose(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(geos, false)
  geos.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

/** 24 块舱板 → 按浅灰/深灰两色各 1 个合并几何（逐块保持原摆放矩阵；7.5° 核心侧那块只到 y1.40） */
function buildAtriumPanels(even: boolean): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  for (let i = 0; i < 24; i++) {
    if ((i % 2 === 0) !== even) continue
    const a = ((i + 0.5) * Math.PI * 2) / 24
    const coreSide = i === 0
    const g = new THREE.BoxGeometry(0.58, coreSide ? 0.55 : 1.22, 0.016)
    m.makeRotationY(Math.PI / 2 - a).setPosition(Math.cos(a) * 3.602, coreSide ? 1.125 : 1.46, Math.sin(a) * 3.602)
    g.applyMatrix4(m)
    geos.push(g)
  }
  return mergeAndDispose(geos)
}

/** 竖向结构肋 ×24 → 1 个合并几何（15° 竖肋落在核心窗内 → 同样只保留到 y1.40） */
function buildAtriumRibs(): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4()
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * 2 * i) / 24
    const coreRib = i === 1
    const g = new THREE.BoxGeometry(0.042, coreRib ? 0.55 : 1.52, 0.034)
    m.makeRotationY(Math.PI / 2 - a).setPosition(Math.cos(a) * 3.605, coreRib ? 1.125 : 1.48, Math.sin(a) * 3.605)
    g.applyMatrix4(m)
    geos.push(g)
  }
  return mergeAndDispose(geos)
}

/** 三道水平缝 → 1 个合并几何 */
function buildAtriumSeams(): THREE.BufferGeometry {
  const geos = [0.98, 1.56, 2.12].map((y) => {
    const g = new THREE.TorusGeometry(3.605, 0.012, 5, 96)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y, 0)
    return g
  })
  return mergeAndDispose(geos)
}

/** 八块舱段屏（6 块错位 + 0°/180° 端屏）→ 暗框 1 / 橙条 1 / 屏面（4×2 图集 UV 分格）1 */
function buildAtriumScreens(): { frames: THREE.BufferGeometry; bars: THREE.BufferGeometry; planes: THREE.BufferGeometry } {
  const frames: THREE.BufferGeometry[] = []
  const bars: THREE.BufferGeometry[] = []
  const planes: THREE.BufferGeometry[] = []
  const AW = PANEL_W * ATLAS_COLS
  const AH = PANEL_H * ATLAS_ROWS
  const INSET = 2
  for (let i = 0; i < ATRIUM_SCREEN_ANGLES.length; i++) {
    const a = (ATRIUM_SCREEN_ANGLES[i] * Math.PI) / 180
    const m = new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(Math.cos(a) * 3.614, 1.46, Math.sin(a) * 3.614)
    const frame = new THREE.BoxGeometry(0.68, 1.0, 0.035)
    frame.translate(0, 0, -0.018)
    frame.applyMatrix4(m)
    frames.push(frame)
    // 屏幕下沿的橙色状态条
    const bar = new THREE.BoxGeometry(0.6, 0.018, 0.012)
    bar.translate(0, -0.47, 0.02)
    bar.applyMatrix4(m)
    bars.push(bar)
    const plane = new THREE.PlaneGeometry(0.6, 0.92)
    const col = i % ATLAS_COLS
    const row = Math.floor(i / ATLAS_COLS)
    const u0 = (col * PANEL_W + INSET) / AW
    const u1 = ((col + 1) * PANEL_W - INSET) / AW
    // CanvasTexture 默认 flipY：图集像素行自上而下，v=1 对应画布顶边
    const vTop = 1 - (row * PANEL_H + INSET) / AH
    const vBot = 1 - ((row + 1) * PANEL_H - INSET) / AH
    const uv = plane.attributes.uv as THREE.BufferAttribute
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), vBot + uv.getY(k) * (vTop - vBot))
    }
    uv.needsUpdate = true
    plane.translate(0, 0, 0.006)
    plane.applyMatrix4(m)
    planes.push(plane)
  }
  return { frames: mergeAndDispose(frames), bars: mergeAndDispose(bars), planes: mergeAndDispose(planes) }
}

/** 给几何写入纯色顶点色（加色细件合并时用 rgb×gain 等价替代各自的 color × opacity） */
function paintFlat(geo: THREE.BufferGeometry, hex: string, gain: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex).multiplyScalar(gain)
  const n = geo.attributes.position.count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geo
}

/** §274 核心舱框 + 数据脊的金属帽 / 暗色立挺 / 横挺 / 发光细件（局部坐标；组变换在 JSX 上） */
function buildAtriumSpine() {
  const caps: THREE.BufferGeometry[] = []
  for (const side of [1, -1]) {
    const g = new THREE.BoxGeometry(0.86, 0.055, 0.07)
    g.translate(0, side * 0.62, 0)
    caps.push(g)
  }
  const dark: THREE.BufferGeometry[] = []
  for (const side of [1, -1]) {
    const g = new THREE.BoxGeometry(0.04, 1.2, 0.07)
    g.translate(side * 0.41, 0, 0)
    dark.push(g)
  }
  // 右侧细中挺并入暗色组
  const mullion = new THREE.BoxGeometry(0.026, 1.16, 0.035)
  mullion.translate(0.3, 0, 0.03)
  dark.push(mullion)
  const cross = [1, -1].map((side) => {
    const g = new THREE.BoxGeometry(0.82, 0.016, 0.035)
    g.translate(0, side * 0.3, 0.03)
    return g
  })
  // 清玻反光斜条 ×3 + 两根竖向发光细条 → 1 个顶点色加色几何：统一 α=0.8，斜条顶点色 ×(o/0.8) 保持 color×opacity 不变
  const glow: THREE.BufferGeometry[] = []
  for (const gs of [
    { x: -0.24, w: 0.016, o: 0.09, rot: 0.34 },
    { x: -0.02, w: 0.026, o: 0.06, rot: 0.4 },
    { x: 0.2, w: 0.012, o: 0.08, rot: 0.3 },
  ]) {
    const g = paintFlat(new THREE.PlaneGeometry(gs.w, 1.12), '#bfeaff', gs.o / 0.8)
    g.rotateZ(gs.rot)
    g.translate(gs.x, 0, 0.001)
    glow.push(g)
  }
  const stripA = paintFlat(new THREE.PlaneGeometry(0.007, 1.1), '#9fe9ff', 1)
  stripA.translate(-0.17, 0, 0.045)
  glow.push(stripA)
  const stripB = paintFlat(new THREE.PlaneGeometry(0.006, 1.1), '#d9622c', 1)
  stripB.translate(0.313, 0, 0.045)
  glow.push(stripB)
  return { caps: mergeAndDispose(caps), dark: mergeAndDispose(dark), cross: mergeAndDispose(cross), glow: mergeAndDispose(glow) }
}

export function AtriumCoreDressing() {
  const panelAtlas = useMemo(makeAtriumPanelAtlas, [])
  const spineTex = useMemo(makeAtriumSpineTexture, [])
  useEffect(() => () => {
    panelAtlas.dispose()
    spineTex.dispose()
  }, [panelAtlas, spineTex])
  // 阶段 CA：90 mesh / 90 材质 / 90 几何 / 9 贴图 → 13 mesh / 13 材质 / 2 贴图（材质参数与摆放矩阵逐项保持原值）
  const geos = useMemo(
    () => ({
      panelsA: buildAtriumPanels(true),
      panelsB: buildAtriumPanels(false),
      ribs: buildAtriumRibs(),
      seams: buildAtriumSeams(),
      ...buildAtriumScreens(),
      spine: buildAtriumSpine(),
    }),
    [],
  )
  useDisposeOnUnmount(
    geos.panelsA, geos.panelsB, geos.ribs, geos.seams, geos.frames, geos.bars, geos.planes,
    geos.spine.caps, geos.spine.dark, geos.spine.cross, geos.spine.glow,
  )
  return (
    <group name="station-atrium-core-dressing" position={[STATION_RING.cx, 0, STATION_RING.cz]}>
      {/* 内筒壁板：24 块浅灰/深灰交替的嵌入式舱板 → 两色各 1 个合并网格 */}
      <mesh name="station-atrium-panels-a" geometry={geos.panelsA} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#9aa8b4" metalness={0.38} roughness={0.54} />
      </mesh>
      <mesh name="station-atrium-panels-b" geometry={geos.panelsB} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color="#b2bdc7" metalness={0.38} roughness={0.54} />
      </mesh>
      {/* 竖向结构肋 ×24 → 1；三道水平缝 → 1 */}
      <mesh name="station-atrium-ribs" geometry={geos.ribs} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...ATRIUM_METAL} />
      </mesh>
      <mesh name="station-atrium-seams" geometry={geos.seams} raycast={RAYCAST_OFF}>
        <meshStandardMaterial color={ATRIUM_METAL.color} metalness={0.5} roughness={0.5} />
      </mesh>
      {/* 八块舱段屏：暗框 1 + 屏面（4×2 图集）1 + 橙色状态条 1 */}
      <mesh name="station-atrium-screen-frames" geometry={geos.frames} raycast={RAYCAST_OFF}>
        <meshStandardMaterial {...ATRIUM_DARK} />
      </mesh>
      <mesh name="station-atrium-screens" geometry={geos.planes} raycast={RAYCAST_OFF}>
        <meshBasicMaterial map={panelAtlas} toneMapped={false} />
      </mesh>
      <mesh name="station-atrium-screen-bars" geometry={geos.bars} raycast={RAYCAST_OFF}>
        <meshBasicMaterial color="#d9622c" toneMapped={false} />
      </mesh>
      {/* §274 核心舱框 + 数据脊：填住 0°/22.5° 两块端屏之间那条被暗柱撑开的缝 */}
      <group position={[Math.cos(ATRIUM_SPINE_A) * 3.618, 1.40, Math.sin(ATRIUM_SPINE_A) * 3.618]} rotation={[0, Math.PI / 2 - ATRIUM_SPINE_A, 0]}>
        <mesh geometry={geos.spine.caps} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...ATRIUM_METAL} />
        </mesh>
        <mesh geometry={geos.spine.dark} raycast={RAYCAST_OFF}>
          <meshStandardMaterial {...ATRIUM_DARK} />
        </mesh>
        {/* 清玻背板：低镀膜透明玻璃，中央留出透光区看核心环 */}
        <mesh position={[0, 0, -0.002]} name="station-atrium-core-glass" raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.8, 1.16]} />
          <meshBasicMaterial color="#08141d" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh name="station-atrium-core-glow" geometry={geos.spine.glow} raycast={RAYCAST_OFF}>
          <meshBasicMaterial color="#ffffff" vertexColors transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        {/* 左侧数据柱：保留 CORE SPINE 读数，但不挡中央观察窗 */}
        <mesh position={[-0.28, 0, 0.038]} raycast={RAYCAST_OFF}>
          <planeGeometry args={[0.22, 1.16]} />
          <meshBasicMaterial map={spineTex} toneMapped={false} />
        </mesh>
        {/* 上下横挺：窗框结构，给玻璃一个立面节奏 */}
        <mesh geometry={geos.spine.cross} raycast={RAYCAST_OFF}>
          <meshStandardMaterial color={ATRIUM_METAL.color} metalness={0.55} roughness={0.38} />
        </mesh>
      </group>
      {/* 内筒顶部一圈冷光冠，把视线往上收 */}
      <mesh name="station-atrium-crown" position={[0, 2.2, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={RAYCAST_OFF}>
        <torusGeometry args={[3.606, 0.013, 5, 120]} />
        <meshBasicMaterial color="#7fd8ff" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
