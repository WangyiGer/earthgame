/**
 * PortConstruction —— 港区北侧「巨构基座三件套」施工可视化
 * ==================================================================
 * 三座基座：能源模块 / 冷却塔 / 控制中枢。未安装时显示全息线框，
 * 按 E 安装后从基座升起实体模块；三件套齐活后中央主梁点亮。
 *
 * 资产策略：全部用 three 原语 + CanvasTexture 铭牌，不新增 GLB，
 * 避免为三个占地不到 20 m 的设施再拉一套外部模型与贴图。
 * 1:1 米制，基座中心直接读 `game/portConstruction.ts` 的纯数据。
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  PORT_CONSTRUCTION_CENTER,
  PORT_CONSTRUCTION_SITES,
  type PortConstructionSite,
} from '../../game/portConstruction'
import { portConstructionBus } from '../../lib/portConstructionBus'
import { collisionRegistry } from '../collisionRegistry'

const ARMOR = '#c6ccd3'
const DARK = '#39424c'
const DEEP = '#1d262d'
const ORANGE = '#d9622c'

function makeLabelTexture(label: string, code: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 512, 128)
  ctx.fillStyle = 'rgba(7, 18, 25, 0.86)'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = accent
  ctx.lineWidth = 3
  ctx.strokeRect(2, 2, 508, 124)
  ctx.fillStyle = accent
  ctx.fillRect(18, 18, 6, 92)
  ctx.fillStyle = '#eaf7ff'
  ctx.font = 'bold 38px "Microsoft YaHei", "Noto Sans SC", sans-serif'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 42, 52)
  ctx.fillStyle = accent
  ctx.font = '600 19px "Consolas", monospace'
  ctx.fillText(code, 42, 96)
  ctx.fillStyle = '#7fb4cc'
  ctx.font = '15px "Consolas", monospace'
  ctx.textAlign = 'right'
  ctx.fillText('UEG / PORT', 490, 96)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function LabelSprite({ site }: { site: PortConstructionSite }) {
  const texture = useMemo(() => makeLabelTexture(site.label, site.code, site.accent), [site])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <sprite position={[0, site.labelY, site.labelZ]} scale={[6.1, 1.52, 1]} raycast={() => null}>
      <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

function Foundation({ site }: { site: PortConstructionSite }) {
  const posts = [
    [-3.55, -3.55],
    [3.55, -3.55],
    [-3.55, 3.55],
    [3.55, 3.55],
  ] as const
  return (
    <group name={`port-construction-${site.id}`}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow raycast={() => null}>
        <cylinderGeometry args={[4.4, 4.4, 0.5, 32]} />
        <meshStandardMaterial color={DARK} metalness={0.66} roughness={0.52} />
      </mesh>
      <mesh position={[0, 0.56, 0]} receiveShadow raycast={() => null}>
        <cylinderGeometry args={[3.72, 3.72, 0.12, 32]} />
        <meshStandardMaterial color={DEEP} metalness={0.55} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.63, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[3.96, 0.075, 8, 56]} />
        <meshBasicMaterial color={site.accent} transparent opacity={0.78} toneMapped={false} />
      </mesh>
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.9, 0]} castShadow raycast={() => null}>
            <boxGeometry args={[0.24, 1.8, 0.24]} />
            <meshStandardMaterial color={ARMOR} metalness={0.5} roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.84, 0]} raycast={() => null}>
            <boxGeometry args={[0.34, 0.12, 0.34]} />
            <meshBasicMaterial color={site.accent} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* 基座中央的定位十字，未施工时也读得出“这里是插槽” */}
      <mesh position={[0, 0.64, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.55, 0.72, 24]} />
        <meshBasicMaterial color={site.accent} transparent opacity={0.55} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <LabelSprite site={site} />
    </group>
  )
}

function GhostModule({ site }: { site: PortConstructionSite }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    const g = ref.current
    if (!g) return
    g.rotation.y += dt * 0.22
    g.position.y = Math.sin(state.clock.elapsedTime * 1.1) * 0.12
  })
  return (
    <group ref={ref}>
      <mesh position={[0, 3.4, 0]} raycast={() => null}>
        <cylinderGeometry args={[2.25, 2.85, 6.2, 16, 1, true]} />
        <meshBasicMaterial
          color={site.accent}
          wireframe
          transparent
          opacity={0.34}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.82, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[2.5, 3.45, 40]} />
        <meshBasicMaterial
          color={site.accent}
          transparent
          opacity={0.16}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 6.55, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[1.55, 1.8, 32]} />
        <meshBasicMaterial color={site.accent} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

function EnergyModule() {
  const rings = [1.15, 2.35, 3.55]
  return (
    <group>
      <mesh position={[0, 0.9, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[2.55, 2.7, 0.9, 24]} />
        <meshStandardMaterial color={DARK} metalness={0.7} roughness={0.45} />
      </mesh>
      <mesh position={[0, 2.65, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[1.78, 1.92, 3.5, 24]} />
        <meshStandardMaterial color={ARMOR} metalness={0.55} roughness={0.44} />
      </mesh>
      {rings.map((y, i) => (
        <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[2.0 + i * 0.03, 0.09, 8, 40]} />
          <meshBasicMaterial color={ORANGE} transparent opacity={0.85} toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return (
          <mesh key={`rib-${i}`} position={[Math.cos(a) * 2.35, 2.7, Math.sin(a) * 2.35]} raycast={() => null}>
            <boxGeometry args={[0.16, 3.6, 0.16]} />
            <meshStandardMaterial color={DEEP} metalness={0.6} roughness={0.5} />
          </mesh>
        )
      })}
      <mesh position={[0, 4.55, 0]} raycast={() => null}>
        <cylinderGeometry args={[2.0, 1.72, 0.38, 24]} />
        <meshStandardMaterial color={ARMOR} metalness={0.5} roughness={0.42} />
      </mesh>
      <mesh position={[0, 5.05, 0]} raycast={() => null}>
        <sphereGeometry args={[0.34, 16, 12]} />
        <meshBasicMaterial color="#ffb45e" toneMapped={false} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * 2.45, 0.92, sz * 2.45]} rotation={[0, Math.atan2(sx, sz), Math.PI / 2]} raycast={() => null}>
            <cylinderGeometry args={[0.14, 0.14, 1.5, 8]} />
            <meshStandardMaterial color={ORANGE} metalness={0.4} roughness={0.5} />
          </mesh>
        )),
      )}
    </group>
  )
}

function CoolingModule() {
  // 三段锥筒 + 水平箍 + 竖向加强肋：远看有冷却塔轮廓，近看不至于是一块光滑灰面。
  const shells = [
    { y: 2.55, bottom: 2.95, top: 2.72, h: 2.5 },
    { y: 5.05, bottom: 2.72, top: 2.4, h: 2.5 },
    { y: 7.62, bottom: 2.4, top: 2.14, h: 2.64 },
  ]
  return (
    <group>
      <mesh position={[0, 0.9, 0]} castShadow raycast={() => null}>
        <cylinderGeometry args={[2.9, 3.05, 0.9, 28]} />
        <meshStandardMaterial color={DARK} metalness={0.7} roughness={0.45} />
      </mesh>
      {shells.map((s, i) => (
        <mesh key={`shell-${i}`} position={[0, s.y, 0]} castShadow raycast={() => null}>
          <cylinderGeometry args={[s.top, s.bottom, s.h, 32, 1, false]} />
          <meshStandardMaterial color={ARMOR} metalness={0.42} roughness={0.52} />
        </mesh>
      ))}
      {/* 每段筒体 8 根竖向加强肋，贴在对应半径上 */}
      {shells.flatMap((s, si) =>
        Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2 + si * 0.06
          const r = (s.bottom + s.top) / 2 + 0.03
          return (
            <mesh key={`fin-${si}-${i}`} position={[Math.cos(a) * r, s.y, Math.sin(a) * r]} raycast={() => null}>
              <boxGeometry args={[0.1, s.h - 0.1, 0.34]} />
              <meshStandardMaterial color={DEEP} metalness={0.5} roughness={0.55} />
            </mesh>
          )
        }),
      )}
      {/* 深色水平箍把三段分开，夜里也能读出层高 */}
      {[1.3, 3.8, 6.3, 8.94].map((y, i) => (
        <mesh key={`band-${i}`} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[2.9 - i * 0.22, 0.1, 8, 44]} />
          <meshStandardMaterial color={DEEP} metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      {[2.1, 4.9, 7.5].map((y, i) => (
        <mesh key={`ring-${i}`} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[2.78 - i * 0.31, 0.055, 8, 40]} />
          <meshBasicMaterial color={ORANGE} transparent opacity={0.82} toneMapped={false} />
        </mesh>
      ))}
      {/* 南侧检修梯：整体向内倾，贴合锥面 */}
      <group position={[0, 1.28, 2.98]} rotation={[-0.1, 0, 0]}>
        {[-1, 1].map((s) => (
          <mesh key={`rail-${s}`} position={[s * 0.24, 3.2, 0]} raycast={() => null}>
            <boxGeometry args={[0.07, 6.4, 0.07]} />
            <meshStandardMaterial color={ARMOR} metalness={0.55} roughness={0.45} />
          </mesh>
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={`rung-${i}`} position={[0, 0.3 + i * 0.5, 0]} raycast={() => null}>
            <boxGeometry args={[0.52, 0.05, 0.05]} />
            <meshStandardMaterial color={DEEP} metalness={0.55} roughness={0.5} />
          </mesh>
        ))}
      </group>
      {/* 筒身低位检修窗，给夜里的塔一点暖色人味 */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.2
        return (
          <mesh key={`win-${i}`} position={[Math.cos(a) * 2.87, 1.7, Math.sin(a) * 2.87]} rotation={[0, -a + Math.PI / 2, 0]} raycast={() => null}>
            <planeGeometry args={[0.34, 0.18]} />
            <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
          </mesh>
        )
      })}
      {/* 顶部风扇总成 */}
      <mesh position={[0, 9.32, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[2.14, 0.13, 8, 40]} />
        <meshStandardMaterial color={DARK} metalness={0.65} roughness={0.4} />
      </mesh>
      <mesh position={[0, 9.25, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[1.72, 0.05, 6, 32]} />
        <meshBasicMaterial color="#7fe8c9" transparent opacity={0.65} toneMapped={false} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2
        return (
          <mesh key={`strut-${i}`} position={[Math.cos(a) * 1.95, 9.35, Math.sin(a) * 1.95]} rotation={[0, -a, 0]} raycast={() => null}>
            <boxGeometry args={[0.08, 0.1, 0.65]} />
            <meshStandardMaterial color={DEEP} metalness={0.5} roughness={0.5} />
          </mesh>
        )
      })}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={`blade-${i}`} position={[0, 9.42, 0]} rotation={[0, (i / 5) * Math.PI * 2, 0]} raycast={() => null}>
          <boxGeometry args={[1.92, 0.07, 0.46]} />
          <meshStandardMaterial color={ARMOR} metalness={0.35} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, 9.9, 0]} raycast={() => null}>
        <sphereGeometry args={[0.26, 12, 10]} />
        <meshBasicMaterial color="#7fe8c9" toneMapped={false} />
      </mesh>
      {/* 极淡的排气柱，只做体积暗示，不抢主体 */}
      {[10.25, 11.45].map((y, i) => (
        <mesh key={`plume-${i}`} position={[0, y, 0]} raycast={() => null}>
          <cylinderGeometry args={[1.1 + i * 0.35, 1.35 + i * 0.3, 2.0, 18, 1, true]} />
          <meshBasicMaterial
            color="#cfe9ef"
            transparent
            opacity={0.045 - i * 0.015}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}

function ControlModule() {
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[4.4, 1.0, 4.4]} />
        <meshStandardMaterial color={DARK} metalness={0.65} roughness={0.48} />
      </mesh>
      <mesh position={[0, 2.1, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[3.55, 2.5, 3.55]} />
        <meshStandardMaterial color={ARMOR} metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh position={[0, 3.55, 0]} raycast={() => null}>
        <boxGeometry args={[4.0, 0.28, 4.0]} />
        <meshStandardMaterial color={DEEP} metalness={0.55} roughness={0.5} />
      </mesh>
      {/* 正面（-Z，玩家从南侧走来）三块冷白屏 */}
      {[-1.05, 0, 1.05].map((x, i) => (
        <mesh key={i} position={[x, 2.28, -1.8]} raycast={() => null}>
          <planeGeometry args={[0.78, 0.5]} />
          <meshBasicMaterial color="#9fe8ff" toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, 1.55, -1.79]} raycast={() => null}>
        <boxGeometry args={[3.2, 0.08, 0.04]} />
        <meshBasicMaterial color={ORANGE} toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.5, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.11, 0.16, 1.9, 8]} />
        <meshStandardMaterial color={ARMOR} metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 5.5, 0]} raycast={() => null}>
        <sphereGeometry args={[0.2, 12, 10]} />
        <meshBasicMaterial color="#9fd9ef" toneMapped={false} />
      </mesh>
      <mesh position={[0, 5.9, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[0.45, 0.05, 6, 24]} />
        <meshBasicMaterial color={ORANGE} transparent opacity={0.8} toneMapped={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.9, 2.3, 0]} raycast={() => null}>
          <boxGeometry args={[0.12, 1.8, 2.6]} />
          <meshStandardMaterial color={DEEP} metalness={0.55} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

function BuiltModule({ site, builtAt }: { site: PortConstructionSite; builtAt: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const p = builtAt > 0 ? THREE.MathUtils.clamp((performance.now() - builtAt) / 700, 0, 1) : 1
    const eased = 1 - Math.pow(1 - p, 3)
    g.scale.setScalar(0.32 + 0.68 * eased)
    g.position.y = (1 - eased) * -1.2
  })
  return (
    <group ref={ref} name={`port-construction-built-${site.id}`}>
      {site.id === 'energy' ? <EnergyModule /> : site.id === 'cooling' ? <CoolingModule /> : <ControlModule />}
    </group>
  )
}

function MassDriverBeam() {
  const outer = useRef<THREE.MeshBasicMaterial>(null)
  const inner = useRef<THREE.MeshBasicMaterial>(null)
  const ring = useRef<THREE.Mesh>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (outer.current) outer.current.opacity = 0.1 + 0.04 * Math.sin(t * 1.4)
    if (inner.current) inner.current.opacity = 0.42 + 0.1 * Math.sin(t * 2.2)
    if (ring.current) ring.current.rotation.z = t * 0.35
  })
  return (
    <group position={[PORT_CONSTRUCTION_CENTER.x, 0, PORT_CONSTRUCTION_CENTER.z]}>
      <mesh position={[0, 36, 0]} raycast={() => null}>
        <cylinderGeometry args={[1.5, 1.5, 72, 16, 1, true]} />
        <meshBasicMaterial
          ref={outer}
          color="#7fe8c9"
          transparent
          opacity={0.12}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 36, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.38, 0.38, 72, 10, 1, true]} />
        <meshBasicMaterial
          ref={inner}
          color="#bdf7ff"
          transparent
          opacity={0.5}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.72, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[2.4, 4.3, 48]} />
        <meshBasicMaterial color="#7fe8c9" transparent opacity={0.26} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={ring} position={[0, 0.78, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[4.6, 4.85, 64]} />
        <meshBasicMaterial color="#ffb45e" transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 4, 0]} color="#7fe8c9" intensity={3.2} distance={38} decay={2} />
      <sprite position={[0, 24, 0]} scale={[17, 4.2, 1]} raycast={() => null}>
        <spriteMaterial map={makeDriverLabel()} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  )
}

let driverLabel: THREE.CanvasTexture | null = null
function makeDriverLabel(): THREE.CanvasTexture {
  if (driverLabel) return driverLabel
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'rgba(4, 16, 20, 0.9)'
  ctx.fillRect(0, 0, 1024, 256)
  ctx.strokeStyle = '#7fe8c9'
  ctx.lineWidth = 4
  ctx.strokeRect(3, 3, 1018, 250)
  ctx.fillStyle = '#eafcff'
  ctx.font = 'bold 58px "Microsoft YaHei", "Noto Sans SC", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('巨构基座 · 已通电', 512, 112)
  ctx.fillStyle = '#7fe8c9'
  ctx.font = '600 28px "Consolas", monospace'
  ctx.fillText('MASS DRIVER  /  THREE-PART ASSEMBLY ONLINE', 512, 176)
  driverLabel = new THREE.CanvasTexture(canvas)
  driverLabel.colorSpace = THREE.SRGBColorSpace
  return driverLabel
}

export default function PortConstruction() {
  const snapshot = useSyncExternalStore(
    portConstructionBus.subscribe,
    portConstructionBus.getSnapshot,
    portConstructionBus.getSnapshot,
  )

  // 已安装的模块参与步行碰撞：未安装的全息线框可以穿过，实体不能。
  useEffect(() => {
    for (const site of PORT_CONSTRUCTION_SITES) {
      if (snapshot.built[site.id]) {
        collisionRegistry.register({ id: `port-construction:${site.id}`, x: site.x, z: site.z, r: site.radius })
      }
    }
    return () => {
      for (const site of PORT_CONSTRUCTION_SITES) collisionRegistry.unregister(`port-construction:${site.id}`)
    }
  }, [snapshot.built])

  return (
    <group name="port-construction">
      {PORT_CONSTRUCTION_SITES.map((site) => (
        <group key={site.id} position={[site.x, 0, site.z]}>
          <Foundation site={site} />
          {snapshot.built[site.id] ? (
            <BuiltModule site={site} builtAt={snapshot.builtAt[site.id]} />
          ) : (
            <GhostModule site={site} />
          )}
        </group>
      ))}
      {snapshot.allBuilt ? <MassDriverBeam /> : null}
    </group>
  )
}
