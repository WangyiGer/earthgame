import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Instance, Instances } from '@react-three/drei'
import { PORT_RADIUS } from './earthPortLayout'
import { getSnowDetailMaps, makeSculptedSnowDriftGeo } from './snowGeometry'
import { useDisposeOnUnmount } from './useDisposeOnUnmount'

/**
 * 港区极地地表：积雪带 / 雪堤 / 霜草 / 落雪（电影《流浪地球》冰封海岸）
 * ----------------------------------------------------------------
 * 旧版是「绿树 + 绿篱 + 绿色草坪 + 花粉」，与冰封海岸的 UEG 港区气质冲突。
 * 现全部替换为极地元素（零碰撞、零拾取）：
 *   · 中央通道两侧雪床 + 外缘雪堤（InstancedMesh）；
 *   · 霜草簇：沿用交叉叶片几何 + 风动着色器，颜色改为冰蓝/霜白；
 *   · 雪堆：原树列位置改为被风堆起的雪丘；
 *   · 落雪：950 颗 Points，顶点着色器里下落 + 风力横漂 + 模运算循环。
 */

/** 雪丘位置（原树列 / 岛缘，营造被风雪堆起的雪包） */
const DRIFTS = (() => {
  const out: { x: number; z: number; s: number; ry: number }[] = []
  out.push({ x: -12, z: -20, s: 1.0, ry: 0.2 })
  out.push({ x: 12, z: -20, s: 1.1, ry: 1.3 })
  out.push({ x: -24, z: -32, s: 1.35, ry: 2.1 })
  out.push({ x: 24, z: -32, s: 1.25, ry: 0.8 })
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.24
    const r = PORT_RADIUS - 11 - (i % 3) * 4.2
    out.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      s: 1.0 + ((i * 17) % 24) / 60,
      ry: a,
    })
  }
  return out
})()

/** 中央通道两侧的积雪带（贴地薄雪床，被上方雕塑雪包打散边缘） */
const LAWNS = [
  { p: [-8.8, 0.02, -14] as [number, number, number], s: [3.0, 0.07, 12.6] as [number, number, number] },
  { p: [8.8, 0.02, -14] as [number, number, number], s: [3.0, 0.07, 12.6] as [number, number, number] },
  { p: [-7.6, 0.02, 8] as [number, number, number], s: [2.6, 0.07, 9.6] as [number, number, number] },
  { p: [7.6, 0.02, 8] as [number, number, number], s: [2.6, 0.07, 9.6] as [number, number, number] },
]

/** 雪床上的起伏雪包：打破矩形边界，让积雪像被风吹堆出来 */
const MOUNDS = (() => {
  let seed = 0x51a9c3d
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out: { x: number; z: number; sx: number; sy: number; sz: number; ry: number; tone: number }[] = []
  LAWNS.forEach((lawn) => {
    for (let i = 0; i < 11; i++) {
      out.push({
        x: lawn.p[0] + (rnd() - 0.5) * (lawn.s[0] - 0.4),
        z: lawn.p[2] + (rnd() - 0.5) * (lawn.s[2] - 0.6),
        sx: 0.9 + rnd() * 0.95,
        sy: 0.24 + rnd() * 0.26,
        sz: 1.15 + rnd() * 1.45,
        ry: rnd() * Math.PI * 2,
        tone: Math.floor(rnd() * 3),
      })
    }
  })
  return out
})()

/** 岛缘环形雪堤：沿 r=PORT_RADIUS-1.6 连续微叠围合，紧贴 r=88 海堤内缘，留出 r=84.5..86.5 霜斑带 */
const BERMS = (() => {
  const count = 36
  const r = PORT_RADIUS - 1.6
  const segLen = (Math.PI * 2 * r) / count + 0.9
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2
    const h = 0.36 + ((i * 17) % 5) * 0.032
    return {
      p: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number],
      s: [1.6, h, segLen] as [number, number, number],
      ry: -a,
    }
  })
})()

/* ---------------- 确定性霜草数据 ---------------- */

type FrostBlade = { x: number; z: number; s: number; h: number; rot: number; hue: number }

const GRASS = (() => {
  let seed = 0x2f6e2b1
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out: FrostBlade[] = []
  for (let li = 0; li < LAWNS.length; li++) {
    const lawn = LAWNS[li]
    const count = li < 2 ? 84 : 64
    for (let i = 0; i < count; i++) {
      out.push({
        x: lawn.p[0] + (rnd() - 0.5) * (lawn.s[0] - 0.25),
        z: lawn.p[2] + (rnd() - 0.5) * (lawn.s[2] - 0.25),
        s: 0.4 + rnd() * 0.32,
        h: 0.14 + rnd() * 0.18,
        rot: rnd() * Math.PI,
        hue: Math.floor(rnd() * 4),
      })
    }
  }
  // 外缘零散霜草：从雪堤缝里冒出来的枯根
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2
    const r = PORT_RADIUS - 10.5 - rnd() * 7
    out.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      s: 0.36 + rnd() * 0.28,
      h: 0.12 + rnd() * 0.16,
      rot: rnd() * Math.PI,
      hue: Math.floor(rnd() * 4),
    })
  }
  return out
})()

const FROST_HUES = ['#e4eef7', '#f3f8fc', '#d9e7f2', '#f8fbfe']

/* ---------------- 落雪粒子 ---------------- */

type SnowFlake = { x: number; y: number; z: number; phase: number; size: number; speed: number; alpha: number }

const SNOWFLAKES = (() => {
  let seed = 0x71e4c3d
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const out: SnowFlake[] = []
  for (let i = 0; i < 950; i++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd()) * 86
    out.push({
      x: Math.cos(a) * r,
      y: rnd() * 28,
      z: Math.sin(a) * r,
      phase: rnd() * Math.PI * 2,
      size: 2.4 + rnd() * 4.2,
      speed: 1.3 + rnd() * 1.6,
      alpha: 0.3 + rnd() * 0.5,
    })
  }
  return out
})()

const SNOW_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  uniform float uPixelRatio;
  attribute float aPhase;
  attribute float aSize;
  attribute float aSpeed;
  attribute float aAlpha;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float fall = mod(p.y - uTime * aSpeed, 28.0);
    p.y = fall + 0.4;
    p.x += sin(uTime * 0.55 + aPhase) * 1.9 * uWind + sin(uTime * 0.23 + aPhase * 2.1) * 0.8 * uWind;
    p.z += cos(uTime * 0.42 + aPhase * 1.3) * 1.5 * uWind;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (15.0 / max(1.0, -mvPosition.z)), 1.0, 9.0);
    gl_Position = projectionMatrix * mvPosition;
    // 贴近地面时淡出，避免循环回顶部时突然出现
    vAlpha = aAlpha * smoothstep(0.0, 1.6, fall) * (0.75 + 0.25 * sin(uTime * 2.3 + aPhase));
  }
`

const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    float a = smoothstep(0.5, 0.08, r) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(0.88, 0.94, 1.0, a);
  }
`

const WIND = {
  uTime: { value: 0 },
  uWind: { value: 0.95 },
}

/** 把一个标准材质改造成带风动的实例材质；风场共享同一组 uniform。 */
function useWind(material: THREE.MeshStandardMaterial, amount: number, height: number) {
  useEffect(() => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = WIND.uTime
      shader.uniforms.uWind = WIND.uWind
      shader.vertexShader = shader.vertexShader.replace(
        'void main() {',
        `uniform float uTime;
        uniform float uWind;
        varying float vGrassH;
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
        float gust = sin(uTime * 1.45 + windPhase) * 0.7
                   + sin(uTime * 2.8 + windPhase * 1.87) * 0.3;
        float bend = gust * uWind * ${amount.toFixed(3)} * windH * windH;
        transformed.x += bend;
        transformed.z += bend * 0.32;
        vGrassH = windH;
        `,
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        'void main() {',
        `varying float vGrassH;
        void main() {`,
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.48, 0.58, 0.68), vec3(0.96, 0.98, 1.0), clamp(vGrassH, 0.0, 1.0));
        `,
      )
      material.userData.windShader = shader
    }
    material.needsUpdate = true
    return () => {
      material.onBeforeCompile = () => {}
      material.needsUpdate = true
    }
  }, [material, amount, height])
}

/** 5 根弧形外倾的耐寒枯芦簇，取代旧版僵硬垂直三角尖刺 */
function makeGrassGeometry() {
  const positions: number[] = []
  const indices: number[] = []
  const blades = 5
  for (let p = 0; p < blades; p++) {
    const a = (p / blades) * Math.PI * 2 + (p % 2) * 0.28
    const c = Math.cos(a)
    const s = Math.sin(a)
    const lean = 0.14 + (p % 3) * 0.05
    const hScale = 0.72 + (p % 3) * 0.14
    const ox = c * 0.04
    const oz = s * 0.04
    const base = positions.length / 3
    const pts: [number, number, number][] = [
      [-0.036, 0, 0],
      [0.036, 0, 0],
      [-0.024, 0.3 * hScale, lean * 0.4],
      [0.024, 0.3 * hScale, lean * 0.4],
      [-0.006, 0.62 * hScale, lean],
      [0.006, 0.62 * hScale, lean],
    ]
    for (const [lx, ly, lz] of pts) {
      positions.push(ox + lx * -s + lz * c, ly, oz + lx * c + lz * s)
    }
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

/** 梯形断面雪堤单元几何（单位宽×高×长，底面 y=0，顶面微圆弧隆起） */
function makeSnowBermGeo() {
  const shape = new THREE.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(0.5, 0)
  shape.lineTo(0.32, 0.88)
  shape.quadraticCurveTo(0, 1.06, -0.32, 0.88)
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 4,
    steps: 1,
  })
  geo.translate(0, 0, -0.5)
  geo.computeVertexNormals()
  return geo
}

function makeSnowGeometry() {
  const positions: number[] = []
  const phases: number[] = []
  const sizes: number[] = []
  const speeds: number[] = []
  const alphas: number[] = []
  for (const p of SNOWFLAKES) {
    positions.push(p.x, p.y, p.z)
    phases.push(p.phase)
    sizes.push(p.size)
    speeds.push(p.speed)
    alphas.push(p.alpha)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1))
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
  geo.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1))
  geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1))
  return geo
}

export default function PortVegetation() {
  const snowMaps = useMemo(() => getSnowDetailMaps(), [])
  const snowMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#d8e6f1',
      normalMap: snowMaps?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: snowMaps?.roughnessMap ?? null,
      roughness: snowMaps ? 1.0 : 0.94,
      metalness: 0.02,
    }),
    [snowMaps],
  )
  const snowBermMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#c9dae8',
      normalMap: snowMaps?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: snowMaps?.roughnessMap ?? null,
      roughness: snowMaps ? 1.0 : 0.96,
      metalness: 0,
    }),
    [snowMaps],
  )
  const lawnMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#cddde9',
      normalMap: snowMaps?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: snowMaps?.roughnessMap ?? null,
      roughness: snowMaps ? 1.0 : 0.95,
      metalness: 0,
    }),
    [snowMaps],
  )
  const grassMat = useMemo(
    () => new THREE.MeshStandardMaterial({
      color: '#dce8f2',
      emissive: '#8fa9be',
      emissiveIntensity: 0.08,
      roughness: 0.94,
      metalness: 0.01,
      side: THREE.DoubleSide,
    }),
    [],
  )
  const driftGeo = useMemo(() => makeSculptedSnowDriftGeo(24, 12, 11), [])
  const moundGeo = useMemo(() => makeSculptedSnowDriftGeo(18, 9, 23), [])
  const bermGeo = useMemo(makeSnowBermGeo, [])
  const grassGeo = useMemo(makeGrassGeometry, [])
  const snowGeo = useMemo(makeSnowGeometry, [])
  useDisposeOnUnmount(driftGeo, moundGeo, bermGeo, grassGeo, snowGeo, snowMat, snowBermMat, lawnMat, grassMat)
  const snowShaderMat = useMemo(
    () => new THREE.ShaderMaterial({
      uniforms: {
        uTime: WIND.uTime,
        uWind: WIND.uWind,
        uPixelRatio: { value: 1 },
      },
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }),
    [],
  )
  const dpr = useThree((s) => s.viewport.dpr)
  useEffect(() => {
    snowShaderMat.uniforms.uPixelRatio.value = dpr
  }, [snowShaderMat, dpr])
  useWind(grassMat, 0.16, 0.5)

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    WIND.uTime.value = t
    WIND.uWind.value = 0.9 + Math.sin(t * 0.72) * 0.18 + Math.sin(t * 2.05) * 0.08
  })

  return (
    <group name="port-vegetation">
      {/* 雪丘：雕塑风积造型，贴地不显肥皂枕头（InstancedMesh） */}
      <Instances limit={DRIFTS.length} frustumCulled={false}>
        <primitive object={driftGeo} attach="geometry" />
        <primitive object={snowMat} attach="material" />
        {DRIFTS.map((d, i) => (
          <Instance
            key={`d${i}`}
            position={[d.x, 0.01, d.z]}
            scale={[2.6 * d.s, 0.72 * d.s, 2.0 * d.s]}
            rotation={[0, d.ry, 0]}
            color={i % 3 === 0 ? '#c3d7e6' : '#dce9f3'}
          />
        ))}
      </Instances>

      {/* 岛缘环形雪堤：梯形斜坡断面围合 r≈85.6，无缝衔接圆形海堤 */}
      <Instances limit={BERMS.length} frustumCulled={false}>
        <primitive object={bermGeo} attach="geometry" />
        <primitive object={snowBermMat} attach="material" />
        {BERMS.map((h, i) => (
          <Instance key={`b${i}`} position={h.p} scale={h.s} rotation={[0, h.ry, 0]} />
        ))}
      </Instances>

      {/* 积雪底：中央通道两侧的贴地雪壳 */}
      <Instances limit={LAWNS.length} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={lawnMat} attach="material" />
        {LAWNS.map((l, i) => (
          <Instance key={`lawn${i}`} position={l.p} scale={l.s} />
        ))}
      </Instances>

      {/* 雪床上的起伏雪包：雕塑雪丘打散矩形雪壳的硬边 */}
      <Instances limit={MOUNDS.length} frustumCulled={false}>
        <primitive object={moundGeo} attach="geometry" />
        <primitive object={snowMat} attach="material" />
        {MOUNDS.map((m, i) => (
          <Instance
            key={`m${i}`}
            position={[m.x, 0.02, m.z]}
            scale={[m.sx, m.sy, m.sz]}
            rotation={[0, m.ry, 0]}
            color={['#d7e5f0', '#e3edf5', '#c9dbe8'][m.tone]}
          />
        ))}
      </Instances>

      {/* 风动霜草：弧形外倾耐寒芦簇 */}
      <group name="port-grass">
        <Instances limit={GRASS.length} frustumCulled={false}>
          <primitive object={grassGeo} attach="geometry" />
          <primitive object={grassMat} attach="material" />
          {GRASS.map((g, i) => (
            <Instance
              key={`g${i}`}
              position={[g.x, 0.05, g.z]}
              scale={[g.s * 1.15, g.h * 1.3, g.s * 1.15]}
              rotation={[0, g.rot, 0]}
              color={FROST_HUES[g.hue]}
            />
          ))}
        </Instances>
      </group>

      {/* 落雪：950 颗 Points，顶点着色器下落 + 风力横漂 */}
      <points
        name="port-snowfall"
        geometry={snowGeo}
        material={snowShaderMat}
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  )
}