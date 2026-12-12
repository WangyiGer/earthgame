/**
 * 尺度锚点（ScaleAnchors）—— 2026-11-08 「电影质感」改造配套
 * ============================================================================
 * 场坪铺装 56m、PadBerm 外趾 35m、土星五号 80m。第一人称走在上面时，人眼缺少
 * **可比对的参照物**，所有尺度都会读成「一块灰地」。把 1.9m 的宇航员摆进场坪外的
 * 原生月壤（不是铺装上），用「人 vs 车辙 vs 巨构」三级参照把地面撑开：
 *   · A/B 两人一组在场坪西侧（土坡外趾之外），面对面做采样状，
 *     两人间距 4.6m —— 可用来目测车辙 1.95m 的轮距；
 *   · C 单人站在北向主干道双辙正中（[7,38]，主路 4,28 → 8,42），
 *     让「人 1.9m ≈ 车辙宽度」这条比例直接读出来。
 *
 * 约束（用户明确）：
 *   · `collision='none'` —— 人形不进碰撞注册表，不形成隐形墙，可擦肩而过；
 *   · 交互射线仍能识别（`interactLabel`），准星扫到会出提示；
 *   · 复用 `/models/nasa/astronaut.glb` + `ModelWrapper`，不引入新资产。
 *
 * 独立成文件而不是塞进 `LunaBaseExternal`：那边是基地资产清单（四区布局 / 碰撞
 * 注册）的地盘，尺度锚点属于「地形视觉」这条线，跟着 PadBerm 一起提交更清楚。
 */
import ModelWrapper from './ModelWrapper'

export default function LunaScaleAnchors() {
  return (
    <group name="luna-scale-anchors">
      {/* A：西组 · 采样手（面朝 B） */}
      <ModelWrapper
        url="/models/nasa/astronaut.glb"
        targetSize={1.9}
        position={[-31.5, 14.0]}
        rotY={Math.atan2(-32.5 - -31.5, 9.5 - 14.0)}
        assetId="crew-scale-a"
        interactLabel="UEG 地质采样组"
        collision="none"
      />
      {/* B：西组 · 记录手（面朝 A） */}
      <ModelWrapper
        url="/models/nasa/astronaut.glb"
        targetSize={1.9}
        position={[-32.5, 9.5]}
        rotY={Math.atan2(-31.5 - -32.5, 14.0 - 9.5)}
        assetId="crew-scale-b"
        interactLabel="UEG 地质采样组"
        collision="none"
      />
      {/* C：主干道正中（站在双辙之间，背对基地望向月平线） */}
      <ModelWrapper
        url="/models/nasa/astronaut.glb"
        targetSize={1.9}
        position={[7.0, 38.0]}
        rotY={Math.atan2(7.0 - 0, 38.0 - 90)}
        assetId="crew-scale-c"
        interactLabel="UEG 巡检员"
        collision="none"
      />
    </group>
  )
}
