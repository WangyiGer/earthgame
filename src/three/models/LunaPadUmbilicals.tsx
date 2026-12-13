/**
 * LunaPadUmbilicals —— 勤务塔脐带面板 / 脱落接头 / 成束线缆
 * =================================================================
 * 原文件丢失。LunarRocket 把它挂在勤务塔 group（塔柱局部原点）里，
 * 原注释：P1-5 脐带面板 / 脱落接头 / 成束线缆（挂点避开摆臂扫掠层）。
 *
 * 塔柱在局部 x=0、高 6.8；这里只在塔柱朝火箭的一侧（-X）铺三组
 * 脐带面板：低温推进剂、供电、数据，各自带一根垂下的线束和快脱接头。
 */
const STEEL_MID = '#5f6b75'
const STEEL_DARK = '#2f3942'
const ORANGE = '#d9622c'
const CYAN = '#35e0ff'

function UmbilicalPanel({
  y,
  z,
  color,
  label,
}: {
  y: number
  z: number
  color: string
  label: string
}) {
  return (
    <group position={[-0.14, y, z]} name={`umbilical-${label}`}>
      {/* 面板本体 */}
      <mesh castShadow raycast={() => null}>
        <boxGeometry args={[0.12, 0.42, 0.34]} />
        <meshStandardMaterial color={STEEL_MID} roughness={0.6} metalness={0.45} />
      </mesh>
      {/* 功能色标条 */}
      <mesh position={[-0.065, 0, 0]} raycast={() => null}>
        <boxGeometry args={[0.015, 0.36, 0.06]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.4} />
      </mesh>
      {/* 快脱接头：朝火箭侧伸出的短块 */}
      <mesh position={[-0.1, -0.16, 0]} raycast={() => null} castShadow>
        <boxGeometry args={[0.14, 0.18, 0.2]} />
        <meshStandardMaterial color={STEEL_DARK} roughness={0.5} metalness={0.6} />
      </mesh>
      {/* 线束：从面板下沿垂下的弧形软管 */}
      <mesh position={[-0.02, -0.4, 0]} rotation={[0, 0, -0.35]} raycast={() => null}>
        <torusGeometry args={[0.22, 0.035, 6, 12, Math.PI * 0.85]} />
        <meshStandardMaterial color={STEEL_DARK} roughness={0.7} metalness={0.3} />
      </mesh>
      {/* 脱落指示灯 */}
      <mesh position={[-0.075, 0.24, 0]} raycast={() => null}>
        <sphereGeometry args={[0.02, 6, 6]} />
        <meshStandardMaterial color="#ff6a1a" emissive="#ff6a1a" emissiveIntensity={1.2} />
      </mesh>
    </group>
  )
}

export default function LunaPadUmbilicals() {
  return (
    <group name="luna-pad-umbilicals">
      <UmbilicalPanel y={1.35} z={0.3} color={CYAN} label="cryo" />
      <UmbilicalPanel y={3.15} z={-0.26} color="#ffb066" label="power" />
      <UmbilicalPanel y={4.95} z={0.34} color={ORANGE} label="data" />

      {/* 塔柱上的主干线槽：把三组脐带串成一条竖向管廊 */}
      <mesh position={[-0.1, 3.2, 0.06]} raycast={() => null}>
        <boxGeometry args={[0.08, 4.6, 0.1]} />
        <meshStandardMaterial color={STEEL_DARK} roughness={0.55} metalness={0.5} />
      </mesh>
    </group>
  )
}
