import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * 影棚环境反射（IBL） + 展示间专属曝光
 * ----------------------------------------------------------------
 * three 内置 RoomEnvironment（代码生成，无需下载 HDR）→ PMREMGenerator 卷积
 * → scene.environment。让 PBR 金属/玻璃/陶瓷拥有真实的环境反射与高光，
 * 这是「灯光平、模型死灰」问题的主因。
 *
 * 同时把渲染器曝光压到 0.86：展示间是近距离特写，若沿用游戏场景的曝光，
 * 白色陶瓷/铝合金在强主光下会直接过曝成纯白块。卸载时恢复原值并释放 PMREM。
 */
export default function StudioEnvironment({ intensity = 0.42 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const envRT = pmrem.fromScene(room, 0.04)
    scene.environment = envRT.texture
    scene.environmentIntensity = intensity
    const prevExposure = gl.toneMappingExposure
    gl.toneMappingExposure = 0.78
    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      gl.toneMappingExposure = prevExposure
      envRT.dispose()
      pmrem.dispose()
      room.dispose()
    }
  }, [gl, scene, intensity])

  return null
}
