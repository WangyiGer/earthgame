import { useMemo } from 'react'
import * as THREE from 'three'
import { Stars } from '@react-three/drei'
import NasaModel from './NasaModel'
import { PUBLIC_NASA_ASSETS, type NasaAsset } from './nasa-assets'

export { NASA_ASSETS, PUBLIC_NASA_ASSETS } from './nasa-assets'

/** 中英文名称标签（Canvas 纹理 sprite，始终面向相机） */
function NameTag({ name, enName, color }: { name: string; enName: string; color: string }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'rgba(3,8,14,0.55)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = `${color}88`
    ctx.lineWidth = 3
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = color
    ctx.shadowBlur = 14
    ctx.fillStyle = '#ffffff'
    ctx.font = "600 40px 'Microsoft YaHei', 'PingFang SC', sans-serif"
    ctx.fillText(name, canvas.width / 2, 46)
    ctx.shadowBlur = 6
    ctx.fillStyle = color
    ctx.font = "600 20px Arial, sans-serif"
    ctx.fillText(enName, canvas.width / 2, 92)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [name, enName, color])

  return (
    <sprite scale={[4.6, 1.15, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  )
}

/** NASA 资产展示间：深空 + 青蓝光台 + 真实 glb 模型 */
export default function NasaShowroom({ assetId }: { assetId: string }) {
  const asset: NasaAsset =
    PUBLIC_NASA_ASSETS.find((a) => a.id === assetId) ?? PUBLIC_NASA_ASSETS[0]
  const isFloating = asset.anchor === 'center'
  const tagY = isFloating ? asset.targetSize * 0.62 + 1.2 : asset.targetSize * 0.55 + 1.4

  return (
    <>
      {/* 灯光：主光 + 青蓝顶光 + 暖色补光 + 冷色轮廓光（突出金属边缘） */}
      <ambientLight intensity={0.55} color="#9fc6e8" />
      <directionalLight position={[7, 11, 5]} intensity={2.6} color="#fff2dd" />
      <directionalLight position={[-7, 3, -6]} intensity={0.9} color="#35e0ff" />
      <pointLight position={[0, 6, 0]} intensity={26} distance={18} decay={2} color="#35e0ff" />
      <pointLight position={[-5, 4, 4]} intensity={5} distance={14} decay={2} color="#ffd9a0" />
      <pointLight position={[6, 2, -5]} intensity={6} distance={14} decay={2} color="#2f8fff" />
      <Stars radius={150} depth={70} count={1600} factor={1.1} saturation={0} fade speed={0.25} />

      {/* 光台：碟形底座 + 顶层光晕 + 边缘发光环（比建筑展示间略大，容下空间站翼展） */}
      <group position={[0, -0.6, 0]}>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[6.4, 7.0, 0.6, 56]} />
          <meshStandardMaterial color="#0a1420" metalness={0.35} roughness={0.7} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.62, 0]}>
          <ringGeometry args={[5.4, 6.8, 72]} />
          <meshBasicMaterial color="#35e0ff" transparent opacity={0.09} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.66, 0]}>
          <ringGeometry args={[6.7, 7.1, 72]} />
          <meshBasicMaterial
            color="#35e0ff"
            transparent
            opacity={0.5}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>

      {/* 底座光柱 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.62, 0]}>
        <ringGeometry args={[1.5, 3.4, 48]} />
        <meshBasicMaterial
          color="#35e0ff"
          transparent
          opacity={0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 真实模型：悬浮体抬高到光台上方，落底体坐在台面 y=0.6 */}
      <group position={[0, isFloating ? 2.2 : 0.6, 0]}>
        <NasaModel asset={asset} />
      </group>

      {/* 名称标签 */}
      <group position={[0, (isFloating ? 2.2 : 0.6) + tagY, 0]}>
        <NameTag name={asset.name} enName={asset.enName} color={asset.color} />
      </group>
    </>
  )
}
