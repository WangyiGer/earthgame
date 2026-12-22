/**
 * M2 贴地契约 + 行走数值单一来源（PLAYER_VIEW_SPEC.md §5 / §4）
 * ================================================================
 * 落点必须在 src/three/ 层：AGENTS.md 规定 src/game/ 纯函数且不 import three，
 * 而贴地真值 terrainMath.heightAt 属 three 层。
 *
 * §4 防漂移规则 1：M2 的移动/贴地数值只在此处定义，FirstPersonController 只引用，
 * 调手感改这里并同步回 SPEC §4，禁止在文档或组件里另立一套。
 */
import { playerGroundLuna } from '../terrainMath'
import { digGroundY } from '../digTerrain'
import { PORT_EYE, PORT_WALK_SPEED } from '../earthPortLayout'

export type GroundArea = 'luna' | 'earth' | 'station' | 'port'

/** SPEC §5 统一签名：默认月面，heightAt 的薄别名 */
export function getGroundHeight(x: number, z: number): number {
  // B-plan：SDF 试验块内以体素顶面/隧道底板为准；块外返回 null，
  // 继续走 heightAt（含 T2-15 去空气墙的外圈低谷）。
  const dig = digGroundY(x, z)
  if (dig !== null) return dig
  return playerGroundLuna(x, z)
}

/**
 * 按区域分派地面高度：
 * - 月面：真实起伏地形（heightAt）
 * - 空间站：水平台面 y=0（站内碰撞由 stationAllows 管）
 * - 地球：M3 前返回 0（球面锚点另由 FirstPersonController 的 anchorFrame 处理）
 */
export function groundHeightFor(area: GroundArea, x: number, z: number): number {
  return area === 'luna' ? getGroundHeight(x, z) : 0
}

/**
 * 眼高：月面 1.65（1:1 米）/ 地球港区 0.22（港区为缩尺沙盘）/ 站内 0.54。
 * §245：站内口径 1 Blender 米 = 0.3 世界单位，1.8 m 人体眼高应为 0.54；
 * 旧值 0.26（≈0.87 m）让 25 m 半径的环形中庭变成「儿童视角」，
 * 舷窗带（y 0.40…1.52）被迫读成高窗。抬到 0.54 后窗带落在胸口—头顶，
 * 平视即可看窗外，与舱内门/柜/座椅比例一致。
 * §CP：港区口径与 `earthPortLayout` 同源（PORT_EYE / PORT_WALK_SPEED）——
 * 原来这里另写一份 4.0，和布局文件的 4.2 漂移成两套数值（两处都自称 1:1 米制）。
 * 现在只保留布局文件一处，groundHeight 直接引用；步速 4.2 与月面（同为 1:1）对齐，
 * 横穿港区（出生点→发射工位 ≈ 81 m）约 19 s，Shift 疾走 ≈ 11 s。
 */
export const WALK_EYE = { luna: 1.65, earth: 0.22, station: 0.54, port: PORT_EYE } as const
/** 基础步速（m/s）：月面 4.2 / 地球 0.72 / 站内 1.25 / 港区 4.2（港区是 1:1 米制，与月面同口径） */
export const WALK_BASE_SPEED = { luna: 4.2, earth: 0.72, station: 1.25, port: PORT_WALK_SPEED } as const
/**
 * 跳跃重力：月面 7.5 / 站内 3.3 / 地球 8.5
 * §203 修正：站内原 16 比地球还重（物理荒谬，旋转重力 ≈1g 换算 9.8/6.35≈1.5 u/s²），
 * 且与 velY 3.0 组合出「0.375s 抽拑」手感（用户报「站内不能跳跃」的根因）。
 * 现配 velY 0.9：滞空 ≈0.55s、升高 ≈0.12u（≈半个人高），与 PlayerController 地球侧
 * （3.2/12，滞空 0.53s）手感对齐。
 */
export const WALK_GRAVITY = { luna: 7.5, station: 3.3, earth: 8.5, port: 8.5 } as const
/**
 * 起跳初速（m/s，与 WALK_GRAVITY[area] 配对：顶点高度 = v² / 2g）：
 *   月面 5.2 / 7.5 → ≈1.80（月面大跳）；站内 0.9 / 3.3 → ≈0.12（≈半个人高，§203）；
 *   地球（缩尺沙盘）1.35 / 8.5 → ≈0.11；港区 2.8 / 8.5 → ≈0.46（1:1 米制，≈正常人原地起跳）。
 * §CP：港区此前落到 `else` 分支复用缩尺地球的 1.35 —— 1:1 世界里只跳 10 cm（像抽动一下），
 * 这里把港区单独列项；缩尺地球 / 月面 / 站内数值原样不动。
 */
export const WALK_JUMP = { luna: 5.2, earth: 1.35, station: 0.9, port: 2.8 } as const
/** pitch 上限 ±1.35 rad ≈ ±77° */
export const WALK_PITCH_CLAMP = 1.35
/** 倍率：Shift 疾走 / C 蹲 / Ctrl 慢走 */
export const WALK_SPRINT = 1.8
export const WALK_CROUCH = 0.48
export const WALK_SLOW = 0.52
