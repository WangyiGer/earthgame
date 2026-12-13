/**
 * MovieArks —— 电影级「方舟」建筑（全部为成品 GLB 还原）
 * =================================================================
 * 原文件丢失。这 4 个组件对应《流浪地球》原片里的月球工业设施：
 *   MovieRegolithPrinterArk  月壤打印机组
 *   MovieDampenerBaseArk     月面阻尼器基座
 *   MovieCargoRelayArk       货运中继站
 *   MovieLumenPantheonArk    万神殿（比邻星地标）
 *
 * 每个组件 = GLB 归一化 + 一处功能色发光件，模型空间单位、底面 y=0；
 * 建造期的纵向生长由调用方（Models.tsx 的 phaseInfo）包在外层，这里不管。
 */
import type { ReactElement } from 'react'
import * as THREE from 'three'
import type { ModelProps } from './Models'
import ArkGlb, { ARK_GLB } from './arkGlb'

const ORANGE = '#d9622c'
const TEAL = '#63e6ff'
const GOLD = '#ffcf8a'

/** 通用：一圈贴地的功能色灯环 */
function GroundRing({ color, radius }: { color: string; radius: number }): ReactElement {
  return (
    <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <ringGeometry args={[radius, radius + 0.06, 64]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.28}
        roughness={0.45}
        metalness={0.2}
      />
    </mesh>
  )
}

/* 月壤打印机：暖白机组 + 橙排料环 */
export function MovieRegolithPrinterArk({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-movie-regolith-printer">
      <ArkGlb url={ARK_GLB.regolithPrinter} height={2.6} />
      <GroundRing color={color || ORANGE} radius={1.6} />
    </group>
  )
}

/* 阻尼器基座：橙红警示环 + 顶部细灯 */
export function MovieDampenerBaseArk({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-movie-dampener">
      <ArkGlb url={ARK_GLB.dampenerBase} height={2.2} />
      <GroundRing color={color || ORANGE} radius={1.5} />
      <mesh position={[0, 2.35, 0]} raycast={() => null}>
        <sphereGeometry args={[0.08, 10, 8]} />
        <meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={0.7} />
      </mesh>
    </group>
  )
}

/* 货运中继：青蓝信标 */
export function MovieCargoRelayArk({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-movie-cargo-relay">
      <ArkGlb url={ARK_GLB.cargoRelay} height={3.4} />
      <GroundRing color={color || TEAL} radius={1.9} />
      {/* 中继天线：塔顶的一根细桅 */}
      <mesh position={[0, 3.7, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.04, 0.07, 0.7, 6]} />
        <meshStandardMaterial color="#39424c" roughness={0.5} metalness={0.7} />
      </mesh>
    </group>
  )
}

/* 万神殿：金色礼光 + 环形基座 */
export function MovieLumenPantheonArk({ color }: ModelProps): ReactElement {
  return (
    <group name="ark-movie-lumen-pantheon">
      <ArkGlb url={ARK_GLB.lumenPantheon} height={5.2} />
      <GroundRing color={color || GOLD} radius={2.6} />
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[2.75, 2.85, 72]} />
        <meshStandardMaterial color="#c6ccd3" roughness={0.6} metalness={0.35} />
      </mesh>
      {/* 顶灯：一条朝向天空的细光束，读作"礼光" */}
      <mesh position={[0, 5.3, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.05, 0.16, 0.5, 12, 1, true]} />
        <meshStandardMaterial
          color={GOLD}
          emissive={GOLD}
          emissiveIntensity={0.9}
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}
