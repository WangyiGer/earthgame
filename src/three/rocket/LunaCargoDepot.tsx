import { useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from '../../store/useStore'
import { surface } from '../materials/palette'

/**
 * 月面发射场物资堆场
 * ------------------------------------------------------------
 * 参考《异星探险家》的资源实体：氦-3 不是 HUD 里的一行数字，
 * 而是三只带受载灯带的低温罐；合金是码放的锭堆，组件是挂橙条的暗色箱。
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
        color: '#c7a25b',
        metalness: 0.74,
        roughness: 0.35,
        emissive: new THREE.Color('#241a0a'),
        emissiveIntensity: 0.22,
      }),
      tankCap: new THREE.MeshStandardMaterial({ color: '#8a6b3e', metalness: 0.8, roughness: 0.36 }),
      glow: new THREE.MeshStandardMaterial({
        color: '#dfffff',
        emissive: new THREE.Color('#7fffe0'),
        emissiveIntensity: 1.8,
        metalness: 0.15,
        roughness: 0.55,
      }),
      crate: new THREE.MeshStandardMaterial(surface('paintDark')),
      strip: new THREE.MeshStandardMaterial({
        color: '#3a2c1c',
        emissive: new THREE.Color('#ffb066'),
        emissiveIntensity: 1.6,
        metalness: 0.25,
        roughness: 0.6,
      }),
      ingot: new THREE.MeshStandardMaterial(surface('steelLight', { roughness: 0.3 })),
      dark: new THREE.MeshStandardMaterial(surface('paintDark')),
    }
  }, [])

  return (
    <group name="luna-cargo-depot" position={position} raycast={() => null}>
      {/* 小平台：把物资从月壤上"托起来"，同时给出尺度锚点 */}
      <mesh position={[0, 0.06, 0]} receiveShadow raycast={() => null}>
        <cylinderGeometry args={[2.15, 2.3, 0.12, 24]} />
        <meshStandardMaterial {...surface('steelDark')} />
      </mesh>
      <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[1.9, 2.05, 32]} />
        <meshBasicMaterial color="#ffb066" transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      {/* 三只氦-3低温罐 */}
      {[-0.92, 0, 0.92].map((x, i) => (
        <group key={i} position={[x, 0.1, -0.35]}>
          <mesh material={mats.tank} castShadow raycast={() => null}>
            <cylinderGeometry args={[0.26, 0.26, 0.9, 16]} />
          </mesh>
          <mesh position={[0, 0.85, 0]} scale={[1, 0.5, 1]} material={mats.tankCap} castShadow raycast={() => null}>
            <sphereGeometry args={[0.26, 16, 8]} />
          </mesh>
          <mesh position={[0, 0.66, 0]} material={mats.glow} raycast={() => null}>
            <torusGeometry args={[0.268, 0.024, 8, 24]} />
          </mesh>
          {/* 前窗液位：高度随库存变化 */}
          <mesh
            position={[0, 0.1 + 0.31 * he3Fill, 0.266]}
            scale={[1, he3Fill, 1]}
            material={mats.glow}
            raycast={() => null}
          >
            <boxGeometry args={[0.055, 0.62, 0.012]} />
          </mesh>
          <mesh position={[0, 0.2, 0.27]} material={mats.dark} raycast={() => null}>
            <boxGeometry args={[0.11, 0.18, 0.016]} />
          </mesh>
        </group>
      ))}

      {/* 合金锭堆：层数随库存 */}
      {Array.from({ length: alloyTier }).map((_, i) => (
        <mesh
          key={`ingot-${i}`}
          position={[0.92, 0.22 + i * 0.13, 0.58]}
          rotation={[0, 0.08, 0]}
          material={mats.ingot}
          castShadow
          raycast={() => null}
        >
          <boxGeometry args={[0.7, 0.11, 0.36]} />
        </mesh>
      ))}

      {/* 组件箱：暗金属箱 + 橙色受载条 */}
      {compVisible && (
        <group position={[-0.72, 0.34, 0.55]} rotation={[0, -0.18, 0]}>
          <mesh material={mats.crate} castShadow raycast={() => null}>
            <boxGeometry args={[0.56, 0.4, 0.48]} />
          </mesh>
          <mesh position={[0, 0.02, 0.246]} material={mats.strip} raycast={() => null}>
            <boxGeometry args={[0.38, 0.12, 0.018]} />
          </mesh>
          <lineSegments raycast={() => null}>
            <edgesGeometry args={[new THREE.BoxGeometry(0.56, 0.4, 0.48)]} />
            <lineBasicMaterial color="#5c6b78" transparent opacity={0.55} />
          </lineSegments>
        </group>
      )}

      {/* 侧面的冷光标识：不写字，只给一条竖直光带读"这里是装货区" */}
      <group position={[0, 0.55, -1.38]}>
        <mesh material={mats.dark} raycast={() => null}>
          <boxGeometry args={[0.42, 1.05, 0.06]} />
        </mesh>
        <mesh position={[0, 0.1, 0.035]} material={mats.glow} raycast={() => null}>
          <boxGeometry args={[0.16, 0.52, 0.012]} />
        </mesh>
      </group>
    </group>
  )
}
