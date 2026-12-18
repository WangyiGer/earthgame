import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { surface } from '../materials/palette'

/**
 * 月面发射场物资堆场
 * ------------------------------------------------------------
 * 参考《异星探险家》的资源实体：氦-3 不是 HUD 里的一行数字，
 * 而是三只带液位视窗与低温汇流管的贮罐；合金是托盘码放的锭堆，组件是带护角的暗色箱。
 * 位置在发射台外侧（约 5 个单位），玩家走近火箭、以及第三视角发射时都能看到。
 * 这里只做视觉，不参与 raycast / 碰撞 / 资源结算。
 */
export default function LunaCargoDepot({ position }: { position: [number, number, number] }) {
  const he3 = useGame((s) => s.resources.he3)
  const alloy = useGame((s) => s.resources.alloy)
  const components = useGame((s) => s.resources.components)

  const he3Fill = Math.min(1, Math.max(0, he3 / 30))
  const alloyTier = Math.min(3, Math.max(0, Math.ceil(alloy / 80)))
  const compVisible = components > 0

  const mats = useMemo(() => {
    return {
      tank: new THREE.MeshStandardMaterial({
        color: '#b89452',
        metalness: 0.72,
        roughness: 0.38,
        emissive: new THREE.Color('#201708'),
        emissiveIntensity: 0.16,
      }),
      tankCap: new THREE.MeshStandardMaterial({ color: '#785e38', metalness: 0.78, roughness: 0.38 }),
      collar: new THREE.MeshStandardMaterial({ color: '#394550', metalness: 0.68, roughness: 0.42 }),
      glow: new THREE.MeshStandardMaterial({
        color: '#bdf5ee',
        emissive: new THREE.Color('#4ecbb8'),
        emissiveIntensity: 0.85,
        metalness: 0.15,
        roughness: 0.45,
      }),
      crate: new THREE.MeshStandardMaterial(surface('paintDark')),
      strip: new THREE.MeshStandardMaterial({
        color: '#3a2c1c',
        emissive: new THREE.Color('#ff9d4d'),
        emissiveIntensity: 1.05,
        metalness: 0.25,
        roughness: 0.55,
      }),
      ingot: new THREE.MeshStandardMaterial(surface('steelLight', { roughness: 0.32 })),
      dark: new THREE.MeshStandardMaterial(surface('paintDark')),
    }
  }, [])

  useEffect(() => () => {
    Object.values(mats).forEach((m) => m.dispose())
  }, [mats])

  return (
    <group name="luna-cargo-depot" position={position} raycast={() => null}>
      {/* 八角装甲平台：托起物资并建立贴地锚点 */}
      <mesh position={[0, 0.06, 0]} receiveShadow raycast={() => null}>
        <cylinderGeometry args={[2.15, 2.32, 0.12, 8]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.125, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[1.88, 2.02, 8]} />
        <meshBasicMaterial color="#ffb066" transparent opacity={0.32} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* 后部低温汇流总管：把三只氦-3 贮罐串联为完整管路 */}
      <mesh position={[0, 0.44, -0.68]} rotation={[0, 0, Math.PI / 2]} material={mats.collar} castShadow raycast={() => null}>
        <cylinderGeometry args={[0.045, 0.045, 2.05, 8]} />
      </mesh>

      {/* 三只氦-3低温罐（严格贴合平台 y=0.12：支腿 → 下封头 → 筒体 → 上封头 → 泄压阀） */}
      {[-0.92, 0, 0.92].map((x, i) => (
        <group key={i} position={[x, 0.12, -0.35]}>
          {/* 三脚支腿 + 支管连通后方总管 */}
          {[0, 1, 2].map((leg) => {
            const a = (leg / 3) * Math.PI * 2 + 0.4
            return (
              <mesh
                key={leg}
                position={[Math.cos(a) * 0.21, 0.09, Math.sin(a) * 0.21]}
                material={mats.collar}
                castShadow
                raycast={() => null}
              >
                <boxGeometry args={[0.055, 0.18, 0.055]} />
              </mesh>
            )
          })}
          <mesh position={[0, 0.32, -0.26]} rotation={[Math.PI / 2, 0, 0]} material={mats.collar} raycast={() => null}>
            <cylinderGeometry args={[0.032, 0.032, 0.24, 6]} />
          </mesh>
          {/* 下封头 */}
          <mesh position={[0, 0.16, 0]} scale={[1, 0.42, 1]} material={mats.tankCap} castShadow raycast={() => null}>
            <sphereGeometry args={[0.26, 16, 8]} />
          </mesh>
          {/* 罐体主筒（底 0.16 .. 顶 1.00） */}
          <mesh position={[0, 0.58, 0]} material={mats.tank} castShadow raycast={() => null}>
            <cylinderGeometry args={[0.26, 0.26, 0.84, 16]} />
          </mesh>
          {/* 上封头 + 顶部泄压阀组 */}
          <mesh position={[0, 1.0, 0]} scale={[1, 0.48, 1]} material={mats.tankCap} castShadow raycast={() => null}>
            <sphereGeometry args={[0.26, 16, 8]} />
          </mesh>
          <mesh position={[0, 1.14, 0]} material={mats.collar} raycast={() => null}>
            <cylinderGeometry args={[0.055, 0.075, 0.12, 8]} />
          </mesh>
          {/* 上下加固钢箍 + 温和发光液位环 */}
          <mesh position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.collar} raycast={() => null}>
            <torusGeometry args={[0.268, 0.022, 8, 24]} />
          </mesh>
          <mesh position={[0, 0.92, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.glow} raycast={() => null}>
            <torusGeometry args={[0.266, 0.018, 8, 24]} />
          </mesh>
          {/* 前窗液位：暗色框 + 随库存升降的液柱 */}
          <mesh position={[0, 0.58, 0.258]} material={mats.dark} raycast={() => null}>
            <boxGeometry args={[0.1, 0.64, 0.018]} />
          </mesh>
          <mesh
            position={[0, 0.28 + 0.3 * he3Fill, 0.268]}
            scale={[1, Math.max(0.06, he3Fill), 1]}
            material={mats.glow}
            raycast={() => null}
          >
            <boxGeometry args={[0.05, 0.6, 0.012]} />
          </mesh>
        </group>
      ))}

      {/* 合金锭堆：底部钢托盘 + 梯形截面锭块 + 捆扎钢带 */}
      {alloyTier > 0 && (
        <mesh position={[0.92, 0.14, 0.58]} rotation={[0, 0.08, 0]} material={mats.collar} receiveShadow raycast={() => null}>
          <boxGeometry args={[0.82, 0.04, 0.46]} />
        </mesh>
      )}
      {Array.from({ length: alloyTier }).map((_, i) => (
        <group key={`ingot-${i}`} position={[0.92, 0.22 + i * 0.12, 0.58]} rotation={[0, 0.08, 0]}>
          <mesh material={mats.ingot} castShadow raycast={() => null}>
            <boxGeometry args={[0.7, 0.1, 0.36]} />
          </mesh>
          {[-0.2, 0.2].map((sx) => (
            <mesh key={sx} position={[sx, 0, 0]} material={mats.collar} raycast={() => null}>
              <boxGeometry args={[0.03, 0.11, 0.38]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* 组件箱：带托脚、护角框与橙色受载条 */}
      {compVisible && (
        <group position={[-0.72, 0.34, 0.55]} rotation={[0, -0.18, 0]}>
          <mesh material={mats.crate} castShadow raycast={() => null}>
            <boxGeometry args={[0.56, 0.4, 0.48]} />
          </mesh>
          <mesh position={[0, 0.21, 0]} material={mats.collar} raycast={() => null}>
            <boxGeometry args={[0.6, 0.045, 0.52]} />
          </mesh>
          <mesh position={[0, -0.2, 0]} material={mats.collar} raycast={() => null}>
            <boxGeometry args={[0.6, 0.045, 0.52]} />
          </mesh>
          <mesh position={[0, 0.02, 0.246]} material={mats.strip} raycast={() => null}>
            <boxGeometry args={[0.38, 0.11, 0.018]} />
          </mesh>
        </group>
      )}

      {/* 装货区导引灯柱：钢框 + 冷光灯带 */}
      <group position={[0, 0.58, -1.38]}>
        <mesh material={mats.collar} raycast={() => null}>
          <boxGeometry args={[0.38, 0.96, 0.08]} />
        </mesh>
        <mesh position={[0, 0.1, 0.044]} material={mats.glow} raycast={() => null}>
          <boxGeometry args={[0.14, 0.48, 0.012]} />
        </mesh>
      </group>
    </group>
  )
}
