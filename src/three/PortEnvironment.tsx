/**
 * PortEnvironment —— 港区环境壳（黄昏天空穹顶 / 海面 / 海堤 / 远景天际线）
 * =================================================================
 * EarthPortIsland 的调用契约：`<PortEnvironment sunDir={sunDir} />`（sunDir 为归一化方向）。
 *
 * §304 外观强化：原版是「纯色半球 + 纯色圆盘海 + 几何方块剪影」，读起来像一块
 * 深色幕布。现在：
 *   · 天空穹顶：ShaderMaterial 渐变（天顶深靛 → 中层蓝灰 → 地平线；朝太阳方位
 *     暖橙、背日方位冷青），叠加程序化薄云（被余晖打亮）、高空星点、日面与日晕；
 *   · 海面：同一条天空函数做菲涅尔反射 + 四组解析波法线 + 太阳高光带 + 距离雾化，
 *     太阳落点方向有一条真实的反光带；
 *   · 远景：26 组按方位角确定性摆放的工业剪影（仓库 / 烟囱 / 冷却塔 / 储罐 /
 *     门机 / 桅杆），吃场景雾做纵深；近处三座塔吊补了平衡臂与配重。
 * 全部 raycast 关闭、不参与碰撞；天空与海面不投/不收阴影。
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const WALL = '#7b868f'
/** 天空穹顶半径：必须小于相机 far(900) 再留相机偏移，避免被远裁剪面切出楔形缺口 */
const SKY_RADIUS = 780
/** 海面圆盘半径：比穹顶小一圈；穹顶向下多包 0.14 rad 遮住海天之间的缝 */
const SEA_RADIUS = 762

/** 共享 GLSL：噪声 + 黄昏天空底色（天空穹顶与海面反射共用，保证水天一色） */
const SKY_COMMON = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

/** 日落方位权重：1 = 正对太阳方位角，0 = 背对 */
float sunAzimuthWeight(vec3 dir) {
  vec2 az = normalize(dir.xz + vec2(1e-4));
  vec2 sunAz = normalize(uSunDir.xz + vec2(1e-4));
  return clamp(dot(az, sunAz) * 0.5 + 0.5, 0.0, 1.0);
}

/** 黄昏天空底色（不含云与星）。dir 需归一化。 */
vec3 skyBase(vec3 dir) {
  vec3 sunDir = normalize(uSunDir);
  float h = max(dir.y, 0.0);
  float warm = pow(sunAzimuthWeight(dir), 2.6);
  // 天顶深靛 → 中层蓝灰 → 地平线（朝日暖橙 / 背日冷青灰）
  vec3 zenith = vec3(0.010, 0.024, 0.068);
  vec3 mid = mix(vec3(0.040, 0.095, 0.170), vec3(0.160, 0.130, 0.190), warm);
  vec3 horizon = mix(vec3(0.120, 0.200, 0.270), vec3(1.050, 0.480, 0.190), warm);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.16, h));
  col = mix(col, zenith, smoothstep(0.10, 0.56, h));
  // 日晕：宽晕 + 收紧的内晕
  float sd = max(dot(dir, sunDir), 0.0);
  col += vec3(1.0, 0.55, 0.22) * pow(sd, 16.0) * 0.32;
  col += vec3(1.0, 0.72, 0.42) * pow(sd, 150.0) * 0.85;
  return col;
}
`

const SKY_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SKY_FRAG = /* glsl */ `
varying vec3 vWorldPos;
${SKY_COMMON}

void main() {
  vec3 dir = normalize(vWorldPos - cameraPosition);
  float h = dir.y;
  vec3 col = skyBase(dir);

  // 低空薄云带：朝日一侧被余晖打亮成暖橙，背日一侧压成蓝灰
  float band = smoothstep(0.012, 0.085, h) * (1.0 - smoothstep(0.24, 0.52, h));
  if (band > 0.001) {
    vec2 uv = dir.xz / (max(h, 0.02) + 0.22);
    float c1 = fbm(uv * 1.30 + vec2(uTime * 0.004, 0.0));
    float c2 = fbm(uv * 3.10 - vec2(uTime * 0.007, 3.7));
    float dens = smoothstep(0.44, 0.72, c1) * (0.62 + 0.38 * c2);
    float glow = pow(sunAzimuthWeight(dir), 2.2);
    vec3 lit = mix(vec3(0.095, 0.135, 0.205), vec3(1.02, 0.46, 0.26), glow);
    lit = mix(lit, vec3(1.05, 0.80, 0.55), pow(sunAzimuthWeight(dir), 9.0) * 0.55);
    col = mix(col, lit, clamp(dens * band * 0.8, 0.0, 1.0));
  }

  // 高空星点：只在高仰角且远离太阳处若隐若现
  float starFade = smoothstep(0.30, 0.72, h) * (1.0 - 0.85 * pow(max(dot(dir, normalize(uSunDir)), 0.0), 24.0));
  if (starFade > 0.001) {
    vec3 g = floor(dir * 340.0);
    float r = hash21(g.xy + g.z * 7.13);
    float tw = 0.72 + 0.28 * sin(uTime * 1.6 + r * 43.0);
    float star = smoothstep(0.9974, 0.9996, r) * tw;
    col += vec3(0.78, 0.86, 1.0) * star * starFade * 0.9;
  }

  // 日面（略大于真实角径，黄昏日落更有戏）
  float sd = dot(dir, normalize(uSunDir));
  col = mix(col, vec3(1.55, 1.20, 0.82), smoothstep(0.99952, 0.99976, sd));

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const SEA_FRAG = /* glsl */ `
varying vec3 vWorldPos;
${SKY_COMMON}

/** 四组方向波叠加的水面法线（解析梯度）；detail 随距离衰减，避免远处高频闪烁 */
vec3 seaNormal(vec2 p, float t, float detail) {
  vec2 g = vec2(0.0);
  g += vec2(0.86, 0.51) * cos(dot(p, vec2(0.86, 0.51)) * 0.155 + t * 0.55) * 0.060;
  g += vec2(-0.42, 0.91) * cos(dot(p, vec2(-0.42, 0.91)) * 0.270 + t * 0.82) * 0.050 * detail;
  g += vec2(0.97, -0.24) * cos(dot(p, vec2(0.97, -0.24)) * 0.610 + t * 1.30) * 0.032 * detail;
  g += vec2(-0.71, -0.70) * cos(dot(p, vec2(-0.71, -0.70)) * 1.250 + t * 2.05) * 0.017 * detail;
  return normalize(vec3(-g.x, 1.0, -g.y));
}

void main() {
  vec3 toCam = cameraPosition - vWorldPos;
  float dist = length(toCam);
  vec3 viewDir = toCam / max(dist, 1e-4);

  float detail = clamp(exp(-dist * 0.0042), 0.0, 1.0);
  vec3 n = seaNormal(vWorldPos.xz, uTime, detail);
  n = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.30 + 0.70 * detail));

  // 菲涅尔反射天空
  vec3 refl = reflect(-viewDir, n);
  refl.y = abs(refl.y) + 0.02;
  vec3 reflCol = skyBase(normalize(refl));
  float ndv = clamp(dot(n, viewDir), 0.0, 1.0);
  float fres = 0.025 + 0.975 * pow(1.0 - ndv, 5.0);
  vec3 deep = vec3(0.006, 0.028, 0.048);
  vec3 col = mix(deep, reflCol, clamp(fres, 0.0, 1.0) * 0.94);

  // 太阳高光带（波面法线扰动出的碎金）
  vec3 sunDir = normalize(uSunDir);
  vec3 hv = normalize(viewDir + sunDir);
  float nh = max(dot(n, hv), 0.0);
  col += vec3(1.0, 0.64, 0.34) * (pow(nh, 420.0) * 3.4 + pow(nh, 42.0) * 0.28);

  // 远处雾化到地平线色，海天过渡不出硬边；雾色压到地平线色的 0.82，保留一道可见的海天分界线
  // （完全融进天空时，远景剪影会像悬空贴在渐变上）
  vec3 haze = skyBase(normalize(vec3(-viewDir.x, 0.015, -viewDir.z)));
  float fogF = 1.0 - exp(-dist * 0.00155);
  col = mix(col, haze * 0.82, clamp(fogF, 0.0, 1.0) * 0.88);

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/* ---------------- 远景天际线（确定性摆放，纯低面数剪影） ---------------- */

interface FarPiece {
  a: number
  r: number
  kind: number
  w: number
  h: number
  yaw: number
}

/** 26 组：kind 0 仓库 / 1 烟囱 / 2 冷却塔 / 3 储罐 / 4 门机 / 5 桅杆塔 */
const FAR_SKYLINE: FarPiece[] = Array.from({ length: 26 }, (_, i) => {
  const kind = i % 6
  const a = (i / 26) * Math.PI * 2 + 0.13 + ((i * 13) % 7) * 0.012
  const r = 330 + ((i * 37) % 80)
  const w = 18 + ((i * 11) % 22)
  const h =
    kind === 1
      ? 46 + ((i * 7) % 26)
      : kind === 2
        ? 24 + ((i * 5) % 8)
        : kind === 5
          ? 50 + ((i * 9) % 20)
          : 12 + ((i * 7) % 14)
  return { a, r, kind, w, h, yaw: -a + ((i % 3) - 1) * 0.18 }
})

/** §304b 岸线剪影群：每个地标周围 4–8 个低矮厂房方块（确定性抖动），实例化渲染 */
interface BeltBox {
  x: number
  z: number
  w: number
  d: number
  h: number
  yaw: number
}
const FAR_BELT: BeltBox[] = (() => {
  const out: BeltBox[] = []
  FAR_SKYLINE.forEach((p, i) => {
    const n = 4 + ((i * 7) % 5)
    for (let k = 0; k < n; k++) {
      const a2 = p.a + ((((i * 31 + k * 17) % 100) / 100) - 0.5) * 0.12
      const r2 = p.r + ((((i * 13 + k * 29) % 60) / 60) - 0.5) * 66
      out.push({
        x: Math.cos(a2) * r2,
        z: Math.sin(a2) * r2,
        w: 10 + ((i * 7 + k * 11) % 16),
        d: 12,
        h: 4 + ((i * 5 + k * 13) % 13),
        yaw: -a2 + ((k % 3) - 1) * 0.22,
      })
    }
  })
  return out
})()

function FarSkyline() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#16283a' }), [])
  const beltRef = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = beltRef.current
    if (!im) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const pos = new THREE.Vector3()
    const scl = new THREE.Vector3()
    FAR_BELT.forEach((b, i) => {
      e.set(0, b.yaw, 0)
      q.setFromEuler(e)
      pos.set(b.x, b.h / 2, b.z)
      scl.set(b.w, b.h, b.d)
      m.compose(pos, q, scl)
      im.setMatrixAt(i, m)
    })
    im.instanceMatrix.needsUpdate = true
  }, [])
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <group name="port-far-skyline">
      {/* §304b 剪影群：在 26 个地标剪影周围各撒 4–8 个低矮厂房方块（InstancedMesh，1 draw call），
          让天际线从「孤立的几何贴片」变成一条连续有起伏的工业岸线 */}
      <instancedMesh ref={beltRef} args={[undefined, undefined, FAR_BELT.length]} material={mat} raycast={() => null} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      {FAR_SKYLINE.map((p, i) => {
        const x = Math.cos(p.a) * p.r
        const z = Math.sin(p.a) * p.r
        switch (p.kind) {
          case 1: // 烟囱
            return (
              <mesh key={i} position={[x, p.h / 2, z]} material={mat} raycast={() => null}>
                <cylinderGeometry args={[1.4, 2.3, p.h, 8]} />
              </mesh>
            )
          case 2: // 冷却塔（上窄下宽）
            return (
              <mesh key={i} position={[x, p.h / 2, z]} material={mat} raycast={() => null}>
                <cylinderGeometry args={[p.w * 0.32, p.w * 0.5, p.h, 14]} />
              </mesh>
            )
          case 3: {
            // 储罐：筒身 + 锥顶（不做半球顶，远景里半球顶容易被近景建筑遮住筒身后误读成「漂浮」）
            const r = p.w * 0.42
            const bodyH = p.h * 0.80
            return (
              <group key={i} position={[x, 0, z]} rotation={[0, p.yaw, 0]}>
                <mesh position={[0, bodyH / 2, 0]} material={mat} raycast={() => null}>
                  <cylinderGeometry args={[r, r, bodyH, 16]} />
                </mesh>
                <mesh position={[0, bodyH + r * 0.34, 0]} material={mat} raycast={() => null}>
                  <coneGeometry args={[r, r * 0.68, 16]} />
                </mesh>
              </group>
            )
          }
          case 4: {
            // 门机：双腿 + 横梁 + 前伸臂
            const legH = p.h + 14
            const span = p.w * 0.55
            return (
              <group key={i} position={[x, 0, z]} rotation={[0, p.yaw, 0]}>
                <mesh position={[-span / 2, legH / 2, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[1.1, legH, 1.1]} />
                </mesh>
                <mesh position={[span / 2, legH / 2, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[1.1, legH, 1.1]} />
                </mesh>
                <mesh position={[0, legH, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[span + 6, 1.3, 1.3]} />
                </mesh>
                <mesh position={[span * 0.5 + 7, legH + 0.8, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[15, 0.9, 0.9]} />
                </mesh>
              </group>
            )
          }
          case 5: // 桅杆塔：细身 + 顶部横担
            return (
              <group key={i} position={[x, 0, z]} rotation={[0, p.yaw, 0]}>
                <mesh position={[0, p.h / 2, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[p.w * 0.22, p.h, p.w * 0.22]} />
                </mesh>
                <mesh position={[0, p.h * 0.72, 0]} material={mat} raycast={() => null}>
                  <boxGeometry args={[p.w * 0.5, 1.2, p.w * 0.3]} />
                </mesh>
              </group>
            )
          default: // 仓库 / 厂房
            return (
              <mesh key={i} position={[x, p.h / 2, z]} rotation={[0, p.yaw, 0]} material={mat} raycast={() => null}>
                <boxGeometry args={[p.w, p.h, 14]} />
              </mesh>
            )
        }
      })}
    </group>
  )
}

export default function PortEnvironment({ sunDir }: { sunDir: [number, number, number] }) {
  const sunVec = useMemo(() => new THREE.Vector3(...sunDir).normalize(), [sunDir])
  const skyRef = useRef<THREE.Mesh>(null)
  const craneMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#15232f' }), [])

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunDir: { value: sunVec }, uTime: { value: 0 } },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [sunVec],
  )
  const seaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSunDir: { value: sunVec }, uTime: { value: 0 } },
        vertexShader: SKY_VERT,
        fragmentShader: SEA_FRAG,
        fog: false,
      }),
    [sunVec],
  )
  useEffect(
    () => () => {
      skyMat.dispose()
      seaMat.dispose()
    },
    [skyMat, seaMat],
  )
  useEffect(() => () => craneMat.dispose(), [craneMat])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    skyMat.uniforms.uTime.value = t
    seaMat.uniforms.uTime.value = t
    // 天空穹顶跟随相机水平移动：走远后地平线仍保持在无穷远
    if (skyRef.current) skyRef.current.position.set(state.camera.position.x, 0, state.camera.position.z)
  })

  return (
    <group name="port-environment">
      {/* 天空穹顶：向下多包 0.14 rad，遮住海面边缘与地平线之间的缝 */}
      <mesh ref={skyRef} material={skyMat} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[SKY_RADIUS, 48, 28, 0, Math.PI * 2, 0, Math.PI / 2 + 0.14]} />
      </mesh>

      {/* 海面：半径 762 的圆盘，着色器内做天空反射 + 解析波法线 + 太阳高光 */}
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={seaMat} raycast={() => null}>
        <circleGeometry args={[SEA_RADIUS, 128]} />
      </mesh>

      {/* 海堤：一圈半环，只保留朝海一侧（弧段 210°） */}
      <mesh position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[88, 1.4, 6, 96, Math.PI * 1.15]} />
        <meshStandardMaterial color={WALL} roughness={0.9} metalness={0.1} />
      </mesh>

      {/* 远景天际线：26 组工业剪影，吃场景雾做纵深 */}
      <FarSkyline />

      {/* 近景三座塔吊：塔身 + 起重臂 + 平衡臂 + 配重 + 塔帽。
          §304 从 r=120 外推到 r=232：原半径离轨道机位 [64,30,64] 只有 35 m，60 m 塔身像一张
          贴在镜头前的「T」形剪纸；外推后落进远景雾带，成为天际线上的塔吊剪影 */}
      {[0.6, 2.4, 4.4].map((a, i) => (
        <group key={a} position={[Math.cos(a) * 232, 0, Math.sin(a) * 232]} rotation={[0, -a, 0]}>
          {/* 混凝土墩台：让塔吊站在海上平台而不是直接插进海面 */}
          <mesh position={[0, 0.6, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[11, 4.4, 11]} />
          </mesh>
          <mesh position={[0, 30, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[2.2, 60, 2.2]} />
          </mesh>
          <mesh position={[9 - i * 3, 58.6, 0]} rotation={[0, 0, 0.05]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[30, 1.4, 1.8]} />
          </mesh>
          <mesh position={[-6.4, 57.6, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[9, 1.5, 2]} />
          </mesh>
          <mesh position={[-10.8, 55.4, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[2.2, 3.4, 2.2]} />
          </mesh>
          <mesh position={[0, 61.6, 0]} raycast={() => null} material={craneMat}>
            <boxGeometry args={[1.2, 3.2, 1.2]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}