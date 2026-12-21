/**
 * 第一人称交互分发：WALK 下按 E/F 命中交互点后的动作执行（自 FirstPersonController.tsx 拆出 2026-12-18）。
 * ---------------------------------------------------------------------------
 * 覆盖港区建造/发射/升降梯、全息台、气闸门开关、登月火箭、太空电梯与到站转移；
 * 对外经 FirstPersonController.tsx 不改调用方式（组件内部直接 import 本模块）。
 */

import { useGame } from '../store/useStore'
import {
  PORT_CONSTRUCTION_SITES,
  canAffordPortSite,
  portSiteCostText,
  type PortModuleId,
} from '../game/portConstruction'
import { portLaunchBus } from '../lib/portLaunchBus'
import { portConstructionBus } from '../lib/portConstructionBus'
import type { InteractionSpec } from './firstPersonConfig'

/** 短时提示句柄（被拒 / 完成时压过下一帧 [E] 文案） */
export interface NoticeRef {
  current: { text: string; until: number } | null
}

/** 按 E/F 命中交互点后的动作分发（原先内联在 FirstPersonController 的 onKeyDown 里） */
export function runInteraction(spec: InteractionSpec, notice: NoticeRef): void {
  const state = useGame.getState()
    // 港区：不走 door 前置，按其语义直接执行
    if (spec.action === 'port-build') {
      const id = spec.id.slice('port-build-'.length) as PortModuleId
      const site = PORT_CONSTRUCTION_SITES.find((s) => s.id === id)
      if (!site) return
      if (portConstructionBus.isBuilt(id)) {
        notice.current = { text: `${site.label} 已就绪`, until: performance.now() + 2200 }
        return
      }
      // §302 施工费用：资源不足时只提示、不安装、不扣费
      if (!canAffordPortSite(state.resources, site)) {
        notice.current = {
          text: `资源不足：${site.label} 需要 ${portSiteCostText(site)}`,
          until: performance.now() + 3000,
        }
        return
      }
      const installed = portConstructionBus.build(id)
      if (!installed) {
        notice.current = { text: `${site.label} 已就绪`, until: performance.now() + 2200 }
        return
      }
      state.spendResources(site.cost)
      if (portConstructionBus.allBuilt) {
        notice.current = { text: '巨构基座三件套完成 · 主梁已通电', until: performance.now() + 3600 }
      } else {
        notice.current = { text: `已安装 ${site.label}`, until: performance.now() + 2200 }
      }
      return
    }
    if (spec.action === 'port-launch') {
      if (!portLaunchBus.active) portLaunchBus.start()
      return
    }
    if (spec.action === 'port-exit') {
      // §306 港区只有玩家视角：升降梯按 E 直接回地球轨道视角（不再退回港区俯瞰机位）
      document.exitPointerLock()
      state.leavePortToEarthOrbit()
      return
    }
    // 全息台：直接 toggle 面板，不走 door 流程
    if (spec.action === 'holotable') {
      // WALK 下按 E：面板是模态（指针锁定下无法操作）且被 data-walk-hide 隐藏，
      // 直接 toggle 会变成「死交互 + 隐形残留态」。改为退回上帝视角再开面板，
      // 与 M3 P13b「退出 WALK 后面板恢复可见」语义一致。
      if (state.cameraMode === 'WALK') {
        document.exitPointerLock()
        state.setHoloPanelOpen(true)
        state.exitWalk()
        return
      }
      state.setHoloPanelOpen(!state.holoPanelOpen)
      return
    }
    if (!state.doors[spec.id]) {
      state.setDoorOpen(spec.id, true)
      return
    }
    // 站内气闸门：再次按 E 关门。若玩家仍站在门框内，AirlockDoor 会强制打断
    // 关门并同步 store（防夹），因此这里只管发出关门意图。
    if (spec.action === 'none') {
      state.setDoorOpen(spec.id, false)
      return
    }
    // T2-29 关键顺序：先切状态、后退出指针锁（与 M2「先切状态再解锁」教训同源）。
    // 旧顺序先退锁：pointerlockchange 到达时 gameState 还是 FPS_ACTIVE →
    // PlayerController 看门狗立即 PAUSED → 登舰/乘梯全部卡死。
    // 双向登舰走同一条真实火箭链（ROCKET_BOARDING → RocketSequence → 对接 → 目标场景）：
    //   月面 → 空间站：startRocket('luna-station')
    //   站内月港舱门 → 月球基地：startRocket('station-luna')
    // 旧版站内舱门走 startTravel('station-luna')（StationToLuna 4.5s 纯运镜）——
    // 绕过返航成本/装货、到站卸货结算与航次统计，和站内「返回月球基地」按钮
    // （StationUI → startRocket）行为不一致；现统一到 startRocket。
    if (spec.action === 'luna-station' || spec.action === 'station-luna') {
      const accepted = state.startRocket(spec.action)
      if (!accepted) {
        // 与 PlayerController 同一条拒绝纪律：装货不足时保持指针锁与 WALK，
        // 否则 pointerlockchange 会把 FPS_ACTIVE 误判成玩家主动暂停。
        // startRocket 的提示会被下一帧交互提示覆盖，这里保留 2.5s 作为可见反馈。
        const reason = useGame.getState().playerPrompt
        if (reason) notice.current = { text: reason, until: performance.now() + 2500 }
        return
      }
      // 先切状态、后解锁，onUnlock 看到的是 ROCKET_BOARDING。
      document.exitPointerLock()
      return
    }
    if (spec.action === 'earth-station') {
      state.startElevatorRide()
      document.exitPointerLock()
      return
    }
    document.exitPointerLock()
    if (spec.action === 'station-earth') state.startTravel('station-earth')
    else {
      state.setPlanet('earth')
      state.startMoonFlight()
      state.setView('game')
    }
}
