import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { PointerLockControls } from '@react-three/drei'
import type { PointerLockControls as PointerLockControlsImpl } from 'three-stdlib'
import { useGame, type TravelRoute } from '../store/useStore'
import { BUILDINGS, BUILDING_MAP } from '../game/constants'
import { canBuild, placementOk } from '../game/engine'
import { heightAt, worldToGrid } from './terrainMath'
import { EARTH_R, posToGrid } from './earthMath'
import type { BuildingDef, GameState } from '../game/types'

const MOVE_SPEED = 5.0
const BUILD_LAYER = 2
const FORWARD = new THREE.Vector3()
const LOCAL_FORWARD = new THREE.Vector3()
const MOVE = new THREE.Vector3()
const RAY_ORIGIN = new THREE.Vector2(0, 0)
const EARTH_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0, 0), EARTH_R)
/** 登舰互动点（避免每帧 new Vector3） */
const INTERACT_POINT = new THREE.Vector3()
/** 移动 / 探针共用的临时对象（避免 useFrame 里逐帧分配） */
const TMP_PLAYER_QUAT = new THREE.Quaternion()
const TMP_MOVE_FWD = new THREE.Vector3()
const TMP_MOVE_RIGHT = new THREE.Vector3()
const TMP_WORLD_POS = new THREE.Vector3()

/** 登舰互动：靠近范围内显示提示，按 E 进入 ROCKET_BOARDING */
export interface PlayerInteract {
  route: TravelRoute
  position: [number, number, number]
  range: number
  label: string
}

interface PlayerControllerProps {
  spawn: [number, number, number]
  eyeHeight?: number
  initialYaw?: number
  orientation?: THREE.Quaternion
  /** 该场景允许 FPS 建造时提供地形层标识 */
  buildArea?: 'luna' | 'earth'
  /** 出生点校验模式：月面需要贴合起伏地形并避让设施；地球/空间站用固定安全点 */
  area?: 'luna' | 'earth' | 'station'
  /** 该场景的登舰点（火箭 / 穿梭飞船气闸） */
  interact?: PlayerInteract
}

function buildOptions(planet: 'luna' | 'earth', chapter: number, sandbox: boolean, techTree: GameState['techTree']): BuildingDef[] {
  const effective = sandbox ? 7 : chapter
  return BUILDINGS.filter(
    (b) =>
      b.planet === planet &&
      b.unlockChapter <= effective &&
      (!b.requiresTech || techTree.unlockedTechs.includes(b.requiresTech)),
  )
}

function canPlaceAt(state: GameState, def: BuildingDef, gx: number, gy: number): boolean {
  if (!canBuild(state, def).ok) return false
  if (def.requiresTech && !state.techTree.unlockedTechs.includes(def.requiresTech)) return false
  if (!placementOk(def, gx, gy).ok) return false
  return !state.facilities.some(
    (f) =>
      f.planet === def.planet &&
      Math.abs(f.gx - gx) < (def.size[0] + BUILDING_MAP[f.defId].size[0]) / 2 &&
      Math.abs(f.gy - gy) < (def.size[1] + BUILDING_MAP[f.defId].size[1]) / 2,
  )
}

/**
 * 抵达安全点校验：出生点必须是有限值，且不能落在既有设施内部。
 * 只有月面是平面网格 + 起伏地形，需要避让并重新贴合高度；
 * 地球球面与空间站甲板使用场景固定的安全点，不做搬移（否则会被当成月面地形抬高）。
 */
function resolveSafeSpawn(spawn: [number, number, number], area: 'luna' | 'earth' | 'station'): [number, number, number] {
  const [x, y, z] = spawn
  if (![x, y, z].every((n) => Number.isFinite(n))) return [0, 0, 18]
  if (area !== 'luna') return spawn
  const state = useGame.getState()
  let nz = z
  for (let i = 0; i < 8; i++) {
    const { gx, gy } = worldToGrid(x, nz)
    const blocked = state.facilities.some((f) => {
      if (f.planet !== 'luna') return false
      const def = BUILDING_MAP[f.defId]
      return Math.abs(f.gx - gx) <= def.size[0] && Math.abs(f.gy - gy) <= def.size[1]
    })
    if (!blocked) break
    nz += 2.4
  }
  return [x, heightAt(x, nz), nz]
}

/**
 * FPS 主控制器（第二阶段）。
 * 相机始终由玩家 Group 承载；MACRO 时相机临时脱离 Group 交给 MapControls，
 * 退出 MACRO 后重新挂回 Group 并恢复保存的第一人称本地朝向。
 */
export default function PlayerController({
  spawn,
  eyeHeight = 1.65,
  initialYaw = 0,
  orientation,
  buildArea,
  area,
  interact,
}: PlayerControllerProps) {
  const playerRef = useRef<THREE.Group>(null)
  const pointerLockRef = useRef<PointerLockControlsImpl>(null)
  const { camera, gl, scene } = useThree()
  const started = useGame((s) => s.started)
  const playerMode = useGame((s) => s.playerMode)
  const gameState = useGame((s) => s.gameState)
  const systemOpen = useGame((s) => s.systemOpen)
  const settingsOpen = useGame((s) => s.settingsOpen)
  const inputOwner = useGame((s) => s.inputOwner)
  const setGameState = useGame((s) => s.setGameState)
  const setBuildGhost = useGame((s) => s.setBuildGhost)
  const setPlayerPrompt = useGame((s) => s.setPlayerPrompt)
  const focusCamera = useGame((s) => s.focusCamera)
  const keys = useRef(new Set<string>())
  const initialized = useRef(false)
  const fpsQuaternion = useRef<THREE.Quaternion | null>(null)
  const wasMacro = useRef(false)
  const restoreQuatFrames = useRef(0)
  const restoreLookUntil = useRef(0)
  const raycaster = useRef(new THREE.Raycaster())
  const groundRef = useRef<THREE.Object3D | null>(null)
  const lastGhostKey = useRef('')
  const promptRef = useRef<string | null>(null)
  const interactRef = useRef(interact)
  interactRef.current = interact

  const active =
    started &&
    playerMode &&
    !systemOpen &&
    !settingsOpen &&
    (gameState === 'FPS_ACTIVE' || gameState === 'FPS_BUILD')
  const macro = gameState === 'MACRO'

  const commitBuild = useCallback(() => {
    const state = useGame.getState()
    if (state.gameState !== 'FPS_BUILD') return
    if (!state.buildDefId || !state.buildGhost || !state.buildGhost.valid) return
    const { gx, gy } = state.buildGhost
    state.place(state.buildDefId, gx, gy)
    state.setBuildGhost(null)
    lastGhostKey.current = ''
  }, [])

  // 记录初始相机变换，PlayerController 卸载时恢复（画布切换场景时也安全）。
  useLayoutEffect(() => {
    const previousParent = camera.parent
    const previousPosition = camera.position.clone()
    const previousQuaternion = camera.quaternion.clone()
    const previousFov = camera instanceof THREE.PerspectiveCamera ? camera.fov : null
    if (playerRef.current && import.meta.env.DEV) {
      ;(window as unknown as { __playerGroup?: THREE.Group }).__playerGroup = playerRef.current
    }
    return () => {
      delete (window as unknown as { __playerGroup?: THREE.Group }).__playerGroup
      if (previousParent) previousParent.add(camera)
      camera.position.copy(previousPosition)
      camera.quaternion.copy(previousQuaternion)
      if (previousFov !== null && camera instanceof THREE.PerspectiveCamera) {
        camera.fov = previousFov
        camera.updateProjectionMatrix()
      }
    }
  }, [camera])

  /**
   * 抵达释出：SCENE_TRANSITION 期间本组件在目标场景挂载。
   * 先做安全点校验并落位，再等遮罩覆盖期结束 → releaseArrival 交还第一人称。
   */
  useEffect(() => {
    if (!useGame.getState().arrivalPending) return
    const player = playerRef.current
    const safe = resolveSafeSpawn(spawn, area ?? buildArea ?? 'earth')
    if (player) {
      player.position.set(safe[0], safe[1], safe[2])
      // 相机可能仍留在旧场景的父节点下（跨 Canvas 时通常已新建），这里兜底挂回。
      if (camera.parent !== player) {
        player.add(camera)
        camera.position.set(0, eyeHeight, 0)
        camera.quaternion.copy(
          fpsQuaternion.current ??
            new THREE.Quaternion().setFromEuler(new THREE.Euler(0, initialYaw, 0, 'YXZ')),
        )
      }
    }
    // §CH 抵达到释出的门控（返航月面重载 6.4s 白幕）：
    // 旧行为固定 900ms 后 releaseArrival —— gs 立刻 FPS_ACTIVE，白幕淡出、CompileWindow
    // 失效恢复 checkShaderErrors=true，但换景后的月面重挂载（React 挂载 + 程序化贴图重算
    // + 着色器首编）还没走完，dev 下 getProgramInfoLog 同步等链接 3.3s 直接变成冻结帧
    // （timelineBack SCENE_TRANSITION maxGap 6508ms）。
    // 新行为：抵达月面时等 window.__lunaSceneReady（LunaScene 的 LunaReadyProbe 在延后
    // 挂载批次都已渲染、帧间隔回落后置位）再释出，让白幕脉冲 + CompileWindow 覆盖整个
    // 重载窗口；非月面目的地或探针异常（12s 保护）沿用旧的 900ms 行为。
    const w = window as unknown as Record<string, unknown>
    const planet = useGame.getState().planet
    let iv = 0
    const release = () => {
      window.clearInterval(iv)
      iv = 0
      w.__lunaSceneReady = 0
      useGame.getState().releaseArrival()
    }
    const timer = window.setTimeout(() => {
      if (planet !== 'luna') {
        useGame.getState().releaseArrival()
        return
      }
      const start = performance.now()
      iv = window.setInterval(() => {
        const ready = w.__lunaSceneReady
        if ((typeof ready === 'number' && ready > 0) || performance.now() - start > 12000) release()
      }, 80)
    }, 900)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(iv)
    }
    // 仅在目标场景挂载时执行一次：arrivalPending 之后由 releaseArrival 关闭。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 离开场景时清掉登舰提示，避免残留到下一个场景。
  useEffect(() => {
    return () => {
      promptRef.current = null
      useGame.getState().setPlayerPrompt(null)
    }
  }, [])


  // 相机所有权切换：FPS ↔ MACRO。MapControls 只拥有 MACRO 期间的相机。
  useLayoutEffect(() => {
    const player = playerRef.current
    if (!player) return
    if (macro) {
      wasMacro.current = true
      restoreLookUntil.current = 0
      if (camera.parent === player) {
        // 姿态已在按 M 的同步事件中保存；此处不再覆盖，避免 effect 迟到时写入 MACRO 相机姿态。
        scene.attach(camera)
      }
      const focus = player.localToWorld(new THREE.Vector3(0, eyeHeight, 0))
      const macroPosition = player.localToWorld(new THREE.Vector3(0, eyeHeight + 6.2, 12))
      camera.position.copy(macroPosition)
      camera.lookAt(focus)
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = 56
        camera.updateProjectionMatrix()
      }
      focusCamera(focus.toArray() as [number, number, number])
      return
    }

    if (!fpsQuaternion.current) {
      fpsQuaternion.current = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, initialYaw, 0, 'YXZ'))
    }
    if (camera.parent !== player) {
      player.add(camera)
      camera.position.set(0, eyeHeight, 0)
      camera.quaternion.copy(fpsQuaternion.current)
    }
    if (wasMacro.current) {
      wasMacro.current = false
      camera.quaternion.copy(fpsQuaternion.current)
      restoreQuatFrames.current = 4
      // 忽略 PointerLock 重新建立时浏览器回中产生的合成 mousemove。
      restoreLookUntil.current = performance.now() + 320
    }
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 70
      camera.updateProjectionMatrix()
    }
  }, [macro, scene, camera, eyeHeight, initialYaw, focusCamera])

  /**
   * 原生的 pointerlockchange 兜底：不依赖 Drei 内部实例是否错过重连事件。
   * - 锁成功：同步 isLocked，并把 PAUSED 恢复为 FPS_ACTIVE。
   * - 锁丢失：仅在 FPS 状态进入 PAUSED，MACRO/过场主动解锁不受影响。
   * - 阶段 CW：离线报告打开期间让位（不抢锁、不因主动 exitPointerLock 跳 PAUSED），避免 z-80 暂停菜单盖死 z-70 离线报告。
   */
  useEffect(() => {
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === gl.domElement
      const state = useGame.getState()
      if (pointerLockRef.current) pointerLockRef.current.isLocked = locked
      if (state.offlineReport) return
      if (locked) {
        if (state.started && state.gameState === 'PAUSED') {
          if (fpsQuaternion.current) {
            camera.quaternion.copy(fpsQuaternion.current)
            restoreLookUntil.current = performance.now() + 300
          }
          setGameState('FPS_ACTIVE')
        }
      } else if (
        state.started &&
        state.playerMode &&
        (state.gameState === 'FPS_ACTIVE' || state.gameState === 'FPS_BUILD')
      ) {
        state.setBuildGhost(null)
        setGameState('PAUSED')
      }
    }
    document.addEventListener('pointerlockchange', onPointerLockChange)
    return () => document.removeEventListener('pointerlockchange', onPointerLockChange)
  }, [camera, gl, setGameState, setBuildGhost])

  // 进入可操作状态时请求指针锁；MapControls 退出后也走这里重新锁定。
  // 阶段 CW：离线报告展示期间不请求指针锁、不跑失锁看门狗；报告关闭（hasOfflineReport → false）后再正常尝试恢复指针锁。
  const hasOfflineReport = useGame((s) => !!s.offlineReport)
  useEffect(() => {
    if (!started || !playerMode || !active || hasOfflineReport) return
    const canvas = gl.domElement
    let watchdog = 0
    let syncLock = 0
    const timer = window.setTimeout(() => {
      const cur = useGame.getState()
      if (cur.offlineReport || !['FPS_ACTIVE', 'FPS_BUILD'].includes(cur.gameState)) return
      if (document.pointerLockElement === canvas) {
        if (pointerLockRef.current) pointerLockRef.current.isLocked = true
        return
      }
      const result = canvas.requestPointerLock() as unknown
      if (result && typeof (result as Promise<void>).catch === 'function') {
        ;(result as Promise<void>).catch(() => {
          if (!useGame.getState().offlineReport) setGameState('PAUSED')
        })
      }
      // enabled 重连后可能错过 pointerlockchange；锁成功后同步控件内部标志。
      syncLock = window.setTimeout(() => {
        if (document.pointerLockElement === canvas && pointerLockRef.current) {
          pointerLockRef.current.isLocked = true
        }
      }, 120)
      watchdog = window.setTimeout(() => {
        if (document.pointerLockElement !== canvas && !useGame.getState().offlineReport) setGameState('PAUSED')
      }, 600)
    }, 60)
    const onPointerLockError = () => {
      if (!useGame.getState().offlineReport) setGameState('PAUSED')
    }
    document.addEventListener('pointerlockerror', onPointerLockError)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(watchdog)
      window.clearTimeout(syncLock)
      document.removeEventListener('pointerlockerror', onPointerLockError)
    }
  }, [started, playerMode, active, gl, setGameState, hasOfflineReport])

  // 全局动作键：B 建造、M 宏观、Esc 暂停、1-9 选蓝图、F 放置。
  useEffect(() => {
    if (!started || !playerMode) return
    const onKeyDown = (e: KeyboardEvent) => {
      const state = useGame.getState()
      if (e.code === 'Escape') {
        // 每个已消费的分支都 stopImmediatePropagation：避免同一次 ESC 冒泡到 App.tsx 兜底逻辑造成二次切换/连消蓝图与选中
        const consume = () => {
          e.preventDefault()
          e.stopImmediatePropagation()
        }
        // 弹窗优先于暂停：关闭弹窗本身，绝不在弹窗背后切 PAUSED
        if (state.settingsOpen) {
          consume()
          state.setSettingsOpen(false)
          return
        }
        if (state.systemOpen) {
          consume()
          state.setSystemOpen(false)
          return
        }
        if (state.holoPanelOpen && state.view === 'station') {
          consume()
          state.setHoloPanelOpen(false)
          return
        }
        if (state.gameState === 'MACRO') {
          consume()
          state.setBuildGhost(null)
          state.setGameState('FPS_ACTIVE')
          return
        }
        // 取消蓝图 / 取消选中优先于暂停：此前按 ESC 取消建造会同时弹出暂停菜单（App.tsx 与这里双触发）
        if (state.buildDefId || state.gameState === 'FPS_BUILD') {
          consume()
          state.setBuildDef(null)
          state.setBuildGhost(null)
          if (state.gameState === 'FPS_BUILD') state.setGameState('FPS_ACTIVE')
          return
        }
        if (state.selectedUid) {
          consume()
          state.select(null)
          return
        }
        if (state.offlineReport || state.cinematic) {
          consume()
          return
        }
        if (state.gameState === 'FPS_ACTIVE') {
          consume()
          state.setBuildGhost(null)
          state.setGameState('PAUSED')
          document.exitPointerLock()
        } else if (state.gameState === 'PAUSED') {
          // 暂停态 ESC 只吞掉事件、不直接改 FPS_ACTIVE：ESC 刚释放指针锁处于浏览器冷却期，
          // 立即重锁必被拒并触发看门狗回弹 PAUSED。恢复请点画面（点击手势同步重锁）。
          consume()
        }
        return
      }
      if (e.repeat || state.gameState === 'PAUSED' || state.settingsOpen || state.systemOpen) return

      if (e.code === 'KeyE') {
        const spec = interactRef.current
        // 只在第一人称行动态登舰；建造态 / 宏观 / 过场一律忽略，避免误触发。
        if (state.gameState !== 'FPS_ACTIVE' || !spec || !promptRef.current) return
        e.preventDefault()
        // 先切状态再解锁鼠标：onUnlock 看到的是 ROCKET_BOARDING，不会误判为暂停。
        // 被拒绝（装货不足）时**不能**解锁：此时状态仍是 FPS_ACTIVE，
        // onUnlock 会把这次解锁读成"玩家主动暂停"，直接甩进暂停菜单。
        const accepted = state.startRocket(spec.route)
        if (accepted) document.exitPointerLock()
        return
      }

      if (e.code === 'KeyB') {
        if (state.gameState === 'FPS_ACTIVE' && buildArea) {
          if (!state.buildDefId) {
            const first = buildOptions(state.planet, state.chapter, state.mode === 'sandbox', state.techTree)[0]
            if (first) state.setBuildDef(first.id)
          }
          state.setBuildGhost(null)
          state.setGameState('FPS_BUILD')
        } else if (state.gameState === 'FPS_BUILD') {
          state.setBuildGhost(null)
          state.setGameState('FPS_ACTIVE')
        }
        return
      }

      if (e.code === 'KeyM') {
        if (state.gameState === 'FPS_ACTIVE' || state.gameState === 'FPS_BUILD') {
          // 在状态切换前同步保存当前第一人称姿态，避免 React effect 时序丢失。
          if (playerRef.current && camera.parent === playerRef.current) {
            fpsQuaternion.current = camera.quaternion.clone()
          }
          // 先切状态，再解除指针锁，避免 onUnlock 把 MACRO 覆盖成 PAUSED。
          state.setBuildGhost(null)
          state.setGameState('MACRO')
          document.exitPointerLock()
        } else if (state.gameState === 'MACRO') {
          state.setBuildGhost(null)
          state.setGameState('FPS_ACTIVE')
        }
        return
      }

      if (state.gameState !== 'FPS_BUILD') return
      if (e.code === 'KeyF') {
        commitBuild()
        return
      }
      const digit = /^Digit([1-9])$/.exec(e.code)
      if (digit) {
        const option = buildOptions(state.planet, state.chapter, state.mode === 'sandbox', state.techTree)[Number(digit[1]) - 1]
        if (option) state.setBuildDef(option.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [started, playerMode, buildArea, camera, commitBuild])

  // 鼠标左键在锁定状态下执行建造；UI 点击与相机拖拽不会进入这里。
  useEffect(() => {
    const canvas = gl.domElement
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || document.pointerLockElement !== canvas) return
      if (useGame.getState().gameState !== 'FPS_BUILD') return
      e.preventDefault()
      commitBuild()
    }
    canvas.addEventListener('pointerdown', onPointerDown)
    return () => canvas.removeEventListener('pointerdown', onPointerDown)
  }, [gl, commitBuild])

  // 移动按键只在 FPS_ACTIVE / FPS_BUILD 捕获，MACRO/PAUSED 会清空。
  useEffect(() => {
    if (!active) {
      keys.current.clear()
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault()
      }
      keys.current.add(e.code)
    }
    const onKeyUp = (e: KeyboardEvent) => keys.current.delete(e.code)
    const onBlur = () => keys.current.clear()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    const keysNow = keys.current // §CM cleanup 用别名：ref 对象恒定，语义不变
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      keysNow.clear()
    }
  }, [active])

  useFrame((_, delta) => {
    const player = playerRef.current
    if (!player) return
    if (macro) return
    // 相机已被过场（登舰/飞行/换景）接管：绝不再写相机局部变换，否则会把过场机位拉回原点。
    if (camera.parent !== player) return

    // 相机固定在玩家眼睛位置；移动只修改玩家 Group。
    if (camera.position.x !== 0 || camera.position.y !== eyeHeight || camera.position.z !== 0) {
      camera.position.set(0, eyeHeight, 0)
    }
    if (!initialized.current) {
      if (!fpsQuaternion.current) {
        fpsQuaternion.current = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, initialYaw, 0, 'YXZ'))
      }
      camera.quaternion.copy(fpsQuaternion.current)
      initialized.current = true
    }
    const holdingRestoredLook = performance.now() < restoreLookUntil.current
    if ((restoreQuatFrames.current > 0 || holdingRestoredLook) && fpsQuaternion.current) {
      camera.quaternion.copy(fpsQuaternion.current)
      restoreQuatFrames.current = Math.max(0, restoreQuatFrames.current - 1)
    }
    // FPS 期间持续缓存真实本地姿态；进入 MACRO 时可精确恢复。
    if (camera.parent === player && fpsQuaternion.current && restoreQuatFrames.current === 0 && !holdingRestoredLook) {
      fpsQuaternion.current.copy(camera.quaternion)
    }
    if (!active || document.pointerLockElement !== gl.domElement) {
      if (promptRef.current) {
        promptRef.current = null
        setPlayerPrompt(null)
      }
      return
    }

    const k = keys.current
    const forwardInput = Number(k.has('KeyW') || k.has('ArrowUp')) - Number(k.has('KeyS') || k.has('ArrowDown'))
    const strafeInput = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'))
    if (forwardInput !== 0 || strafeInput !== 0) {
      camera.getWorldDirection(FORWARD)
      const inversePlayerRotation = player.getWorldQuaternion(TMP_PLAYER_QUAT).invert()
      LOCAL_FORWARD.copy(FORWARD).applyQuaternion(inversePlayerRotation)
      LOCAL_FORWARD.y = 0
      if (LOCAL_FORWARD.lengthSq() > 1e-6) {
        LOCAL_FORWARD.normalize()
        const yaw = Math.atan2(-LOCAL_FORWARD.x, -LOCAL_FORWARD.z)
        const forward = TMP_MOVE_FWD.set(-Math.sin(yaw), 0, -Math.cos(yaw))
        const right = TMP_MOVE_RIGHT.set(Math.cos(yaw), 0, -Math.sin(yaw))
        MOVE.set(0, 0, 0).addScaledVector(forward, forwardInput).addScaledVector(right, strafeInput).normalize()
        player.position.addScaledVector(MOVE, MOVE_SPEED * Math.min(delta, 0.05))
      }
    }

    // 登舰提示：靠近互动点且处于 FPS_ACTIVE 时显示；建造态不显示（E 也不会登舰）。
    const spec = interactRef.current
    if (spec) {
      INTERACT_POINT.set(spec.position[0], spec.position[1], spec.position[2])
      const near =
        useGame.getState().gameState === 'FPS_ACTIVE' &&
        player.position.distanceTo(INTERACT_POINT) <= spec.range
      const label = near ? `[E] ${spec.label}` : null
      if (promptRef.current !== label) {
        promptRef.current = label
        setPlayerPrompt(label)
      }
    }

    // FPS 建造：只从屏幕中心打地面层，建筑/火箭/玩家本身不参与命中。
    if (gameState === 'FPS_BUILD' && buildArea) {
      const state = useGame.getState()
      if (!state.buildDefId) {
        if (lastGhostKey.current) {
          setBuildGhost(null)
          lastGhostKey.current = ''
        }
        return
      }
      const groundName = buildArea === 'luna' ? 'build-ground-luna' : 'build-ground-earth'
      if (!groundRef.current || groundRef.current.name !== groundName) {
        groundRef.current = scene.getObjectByName(groundName) ?? null
      }
      const ground = groundRef.current
      raycaster.current.layers.set(BUILD_LAYER)
      raycaster.current.setFromCamera(RAY_ORIGIN, camera)
      raycaster.current.far = buildArea === 'earth' ? 10 : 40
      const hit = ground ? (ground.layers.enable(BUILD_LAYER), raycaster.current.intersectObject(ground, true)[0]) : undefined
      let lunaPoint: THREE.Vector3 | null = null
      let earthLocal: THREE.Vector3 | null = null
      if (buildArea === 'luna') {
        lunaPoint = hit?.point ?? null
      } else if (ground && hit) {
        earthLocal = ground.worldToLocal(hit.point.clone())
      } else {
        // 地表网格尚未挂载/可见时，用解析球体兜底（地球固定于原点，FPS 期间不自转）。
        const sphereHit = raycaster.current.ray.intersectSphere(EARTH_SPHERE, TMP_WORLD_POS)
        if (sphereHit) earthLocal = sphereHit
      }
      if (!lunaPoint && !earthLocal) {
        if (lastGhostKey.current) {
          setBuildGhost(null)
          lastGhostKey.current = ''
        }
        return
      }
      const def = BUILDING_MAP[state.buildDefId]
      let gx = 0
      let gy = 0
      if (buildArea === 'luna' && lunaPoint) {
        const grid = worldToGrid(lunaPoint.x, lunaPoint.z)
        gx = grid.gx
        gy = grid.gy
      } else if (earthLocal) {
        const grid = posToGrid(earthLocal.x, earthLocal.y, earthLocal.z)
        gx = grid.gx
        gy = grid.gy
      }
      const valid = canPlaceAt(state, def, gx, gy)
      const key = `${state.buildDefId}:${gx}:${gy}:${valid}`
      if (key !== lastGhostKey.current) {
        lastGhostKey.current = key
        setBuildGhost({ planet: buildArea, gx, gy, valid })
      }
    } else if (lastGhostKey.current) {
      setBuildGhost(null)
      lastGhostKey.current = ''
    }

    // P01：生产包不写探针窗口变量；仅 DEV 构建保留（e2e / 诊断脚本读取）
    if (import.meta.env.DEV) {
      camera.getWorldPosition(TMP_WORLD_POS)
      ;(window as unknown as { __playerPosition?: number[] }).__playerPosition = TMP_WORLD_POS.toArray().map((n) => Number(n.toFixed(3)))
    }
  })

  return (
    <>
      <group ref={playerRef} position={spawn} quaternion={orientation} />
      {/* 常驻实例：指针未锁定时完全惰性；MACRO 期间相机已脱离玩家，唯一活跃控制是 MapControls。 */}
      <PointerLockControls
        ref={pointerLockRef}
        // 座舱 / 舱外由 CockpitView / EvaView 自己接管鼠标（相机已挂到舱内座椅上，
        // 若这里仍连着指针锁，两套 mousemove 会把相机的局部姿态互相覆盖）。
        // 判据走单一 inputOwner，不再逐个视角打补丁（路线图 §5.1）。
        enabled={inputOwner !== 'cockpit' && inputOwner !== 'eva' && inputOwner !== 'cinematic'}
        // MACRO 期间指针锁已释放、相机已脱离玩家；该实例保持连接但不接收任何有效输入。
        // 不使用 drei 默认的“document 任意点击即锁定”，否则 MACRO 点击地图会重新抢鼠标。
        selector="__fps_never_auto_lock__"
        onLock={() => {
          const state = useGame.getState()
          // 仅 PAUSED 恢复 / MACRO 返回时抑制指针回中位移；开局锁定必须立即允许观察。
          if (fpsQuaternion.current && (state.gameState === 'PAUSED' || performance.now() < restoreLookUntil.current)) {
            camera.quaternion.copy(fpsQuaternion.current)
            restoreLookUntil.current = performance.now() + 350
          }
          // 只从 PAUSED 恢复；已有 FPS_ACTIVE/FPS_BUILD 时必须原样保留，避免建造态被覆盖。
          if (state.started && state.gameState === 'PAUSED') {
            setGameState('FPS_ACTIVE')
          }
        }}
        onUnlock={() => {
          const state = useGame.getState()
          // MACRO 恢复时旧 PointerLockControls 可能派发迟到的 unlock；若指针实际仍锁定则忽略。
          if (document.pointerLockElement === gl.domElement) return
          if (state.offlineReport) return
          if (state.started && state.playerMode && (state.gameState === 'FPS_ACTIVE' || state.gameState === 'FPS_BUILD')) {
            state.setBuildGhost(null)
            setGameState('PAUSED')
          }
        }}
      />
    </>
  )
}
