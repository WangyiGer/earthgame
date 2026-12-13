/**
 * FrontierArks —— 月面 / 比邻星「前沿方舟」系列建筑模型
 * =================================================================
 * 原文件丢失（E 盘坏块）。这 7 个组件是 Models.tsx 挂载表的模型源：
 *   SolarBlanketArkRef / InterceptorBayArkRef / SubstationRelayArkRef /
 *   ProximaBaseArkRef / FusionArrayArkRef / GatewayArk / He3RefineryArk
 *
 * 取舍：有对应 GLB 的直接用（太阳能帆板 / 氦三挖掘机 / 聚变托卡马克 /
 * NASA 门户核心），没有的按 UEG 白橙工业风程序化重建（拦截机库 / 变电中继 /
 * 比邻星基地）。全部为模型空间单位，地面 y=0。
 */
import type { ReactElement } from 'react'
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ModelProps } from './Models'
import ArkGlb, { ARK_GLB } from './arkGlb'

const ARMOR = '#c6ccd3'
const DARK = '#39424c'
const ORANGE = '#d9622c'
const GLASS = '#bfe9ff'
const WARM = '#f7d9a4'

/* ------------------------------------------------------------------ */
/* ① 太阳能帆板阵列                                                     */
/* ------------------------------------------------------------------ */

export function SolarBlanketArkRef({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-solar-blanket">
      <ArkGlb url={ARK_GLB.solarBlanket} height={1.15} />
      {/* 场地边框：把帆板"钉"在地面上，避免看起来是浮着的 */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[1.15, 1.22, 4]} />
        <meshStandardMaterial color={color || ORANGE} roughness={0.7} metalness={0.2} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ② 氦三提炼厂（挖掘机 + 选矿塔）                                       */
/* ------------------------------------------------------------------ */

export function He3RefineryArk({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-he3-refinery">
      <ArkGlb url={ARK_GLB.he3Excavator} height={3.1} />
      {/* 排料筒：从机身侧面伸出的橙管 */}
      <mesh position={[0.95, 1.35, 0.2]} rotation={[0, 0, -0.5]} raycast={() => null} castShadow>
        <cylinderGeometry args={[0.16, 0.2, 1.5, 10]} />
        <meshStandardMaterial color={color || ORANGE} roughness={0.55} metalness={0.35} />
      </mesh>
      <mesh position={[1.42, 2.02, 0.2]} rotation={[0, 0, -1.1]} raycast={() => null}>
        <cylinderGeometry args={[0.2, 0.2, 0.4, 10, 1, true]} />
        <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.7} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ③ 聚变阵列（托卡马克 + 约束环 + 馈线）                                */
/* ------------------------------------------------------------------ */

export function FusionArrayArkRef({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-fusion-array">
      <ArkGlb url={ARK_GLB.fusionTokamak} height={2.1} />
      {/* 外部约束环（橙）+ 四根馈线立柱 */}
      <mesh position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[1.62, 0.07, 8, 48]} />
        <meshStandardMaterial
          color={color || ORANGE}
          emissive={color || ORANGE}
          emissiveIntensity={0.18}
          roughness={0.45}
          metalness={0.4}
        />
      </mesh>
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh key={i} position={[Math.cos(a) * 1.8, 0.55, Math.sin(a) * 1.8]} raycast={() => null} castShadow>
            <boxGeometry args={[0.12, 1.1, 0.12]} />
            <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.5} />
          </mesh>
        )
      })}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ④ 门户（Gateway）核心舱                                             */
/* ------------------------------------------------------------------ */

export function GatewayArk({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-gateway">
      <ArkGlb url={ARK_GLB.gatewayCore} height={2.8} />
      {/* 对接环：一圈冷青灯环，读作"可对接" */}
      <mesh position={[0, 2.55, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[0.62, 0.05, 8, 32]} />
        <meshStandardMaterial
          color={GLASS}
          emissive={color || GLASS}
          emissiveIntensity={0.4}
          roughness={0.3}
          metalness={0.2}
        />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ⑤ 拦截机库（程序化：机棚 + 双导轨 + 三架待发拦截机）                   */
/* ------------------------------------------------------------------ */

function Interceptor({ x, z, yaw }: { x: number; z: number; yaw: number }): ReactElement {
  return (
    <group position={[x, 0.42, z]} rotation={[0, yaw, 0]}>
      {/* 机身：三角翼感用两个锥体拼 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow raycast={() => null}>
        <coneGeometry args={[0.22, 0.9, 6]} />
        <meshStandardMaterial color={ARMOR} roughness={0.55} metalness={0.35} />
      </mesh>
      {/* 座舱盖 */}
      <mesh position={[0, 0.1, -0.1]} castShadow raycast={() => null}>
        <sphereGeometry args={[0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={GLASS} roughness={0.15} metalness={0.1} />
      </mesh>
      {/* 翼尖航行灯 */}
      <mesh position={[0.26, 0, 0.18]} raycast={() => null}>
        <boxGeometry args={[0.06, 0.03, 0.02]} />
        <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={0.8} />
      </mesh>
    </group>
  )
}

export function InterceptorBayArkRef({ color }: ModelProps): ReactElement {
  const beacon = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.emissiveIntensity = 0.35 + Math.sin(clock.elapsedTime * 2.4) * 0.25
  })

  return (
    <group name="ark-interceptor-bay">
      {/* 机棚：半圆拱 + 两侧立柱 */}
      <mesh position={[0, 0, 0]} rotation={[0, 0, 0]} raycast={() => null} castShadow>
        <cylinderGeometry args={[1.55, 1.55, 2.6, 16, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color={ARMOR} roughness={0.8} metalness={0.2} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} receiveShadow>
        <circleGeometry args={[1.55, 24, 0, Math.PI]} />
        <meshStandardMaterial color={DARK} roughness={0.9} metalness={0.1} />
      </mesh>
      {/* 双导轨 */}
      {[-0.62, 0.62].map((z) => (
        <mesh key={z} position={[0, 0.1, z]} raycast={() => null}>
          <boxGeometry args={[2.9, 0.08, 0.16]} />
          <meshStandardMaterial color={ORANGE} roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
      <Interceptor x={-0.8} z={-0.62} yaw={0} />
      <Interceptor x={0} z={0.62} yaw={0} />
      <Interceptor x={0.8} z={-0.62} yaw={0} />
      {/* 棚顶橙色警示灯 */}
      <mesh position={[0, 1.6, 0]} raycast={() => null}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshStandardMaterial ref={beacon} color={color || ORANGE} emissive={color || ORANGE} emissiveIntensity={0.5} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ⑥ 变电中继（程序化：格构塔 + 三横担 + 绝缘子 + 抛物面天线）            */
/* ------------------------------------------------------------------ */

export function SubstationRelayArkRef({ color }: ModelProps): ReactElement {
  const dish = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (dish.current) dish.current.rotation.z = Math.sin(clock.elapsedTime * 0.35) * 0.12
  })

  return (
    <group name="ark-substation-relay">
      {/* 四根主柱向内收的格构塔 */}
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 0.42, 2.1, Math.sin(a) * 0.42]}
            rotation={[Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1]}
            raycast={() => null}
            castShadow
          >
            <boxGeometry args={[0.09, 4.2, 0.09]} />
            <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.55} />
          </mesh>
        )
      })}
      {/* 三横担 + 绝缘子 */}
      {[1.6, 2.6, 3.6].map((y, i) => (
        <group key={y}>
          <mesh position={[0, y, 0]} raycast={() => null} castShadow>
            <boxGeometry args={[2.2 - i * 0.25, 0.08, 0.12]} />
            <meshStandardMaterial color={ARMOR} roughness={0.7} metalness={0.3} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (1.05 - i * 0.12), y - 0.22, 0]} raycast={() => null}>
              <cylinderGeometry args={[0.055, 0.055, 0.34, 8]} />
              <meshStandardMaterial
                color={color || '#ffd166'}
                emissive={color || '#ffd166'}
                emissiveIntensity={0.22}
                roughness={0.4}
              />
            </mesh>
          ))}
        </group>
      ))}
      {/* 抛物面天线 */}
      <group ref={dish} position={[0, 4.3, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null} castShadow>
          <sphereGeometry args={[0.5, 16, 10, 0, Math.PI * 2, 0, 0.9]} />
          <meshStandardMaterial color={ARMOR} roughness={0.7} metalness={0.25} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.16, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.03, 0.03, 0.36, 6]} />
          <meshStandardMaterial color={DARK} roughness={0.6} metalness={0.5} />
        </mesh>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* ⑦ 比邻星基地（程序化：鼓形基座 + 穹顶 + 橙环 + 四腿 + 桅杆）           */
/* ------------------------------------------------------------------ */

export function ProximaBaseArkRef({ color }: ModelProps): ReactElement {
  const ring = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (ring.current) ring.current.emissiveIntensity = 0.2 + Math.sin(clock.elapsedTime * 1.6) * 0.12
  })

  return (
    <group name="ark-proxima-base">
      {/* 鼓形基座 */}
      <mesh position={[0, 0.55, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[1.5, 1.62, 1.1, 24]} />
        <meshStandardMaterial color={ARMOR} roughness={0.78} metalness={0.25} />
      </mesh>
      {/* 橙色环带 */}
      <mesh position={[0, 0.78, 0]} raycast={() => null}>
        <cylinderGeometry args={[1.56, 1.56, 0.16, 24, 1, true]} />
        <meshStandardMaterial
          ref={ring}
          color={color || ORANGE}
          emissive={color || ORANGE}
          emissiveIntensity={0.25}
          roughness={0.5}
          metalness={0.3}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* 穹顶 + 顶部桅杆 */}
      <mesh position={[0, 1.16, 0]} castShadow raycast={() => null}>
        <sphereGeometry args={[1.28, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={ARMOR} roughness={0.72} metalness={0.3} />
      </mesh>
      <mesh position={[0, 2.45, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.05, 0.09, 1.6, 8]} />
        <meshStandardMaterial color={DARK} roughness={0.55} metalness={0.6} />
      </mesh>
      <mesh position={[0, 3.3, 0]} raycast={() => null}>
        <sphereGeometry args={[0.12, 10, 8]} />
        <meshStandardMaterial color={WARM} emissive={WARM} emissiveIntensity={0.7} />
      </mesh>
      {/* 四条支撑腿 */}
      {Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 1.85, 0.34, Math.sin(a) * 1.85]}
            rotation={[0, -a, Math.PI / 2.4]}
            castShadow
            raycast={() => null}
          >
            <boxGeometry args={[0.16, 1.1, 0.16]} />
            <meshStandardMaterial color={DARK} roughness={0.7} metalness={0.35} />
          </mesh>
        )
      })}
      {/* 舷窗带 */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 1.58, 0.5, Math.sin(a) * 1.58]} rotation={[0, -a + Math.PI / 2, 0]} raycast={() => null}>
            <planeGeometry args={[0.22, 0.12]} />
            <meshStandardMaterial
              color={GLASS}
              emissive={GLASS}
              emissiveIntensity={0.35}
              roughness={0.2}
              metalness={0.1}
            />
          </mesh>
        )
      })}
    </group>
  )
}
