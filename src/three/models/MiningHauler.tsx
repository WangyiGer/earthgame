/**
 * MiningHauler —— 自动运矿车（代码原生，非 GLB）
 * =================================================================
 * 原文件丢失。LunaMiningDistrict 每帧把车放到 CARRIER_PATH 上，
 * 车体局部 +Z 为车头方向，矿斗挂在 z ≈ -1.55（由调用方另加），
 * 因此本组件只造"底盘 + 驾驶室 + 六轮 + 灯"。
 *
 * 世界尺度按月面 1:1 米制：车长 ~5.2 m、宽 ~2.6 m、轮径 1.5 m。
 * rolling 为 true 时按 rollSpeed 转轮；静止时轮子不动但转向灯仍闪。
 *
 * 阶段 BA（试玩修复）· 外观升级
 * ----------------------------------------------------------------
 * 试玩第一人称里这台车原本是一整块「纯白盒子 + 棕色多面体矿块」，
 * 与旁边带 PBR 贴图的轮斗挖掘机 / 储运站放在一起像占位白模。本次补：
 *   · 双色涂装：底漆浅灰 + 侧腰深色警示带 + 车头/车尾橙色斜纹保险杠；
 *   · 驾驶室：防滚架（4 立柱 + 顶部纵梁 / 横梁）、侧窗条、A 柱后视镜、
 *     排气管 ×2、侧梯踏步、车顶灯排（琥珀 + 白）；
 *   · 矿斗：四面挡板围成敞口斗（矿块由调用方挂在斗内 y 2.35）；
 *   · 行走部：每轮外侧轮毂盖 + 轮拱挡泥板；
 *   · 车尾：红色尾灯 ×2 + 橙色反光条。
 * 几何总量仍控制在 ~70 个低面数 mesh 内（6 辆车同屏不到 450 个 draw-less 小件，
 * 远低于 1 辆 GLB 展品），不引入新贴图。
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const ARMOR = '#c6ccd3'
const ARMOR_DARK = '#8e969f'
const DARK = '#2b3640'
const STEEL = '#59636e'
const ORANGE = '#d9622c'
const GLASS = '#9fd9ef'

export default function MiningHauler({
  rolling = true,
  rollSpeed = 2.2,
}: {
  rolling?: boolean
  rollSpeed?: number
}) {
  const wheels = useRef<(THREE.Mesh | null)[]>([])
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
  const chassis = useRef<THREE.Group>(null)
  const wheelGeo = useMemo(() => new THREE.CylinderGeometry(0.75, 0.75, 0.42, 14), [])
  const hubGeo = useMemo(() => new THREE.CylinderGeometry(0.3, 0.34, 0.08, 10), [])

  useFrame((state, dt) => {
    if (rolling) {
      const step = rollSpeed * dt
      for (const w of wheels.current) if (w) w.rotation.x += step
    }
    if (beacon.current) {
      beacon.current.emissiveIntensity = 0.4 + Math.sin(state.clock.elapsedTime * 3.2) * 0.3
    }
    // 悬挂轻微颠簸，让车"有重量"
    if (chassis.current) {
      chassis.current.position.y = 0.06 + Math.sin(state.clock.elapsedTime * 2.1) * 0.012
    }
  })

  const wheelZ = [-1.65, 0, 1.65]

  return (
    <group name="mining-hauler">
      <group ref={chassis}>
        {/* ============ 底盘 ============ */}
        <mesh position={[0, 0.78, 0]} castShadow raycast={() => null}>
          <boxGeometry args={[2.3, 0.28, 4.4]} />
          <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.55} />
        </mesh>
        {/* 底盘两侧裙板（把大梁与轮轴之间的空隙封住，侧面不再露空） */}
        <mesh position={[0, 0.72, 0]} castShadow raycast={() => null}>
          <boxGeometry args={[2.36, 0.18, 3.0]} />
          <meshStandardMaterial color={STEEL} roughness={0.55} metalness={0.6} />
        </mesh>
        {/* 前保险杠 + 橙色斜纹板 */}
        <mesh position={[0, 0.72, 2.44]} castShadow raycast={() => null}>
          <boxGeometry args={[2.5, 0.34, 0.24]} />
          <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
        </mesh>
        <mesh position={[0, 0.72, 2.57]} raycast={() => null}>
          <boxGeometry args={[2.2, 0.16, 0.03]} />
          <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.3} />
        </mesh>
        {/* 后保险杠 + 反光条 + 尾灯 */}
        <mesh position={[0, 0.72, -2.44]} castShadow raycast={() => null}>
          <boxGeometry args={[2.5, 0.34, 0.24]} />
          <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
        </mesh>
        <mesh position={[0, 0.72, -2.57]} raycast={() => null}>
          <boxGeometry args={[2.2, 0.16, 0.03]} />
          <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.3} />
        </mesh>
        {[-0.84, 0.84].map((x, i) => (
          <mesh key={`tail-${i}`} position={[x, 1.0, -2.47]} raycast={() => null}>
            <boxGeometry args={[0.34, 0.16, 0.06]} />
            <meshStandardMaterial color="#ff5a3c" emissive="#ff3b1f" emissiveIntensity={0.85} roughness={0.4} />
          </mesh>
        ))}

        {/* ============ 驾驶室（车头 +Z 一侧） ============ */}
        <mesh position={[0, 1.55, 1.5]} castShadow raycast={() => null}>
          <boxGeometry args={[2.2, 1.25, 1.5]} />
          <meshStandardMaterial color={ARMOR} roughness={0.72} metalness={0.28} />
        </mesh>
        {/* 侧腰深色警示带 ×2（左右） */}
        {[-1.115, 1.115].map((x, i) => (
          <mesh key={`stripe-${i}`} position={[x, 1.3, 1.5]} raycast={() => null}>
            <boxGeometry args={[0.03, 0.2, 1.5]} />
            <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.35} />
          </mesh>
        ))}
        {/* 侧窗（左右各一，贴在外侧） */}
        {[-1.108, 1.108].map((x, i) => (
          <mesh key={`sidewin-${i}`} position={[x, 1.8, 1.74]} raycast={() => null}>
            <boxGeometry args={[0.02, 0.42, 0.62]} />
            <meshStandardMaterial color={GLASS} roughness={0.18} metalness={0.15} transparent opacity={0.55} />
          </mesh>
        ))}
        {/* 前风挡（略后倾） */}
        <mesh position={[0, 1.74, 2.265]} rotation={[-0.1, 0, 0]} raycast={() => null}>
          <planeGeometry args={[1.9, 0.66]} />
          <meshStandardMaterial color={GLASS} roughness={0.18} metalness={0.15} transparent opacity={0.65} />
        </mesh>
        {/* 风挡雨眉 */}
        <mesh position={[0, 2.13, 2.3]} raycast={() => null}>
          <boxGeometry args={[2.24, 0.08, 0.22]} />
          <meshStandardMaterial color={DARK} roughness={0.55} metalness={0.5} />
        </mesh>
        {/* 橙色腰线（整圈） */}
        <mesh position={[0, 1.05, 1.5]} raycast={() => null}>
          <boxGeometry args={[2.24, 0.12, 1.54]} />
          <meshStandardMaterial color={ORANGE} roughness={0.55} metalness={0.3} />
        </mesh>
        {/* 轮拱挡泥板：前轮上方 */}
        {[-1.2, 1.2].map((x, i) => (
          <mesh key={`fender-${i}`} position={[x, 1.56, 1.66]} castShadow raycast={() => null}>
            <boxGeometry args={[0.52, 0.1, 1.5]} />
            <meshStandardMaterial color={ARMOR_DARK} roughness={0.7} metalness={0.35} />
          </mesh>
        ))}
        {/* 防滚架：4 立柱 + 顶部纵梁 ×2 + 横梁 ×2 */}
        {[-0.92, 0.92].map((x, i) => (
          <mesh key={`post-${i}`} position={[x, 2.32, 0.86]} raycast={() => null}>
            <cylinderGeometry args={[0.045, 0.045, 0.34, 6]} />
            <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
          </mesh>
        ))}
        {[-0.92, 0.92].map((x, i) => (
          <mesh key={`post-f-${i}`} position={[x, 2.32, 2.02]} raycast={() => null}>
            <cylinderGeometry args={[0.045, 0.045, 0.34, 6]} />
            <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
          </mesh>
        ))}
        {[-0.92, 0.92].map((x, i) => (
          <mesh key={`rail-${i}`} position={[x, 2.48, 1.44]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.045, 0.045, 1.3, 6]} />
            <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.65} />
          </mesh>
        ))}
        {[1.0, 1.5, 1.95].map((z, i) => (
          <mesh key={`cross-${i}`} position={[0, 2.48, z]} rotation={[0, 0, Math.PI / 2]} raycast={() => null}>
            <cylinderGeometry args={[0.04, 0.04, 1.88, 6]} />
            <meshStandardMaterial color={STEEL} roughness={0.5} metalness={0.6} />
          </mesh>
        ))}
        {/* 车顶工作灯条（白）+ 琥珀信标 */}
        <mesh position={[0, 2.34, 2.06]} raycast={() => null}>
          <boxGeometry args={[1.3, 0.08, 0.1]} />
          <meshStandardMaterial color="#fff6dd" emissive="#ffedc2" emissiveIntensity={0.8} />
        </mesh>
        <mesh position={[0, 2.26, 1.24]} raycast={() => null}>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 10]} />
          <meshStandardMaterial ref={beacon} color={ORANGE} emissive={ORANGE} emissiveIntensity={0.6} />
        </mesh>
        {/* 前大灯 ×2 + 灯罩 */}
        {[-0.78, 0.78].map((x, i) => (
          <group key={`head-${i}`} position={[x, 1.62, 2.28]}>
            <mesh raycast={() => null}>
              <boxGeometry args={[0.3, 0.2, 0.08]} />
              <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.6} />
            </mesh>
            <mesh position={[0, 0, 0.045]} raycast={() => null}>
              <boxGeometry args={[0.24, 0.14, 0.02]} />
              <meshStandardMaterial color="#fff6dd" emissive="#ffedc2" emissiveIntensity={0.9} />
            </mesh>
          </group>
        ))}
        {/* 后视镜 ×2 */}
        {[-1.24, 1.24].map((x, i) => (
          <group key={`mirror-${i}`} position={[x, 1.82, 2.18]}>
            <mesh raycast={() => null}>
              <boxGeometry args={[0.03, 0.28, 0.04]} />
              <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.6} />
            </mesh>
            <mesh position={[Math.sign(x) * 0.09, 0.16, 0]} raycast={() => null}>
              <boxGeometry args={[0.14, 0.22, 0.04]} />
              <meshStandardMaterial color={DARK} roughness={0.4} metalness={0.5} />
            </mesh>
          </group>
        ))}
        {/* 排气管 ×2（驾驶室后侧） */}
        {[-0.82, 0.82].map((x, i) => (
          <mesh key={`exhaust-${i}`} position={[x, 1.95, 0.66]} raycast={() => null}>
            <cylinderGeometry args={[0.07, 0.085, 1.0, 8]} />
            <meshStandardMaterial color={STEEL} roughness={0.45} metalness={0.75} />
          </mesh>
        ))}
        {/* 驾驶室侧梯：3 级踏步 */}
        {[1.2, 1.45, 1.7].map((y, i) => (
          <mesh key={`step-${i}`} position={[-1.17, y, 1.28]} raycast={() => null}>
            <boxGeometry args={[0.1, 0.04, 0.46]} />
            <meshStandardMaterial color={STEEL} roughness={0.5} metalness={0.6} />
          </mesh>
        ))}
        {/* 天线 */}
        <mesh position={[-0.9, 2.1, 0.95]} rotation={[0, 0, 0.18]} raycast={() => null}>
          <cylinderGeometry args={[0.025, 0.04, 1.1, 6]} />
          <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.7} />
        </mesh>

        {/* ============ 矿斗：底座 + 四面挡板（敞口，矿块由调用方挂 y 2.35） ============ */}
        <mesh position={[0, 1.28, -1.35]} castShadow raycast={() => null}>
          <boxGeometry args={[2.4, 0.5, 2.0]} />
          <meshStandardMaterial color={ARMOR} roughness={0.8} metalness={0.2} />
        </mesh>
        <mesh position={[0, 1.06, -1.35]} raycast={() => null}>
          <boxGeometry args={[2.44, 0.1, 2.04]} />
          <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.25} />
        </mesh>
        {/* 左右挡板（上沿略外张：两片薄板各倾斜 0.14 rad） */}
        {[-1.12, 1.12].map((x, i) => (
          <mesh key={`bucket-side-${i}`} position={[x, 1.78, -1.35]} rotation={[0, 0, Math.sign(x) * -0.14]} castShadow raycast={() => null}>
            <boxGeometry args={[0.08, 0.56, 1.96]} />
            <meshStandardMaterial color={ARMOR_DARK} roughness={0.75} metalness={0.25} />
          </mesh>
        ))}
        {/* 前挡板（靠驾驶室） + 后闸板 */}
        <mesh position={[0, 1.78, -0.4]} castShadow raycast={() => null}>
          <boxGeometry args={[2.28, 0.56, 0.08]} />
          <meshStandardMaterial color={ARMOR_DARK} roughness={0.75} metalness={0.25} />
        </mesh>
        <mesh position={[0, 1.82, -2.32]} castShadow raycast={() => null}>
          <boxGeometry args={[2.28, 0.64, 0.1]} />
          <meshStandardMaterial color={ARMOR} roughness={0.78} metalness={0.2} />
        </mesh>
        {/* 后闸板加强筋 ×3 */}
        {[-0.72, 0, 0.72].map((x, i) => (
          <mesh key={`rib-${i}`} position={[x, 1.82, -2.385]} raycast={() => null}>
            <boxGeometry args={[0.1, 0.62, 0.06]} />
            <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.45} />
          </mesh>
        ))}
      </group>

      {/* ============ 六轮：三轴 × 双侧，轮轴沿 X ============ */}
      {wheelZ.map((z, row) =>
        [-1.18, 1.18].map((x, side) => (
          <mesh
            key={`${row}-${side}`}
            ref={(m) => {
              wheels.current[row * 2 + side] = m
            }}
            geometry={wheelGeo}
            position={[x, 0.75, z]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
            raycast={() => null}
          >
            <meshStandardMaterial color="#1b2229" roughness={0.9} metalness={0.1} />
          </mesh>
        )),
      )}
      {/* 轮毂盖（不随轮转的静态装饰，贴在每只轮胎外侧） */}
      {wheelZ.map((z, row) =>
        [-1.41, 1.41].map((x, side) => (
          <mesh
            key={`hub-${row}-${side}`}
            geometry={hubGeo}
            position={[x, 0.75, z]}
            rotation={[0, 0, Math.PI / 2]}
            raycast={() => null}
          >
            <meshStandardMaterial color={STEEL} roughness={0.45} metalness={0.7} />
          </mesh>
        )),
      )}
    </group>
  )
}