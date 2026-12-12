import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { BOARD_DURATION, launchClock } from '../rocketTimeline'
import { SEP_FIRE, retroThrust, sepBurst } from './separation'
import { makeFlameTexture, makeSoftTexture } from './flameTexture'
import { useGame } from '../../store/useStore'

/**
 * 级间分离特效：冷气环 + 爆炸螺栓火花 + 一级反推小火焰
 * ------------------------------------------------------------
 * 三个硬约束（都是本项目踩过的坑）：
 *  1) **对象池**：分离瞬间一次性生成上百个粒子，`new Points()` 会触发 GC 卡顿。
 *     这里几何与粒子状态全部在 useMemo 里预生成，触发时只重置 position/velocity。
 *  2) **frustumCulled={false}**：粒子初始位置全在原点，包围球半径为 0，
 *     只要原点不在视野里整团粒子就会被剔除（LaunchPlume 的烟雾曾经整团消失）。
 *  3) **高空没有大气散射**：粒子不能像地面烟雾那样"糊成一团"，
 *     必须是极速膨胀、迅速变淡、没有上浮的冷气 —— 生命周期 0.5s，初始径向速度 14 单位/秒。
 *
 * 火花与冷气分开两个 Points：混合方式不同（加法 vs 普通），合在一起必须二选一。
 */

const GAS = 220
const SPARK = 76
/** 分离面在 Blender 里是 Z2=4.86（导出后是本地 Y，单位与场景一致） */
const RETRO_RADIUS = 0.74
const RETRO_Y = 5.02

const gasVertex = /* glsl */ `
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

const gasFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a * vAlpha < 0.01) discard;
    gl_FragColor = vec4(uColor, t.a * vAlpha);
  }
`

export default function SeparationFX({ stage1Ref }: { stage1Ref: React.RefObject<THREE.Group | null> }) {
  const soft = useMemo(() => makeSoftTexture(0.42), [])
  const flameTex = useMemo(() => makeFlameTexture(), [])
  const node = useRef<THREE.Object3D | null>(null)
  const fired = useRef(false)
  const flashRef = useRef<THREE.PointLight>(null)
  const retroRefs = useRef<(THREE.Sprite | null)[]>([])

  const gasMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: soft },
          uColor: { value: new THREE.Color('#cfe4f2') },
        },
        vertexShader: gasVertex,
        fragmentShader: gasFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      }),
    [soft],
  )

  const gas = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GAS * 3), 3))
    geo.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(GAS), 1))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(GAS), 1))
    const parts = Array.from({ length: GAS }, () => ({
      age: 9,
      life: 0.45 + Math.random() * 0.22,
      vx: 0,
      vy: 0,
      vz: 0,
      s0: 0.35,
      s1: 2.6,
    }))
    return { geo, parts }
  }, [])

  const sparks = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK * 3), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARK * 3), 3))
    const parts = Array.from({ length: SPARK }, () => ({
      age: 9,
      life: 0.4 + Math.random() * 0.35,
      vx: 0,
      vy: 0,
      vz: 0,
      hot: 0.7 + Math.random() * 0.3,
    }))
    return { geo, parts }
  }, [])

  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    const stage1 = stage1Ref.current
    if (!stage1) return
    const t =
      launchClock.t0 === null ? 0 : Math.max(0, state.clock.elapsedTime - launchClock.t0 - BOARD_DURATION)
    const gs = useGame.getState().gameState
    const inSequence =
      gs === 'ROCKET_BOARDING' || gs === 'ROCKET_FLIGHT' || gs === 'ROCKET_COCKPIT' || gs === 'ROCKET_APPROACH' || gs === 'ROCKET_DOCKING' || gs === 'SCENE_TRANSITION'
    if (!node.current) node.current = stage1.getObjectByName('interstage') ?? null
    // 非过场状态（回到月面自由行动）→ 复位，下一次登舰还能再触发
    if (!inSequence) fired.current = false

    // --- 触发：分离面炸开 ---
    const dt = Math.min(delta, 0.05)
    if (!fired.current && inSequence && t >= SEP_FIRE && node.current) {
      fired.current = true
      node.current.getWorldPosition(tmp)
      const cx = tmp.x
      const cy = tmp.y
      const cz = tmp.z

      const gp = gas.geo.attributes.position as THREE.BufferAttribute
      const gs2 = gas.geo.attributes.aScale as THREE.BufferAttribute
      const ga = gas.geo.attributes.aAlpha as THREE.BufferAttribute
      const gpArr = gp.array as Float32Array
      const gsArr = gs2.array as Float32Array
      const gaArr = ga.array as Float32Array
      for (let i = 0; i < GAS; i++) {
        const p = gas.parts[i]
        const a = Math.random() * Math.PI * 2
        const r = 0.9 + Math.random() * 0.25
        gpArr[i * 3] = cx + Math.cos(a) * r
        gpArr[i * 3 + 1] = cy + (Math.random() - 0.5) * 0.25
        gpArr[i * 3 + 2] = cz + Math.sin(a) * r
        // 真空外压为零 → 气体沿级间面向外极速膨胀，几乎没有上浮
        const sp = 13 + Math.random() * 11
        p.vx = Math.cos(a) * sp
        p.vz = Math.sin(a) * sp
        p.vy = (Math.random() - 0.55) * 2.2
        p.age = 0
        p.life = 0.34 + Math.random() * 0.2
        p.s0 = 0.28 + Math.random() * 0.22
        p.s1 = 1.15 + Math.random() * 0.95
        gsArr[i] = p.s0
        gaArr[i] = 0.9
      }
      gp.needsUpdate = true
      gs2.needsUpdate = true
      ga.needsUpdate = true

      const kp = sparks.geo.attributes.position as THREE.BufferAttribute
      const kpArr = kp.array as Float32Array
      for (let i = 0; i < SPARK; i++) {
        const p = sparks.parts[i]
        const a = Math.random() * Math.PI * 2
        const r = 1.0 + Math.random() * 0.1
        kpArr[i * 3] = cx + Math.cos(a) * r
        kpArr[i * 3 + 1] = cy + (Math.random() - 0.5) * 0.15
        kpArr[i * 3 + 2] = cz + Math.sin(a) * r
        const sp = 5 + Math.random() * 12
        p.vx = Math.cos(a) * sp
        p.vz = Math.sin(a) * sp
        p.vy = -(1 + Math.random() * 7)
        p.age = 0
        p.life = 0.3 + Math.random() * 0.35
      }
      kp.needsUpdate = true
    }

    // --- 冷气：积分 + 快速变淡 ---
    const gp = gas.geo.attributes.position as THREE.BufferAttribute
    const gs2 = gas.geo.attributes.aScale as THREE.BufferAttribute
    const ga = gas.geo.attributes.aAlpha as THREE.BufferAttribute
    const gpArr = gp.array as Float32Array
    const gsArr = gs2.array as Float32Array
    const gaArr = ga.array as Float32Array
    for (let i = 0; i < GAS; i++) {
      const p = gas.parts[i]
      if (p.age >= p.life) {
        gaArr[i] = 0
        continue
      }
      p.age += dt
      const k = Math.min(1, p.age / p.life)
      gpArr[i * 3] += p.vx * dt
      gpArr[i * 3 + 1] += p.vy * dt
      gpArr[i * 3 + 2] += p.vz * dt
      // 阻尼很轻：低压下气体不会被"空气"挡住，只是膨胀速度自然减慢
      const drag = 1 - Math.min(1, 0.9 * dt)
      p.vx *= drag
      p.vz *= drag
      gsArr[i] = THREE.MathUtils.lerp(p.s0, p.s1, k)
      // 出生即最亮、随后迅速透明：不能淡入，否则看不到"炸开"的那一帧
      gaArr[i] = Math.pow(1 - k, 1.7) * 0.62
    }
    gp.needsUpdate = true
    gs2.needsUpdate = true
    ga.needsUpdate = true

    // --- 火花 ---
    const kp = sparks.geo.attributes.position as THREE.BufferAttribute
    const kc = sparks.geo.attributes.color as THREE.BufferAttribute
    const kpArr = kp.array as Float32Array
    const kcArr = kc.array as Float32Array
    for (let i = 0; i < SPARK; i++) {
      const p = sparks.parts[i]
      if (p.age >= p.life) {
        kcArr[i * 3] = 0
        kcArr[i * 3 + 1] = 0
        kcArr[i * 3 + 2] = 0
        continue
      }
      p.age += dt
      const k = Math.min(1, p.age / p.life)
      kpArr[i * 3] += p.vx * dt
      kpArr[i * 3 + 1] += p.vy * dt
      kpArr[i * 3 + 2] += p.vz * dt
      p.vy += 7.5 * dt
      const heat = Math.pow(1 - k, 1.5) * p.hot
      kcArr[i * 3] = 2.4 * heat
      kcArr[i * 3 + 1] = 1.5 * heat
      kcArr[i * 3 + 2] = 0.55 * heat
    }
    kp.needsUpdate = true
    kc.needsUpdate = true

    // --- 一级反推：4 簇朝上的小火焰（挂在分离硬件位置，跟着一级翻滚） ---
    const rt = inSequence ? retroThrust(t) : 0
    retroRefs.current.forEach((sp, i) => {
      if (!sp) return
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      tmp.set(Math.cos(a) * RETRO_RADIUS, RETRO_Y, Math.sin(a) * RETRO_RADIUS)
      stage1.localToWorld(tmp)
      sp.position.copy(tmp)
      sp.visible = rt > 0.01
      const s = rt
      // 小簇固体火箭：短、细、偏白黄；给大了会被 Bloom 洗成一团白斑
      sp.scale.set(0.26 + s * 0.1, 0.5 + s * 0.95, 1)
      ;(sp.material as THREE.SpriteMaterial).opacity = 0.18 + s * 0.42
    })

    // --- 分离闪光：只亮 0.12s，负责把画面"打一下" ---
    if (flashRef.current) {
      const b = inSequence ? sepBurst(t) : 0
      // §255：灯数恒定，只收强度（切 visible 会触发整场重编）
      flashRef.current.intensity = Math.pow(b, 3) * 55
    }
  })

  return (
    <>
      {/* 冷气（世界坐标，普通混合：是"雾"不是"光"） */}
      <points geometry={gas.geo} material={gasMat} frustumCulled={false} raycast={() => null} />
      {/* 爆炸螺栓火花（加法混合，顶点色衰减到黑即消失） */}
      <points geometry={sparks.geo} frustumCulled={false} raycast={() => null}>
        <pointsMaterial
          size={0.16}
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
      {/* 反推火焰 ×4：center=(0.5,0) 让贴图底端钉在喷口，向上生长 */}
      {Array.from({ length: 4 }).map((_, i) => (
        <sprite
          key={i}
          ref={(el) => {
            retroRefs.current[i] = el
          }}
          center={[0.5, 0]}
          visible={false}
          raycast={() => null}
        >
          <spriteMaterial
            map={flameTex}
            color={new THREE.Color(1.15, 0.82, 0.42)}
            transparent
            opacity={0.6}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      ))}
      <pointLight ref={flashRef} color="#dceeff" intensity={0} distance={26} decay={1.6} />
    </>
  )
}
