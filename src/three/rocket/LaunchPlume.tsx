import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BOARD_DURATION, launchClock } from '../rocketTimeline'
import { mecoFade } from './cockpit'
import { ignitionRamp } from '../lunarLaunch'
import { SEP_FIRE } from './separation'
import { makeFlameTexture, makeSoftTexture } from './flameTexture'
import { launchPalette } from './plumePalette'
import { useGame } from '../../store/useStore'

/**
 * 双层尾焰 + 地面溅射 + 烟雾 + 火星 + 动态光源。
 * ------------------------------------------------------------
 * 结构分四层，各自解决一个"假"的问题：
 *   1) 内焰  细而短的蓝白核心，颜色压在 1.0 上下 —— 一旦全通道 >1 就会被 Bloom 洗成白棒
 *   2) 外焰  更宽的橘红锥，只负责色相与体积，不叠加到核心亮度上
 *   3) 溅射  贴地的加法圆盘，喷口接近地面时放大，把"火焰穿进地面"变成"火焰拍在地上"
 *   4) 烟雾  在**地面**生成（不是喷口），横向外扩，缓慢上浮；严禁在箭体高度生成，
 *             否则大颗粒 sprite 会糊成一团灰雾盖住整个箭体
 * 再加一盏 pointLight：照亮发射台与地面建筑，随箭体上升自然打不到地面。
 *
 * 挂载方式：火焰/lights 放在 `anchor` 组里，每帧对齐箭体喷口的世界位姿；
 * 粒子系统留在场景根（世界坐标），否则箭体上升时粒子会跟着走、拖尾会消失。
 */

const SMOKE_COUNT = 240
const SPARK_COUNT = 70

const smokeVertex = /* glsl */ `
  attribute float aScale;
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aScale * (300.0 / max(0.001, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`

const smokeFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a * vAlpha < 0.01) discard;
    gl_FragColor = vec4(uColor, t.a * vAlpha);
  }
`

/** 发射台面高度：溅射盘与烟雾的落地基准 */
const GROUND_Y = 0.15

export default function LaunchPlume({ rigRef, warm = false }: { rigRef: React.RefObject<THREE.Group | null>; warm?: boolean }) {
  const soft = useMemo(() => makeSoftTexture(0.44), [])
  const halo = useMemo(() => makeSoftTexture(0.18), [])
  const flameTex = useMemo(() => makeFlameTexture(), [])
  /** G2 航线配色：去程淡蓝 / 返航深橙+亮黄（见 plumePalette.ts） */
  const pal = useMemo(() => launchPalette(warm), [warm])
  /** e2e 探针：0=去程淡蓝 1=返航暖色 */
  useEffect(() => {
    ;(window as unknown as { __plumeWarm?: number }).__plumeWarm = warm ? 1 : 0
  }, [warm])
  const nozzleLocal = useMemo(() => new THREE.Vector3(0, 0.2, 0), [])
  const anchorQuat = useMemo(() => new THREE.Quaternion(), [])

  const anchor = useRef<THREE.Group>(null)
  const coreRef = useRef<THREE.Sprite>(null)
  const outerRef = useRef<THREE.Sprite>(null)
  const spriteRef = useRef<THREE.Sprite>(null)
  const splashRef = useRef<THREE.Mesh>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const machRef = useRef<THREE.Group>(null)
  const smokeRef = useRef<THREE.Points>(null)
  const sparkRef = useRef<THREE.Points>(null)

  // 烟雾：位置 + 逐粒子尺寸/透明度
  const smoke = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOKE_COUNT * 3), 3))
    geo.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(SMOKE_COUNT), 1))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(SMOKE_COUNT), 1))
    const parts = Array.from({ length: SMOKE_COUNT }, () => ({
      age: Math.random() * 2.2,
      life: 1.6 + Math.random() * 1.4,
      vx: 0,
      vy: 0,
      vz: 0,
      s0: 0.55 + Math.random() * 0.5,
      s1: 1.9 + Math.random() * 2.1,
    }))
    return { geo, parts }
  }, [])

  const smokeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: soft },
          uColor: { value: new THREE.Color('#8b8177') },
        },
        vertexShader: smokeVertex,
        fragmentShader: smokeFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    [soft],
  )

  // 火星：位置 + 顶点色（加色混合下，颜色衰减到黑即淡出）
  const sparks = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3))
    const parts = Array.from({ length: SPARK_COUNT }, () => ({
      age: Math.random() * 1.1,
      life: 0.5 + Math.random() * 1.0,
      vx: (Math.random() - 0.5) * 6.5,
      vy: -(5 + Math.random() * 7),
      vz: (Math.random() - 0.5) * 6.5,
      hot: 0.6 + Math.random() * 0.4,
    }))
    return { geo, parts }
  }, [])

  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    const rig = rigRef.current
    const gs = useGame.getState().gameState
    const inSequence =
      gs === 'ROCKET_BOARDING' || gs === 'ROCKET_FLIGHT' || gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING' || gs === 'SCENE_TRANSITION'
    const flightT =
      launchClock.t0 === null ? 0 : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    // 分离瞬间一级主发关机：18ms 内收火，不留在二级屁股后面继续烧；
    // 移交座舱时再叠一层 MECO 淡出（尾焰在 0.45s 内收干净，舷窗外看不到自己的火）
    const cutoff = flightT < SEP_FIRE ? 1 : Math.max(0, 1 - (flightT - SEP_FIRE) / 0.18)
    const thrust = inSequence ? ignitionRamp(flightT) * cutoff * mecoFade(flightT, launchClock.cut) : 0
    const visible = thrust > 0.01
    if (!rig) return

    // 火焰锚点：对齐箭体喷口的世界位姿（箭体只做轻微滚转，方向跟随即可）
    const nozzle = rig.localToWorld(tmp.copy(nozzleLocal))
    const q = rig.getWorldQuaternion(anchorQuat)
    if (anchor.current) {
      anchor.current.position.copy(nozzle)
      anchor.current.quaternion.copy(q)
    }

    // 离地高度：决定火焰能拉多长、溅射盘有多大。喷口越接近地面，火焰越"拍"在地上。
    const clearance = Math.max(0, nozzle.y - GROUND_Y)
    const nearPad = 1 - Math.min(1, clearance / 7)

    const flicker = 1 + Math.sin(state.clock.elapsedTime * 29) * 0.09 + Math.sin(state.clock.elapsedTime * 47) * 0.05
    if (coreRef.current) {
      // center=(0.5,1)：sprite 顶端钉在喷口，scale.y 直接就是火焰长度
      coreRef.current.visible = visible
      coreRef.current.scale.set(1.15 + thrust * 0.55, (1.6 + thrust * 3.4) * flicker, 1)
      ;(coreRef.current.material as THREE.SpriteMaterial).opacity = 0.4 + thrust * 0.3
    }
    if (outerRef.current) {
      outerRef.current.visible = visible
      outerRef.current.scale.set(2.2 + thrust * 1.3, (3.4 + thrust * 7.4) * flicker, 1)
      ;(outerRef.current.material as THREE.SpriteMaterial).opacity = 0.2 + thrust * 0.26
    }
    if (spriteRef.current) {
      // 喷口光晕只做"喷管口在发光"，不能大到盖住箭体下段
      spriteRef.current.visible = visible
      const s = (1.1 + thrust * 1.0) * flicker
      spriteRef.current.scale.set(s, s * 1.1, 1)
      spriteRef.current.position.y = -0.25
      ;(spriteRef.current.material as THREE.SpriteMaterial).opacity = 0.26 + thrust * 0.34
    }
    if (splashRef.current) {
      // 地面溅射：贴在台面，只在低空出现，随离地升高迅速消失
      const on = visible && nearPad > 0.02
      splashRef.current.visible = on
      if (on) {
        const s = (1.6 + thrust * 2.6) * (0.5 + nearPad * 0.7) * flicker
        splashRef.current.scale.set(s, s, 1)
        splashRef.current.position.set(nozzle.x, GROUND_Y, nozzle.z)
        ;(splashRef.current.material as THREE.MeshBasicMaterial).opacity = (0.05 + thrust * 0.1) * nearPad
      }
    }
    if (lightRef.current) {
      // §255：不再切 visible —— 灯光数量一变，three 会把整场受光材质重编一遍
      // （实测点火瞬间 5-6s）。强度归零即可，灯数恒定。
      lightRef.current.intensity = thrust * 17 * flicker
      if (machRef.current) {
        machRef.current.visible = visible
        machRef.current.children.forEach((c, i) => {
          const m = (c as THREE.Sprite).material as THREE.SpriteMaterial
          m.opacity = (0.12 + thrust * 0.34) * (0.7 + 0.3 * Math.sin(state.clock.elapsedTime * (11 + i * 3)))
          const k = 0.7 + thrust * 0.4
          c.scale.set(0.34 * k, 0.2 * k, 1)
        })
      }
    }

    // --- 烟雾：在台面生成、横向外扩 ---
    const sPos = smoke.geo.attributes.position as THREE.BufferAttribute
    const sScale = smoke.geo.attributes.aScale as THREE.BufferAttribute
    const sAlpha = smoke.geo.attributes.aAlpha as THREE.BufferAttribute
    const sp = sPos.array as Float32Array
    const sc = sScale.array as Float32Array
    const sa = sAlpha.array as Float32Array
    const d = Math.min(delta, 0.05)
    // 离地越高越不该在台面继续冒烟（真实的烟在喷口附近，不会凭空贴着旧台面长）
    const billow = visible ? Math.max(0, 1 - clearance / 14) : 0
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const p = smoke.parts[i]
      p.age += d
      if (p.age > p.life) {
        p.age = 0
        // 出生点：喷口正下方的台面，带一圈向外的径向速度 —— 尾焰是"砸"在台面上的
        const a = Math.random() * Math.PI * 2
        const r = Math.random() * 0.7
        sp[i * 3] = nozzle.x + Math.cos(a) * r
        sp[i * 3 + 1] = GROUND_Y + 0.25 + Math.random() * 0.3
        sp[i * 3 + 2] = nozzle.z + Math.sin(a) * r
        const sp0 = 1.6 + Math.random() * 3.4
        p.vx = Math.cos(a) * sp0
        p.vz = Math.sin(a) * sp0
        p.vy = 0.25 + Math.random() * 0.75
      } else {
        sp[i * 3] += p.vx * d
        sp[i * 3 + 1] += p.vy * d
        sp[i * 3 + 2] += p.vz * d
        // 阻力：外扩迅速减速，形成堆积的蘑菇状而不是四散的星云
        const drag = 1 - Math.min(1, 1.6 * d)
        p.vx *= drag
        p.vz *= drag
        p.vy = Math.min(1.1, p.vy + 0.28 * d)
      }
      const k = p.age / p.life
      sc[i] = THREE.MathUtils.lerp(p.s0, p.s1, k)
      // 淡入再淡出：出生瞬间不该是一个硬边圆点
      sa[i] = billow * Math.min(1, k * 5) * (1 - k) * 0.55
    }
    sPos.needsUpdate = true
    sScale.needsUpdate = true
    sAlpha.needsUpdate = true

    // --- 火星 ---
    const kPos = sparks.geo.attributes.position as THREE.BufferAttribute
    const kCol = sparks.geo.attributes.color as THREE.BufferAttribute
    const kp = kPos.array as Float32Array
    const kc = kCol.array as Float32Array
    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = sparks.parts[i]
      p.age += d
      if (p.age > p.life) {
        p.age = 0
        kp[i * 3] = nozzle.x + (Math.random() - 0.5) * 0.4
        kp[i * 3 + 1] = Math.max(GROUND_Y + 0.2, nozzle.y)
        kp[i * 3 + 2] = nozzle.z + (Math.random() - 0.5) * 0.4
      } else {
        kp[i * 3] += p.vx * d
        kp[i * 3 + 1] += p.vy * d
        kp[i * 3 + 2] += p.vz * d
        p.vy += 9.0 * d
        // 别让火星钻到台面以下
        if (kp[i * 3 + 1] < GROUND_Y) {
          kp[i * 3 + 1] = GROUND_Y
          p.vy *= -0.28
        }
      }
      const k = p.age / p.life
      const heat = visible ? Math.max(0, (1 - k) * p.hot) : 0
      kc[i * 3] = 2.6 * heat
      kc[i * 3 + 1] = 1.15 * heat
      kc[i * 3 + 2] = 0.3 * heat
    }
    kPos.needsUpdate = true
    kCol.needsUpdate = true
    // 烟雾/火星常显：靠 alpha/顶点色控为 0，保证自定义 ShaderMaterial 在加载屏期间就完成编译，
    // 避免点火瞬间才编译着色器造成 1-2 秒卡帧。
  })

  return (
    <>
      {/* 跟随喷口的火焰层（本地坐标，由 anchor 对齐世界位姿） */}
      <group ref={anchor}>
        {/* 内焰：蓝白核心。颜色刻意压在 1 附近：三通道全 >1 会被 Bloom 洗成一根白棒。
            center=(0.5,1) 让 sprite 顶端贴在喷管口，向下生长。 */}
        <sprite ref={coreRef} position={[0, -0.05, 0]} center={[0.5, 1]} visible={false} raycast={() => null}>
          <spriteMaterial
            map={flameTex}
            color={new THREE.Color(...pal.core)}
            transparent
            opacity={0.85}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>

        {/* 外焰：橘红光晕（只负责色相与体积，不参与核心亮度叠加） */}
        <sprite ref={outerRef} position={[0, 0.05, 0]} center={[0.5, 1]} visible={false} raycast={() => null}>
          <spriteMaterial
            map={flameTex}
            color={new THREE.Color(...pal.outer)}
            transparent
            opacity={0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>

        {/* 喷口光晕：面向相机的 Sprite，只覆盖喷管口 */}
        <sprite ref={spriteRef} position={[0, -0.25, 0]} visible={false} raycast={() => null}>
          <spriteMaterial
            map={halo}
            color={new THREE.Color(...pal.halo)}
            transparent
            opacity={0.4}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>

        {/* 动态光源：照亮箭体下方与发射台；高度越高越打不到地面。
            name 供 §255 预热：点火瞬间 visible 0→1 会让灯光数量 +1，整场材质全部重编。 */}
        <pointLight ref={lightRef} name="plume-light" color={pal.light} intensity={0} distance={34} decay={1.9} />
        {/* 马赫环：超音速尾焰的亮节，沿轴线三颗，靠闪烁营造不稳定感 */}
        <group ref={machRef} visible={false}>
        {[0.75, 1.55, 2.4].map((y, i) => (
          <sprite key={i} position={[0, -y, 0]} scale={[0.34, 0.2, 1]} raycast={() => null}>
            <spriteMaterial
              map={halo}
              color={new THREE.Color(...pal.mach)}
              transparent
              opacity={0.4}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        ))}
        </group>
      </group>

      {/* 地面溅射（世界坐标）：把"火焰插进地面"改成"火焰拍在台面上" */}
      <mesh ref={splashRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} position={[0, GROUND_Y, 0]} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={halo}
          color={new THREE.Color(1.05, 0.42, 0.12)}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 烟雾（世界坐标）：常显，alpha 由逐粒子控制（空闲时全 0 → discard，不渲染出可见内容）。
          frustumCulled 必须关掉：粒子初始位置全为 (0,0,0)，包围球半径为 0，
          只要原点不在视野里整团粒子就会被视锥剔除 —— 表现就是"点火了但一颗烟都没有"。 */}
      <points ref={smokeRef} geometry={smoke.geo} material={smokeMat} frustumCulled={false} raycast={() => null} />
      {/* 火星（世界坐标）：常显，顶点色空闲时为黑（加色混合下不可见） */}
      <points ref={sparkRef} geometry={sparks.geo} frustumCulled={false} raycast={() => null}>
        <pointsMaterial
          size={0.14}
          map={soft}
          vertexColors
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
          toneMapped={false}
        />
      </points>
    </>
  )
}
