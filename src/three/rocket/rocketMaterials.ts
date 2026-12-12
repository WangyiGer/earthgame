import * as THREE from 'three'
import { hullMaps, darkMetalMaps, liveryMap } from './rocketTextures'

/**
 * 火箭材质工厂（Blender GLB 的材质名 → three PBR 材质）
 * ---------------------------------------------------------------
 * GLB 只带基础色/金属度/粗糙度，贴图在运行时挂载：
 *  · RKT_Hull  白漆蒙皮  —— hull_* 三通道（板缝/铆钉法线 + 磨损粗糙度）
 *  · RKT_Dark  深色结构  —— 铸件钢板 + 更高金属度
 *  · RKT_Steel 机加工件  —— 高金属、低粗糙，读出"车出来的"
 *  · RKT_Sooth 近黑哑光  —— 门洞/排气窗，避免纯黑死面
 *  · RKT_Trim  警示红    —— 无贴图，靠色相与粗糙度区分
 *  · RKT_Glow  发光件    —— 交给 Bloom 起辉
 *
 * 关键口径：roughness 必须设 1.0，让 roughnessMap 全程接管——
 * 否则材质基础值会与贴图相乘，把"磨光/积灰"的层次压平回塑料感。
 */
export function buildRocketMaterials(): Record<string, THREE.Material> {
  /**
   * Blender 导出的 GLB 材质默认 doubleSided=true，three 会照单全收。
   * 薄壳件（喷管、尾裙、蒙皮）双面渲染时会连"远侧内壁"一起画出来，
   * 远景读作半透明、近景像玻璃锥 —— 这是"塑料感"的另一半来源。
   * 这里统一收回单面；箭体都是闭合实体，不需要双面。
   */
  const hull = hullMaps(1, 1)
  const upper = hullMaps(1, 1)
  const dark = darkMetalMaps(4, 2)
  // 结构件的法线也必须来自箭体蒙皮：metal_plate_nor 是菱形防滑钢板的法线，
  // 铺到翼面/平台/裙体上会被读成橡胶垫纹。
  const structMaps = hullMaps(2, 2)
  const structNormal = structMaps.normalMap
  const structMap = structMaps.map

  const hullMat = new THREE.MeshStandardMaterial({
    name: 'RKT_Hull',
    color: new THREE.Color('#d5dae0'),
    // 金属度/环境反射都往下压：金属度过高 + envMap 会把白漆蒙皮反成"保鲜膜"，
    // 真实运载火箭是哑光白漆，靠板缝和污渍出细节，不靠镜面。
    metalness: 0.32,
    roughness: 1.0,
    map: hull.map,
    normalMap: hull.normalMap,
    roughnessMap: hull.roughnessMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    envMapIntensity: 0.38,
    // 车削面（lathe）的绕序在导出后并不总是朝外：单面渲染时近侧筒壁被剔除，
    // 只剩远侧内壁可见 —— 观感就是"箭体像玻璃管，能看进去"。
    // 箭体全是闭合壳体，双面渲染不会有副作用，这里统一兜底。
    side: THREE.DoubleSide,
  })

  const upperMat = new THREE.MeshStandardMaterial({
    name: 'RKT_Hull',
    color: new THREE.Color('#dbe0e5'),
    metalness: 0.26,
    roughness: 1.0,
    map: upper.map,
    normalMap: upper.normalMap,
    roughnessMap: upper.roughnessMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    envMapIntensity: 0.36,
    side: THREE.DoubleSide,
  })

  return {
    RKT_Hull: hullMat,
    RKT_HullUpper: upperMat,
    RKT_Dark: new THREE.MeshStandardMaterial({
      name: 'RKT_Dark',
      color: new THREE.Color('#6b7784'),
      metalness: 0.86,
      roughness: 1.0,
      map: structMap,
      normalMap: structNormal,
      roughnessMap: dark.roughnessMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      envMapIntensity: 0.8,
      side: THREE.DoubleSide,
    }),
    RKT_Steel: new THREE.MeshStandardMaterial({
      name: 'RKT_Steel',
      color: new THREE.Color('#a8b3bf'),
      metalness: 0.82,
      roughness: 1.0,
      map: structMap,
      normalMap: structNormal,
      roughnessMap: dark.roughnessMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      envMapIntensity: 0.55,
      // 喷管/尾裙是开口薄壳，必须双面：单面会把内壁剔掉，直接看穿成"玻璃锥"
      side: THREE.DoubleSide,
    }),
    RKT_Sooth: new THREE.MeshStandardMaterial({
      name: 'RKT_Sooth',
      color: new THREE.Color('#2b3239'),
      metalness: 0.5,
      roughness: 0.72,
      envMapIntensity: 0.4,
      // 封盖/隔热盘/整流罩分离缝都是单面薄片：绕序一旦与观察侧相反就被剔掉，
      // 观感是"箭体顶端开了个大洞"。双面是最省事且不会错的兜底。
      side: THREE.DoubleSide,
    }),
    RKT_Trim: new THREE.MeshStandardMaterial({
      name: 'RKT_Trim',
      color: new THREE.Color('#b8432f'),
      metalness: 0.35,
      roughness: 0.62,
      envMapIntensity: 0.5,
      side: THREE.FrontSide,
    }),
    RKT_Glow: new THREE.MeshBasicMaterial({
      name: 'RKT_Glow',
      color: new THREE.Color(1.6, 3.4, 4.2),
      toneMapped: false,
    }),
  }
}

/** 涂装贴花材质（透明 PNG，Additive 不用——需要真实遮挡） */
export function buildLiveryMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: liveryMap(),
    transparent: true,
    alphaTest: 0.28,
    roughness: 0.7,
    metalness: 0.1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  })
}
