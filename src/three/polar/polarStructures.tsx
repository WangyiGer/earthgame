/* eslint-disable react-refresh/only-export-components -- 3D 零件/工具模块：组件与常量函数同文件导出，非 HMR 边界 */
/**
 * 极地前哨 · 极地建筑与陈设：RailCorridor / Tunnel / EnergyPylon / Cable / PrototypeUnit / PrototypeArray / LatticeTower / CommTower / CentralSpire / Wreck / DriftingSnow / PolarLights
 * 自 PolarOutpost.tsx 拆出（2026-12-18），对外经 PolarOutpost.tsx 统一再导出。
 */

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import HiresModel from '../HiresModel'
import { getMistTexture } from '../studio/studioTextures'
import { BlinkDot, mergedBoxes, mergedRods, type BoxSpec } from '../models/Greebles'
import { isSceneClickAllowed } from '../sceneGesture'
import { polarCounts, usePolar } from './polarState'
import type { PrototypeLayout } from './polarKit'
import { ARRAY_CENTER, ARRAY_DECK_RADIUS, CYAN, HighUnit, METAL, METAL_DARK, ORANGE, PROTOTYPE_LAYOUT, SNOW_WHITE, TUNNEL_Z, highAsset, lowAsset } from './polarKit'
import { getSnowDetailMaps, makeSculptedSnowDriftGeo } from '../snowGeometry'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'

export /** 三条平行轨道 + 枕木 + 蓝色引导灯，从镜头脚下延伸到隧道口。 */
function RailCorridor() {
  const geometry = useMemo(() => {
    const specs: BoxSpec[] = []
    // 三条钢轨
    for (const x of [-2.8, 0, 2.8]) {
      specs.push({ p: [x, 0.1, -3], s: [0.2, 0.18, 102] })
    }
    // 轨枕
    for (let i = 0; i < 48; i++) {
      const z = 45 - i * 2.02
      specs.push({ p: [0, 0.025, z], s: [7.4, 0.12, 0.28] })
    }
    // 轨道两侧发光边界
    specs.push({ p: [-4.15, 0.065, -3], s: [0.12, 0.045, 100] })
    specs.push({ p: [4.15, 0.065, -3], s: [0.12, 0.045, 100] })
    return mergedBoxes(specs)
  }, [])

  return (
    <group name="polar-rail-corridor">
      <mesh geometry={geometry} raycast={() => null}>
        <meshStandardMaterial color="#3a4651" metalness={0.68} roughness={0.42} />
      </mesh>
      {/* 蓝色灯带单独用 addtive，避免和钢轨一起被金属反射吃掉 */}
      {[-4.15, 4.15].map((x) => (
        <mesh key={x} position={[x, 0.1, -3]} raycast={() => null}>
          <boxGeometry args={[0.08, 0.04, 100]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      {/* 圆形回车场/轨道枢纽：参考图天底点展开成环的视觉锚点 */}
      <group position={[0, 0, 36]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[6.2, 8.4, 40]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.16} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} raycast={() => null}>
          <circleGeometry args={[6.1, 40]} />
          <meshStandardMaterial color="#647887" metalness={0.45} roughness={0.68} />
        </mesh>
        {/* 雪覆盖的转盘面：不要留成一块纯黑圆洞 */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}>
          <circleGeometry args={[5.7, 40]} />
          <meshStandardMaterial color={SNOW_WHITE} roughness={0.94} metalness={0.02} />
        </mesh>
        {/* 转盘结构：中心枢轴 + 八道径向检修槽，读起来像可旋转的轨道台，而不是空洞 */}
        <mesh position={[0, 0.08, 0]} raycast={() => null}>
          <cylinderGeometry args={[1.15, 1.3, 0.16, 16]} />
          <meshStandardMaterial color="#536774" metalness={0.55} roughness={0.55} />
        </mesh>
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2
          return (
            <mesh key={`seam-${i}`} position={[Math.cos(a) * 3.25, 0.055, Math.sin(a) * 3.25]} rotation={[0, -a, 0]} raycast={() => null}>
              <boxGeometry args={[5.6, 0.05, 0.18]} />
              <meshStandardMaterial color="#6d828e" metalness={0.5} roughness={0.6} />
            </mesh>
          )
        })}
        {/* 边缘不再放独立雪球：远景里会变成漂浮的白药丸 */}
        {Array.from({ length: 16 }).map((_, i) => {
          const a = (i / 16) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 7.3, 0.08, Math.sin(a) * 7.3]} raycast={() => null}>
              <boxGeometry args={[0.7, 0.05, 0.16]} />
              <meshBasicMaterial color={CYAN} transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

export /** 半埋雪坡上的隧道口 + 两扇可开合的闸门。 */
function Tunnel() {
  const open = usePolar((s) => {
    const c = polarCounts(s.links, s.pylons)
    return c.complete
  })
  const leftDoor = useRef<THREE.Group>(null)
  const rightDoor = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  const glow = useRef<THREE.MeshBasicMaterial>(null)
  const snowMaps = useMemo(() => getSnowDetailMaps(), [])
  const driftGeo = useMemo(() => makeSculptedSnowDriftGeo(22, 10, 41), [])
  const snowMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: SNOW_WHITE,
      normalMap: snowMaps?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: snowMaps?.roughnessMap ?? null,
      roughness: snowMaps ? 1.0 : 0.96,
      metalness: 0.02,
    }),
    [snowMaps],
  )
  useDisposeOnUnmount(driftGeo, snowMat)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const target = open ? 5.5 : 0
    if (leftDoor.current) leftDoor.current.position.x = THREE.MathUtils.damp(leftDoor.current.position.x, -target, 3.2, dt)
    if (rightDoor.current) rightDoor.current.position.x = THREE.MathUtils.damp(rightDoor.current.position.x, target, 3.2, dt)
    if (light.current) light.current.intensity = THREE.MathUtils.damp(light.current.intensity, open ? 42 : 6, 3.5, dt)
    if (glow.current) glow.current.opacity = THREE.MathUtils.damp(glow.current.opacity, open ? 0.68 : 0.18, 3.5, dt)
  })

  return (
    <group name="polar-tunnel" position={[0, 0.1, TUNNEL_Z]}>
      {/* 隧道拱圈：半圆 torus，轴线沿 Z */}
      <mesh position={[0, 0, 0]} castShadow={false} raycast={() => null}>
        <torusGeometry args={[7.4, 0.95, 12, 36, Math.PI]} />
        <meshStandardMaterial color={METAL} metalness={0.65} roughness={0.44} />
      </mesh>
      <mesh position={[0, 4.1, 0]} raycast={() => null}>
        <boxGeometry args={[15.8, 1.4, 1.1]} />
        <meshStandardMaterial color="#33414d" metalness={0.55} roughness={0.52} />
      </mesh>
      {/* 拱圈两侧的混凝土墙 */}
      {[-7.3, 7.3].map((x) => (
        <mesh key={x} position={[x, 2.2, 0.15]} raycast={() => null}>
          <boxGeometry args={[2.4, 4.4, 3.6]} />
          <meshStandardMaterial color="#3c4955" metalness={0.35} roughness={0.72} />
        </mesh>
      ))}
      {/* 隧道黑洞与内圈蓝光 */}
      <mesh position={[0, 0.2, -1.15]} raycast={() => null}>
        <circleGeometry args={[7.0, 36]} />
        <meshBasicMaterial color="#03070d" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.2, -1.04]} raycast={() => null}>
        <ringGeometry args={[6.4, 7.0, 36]} />
        <meshBasicMaterial ref={glow} color={CYAN} transparent opacity={0.18} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 两扇闸门：关闭时封住洞口，完成后向两侧滑入雪坡 */}
      <group ref={leftDoor} position={[0, 0, 1.55]}>
        <mesh position={[-2.75, 3.2, 0]} raycast={() => null}>
          <boxGeometry args={[5.4, 6.4, 0.55]} />
          <meshStandardMaterial color="#2b3844" metalness={0.8} roughness={0.34} />
        </mesh>
        <mesh position={[-2.75, 3.2, 0.32]} raycast={() => null}>
          <boxGeometry args={[0.12, 4.8, 0.045]} />
          <meshBasicMaterial color={ORANGE} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>
      <group ref={rightDoor} position={[0, 0, 1.55]}>
        <mesh position={[2.75, 3.2, 0]} raycast={() => null}>
          <boxGeometry args={[5.4, 6.4, 0.55]} />
          <meshStandardMaterial color="#2b3844" metalness={0.8} roughness={0.34} />
        </mesh>
        <mesh position={[2.75, 3.2, 0.32]} raycast={() => null}>
          <boxGeometry args={[0.12, 4.8, 0.045]} />
          <meshBasicMaterial color={ORANGE} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>
      {/* 隧道拱圈加强肋 + 顶部警示信标 */}
      {[-0.85, 0, 0.85].map((zOff, i) => (
        <mesh key={`rib-${i}`} position={[0, 0, zOff]} castShadow={false} raycast={() => null}>
          <torusGeometry args={[7.95, 0.24, 8, 36, Math.PI]} />
          <meshStandardMaterial color="#27333e" metalness={0.72} roughness={0.38} />
        </mesh>
      ))}
      {[-3.6, 0, 3.6].map((bx, i) => (
        <mesh key={`tlight-${i}`} position={[bx, 7.65 - Math.abs(bx) * 0.24, 0.65]} raycast={() => null}>
          <boxGeometry args={[0.42, 0.14, 0.16]} />
          <meshBasicMaterial color={i === 1 ? CYAN : ORANGE} toneMapped={false} />
        </mesh>
      ))}
      {/* 雪坡/雪堆：雕塑风积雪坡贴合拱圈两侧，取代光滑椭圆球枕头 */}
      {[
        [-11.8, -0.05, -1.5, 8.6, 2.7, 12.2, 0.18],
        [11.8, -0.05, -1.5, 8.6, 2.7, 12.2, -0.18],
        [-7.2, -0.05, 1.8, 6.8, 1.9, 9.2, 0.35],
        [7.2, -0.05, 1.8, 6.8, 1.9, 9.2, -0.35],
      ].map(([x, y, z, sx, sy, sz, ry], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, ry, 0]} scale={[sx, sy, sz]} geometry={driftGeo} material={snowMat} raycast={() => null} />
      ))}
      <pointLight ref={light} position={[0, 3.7, -2]} color={CYAN} intensity={6} distance={34} decay={1.4} />
    </group>
  )
}

export /** 等离子塔：基座 + 分段塔身 + 两道能量环 + 冲天蓝束 + 抖动电弧。 */
function EnergyPylon({ index, active, position, onToggle }: { index: number; active: boolean; position: [number, number, number]; onToggle: () => void }) {
  const beam = useRef<THREE.MeshBasicMaterial>(null)
  const halo = useRef<THREE.MeshBasicMaterial>(null)
  const lamp = useRef<THREE.PointLight>(null)
  const arcMats = useRef<THREE.LineBasicMaterial[]>([])
  const flash = useRef(0)

  const lightning = useMemo(() => {
    return [0, 1, 2].map((k) => {
      const points: THREE.Vector3[] = []
      let x = 0
      let z = 0
      const seed = index * 31 + k * 7
      for (let i = 0; i <= 14; i++) {
        const y = 17 + (i / 14) * 78
        x += Math.sin(seed + i * 1.8) * (i === 0 ? 0 : 1.3 + (i % 3) * 0.5)
        z += Math.cos(seed + i * 2.1) * (i === 0 ? 0 : 1.1 + (i % 2) * 0.4)
        points.push(new THREE.Vector3(x, y, z))
      }
      const geom = new THREE.BufferGeometry().setFromPoints(points)
      const mat = new THREE.LineBasicMaterial({ color: '#b9f7ff', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false })
      const line = new THREE.Line(geom, mat)
      return { line, mat, geom }
    })
  }, [index])

  useEffect(() => {
    arcMats.current = lightning.map((l) => l.mat)
    return () => lightning.forEach((l) => { l.geom.dispose(); l.mat.dispose() })
  }, [lightning])

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    flash.current += delta
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1 + index * 1.4)
    // 未并网 = 停用：光柱/光环压到几乎不可见，避免未激活塔也像亮着两根青色宽光带
    if (beam.current) beam.current.opacity = active ? 0.2 + pulse * 0.18 : 0.015
    if (halo.current) halo.current.opacity = active ? 0.7 + pulse * 0.22 : 0.025
    if (lamp.current) lamp.current.intensity = active ? 28 + pulse * 16 : 0.8
    arcMats.current.forEach((m, k) => {
      m.opacity = active ? 0.2 + 0.55 * (0.5 + 0.5 * Math.sin(t * 5 + k * 1.7)) : 0.012
    })
  })

  return (
    <group
      position={position}
      name={`polar-pylon-${index + 1}`}
      onClick={(e) => {
        e.stopPropagation()
        if (isSceneClickAllowed()) onToggle()
      }}
    >
      {/* 软接触阴影：没有实时 shadow map 时也把塔“钉”在雪面上 */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[7.8, 24]} />
        <meshBasicMaterial color="#07121b" transparent opacity={0.32} depthWrite={false} />
      </mesh>
      {/* 踩踏基座 */}
      <mesh position={[0, 0.8, 0]} raycast={() => null}>
        <cylinderGeometry args={[5.5, 6.4, 1.6, 8]} />
        <meshStandardMaterial color={METAL} metalness={0.78} roughness={0.36} />
      </mesh>
      <mesh position={[0, 1.62, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[4.2, 5.35, 8]} />
        <meshBasicMaterial color={active ? CYAN : '#31506a'} transparent opacity={active ? 0.62 : 0.2} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* 四根斜撑 */}
      {[0, 1, 2, 3].map((k) => {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh key={k} position={[Math.cos(a) * 3.8, 2.7, Math.sin(a) * 3.8]} rotation={[0.3 * Math.sin(a), 0, -0.3 * Math.cos(a)]} raycast={() => null}>
            <boxGeometry args={[0.35, 3.3, 0.35]} />
            <meshStandardMaterial color="#344351" metalness={0.7} roughness={0.45} />
          </mesh>
        )
      })}
      {/* 塔身分段 */}
      <mesh position={[0, 10.4, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.55, 1.35, 16, 12]} />
        <meshStandardMaterial color="#3c4d5c" metalness={0.76} roughness={0.33} />
      </mesh>
      {[7.2, 12.0, 16.9].map((y, k) => (
        <mesh key={y} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[k === 2 ? 1.55 : 2.15, 0.18, 8, 20]} />
          <meshStandardMaterial color={active ? '#83efff' : '#415868'} emissive={active ? CYAN : '#0d2738'} emissiveIntensity={active ? 1.8 : 0.25} metalness={0.4} roughness={0.35} />
        </mesh>
      ))}
      {/* 顶端能量球 */}
      <mesh position={[0, 19.8, 0]} raycast={() => null}>
        <sphereGeometry args={[0.72, 16, 12]} />
        <meshBasicMaterial color={active ? '#d7fbff' : '#2f4250'} toneMapped={false} />
      </mesh>
      {/* 冲天能量束：内芯 + 外锥 */}
      <mesh position={[0, 60, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.18, 0.42, 80, 10, 1, true]} />
        <meshBasicMaterial ref={beam} color={CYAN} transparent opacity={0.012} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 58, 0]} raycast={() => null}>
        <cylinderGeometry args={[2.8, 0.18, 78, 16, 1, true]} />
        <meshBasicMaterial ref={halo} color={CYAN} transparent opacity={0.02} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {lightning.map(({ line }, k) => (
        <primitive key={k} object={line} />
      ))}
      <pointLight ref={lamp} position={[0, 19, 0]} color={CYAN} intensity={0.8} distance={45} decay={1.5} />
      {/* 基座蒸汽：两张软雾 sprite */}
      {[-2.2, 2.4].map((x, k) => (
        <sprite key={k} position={[x, 1.8 + k * 0.5, 2.4]} scale={[9, 5, 1]} raycast={() => null}>
          <spriteMaterial map={getMistTexture()} color="#cfefff" transparent opacity={active ? 0.16 : 0.08} depthWrite={false} />
        </sprite>
      ))}
      <BlinkDot position={[0, 21.1, 0]} color={active ? CYAN : '#ff8d52'} size={0.12} speed={active ? 2.2 : 1.1} />
      {/* 点击热区：透明但可 raycast，塔身所有子网格都关了 raycast，没有它塔基点不到 */}
      <mesh
        position={[0, 10, 0]}
        onClick={(e) => {
          e.stopPropagation()
          if (isSceneClickAllowed()) onToggle()
        }}
      >
        <cylinderGeometry args={[6.6, 6.6, 22, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  )
}

/** 线缆：并网前后从暗蓝变成暖橙，作为“能源流入阵列”的可视反馈。 */
function Cable({ from, to, linked }: { from: [number, number]; to: [number, number]; linked: boolean }) {
  const { line, material, geometry } = useMemo(() => {
    const a = new THREE.Vector3(from[0], 0.22, from[1])
    const b = new THREE.Vector3(to[0], 0.22, to[1])
    const mid = new THREE.Vector3((a.x + b.x) / 2, 0.55, (a.z + b.z) / 2)
    const points = [a, mid, b]
    const geom = new THREE.BufferGeometry().setFromPoints(points)
    const mat = new THREE.LineBasicMaterial({ color: '#304b60', transparent: true, opacity: 0.48 })
    return { line: new THREE.Line(geom, mat), material: mat, geometry: geom }
  }, [from, to])

  useEffect(() => {
    material.color.set(linked ? ORANGE : '#304b60')
    material.opacity = linked ? 0.9 : 0.42
    material.needsUpdate = true
  }, [linked, material])

  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])

  return <primitive object={line} />
}

/** 单座原型机：台座 + 低/高模 + 编号信标 + 并网线。 */
function PrototypeUnit({
  layout,
  index,
  high,
  linked,
  onConnect,
}: {
  layout: PrototypeLayout
  index: number
  high: boolean
  linked: boolean
  onConnect: () => void
}) {
  const [hover, setHover] = useState(false)
  const [x, z] = layout.pos
  const isCenter = index === 0
  const ringColor = linked ? ORANGE : '#4d6a7f'

  return (
    <group
      position={[x, 0, z]}
      name={`polar-prototype-${layout.asset.id}`}
      userData={{ buildingId: layout.asset.buildingId }}
      onClick={(e) => {
        e.stopPropagation()
        if (isSceneClickAllowed()) onConnect()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
      }}
      onPointerOut={() => setHover(false)}
    >
      {/* 台座：中央主塔更大 */}
      <mesh position={[0, 0.22, 0]} raycast={() => null}>
        <cylinderGeometry args={[isCenter ? 8.4 : 7.1, isCenter ? 9.2 : 7.7, 0.44, 8]} />
        <meshStandardMaterial color={METAL_DARK} metalness={0.75} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.46, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[isCenter ? 7.2 : 6.0, isCenter ? 8.3 : 7.0, 48]} />
        <meshBasicMaterial color={ringColor} transparent opacity={hover ? 0.85 : 0.46} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <group position={[0, 0.46, 0]} rotation={[0, layout.rotY, 0]}>
        <Suspense fallback={<HiresModel asset={lowAsset(layout)} />}>
          {high ? <HighUnit asset={highAsset(layout)} /> : <HiresModel asset={lowAsset(layout)} />}
        </Suspense>
      </group>
      {/* 台座编号灯（不依赖字体） */}
      {Array.from({ length: index + 1 }).map((_, i) => (
        <mesh key={i} position={[-1.15 + i * 0.36, 0.8, isCenter ? 8.6 : 7.25]} raycast={() => null}>
          <boxGeometry args={[0.14, 0.14, 0.04]} />
          <meshBasicMaterial color={linked ? CYAN : ORANGE} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      {!isCenter && (
        <Cable
          from={[0, 0]}
          to={[ARRAY_CENTER[0] - x, ARRAY_CENTER[1] - z]}
          linked={linked}
        />
      )}
      <BlinkDot position={[0, 1.0, isCenter ? 8.9 : 7.6]} color={linked ? CYAN : ORANGE} size={0.1} speed={linked ? 2.5 : 1.4} />
      {/* 点击热区：透明但可 raycast，保证点击落在模型/台座任意位置都能命中 */}
      <mesh position={[0, 5, 0]} onClick={(e) => { e.stopPropagation(); if (isSceneClickAllowed()) onConnect() }}>
        <cylinderGeometry args={[isCenter ? 9.4 : 8.2, isCenter ? 9.4 : 8.2, 24, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  )
}

export /** 环形阵列平台：金属圆台 + 橙色灯带 + 中心主塔 + 7 座原型机。 */
function PrototypeArray({
  highIds,
  links,
  onConnect,
}: {
  highIds: string[]
  links: Record<string, boolean>
  onConnect: (id: string) => void
}) {
  const dashGeometry = useMemo(() => {
    const specs: BoxSpec[] = []
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2
      specs.push({
        p: [Math.cos(a) * 30.3, 0.14, Math.sin(a) * 30.3],
        s: [1.35, 0.07, 0.32],
        r: [0, -a, 0],
      })
    }
    return mergedBoxes(specs)
  }, [])

  return (
    <group name="polar-prototype-array">
      <mesh position={[ARRAY_CENTER[0], -0.01, ARRAY_CENTER[1]]} raycast={() => null}>
        <cylinderGeometry args={[ARRAY_DECK_RADIUS, ARRAY_DECK_RADIUS, 0.18, 64]} />
        <meshStandardMaterial color="#52646f" metalness={0.55} roughness={0.58} />
      </mesh>
      {/* 甲板顶面：圆柱顶盖在极地逆光下发黑，单独铺一层朝上的圆面保证外圈是金属灰 */}
      <mesh position={[ARRAY_CENTER[0], 0.105, ARRAY_CENTER[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[ARRAY_DECK_RADIUS, 64]} />
        <meshStandardMaterial color="#71838e" metalness={0.38} roughness={0.62} />
      </mesh>
      {/* 风吹上甲板的薄雪：半透明霜面，压掉整块黑圆盘 */}
      <mesh position={[ARRAY_CENTER[0], 0.12, ARRAY_CENTER[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[ARRAY_DECK_RADIUS - 5, 64]} />
        <meshStandardMaterial color="#d9e7f1" transparent opacity={0.42} roughness={0.95} metalness={0.01} depthWrite={false} />
      </mesh>
      <mesh position={[ARRAY_CENTER[0], 0.1, ARRAY_CENTER[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[ARRAY_DECK_RADIUS - 2.1, ARRAY_DECK_RADIUS - 0.7, 64]} />
        <meshStandardMaterial color="#d3e2ec" transparent opacity={0.55} roughness={0.94} metalness={0.01} depthWrite={false} />
      </mesh>
      {/* 平台上的积雪残片：让黑色金属甲板更像被风雪侵蚀过 */}
      {[
        [-22, 0.13, 9, 4, 0.18, 2.4],
        [16, 0.14, -18, 5, 0.22, 2.8],
        [-8, 0.12, -22, 3.5, 0.16, 1.8],
        [23, 0.11, 10, 3, 0.15, 2.2],
      ].map(([dx, y, dz, sx, sy, sz], i) => (
        <mesh key={`deck-snow-${i}`} position={[ARRAY_CENTER[0] + dx, y, ARRAY_CENTER[1] + dz]} scale={[sx, sy, sz]} raycast={() => null}>
          <sphereGeometry args={[1, 16, 8]} />
          <meshStandardMaterial color="#e6f1f9" roughness={0.96} metalness={0.01} />
        </mesh>
      ))}
      <mesh position={[ARRAY_CENTER[0], 0.11, ARRAY_CENTER[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[ARRAY_DECK_RADIUS - 0.8, ARRAY_DECK_RADIUS, 64]} />
        <meshBasicMaterial color={ORANGE} transparent opacity={0.42} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh geometry={dashGeometry} position={[ARRAY_CENTER[0], 0.08, ARRAY_CENTER[1]]} raycast={() => null}>
        <meshBasicMaterial color={ORANGE} transparent opacity={0.62} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {PROTOTYPE_LAYOUT.map((layout, i) => (
        <PrototypeUnit
          key={layout.asset.id}
          layout={layout}
          index={i}
          high={highIds.includes(layout.asset.id)}
          linked={!!links[layout.asset.id]}
          onConnect={() => onConnect(layout.asset.id)}
        />
      ))}
    </group>
  )
}

export /** 参考图右侧的桁架瞭望塔：四腿收分 + 顶部泛光灯。 */
function LatticeTower({ position }: { position: [number, number, number] }) {
  const geometry = useMemo(() => {
    const rods: Parameters<typeof mergedRods>[0] = []
    const base = 3.8
    const top = 1.1
    const h = 22
    // 四腿
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        rods.push({ from: [sx * base, 0, sz * base], to: [sx * top, h, sz * top], radius: 0.22 })
      }
    }
    // 横撑
    for (let i = 1; i <= 5; i++) {
      const t = i / 6
      const y = h * t
      const r = base + (top - base) * t
      rods.push({ from: [-r, y, -r], to: [r, y, -r], radius: 0.1 })
      rods.push({ from: [-r, y, r], to: [r, y, r], radius: 0.1 })
      rods.push({ from: [-r, y, -r], to: [-r, y, r], radius: 0.1 })
      rods.push({ from: [r, y, -r], to: [r, y, r], radius: 0.1 })
    }
    return mergedRods(rods)
  }, [])
  return (
    <group position={position} name="polar-lattice-tower">
      <mesh geometry={geometry} raycast={() => null}>
        <meshStandardMaterial color="#3b4955" metalness={0.78} roughness={0.38} />
      </mesh>
      <mesh position={[0, 22.8, 0]} raycast={() => null}>
        <boxGeometry args={[2.4, 0.35, 2.4]} />
        <meshStandardMaterial color={METAL} metalness={0.75} roughness={0.4} />
      </mesh>
      <mesh position={[0, 23.15, 0]} raycast={() => null}>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshBasicMaterial color="#fff8e8" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 23, 0]} color="#fff2d4" intensity={18} distance={26} decay={1.5} />
      <BlinkDot position={[0, 24.1, 0]} color="#ff3b30" size={0.12} speed={1.5} />
    </group>
  )
}

export /** 通信塔：细高桅杆 + 3 面白色碟形天线。 */
function CommTower({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} name="polar-comm-tower">
      <mesh position={[0, 15, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.22, 0.65, 30, 10]} />
        <meshStandardMaterial color="#5c6d79" metalness={0.7} roughness={0.38} />
      </mesh>
      {[
        [0, 11, 0.2, 2.4],
        [0.4, 18, -0.2, 1.8],
        [-0.3, 25, 0.1, 1.4],
      ].map(([x, y, z, r], i) => (
        <group key={i} position={[x, y, z]} rotation={[0, i * 1.2, Math.PI / 2]}>
          <mesh raycast={() => null}>
            <cylinderGeometry args={[r, r * 0.55, 0.32, 16]} />
            <meshStandardMaterial color={i === 0 ? '#dce7ef' : '#aec0cc'} metalness={0.35} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.2, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.08, 0.1, 0.7, 8]} />
            <meshStandardMaterial color="#4b5b68" metalness={0.7} roughness={0.4} />
          </mesh>
        </group>
      ))}
      <BlinkDot position={[0, 31, 0]} color="#ff3b30" size={0.1} speed={1.6} />
    </group>
  )
}

export /** 中央尖塔：基地背后最高的剪影，顶部有细尖。 */
function CentralSpire({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} name="polar-central-spire">
      <mesh position={[0, 16, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.5, 2.2, 32, 8]} />
        <meshStandardMaterial color="#514c45" metalness={0.62} roughness={0.5} />
      </mesh>
      <mesh position={[0, 34.5, 0]} raycast={() => null}>
        <coneGeometry args={[1.1, 8, 8]} />
        <meshStandardMaterial color="#6e5f4e" metalness={0.55} roughness={0.58} />
      </mesh>
      {[8, 16, 24, 30].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[2.0, 0.1, 6, 16]} />
          <meshStandardMaterial color="#8b6d52" emissive="#30170b" emissiveIntensity={0.5} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      <BlinkDot position={[0, 39.2, 0]} color="#ff3b30" size={0.13} speed={1.2} />
      <pointLight position={[0, 24, 0]} color="#ff9a5a" intensity={16} distance={42} decay={1.7} />
    </group>
  )
}

export /** 残骸：半埋的断裂船体/机械骨架，给极地前哨一点“旧时代”的尺度参照。 */
function Wreck({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.5, 0]} name="polar-wreck">
      {[
        [-5, 2.2, 0, 11, 4.4, 2.4, 0.22],
        [4, 1.2, 1.2, 8, 2.4, 2.2, -0.35],
        [9, 2.8, -1.1, 6, 5.6, 2.0, 0.1],
      ].map(([x, y, z, sx, sy, sz, rz], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, 0, rz]} raycast={() => null}>
          <boxGeometry args={[sx, sy, sz]} />
          <meshStandardMaterial color="#4a5156" metalness={0.72} roughness={0.54} />
        </mesh>
      ))}
      <mesh position={[0, 0.7, -2.4]} scale={[9, 1.4, 3]} raycast={() => null}>
        <sphereGeometry args={[1, 16, 8]} />
        <meshStandardMaterial color={SNOW_WHITE} roughness={0.96} metalness={0.02} />
      </mesh>
      <BlinkDot position={[-6, 4.8, 0]} color="#ff7a52" size={0.08} speed={2.9} />
    </group>
  )
}

/** 雪原地表冷雾：几片低矮雾带随风缓慢横移，给平坦雪原增加纵深与 −54℃ 体感 */
export function GroundMist() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.x = Math.sin(clock.elapsedTime * 0.055) * 2.4
  })
  const banks: [number, number, number, number, number, number][] = [
    [-16, 1.5, -14, 34, 6.2, 0.085],
    [17, 1.8, -22, 38, 6.8, 0.075],
    [-9, 1.3, -34, 30, 5.2, 0.07],
    [13, 1.4, -42, 42, 6.4, 0.06],
    [0, 2.0, -58, 58, 8.0, 0.075],
  ]
  return (
    <group name="polar-ground-mist" ref={ref}>
      {banks.map(([x, y, z, sx, sy, op], i) => (
        <sprite key={i} position={[x, y, z]} scale={[sx, sy, 1]} raycast={() => null}>
          <spriteMaterial map={getMistTexture()} color="#b9d9ec" transparent opacity={op} depthWrite={false} />
        </sprite>
      ))}
    </group>
  )
}

export /** 漂雪粒子：缓慢下落 + 横向风偏，循环回收；柔边精灵避免读成白色方块。 */
function DriftingSnow({ count = 900 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null)
  /** 柔边雪花精灵贴图：替换默认方形点精灵，避免吹雪读成白色小方块 */
  const sprite = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,0.95)')
    g.addColorStop(0.4, 'rgba(225,242,255,0.5)')
    g.addColorStop(1, 'rgba(210,232,250,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => sprite.dispose(), [sprite])
  const { positions, speeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const speeds = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 180
      positions[i * 3 + 1] = Math.random() * 34
      positions[i * 3 + 2] = (Math.random() - 0.5) * 180
      speeds[i] = 0.3 + Math.random() * 0.8
    }
    return { positions, speeds }
  }, [count])

  useFrame((_, delta) => {
    const pts = ref.current
    if (!pts) return
    const dt = Math.min(delta, 0.05)
    const arr = pts.geometry.attributes.position.array as Float32Array
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] -= speeds[i] * dt * 2.1
      arr[i * 3] += dt * (0.55 + Math.sin(i * 1.7) * 0.22)
      arr[i * 3 + 2] += dt * 0.18
      if (arr[i * 3 + 1] < -0.2) {
        arr[i * 3 + 1] = 32 + Math.random() * 2
        arr[i * 3] = (Math.random() - 0.5) * 180
        arr[i * 3 + 2] = (Math.random() - 0.5) * 180
      }
      if (arr[i * 3] > 90) arr[i * 3] = -90
    }
    pts.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={sprite}
        color="#d9efff"
        size={0.12}
        sizeAttenuation
        transparent
        opacity={0.44}
        depthWrite={false}
      />
    </points>
  )
}

export /** 地面灯带/远端补光：让雪原在夜里不是死蓝，和参考图的暖橙基地形成冷暖对比。 */
function PolarLights() {
  return (
    <>
      <hemisphereLight args={['#9ec9ff', '#07111b', 0.36]} />
      <directionalLight position={[72, 72, 34]} color="#d6e8ff" intensity={1.55} />
      <directionalLight position={[-50, 30, -60]} color="#4f81b0" intensity={0.32} />
      {/* 正面填充：高模的贴图细节在逆光下会糊成灰模，从机位方向补一层冷白 */}
      <directionalLight position={[8, 34, 76]} color="#eaf6ff" intensity={0.8} />
      <pointLight position={[8, 12, 52]} color="#cfe6ff" intensity={22} distance={82} decay={1.8} />
      <pointLight position={[ARRAY_CENTER[0], 18, ARRAY_CENTER[1]]} color={ORANGE} intensity={38} distance={78} decay={1.6} />
      <pointLight position={[0, 8, -44]} color={CYAN} intensity={20} distance={54} decay={1.5} />
      <pointLight position={[-36, 18, -18]} color={CYAN} intensity={12} distance={60} decay={1.8} />
      <pointLight position={[82, 18, -10]} color={CYAN} intensity={12} distance={60} decay={1.8} />
    </>
  )
}
