/**
 * 本地 Draco 解码器路径统一配置（阶段 CT）
 * ---------------------------------------------------------------------------
 * 背景：@react-three/drei 的 `useGLTF` 默认 `useDraco = true`，默认解码器地址是
 * `https://www.gstatic.com/draco/versioned/decoders/...`（Google 外网 CDN）。
 * 项目大量 `useGLTF(url)` / `useGLTF.preload(url)` 未显式传第二个参数；一旦加载带
 * `KHR_draco_mesh_compression` 的模型，就会去外网拉解码器——国内网络或纯离线桌面端
 * 会超时甚至加载失败。
 *
 * 本模块在 `main.tsx` 中先于 `App`（及其所有场景 preload）导入，把 drei 全局默认
 * 解码器路径统一指到随 `dist/draco/` 内嵌分发的本地解码器，保证运行期零外网请求。
 */
import { useGLTF } from '@react-three/drei'

export const LOCAL_DRACO_DECODER_PATH = '/draco/'

export function localDracoDecoderPath(): string {
  return LOCAL_DRACO_DECODER_PATH
}

// 幂等配置：模块顶层执行一次即可覆盖所有未显式指定 decoderPath 的 useGLTF / preload 调用
useGLTF.setDecoderPath(LOCAL_DRACO_DECODER_PATH)
