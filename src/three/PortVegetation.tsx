import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Instance, Instances } from '@react-three/drei'
import { PORT_RADIUS } from './earthPortLayout'

/**
 * 港区生态点缀：平台外缘树列 + 绿篱 + 中央草带 + 风动草叶。
 *
 * 原来的“草坪”只是 4 个扁平的绿色盒子；本轮把草带改成真正的草叶簇：
 *   - 每个草簇是 3 张交叉的锥形叶片（单个 geometry，一个 InstancedMesh）；
 *   - 风由 MeshStandardMaterial.onBeforeCompile 注入顶点着色器，按实例位置
 *     错开相位，保留方向光/阴影/色调映射，不增加 draw call；
 *   - 树冠与绿篱同步做极轻微的风动，形成同一条风场。
 *
 * 所有位置确定性生成；草叶不参与碰撞，玩家仍能在步道上行走。
 */

const TREES = (() => {
  const out: { x: number; z: number; s: number; hue: number }[] = []
  // 近景树：中央通道两侧，保证第一人称出生视角就能看到绿色
  out.push({ x: -12, z: -20, s: 0.9, hue: 0 })
  out.push({ x: 12, z: -20, s: 0.94, hue: 1 })
  out.push({ x: -24, z: -32, s: 1.02, hue: 2 })
  out.push({ x: 24, z: -32, s: 0.98, hue: 3 })
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.24
    const r = PORT_RADIUS - 9.5 - (i % 3) * 4.2
    out.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      s: 0.82 + ((i * 17) % 24) / 100,
      hue: i % 4,
    })
  }
  return out
})()

/** 中央通道两侧的草带：把硬质铺装切成“林荫通道”，近景可见绿色面积 */
const LAWNS = [
  { p: [-8.8, 0.12, -14] as [number, number, number], s: [3.2, 0.26, 13] as [number, number, number] },
  { p: [8.8, 0.12, -14] as [number, number, number], s: [3.2, 0.26, 13] as [number, number, number] },
  { p: [-7.6, 0.12, 8] as [number, number, number], s: [2.8, 0.26, 10] as [number, number, number] },
  { p: [7.6, 0.12, 8] as [number, number, number], s: [2.8, 0.26, 10] as [number, number, number] },
]

const HEDGES = (() => {
  const out: { p: [number, number, number]; s: [number, number, number] }[] = []
  const inset = PORT_RADIUS - 5.4
  for (let i = 0; i < 6; i++) {
    const t = -inset + ((i + 0.5) / 6) * inset * 2
    out.push({ p: [t, 0.55, -inset], s: [inset / 3.2, 1.1, 1.2] })
    out.push({ p: [t, 0.55, inset], s: [inset / 3.2, 1.1, 1.2] })
    out.push({ p: [-inset, 0.55, t], s: [1.2, 1.1, inset / 3.2] })
    out.push({ p: [inset, 0.55, t], s: [1.2, 1.1, inset / 3.2] })
  }
  return out
})()

/* ---------------- 确定性草叶数据 ---------------- */

type GrassBlade = { x: number; z: number; s: number; h: number; rot: number; hue: number }

const GRASS = (() => {
  let seed = 0x2f6e2b1
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out: GrassBlade[] = []
  for (let li = 0; li < LAWNS.length; li++) {
    const lawn = LAWNS[li]
    const count = li < 2 ? 1500 : 1100
    for (let i = 0; i < count; i++) {
      out.push({
        x: lawn.p[0] + (rnd() - 0.5) * (lawn.s[0] - 0.25),
        z: lawn.p[2] + (rnd() - 0.5) * (lawn.s[2] - 0.25),
        s: 0.52 + rnd() * 0.38,
        h: 0.42 + rnd() * 0.38,
        rot: rnd() * Math.PI,
        hue: Math.floor(rnd() * 4),
      })
    }
  }
  // 外圈草簇：给硬质海岸与绿篱之间补一条更自然的过渡
  for (let i = 0; i < 500; i++) {
    const a = rnd() * Math.PI * 2
    const r = PORT_RADIUS - 10.5 - rnd() * 7
    out.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      s: 0.45 + rnd() * 0.32,
      h: 0.28 + rnd() * 0.25,
      rot: rnd() * Math.PI,
      hue: Math.floor(rnd() * 4),
    })
  }
  return out
})()

const GRASS_HUES = ['#5e9449', '#6ea355', '#4f8240', '#78aa5d']
const FLOWERS = GRASS
  .filter((_, i) => i % 15 === 0)
  .slice(0, 74)
  .map((g, i) => ({
    x: g.x + (i % 3 === 0 ? 0.18 : -0.14),
    z: g.z + (i % 2 === 0 ? 0.12 : -0.16),
    y: 0.42 + (g.h * 0.38),
    c: i % 4 === 0 ? '#f5e6a8' : i % 4 === 1 ? '#f8f5de' : '#e8bd68',
  }))

/* ---------------- 风动花粉 / 尘埃粒子 ---------------- */

type WindParticle = { x: number; y: number; z: number; phase: number; size: number; kind: number; alpha: number }

const PARTICLES = (() => {
  let seed = 0x71e4c3d
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out: WindParticle[] = []
  for (let li = 0; li < LAWNS.length; li++) {
    const lawn = LAWNS[li]
    for (let i = 0; i < 160; i++) {
      out.push({
        x: lawn.p[0] + (rnd() - 0.5) * (lawn.s[0] + 0.8),
        y: 0.34 + rnd() * 1.35,
        z: lawn.p[2] + (rnd() - 0.5) * (lawn.s[2] + 0.8),
        phase: rnd() * Math.PI * 2,
        size: 2.8 + rnd() * 4.6,
        kind: rnd() > 0.72 ? 1 : 0,
        alpha: 0.26 + rnd() * 0.44,
      })
    }
  }
  // 外圈少量种子，让风从草带向硬质铺装溢出
  for (let i = 0; i < 120; i++) {
    const a = rnd() * Math.PI * 2
    const r = PORT_RADIUS - 12 - rnd() * 8
    out.push({
      x: Math.cos(a) * r,
      y: 0.35 + rnd() * 1.1,
      z: Math.sin(a) * r,
      phase: rnd() * Math.PI * 2,
      size: 2.2 + rnd() * 3.8,
      kind: rnd() > 0.65 ? 1 : 0,
      alpha: 0.24 + rnd() * 0.36,
    })
  }
  return out
})()

const PARTICLE_VERT = `
  uniform float uTime;
  uniform float uWind;
  uniform float uPixelRatio;
  attribute float aPhase;
  attribute float aSize;
  attribute float aKind;
  attribute float aAlpha;
  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    float t = uTime * 0.75 + aPhase;
    vec3 p = position;
    float drift = sin(t * 1.7) * 0.38 * uWind + sin(t * 3.1 + aPhase) * 0.12;
    p.x += drift;
    p.z += cos(t * 1.35) * 0.4 * uWind;
    p.y += sin(t * 1.05 + aPhase) * 0.14;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (12.0 / max(1.0, -mvPosition.z)), 1.2, 12.0);
    gl_Position = projectionMatrix * mvPosition;

    vTint = mix(vec3(0.94, 0.88, 0.62), vec3(0.72, 0.84, 0.9), aKind);
    vAlpha = aAlpha * (0.75 + 0.25 * sin(t * 2.4 + aPhase));
  }
`

const PARTICLE_FRAG = `
  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float a = smoothstep(0.5, 0.08, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vTint, a);
  }
`

const WIND = {
  uTime: { value: 0 },
  uWind: { value: 0.92 },
}

/** 把一个标准材质改造成带风动的实例材质；风场共享同一组 uniform。 */
function useWind(
  material: THREE.MeshStandardMaterial,
  amount: number,
  height: number,
  grassTipTint = false,
) {
  useEffect(() => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = WIND.uTime
      shader.uniforms.uWind = WIND.uWind
      shader.vertexShader = shader.vertexShader.replace(
        'void main() {',
        `uniform float uTime;
        uniform float uWind;
        ${grassTipTint ? 'varying float vGrassH;' : ''}
        void main() {`,
      )
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float windPhase = 0.0;
        #ifdef USE_INSTANCING
          windPhase = instanceMatrix[3].x * 1.25 + instanceMatrix[3].z * 0.85;
        #endif
        float windH = clamp(position.y / ${height.toFixed(3)}, 0.0, 1.0);
        float gust = sin(uTime * 1.35 + windPhase) * 0.7
                   + sin(uTime * 2.65 + windPhase * 1.87) * 0.3;
        float bend = gust * uWind * ${amount.toFixed(3)} * windH * windH;
        transformed.x += bend;
        transformed.z += bend * 0.32;
        ${grassTipTint ? 'vGrassH = windH;' : ''}
        `,
      )
      if (grassTipTint) {
        shader.fragmentShader = shader.fragmentShader.replace(
          'void main() {',
          `varying float vGrassH;
          void main() {`,
        )
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          diffuseColor.rgb *= mix(vec3(0.58, 0.65, 0.45), vec3(1.08, 1.06, 0.88), clamp(vGrassH, 0.0, 1.0));
          `,
        )
      }
      material.userData.windShader = shader
    }
    material.needsUpdate = true
    return () => {
      material.onBeforeCompile = () => {}
      material.needsUpdate = true
    }
  }, [material, amount, height, grassTipTint])
}

/** 三张交叉的锥形叶片，单个实例 = 一簇草；双面材质下任何视角都能看到草叶。 */
function makeGrassGeometry() {
  const positions: number[] = []
  const indices: number[] = []
  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI
    const c = Math.cos(a)
    const s = Math.sin(a)
    const base = positions.length / 3
    const pts: [number, number, number][] = [
      [-0.045, 0, 0],
      [0.045, 0, 0],
      [-0.028, 0.36, 0.02],
      [0.028, 0.36, 0.02],
      [-0.009, 0.72, 0.05],
      [0.009, 0.72, 0.05],
    ]
    for (const [x, y, z] of pts) positions.push(x * c, y, x * s + z)
    indices.push(
      base, base + 1, base + 2,
      base + 1, base + 3, base + 2,
      base + 2, base + 3, base + 4,
      base + 3, base + 5, base + 4,
    )
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeParticleGeometry() {
  const positions: number[] = []
  const phases: number[] = []
  const sizes: number[] = []
  const kinds: number[] = []
  const alphas: number[] = []
  for (const p of PARTICLES) {
    positions.push(p.x, p.y, p.z)
    phases.push(p.phase)
    sizes.push(p.size)
    kinds.push(p.kind)
    alphas.push(p.alpha)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1))
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1))
  geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1))
  return geo
}

export default function PortVegetation() {
  const trunkMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#57402e', roughness: 0.95, metalness: 0 }),
    [],
  )
  const leafMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#4b7d43', roughness: 0.88, metalness: 0.02 }),
    [],
  )
  const hedgeMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#3f6a3b', roughness: 0.95, metalness: 0 }),
    [],
  )
  const grassMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#5c9146',
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    [],
  )
  const grassGeo = useMemo(makeGrassGeometry, [])
  const particleGeo = useMemo(makeParticleGeometry, [])
  const particleMat = useMemo(
    () => new THREE.ShaderMaterial({
      uniforms: {
        uTime: WIND.uTime,
        uWind: WIND.uWind,
        uPixelRatio: { value: 1 },
      },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
    [],
  )
  const dpr = useThree((s) => s.viewport.dpr)
  useEffect(() => {
    particleMat.uniforms.uPixelRatio.value = dpr
  }, [particleMat, dpr])
  useWind(leafMat, 0.09, 1.3)
  useWind(hedgeMat, 0.035, 1.0)
  useWind(grassMat, 0.24, 0.72, true)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    WIND.uTime.value = t
    WIND.uWind.value = 0.82 + Math.sin(t * 0.72) * 0.16 + Math.sin(t * 2.05) * 0.07
  })

  return (
    <group name="port-vegetation">
      {/* 树干：18 个圆柱合并为 1 个 InstancedMesh */}
      <Instances limit={TREES.length} frustumCulled={false}>
        <cylinderGeometry args={[0.11, 0.18, 4.2, 6]} />
        <primitive object={trunkMat} attach="material" />
        {TREES.map((t, i) => (
          <Instance key={`t${i}`} position={[t.x, 2.1 * t.s, t.z]} scale={[t.s, t.s, t.s]} />
        ))}
      </Instances>

      {/* 树冠：两层球形树冠，颜色按 hue 在 4 个绿色之间变化；带轻微树冠风动 */}
      <Instances limit={TREES.length * 2} frustumCulled={false}>
        <sphereGeometry args={[1, 9, 7]} />
        <primitive object={leafMat} attach="material" />
        {TREES.map((t, i) => (
          <Instance
            key={`l${i}`}
            position={[t.x, 4.8 * t.s, t.z]}
            scale={[2.15 * t.s, 2.7 * t.s, 2.15 * t.s]}
            color={['#4b7d43', '#568a49', '#3f703d', '#5d8d4e'][t.hue]}
          />
        ))}
        {TREES.map((t, i) => (
          <Instance
            key={`l2${i}`}
            position={[t.x + 1.1 * t.s, 3.4 * t.s, t.z - 0.7 * t.s]}
            scale={[1.35 * t.s, 1.55 * t.s, 1.35 * t.s]}
            color={['#5d8d4e', '#4b7d43', '#568a49', '#3f703d'][t.hue]}
          />
        ))}
      </Instances>

      {/* 绿篱：平台四边各 6 段，轻微风动 */}
      <Instances limit={HEDGES.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={hedgeMat} attach="material" />
        {HEDGES.map((h, i) => (
          <Instance key={`h${i}`} position={h.p} scale={h.s} />
        ))}
      </Instances>

      {/* 草坪底：保留低矮的深绿基底，草叶在它上面生长 */}
      <Instances limit={LAWNS.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#416d38" roughness={0.95} metalness={0} />
        {LAWNS.map((l, i) => (
          <Instance key={`lawn${i}`} position={l.p} scale={l.s} />
        ))}
      </Instances>

      {/* 风动草叶：三张交叉叶片，一个 InstancedMesh 完成整片草地 */}
      <group name="port-grass">
        <Instances limit={GRASS.length} frustumCulled={false}>
          <primitive object={grassGeo} attach="geometry" />
          <primitive object={grassMat} attach="material" />
          {GRASS.map((g, i) => (
            <Instance
              key={`g${i}`}
              position={[g.x, 0.26, g.z]}
              scale={[g.s, g.h, g.s]}
              rotation={[0, g.rot, 0]}
              color={GRASS_HUES[g.hue]}
            />
          ))}
        </Instances>
      </group>

      {/* 零星花头：只作为近景细节，给草带一点真实的杂色 */}
      <group name="port-flowers">
        <Instances limit={FLOWERS.length} frustumCulled={false}>
          <sphereGeometry args={[0.055, 6, 4]} />
          <meshStandardMaterial color="#f2e5ae" roughness={0.7} metalness={0} />
          {FLOWERS.map((f, i) => (
            <Instance key={`f${i}`} position={[f.x, f.y, f.z]} color={f.c} />
          ))}
        </Instances>
      </group>
      {/* 风动花粉/尘埃：草带上方的柔和光点，与草叶共享同一阵风 */}
      <points
        name="port-wind-particles"
        geometry={particleGeo}
        material={particleMat}
        frustumCulled={false}
      />
    </group>
  )
}
