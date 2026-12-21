/**
 * StationPrewarm —— 到站前的「站内着色器预热门户」（§BE）
 * =================================================================
 * 问题（BE-1 实测）：坐火箭到站、`view` 切到 `station` 的那一帧，`<StationInterior/>`
 * 首次入画会同步创建整套站内 program（站内灯表 1 dir + 47 pt + hemi + 雾 +
 * PMREM 环境 + 一整套自写 onBeforeCompile 缝线材质，与月面场景的 program cacheKey 全不重叠）。
 * DEV 下 three 的 `checkShaderErrors=true` 会让每个 program 在 `getProgramInfoLog`
 * 上同步等驱动链接 —— BE-3 实测 39 次阻塞合计 19.1 s，白幕「SCENE TRANSFER」被冻住整整 ~19 s。
 *
 * 办法：交会段（ROCKET_APPROACH 切入，距到站还有 ~20s 富余）就把 `StationVisuals`
 * 经 R3F `createPortal` 挂进一个**游离的 THREE.Scene**（不在宿主场景图里，所以它的
 * 47 盏点光不会混进月面场景的灯表 → 不会触发 BB 那种「灯数抖动全量重编」），
 * 用同一个 WebGLRenderer 调 `warmPrograms()`（compileAsync → 线性 RT 上异步链接）。
 * three 的 program 池（programsMap）按 cacheKey 全局共享、按引用存活：
 * 到站真实挂载后新材质实例直接命中预热好的 program（零现编），
 * 预热门户撑到 `releaseArrival()`（FPS_ACTIVE）才卸载 —— 此时真实站内材质已持引用。
 *
 * §BE 复测教训（两次都没编对）：
 *   ① 门户子树是分批落进 tmp 的（门户挂载瞬间只有 717 个 mesh / 45 盏点光，Suspense 的
 *      `StationDressing` 还没落定 → 灯表少 2 盏）→ 早编出来的 key 灯表 `1,45` 与实景 `1,47`
 *      对不上，等于白编。所以现在**等快照（可见网格数 + 灯表）静默 ≥900ms 再开编**；
 *      编完若快照又变（Suspense 晚到），自动按新灯表补编一轮。
 *   ② 预热期 `checkShaderErrors=true` 仍会让 compileAsync 在 `onFirstUse` 上每次同步等
 *      120–480ms（实测 APPROACH 段 4 次散点卡顿）→ 见 warmPrograms 的 skipShaderErrorCheck。
 *   ③ 门户子树**必须包 `<Suspense fallback={null}>`**（见下方 JSX 注释）：未命中缓存的
 *      useGLTF/useTexture 挂起会冒泡到 Canvas 级 Suspense，把整棵子树（含 PostFX）卸掉；
 *      并且宿主场景里的交会站体本身也要按 APPROACH 灯表补编一轮（见 runWarm）。
 *   ④ §CH 灯表还差一盏「相机头灯」：FirstPersonController 在 camera 下挂了一盏常驻 SpotLight，
 *      到站相机归位到 scene 根（StationArrivalGate）后它计入宿主灯表 → spot +1。预热场景
 *      不含相机子树，原先按 spot0 编 key，遇到「绕地球回来再到站」的流程（相机留在 scene 根）
 *      全部 miss（实测 +48 个 program、白幕冻 14.5s）。现在门户里补一盏同规格替身
 *      `WarmHeadlamp`，预热/到站灯表统一为 dir1 pt47 hemi1 amb1 spot1。
 *
 * §BE 验收（`.tmp/be-prewarm.mjs`，GPU 无头，先月面停留 12 s 再登舰，判据 maxStall<1s）：
 *   基线 19.14 s → 预热后 1.28 s（残余 9 个 program 是坐火箭时首入画的箭体外壳 / 基地近景 LOD，
 *   与站内无关）→ 再由 `<CompileWindow/>` 在白幕期关掉同步错误检查抹平到 **0.29 s / 新增 program 0**。
 *   预热实测：756 mesh、灯表 dir1 pt47 hemi1 amb1 = 站内实景逐项一致；约 130–165 个 program、
 *   4.0–4.5 s 摊到对接段；宿主场景补编（交会站体）≈2 s。
 */
import { Suspense, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { createPortal, useThree } from '@react-three/fiber'
import { StationVisuals } from './StationInterior'
import { ensureStationEnv } from './stationInteriorCore'
import { warmPrograms } from './warmPrograms'
import { PLAYER_BODY_ACCENT, PLAYER_BODY_SUIT, PLAYER_BODY_SUIT_DARK } from './PlayerBody'

/**
 * PlayerBody（SceneCanvas 常驻）在站内 WALK 时可见，它的 3 套 meshStandardMaterial 也会在
 * 到站首帧随站内灯表现编。预热门户不在 SceneCanvas 的 children 里 → 这里放 3 个同规格替身
 * （胶囊/盒子几何与材质参数与 PlayerBody.tsx 对齐；颜色/粗糙度/金属度只是 uniform，不影响 program key）。
 */
function WarmPlayerBody() {
  return (
    <group name="station-prewarm-player-body">
      <mesh>
        <capsuleGeometry args={[0.19, 0.42, 6, 12]} />
        <meshStandardMaterial color={PLAYER_BODY_SUIT} roughness={0.72} metalness={0.18} />
      </mesh>
      <mesh>
        <boxGeometry args={[0.22, 0.045, 0.02]} />
        <meshStandardMaterial color={PLAYER_BODY_ACCENT} emissive={PLAYER_BODY_ACCENT} emissiveIntensity={0.25} roughness={0.5} />
      </mesh>
      <mesh>
        <capsuleGeometry args={[0.19, 0.42, 6, 12]} />
        <meshStandardMaterial color={PLAYER_BODY_SUIT_DARK} roughness={0.8} metalness={0.1} />
      </mesh>
    </group>
  )
}

/**
 * §CH 头灯替身：FirstPersonController 在 camera 下常驻一盏 SpotLight（'#d8ecff' / intensity 0 /
 * distance 30 / angle π/4.4 / penumbra 0.75 / decay 0.9 / castShadow=false —— 月面洞穴补光用）。
 * 到站相机归位到 scene 根后（见 StationArrivalGate）这盏灯会计入宿主灯表 → spot +1。
 * 预热门户不挂相机子树，所以在这里补一盏同规格替身，让预热 key 的灯段与到站实景逐项一致
 * （`1,47,1`）；少了它预热 41 个带 `1,47,0` 的 key 到站全部 miss（§CH 对拍：14.5s 白幕冻结）。
 * 灯的参数（除 castShadow/层）不进 cacheKey，这里只求数量 + 无阴影与实景一致。
 */
function WarmHeadlamp() {
  return (
    <group name="station-prewarm-headlamp">
      <spotLight
        color="#d8ecff"
        intensity={0}
        distance={30}
        angle={Math.PI / 4.4}
        penumbra={0.75}
        decay={0.9}
        position={[0, 0, -0.05]}
        castShadow={false}
      />
    </group>
  )
}

type Snap = { t: number; meshes: number; dir: number; pt: number; hemi: number; amb: number; spot: number }
type PrewarmProbe = { t0: number; t1: number | null; meshes: number; lights: string; rounds: number; hostMs?: number | null; jobs?: number }

/** 快照：可见网格数 + 可见灯数（compileAsync 的灯表取自 traverseVisible，必须按同一口径数） */
function snapshot(tmp: THREE.Scene, t: number): Snap {
  let meshes = 0
  let dir = 0
  let pt = 0
  let hemi = 0
  let amb = 0
  let spot = 0
  tmp.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) meshes += 1
    else if ((o as THREE.DirectionalLight).isDirectionalLight) dir += 1
    else if ((o as THREE.PointLight).isPointLight) pt += 1
    else if ((o as THREE.HemisphereLight).isHemisphereLight) hemi += 1
    else if ((o as THREE.AmbientLight).isAmbientLight) amb += 1
    else if ((o as THREE.SpotLight).isSpotLight) spot += 1
  })
  return { t, meshes, dir, pt, hemi, amb, spot }
}

const sigOf = (s: Snap) => `${s.meshes}|${s.dir}|${s.pt}|${s.hemi}|${s.amb}|${s.spot}`

/** 快照静默多久才算「门户子树落定」（Suspense 里的 StationDressing 是异步挂进来的） */
const QUIET_MS = 900
/** 看门上限：超过就不再轮询（正常对接段约 15s，白幕前一定已经编完） */
const WATCHDOG_MS = 45_000
/** §CI 摊平间隔：每新建一个站内 program 让出多少 ms 再建下一个（控制 GPU 在编队列深度） */
const PREWARM_GAP_MS = 150

export default function StationPrewarm() {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const hostScene = useThree((s) => s.scene)
  /** 游离场景：永不挂进宿主 scene，只用来给同一渲染器喂 compileAsync */
  const tmp = useMemo(() => {
    const s = new THREE.Scene()
    s.name = 'station-prewarm-scene'
    return s
  }, [])

  useEffect(() => {
    let alive = true
    let id = 0
    let warming = false
    let hostWarmed = false
    let warmedSig = ''
    let pendingSig = ''
    let sigSince = performance.now()
    const started = performance.now()
    // 调试探针（只读引用）：验收脚本对比预热场景与站内实景的灯表 / 雾 / 环境 / cacheKey
    ;(window as unknown as { __stationPrewarmScene?: THREE.Scene }).__stationPrewarmScene = tmp
    const hist: Snap[] = []
    ;(window as unknown as { __stationPrewarmHist?: Snap[] }).__stationPrewarmHist = hist
    const probe = window as unknown as { __stationPrewarm?: PrewarmProbe }

    const runWarm = async (s: Snap, sig: string) => {
      warming = true
      // 环境贴图先落定（首烘是同步重帧 ~230ms，趁对接段做掉；也是 program key 的一部分）
      try {
        tmp.environment = ensureStationEnv(gl)
        tmp.environmentIntensity = 0.8
      } catch {
        /* 预热失败不影响可玩性 */
      }
      const prev = probe.__stationPrewarm
      probe.__stationPrewarm = {
        t0: Math.round(performance.now()),
        t1: null,
        meshes: s.meshes,
        lights: `dir${s.dir} pt${s.pt} hemi${s.hemi} amb${s.amb} spot${s.spot}`,
        rounds: (prev?.rounds ?? 0) + 1,
        hostMs: prev?.hostMs ?? null,
      }
      // §CI 摊平预热：原先整场 compileAsync 在 ~60ms 内一次性建 45 个新 program，GPU worker 池被
      // 一口气打满 3.4s —— 期间帧被 GPU 反压拖住：CI-1 探针三次跑数在 26.1s / 27.7–28.1s
      // 出现 383 / 467 / 579 / 1217ms 长帧（JS 线程 `(idle)` 243–449ms，实际 JS 只有 38–53ms）。
      // 现在逐材质同步 compile，每新建一个 program 让出 GAP_MS 再建下一个（不查 isReady：
      // 实测逐材质 await isReady 每次同步阻塞 ~650–830ms，45 个串行 37.7s，反而复现到站白幕冻结）。
      // 实测（CI-2 after3 探针）：25.44 → 31.19s（5.76s）创建 44 个新 program（155→199），
      // 到站前 ~12s 已后台编完；交会段 26–31s 的 383/467/579/1217ms 长帧全部消失。
      await warmPrograms(gl, tmp, camera, undefined, {
        skipShaderErrorCheck: true,
        paced: { gapMs: PREWARM_GAP_MS },
        shouldStop: () => !alive,
        onProgress: (done, total) => {
          if (probe.__stationPrewarm) probe.__stationPrewarm.jobs = total
          void done
        },
      })
      if (probe.__stationPrewarm) probe.__stationPrewarm.t1 = Math.round(performance.now())
      // §BE-2：宿主场景（交会站体 approachStation）在 APPROACH 的灯表 / envMap 下补编一遍。
      // 交会站体在座舱段不在视锥里 → 从未在「composer 线性 RT」路径下编过；交会切入首帧
      // 现编是 4 个 MeshStandardMaterial（Box/Cylinder/Torus/Cone，~0.5s/个 同步等链接）。
      // 此刻宿主灯表已切到 APPROACH 口径，整场 compileAsync（已缓存的 key 直接命中）把这 4 个
      // 材质编进 program 池 —— 首帧零现编。只做一轮（后续补编只针对门户灯表变化）。
      if (!hostWarmed) {
        hostWarmed = true
        const h0 = Math.round(performance.now())
        // §CI：同样走摊平（不查 isReady——站内 program 可能还在后台链接，查了会同步阻塞 ~700ms）
        await warmPrograms(gl, hostScene, camera, undefined, { skipShaderErrorCheck: true, paced: { gapMs: 120 }, shouldStop: () => !alive })
        if (probe.__stationPrewarm) probe.__stationPrewarm.hostMs = Math.round(performance.now()) - h0
      }
      warmedSig = sig
      warming = false
    }

    const tick = () => {
      if (!alive) return
      const now = performance.now()
      const s = snapshot(tmp, Math.round(now))
      if (hist.length < 600) hist.push(s)
      const sig = sigOf(s)
      if (sig !== pendingSig) {
        pendingSig = sig
        sigSince = now
      }
      const quiet = now - sigSince
      const hasLights = s.meshes > 0 && s.dir >= 1 && s.pt >= 1
      // ① 快照静默 ≥ QUIET_MS 且还没按这个快照编过 → 开编
      if (!warming && hasLights && sig !== warmedSig && quiet >= QUIET_MS && now - started < WATCHDOG_MS) {
        void runWarm(s, sig)
      }
      // ② §BE-3：不再「编完一轮就收工」——验收里出现过一次门户晚挂（资源未命中 →
      //    子树 Suspense 挂起）导致预热整轮落空、到站又现编 18.9s 的偶发。
      //    现在改为常驻轮询到看门上限：快照一变（晚到 / 补件）就在下一轮补编，
      //    已缓存的 program 直接命中，单轮开销只有一次 traverseVisible。
      if (now - started >= WATCHDOG_MS) return
      id = window.setTimeout(tick, 100)
    }
    id = window.setTimeout(tick, 150)
    return () => {
      alive = false
      window.clearTimeout(id)
      delete (window as unknown as { __stationPrewarmScene?: THREE.Scene }).__stationPrewarmScene
    }
  }, [gl, camera, tmp, hostScene])

  return createPortal(
    /* §BE-2：Suspense 必须放在 portal 内部。原先门户子树直接挂在宿主 children 下：交会切入
       那一帧门户里的 useGLTF/useTexture 未命中缓存 → Suspend 一路冒泡到 Canvas 级 Suspense →
       整棵 Canvas 子树（含 PostFX 的 EffectComposer）被卸掉 → R3F 退回直出画布渲染主场景
       （srgb+ACES 变体同步重编 4 个站体材质 ≈2s；composer 回来后线性变体还要再编一次）。
       包一层 fallback=null 后挂起只吞掉门户内容本身，主场景渲染路径不受影响；
       配合 LunarRocket 把站内资源预取提前到座舱段，正常情况下连挂起都不会发生。 */
    <Suspense fallback={null}>
      <StationVisuals envScene={tmp} />
      <WarmPlayerBody />
      {/* §CH：与到站实景灯表对齐的相机头灯替身（spot +1） */}
      <WarmHeadlamp />
    </Suspense>,
    tmp,
  )
}