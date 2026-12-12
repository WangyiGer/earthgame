/**
 * PortEnvironment —— 港区环境壳（天空穹顶 / 海面 / 海堤 / 远景剪影）
 * =================================================================
 * 原文件丢失。EarthPortIsland 的调用契约：
 *   <PortEnvironment sunDir={sunDir} />   // sunDir 为归一化方向
 *
 * 港区是"海边发射场"：全天候冷灰天空 + 暗青海面 + 一道弧形海堤，
 * 地平线上压一排工业剪影，让 1:1 岛不至于悬在空里。
 * 全部是低面数背景件（不接收阴影、不参与碰撞）。
 */
import * as THREE from 'three'

const SEA = '#14384a'
const SKY_LOW = '#33485a'
const SKY_HIGH = '#16242f'
const WALL = '#7b868f'
const SILHOUETTE = '#132430'

export default function PortEnvironment({ sunDir }: { sunDir: [number, number, number] }) {
  const dir = new THREE.Vector3(...sunDir).normalize()

  return (
    <group name="port-environment">
      {/* 天空穹顶：外壳深色 + 地平线一圈冷光带
          半径必须小于相机 far（900）再留出相机偏移量，否则穹顶顶点被远裁剪面
          切掉，会在天空里留下大面积半透明楔形缺口。 */}
      <mesh>
        <sphereGeometry args={[780, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color={SKY_HIGH} side={THREE.BackSide} fog={false} />
      </mesh>
      <mesh position={[0, 6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[720, 780, 64]} />
        <meshBasicMaterial color={SKY_LOW} side={THREE.DoubleSide} fog={false} transparent opacity={0.9} />
      </mesh>

      {/* 太阳：按 sunDir 方向挂一块自发光圆盘（海的反射靠它给方向） */}
      <mesh position={[dir.x * 620, Math.max(20, dir.y * 620), dir.z * 620]}>
        <circleGeometry args={[26, 24]} />
        <meshBasicMaterial color="#ffe7c2" toneMapped={false} fog={false} />
      </mesh>

      {/* 海面：大圆盘，低粗糙度 + 高金属度，靠环境与太阳方向出反光 */}
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[700, 256]} />
        <meshStandardMaterial
          color={SEA}
          roughness={0.18}
          metalness={0.65}
          envMapIntensity={0.8}
        />
      </mesh>

      {/* 海堤：一圈半环，只保留朝海一侧（弧段 210°） */}
      <mesh position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[88, 1.4, 6, 96, Math.PI * 1.15]} />
        <meshStandardMaterial color={WALL} roughness={0.9} metalness={0.1} />
      </mesh>

      {/* 地平线工业剪影：12 栋，高低错落 */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 + 0.2
        const r = 300 + (i % 3) * 40
        const h = 26 + (i % 4) * 18
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r]}
            rotation={[0, -a, 0]}
            raycast={() => null}
          >
            <boxGeometry args={[18 + (i % 3) * 10, h, 14]} />
            <meshBasicMaterial color={SILHOUETTE} fog={false} />
          </mesh>
        )
      })}

      {/* 三座远景塔吊：港区的"重工业"轮廓 */}
      {[0.6, 2.4, 4.4].map((a, i) => (
        <group key={a} position={[Math.cos(a) * 120, 0, Math.sin(a) * 120]}>
          <mesh position={[0, 30, 0]} raycast={() => null}>
            <boxGeometry args={[2.2, 60, 2.2]} />
            <meshBasicMaterial color={SILHOUETTE} fog={false} />
          </mesh>
          <mesh position={[10 - i * 3, 58, 0]} rotation={[0, 0, 0.06]} raycast={() => null}>
            <boxGeometry args={[26, 1.6, 2]} />
            <meshBasicMaterial color={SILHOUETTE} fog={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
