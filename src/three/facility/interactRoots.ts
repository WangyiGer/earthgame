import type * as THREE from 'three'

/**
 * 可交互根收集与标签解析（从 WalkInteractProbe 抽出，供探测侧复用）
 * ==================================================================
 * 口径只有一份：`WalkInteractProbe`（3m 内提示 + 按 E 看档案）与
 * `AimInfoProbe`（更远距离的准星信息面板）都用这里的收集与标签规则，
 * 避免两处各写一遍导致「提示有、面板无」这类口径漂移。
 */

/** 已知可交互对象名 → 中文设施名；运行时也支持对象自带 userData.interactLabel */
export const NAME_LABELS: Record<string, string> = {
  'luna-base-external': '月面基地设施',
  rocket_hull: '登月火箭',
  rl1_hull: '登月火箭一级',
  'facility-damaged-fx': '月面设施',
}

/** 沿父链找标签：对象自带 userData.interactLabel 优先，其次按名字映射 */
export function interactLabelFor(obj: THREE.Object3D): string | null {
  let o: THREE.Object3D | null = obj
  while (o) {
    const own = o.userData?.interactLabel
    if (typeof own === 'string' && own) return own
    if (NAME_LABELS[o.name]) return NAME_LABELS[o.name]
    o = o.parent
  }
  return null
}

export function collectInteractRoots(scene: THREE.Scene): THREE.Object3D[] {
  const roots: THREE.Object3D[] = []
  const seen = new Set<THREE.Object3D>()
  // N-15：遍历所有挂了 interactLabel 的对象（ModelWrapper 自动挂），作为可交互根。
  // 这是最优雅的解耦方式 —— 新增可交互模型无需改白名单。
  // §BM：兼容旧对象（按名字白名单，如 luna-base-external / rocket_hull）并进同一趟 traverse：
  // 旧版对每个白名单名各调一次 scene.getObjectByName()（每个名字最坏再扫一遍全树），
  // 这里按深度优先序取首个同名节点 —— 与 getObjectByName 语义一致，扫描次数 1 + N → 1。
  const byName: Record<string, THREE.Object3D | undefined> = Object.create(null)
  scene.traverse((o) => {
    if (o.userData?.interactLabel && !seen.has(o)) {
      seen.add(o)
      roots.push(o)
    }
    const n = o.name
    if (n && NAME_LABELS[n] && byName[n] === undefined) byName[n] = o
  })
  for (const name of Object.keys(NAME_LABELS)) {
    const o = byName[name]
    if (o && !seen.has(o)) {
      seen.add(o)
      roots.push(o)
    }
  }
  if (!roots.length) {
    for (const child of scene.children) {
      if (child.type === 'Group' && child.visible) roots.push(child)
    }
  }
  return roots
}
