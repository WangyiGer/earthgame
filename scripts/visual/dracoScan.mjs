/**
 * GLB 压缩格式扫描工具（阶段 CT · Draco 离线核验）
 * 只读取 GLB header + JSON chunk，不读整块几何/贴图二进制，扫描大模型目录也很快。
 */
import fs from 'node:fs'
import path from 'node:path'

const GLB_MAGIC = 0x46546c67 // 'glTF'

/**
 * 解析单个 GLB 头部与 JSON chunk 的扩展字段。
 * @returns {{ path: string, sizeBytes: number, draco: boolean, meshopt: boolean, extensionsUsed: string[] } | null}
 */
export function inspectGlbCompression(filePath) {
  let fd = null
  try {
    const stat = fs.statSync(filePath)
    if (!stat.isFile() || stat.size < 20) return null
    fd = fs.openSync(filePath, 'r')
    const head = Buffer.alloc(20)
    fs.readSync(fd, head, 0, 20, 0)
    if (head.readUInt32LE(0) !== GLB_MAGIC) return null
    const jsonChunkLen = head.readUInt32LE(12)
    const jsonChunkType = head.readUInt32LE(16)
    if (jsonChunkType !== 0x4e4f534a || jsonChunkLen <= 0 || jsonChunkLen > 64 * 1024 * 1024) return null // 'JSON'
    const jsonBuf = Buffer.alloc(jsonChunkLen)
    fs.readSync(fd, jsonBuf, 0, jsonChunkLen, 20)
    const text = jsonBuf.toString('utf8').replace(/\0+$/g, '').trim()
    const json = JSON.parse(text)
    const extensionsUsed = Array.isArray(json.extensionsUsed) ? json.extensionsUsed.map(String) : []
    return {
      path: filePath,
      sizeBytes: stat.size,
      draco: extensionsUsed.includes('KHR_draco_mesh_compression'),
      meshopt: extensionsUsed.includes('EXT_meshopt_compression'),
      extensionsUsed,
    }
  } catch {
    return null
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd)
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * 在目录中递归收集 .glb 路径（按文件大小升序返回路径+大小）。
 */
export function listGlbsBySize(modelsDir) {
  const out = []
  const walk = (dir) => {
    let entries = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) walk(full)
      else if (e.isFile() && e.name.toLowerCase().endsWith('.glb')) {
        try {
          const sizeBytes = fs.statSync(full).size
          out.push({ filePath: full, sizeBytes })
        } catch {
          /* ignore */
        }
      }
    }
  }
  walk(modelsDir)
  out.sort((a, b) => a.sizeBytes - b.sizeBytes)
  return out
}

export function toPublicUrl(filePath, modelsDir, publicDir = path.resolve(modelsDir, '..')) {
  const rel = path.relative(publicDir, filePath).split(path.sep).join('/')
  return `/${rel}`
}

/**
 * 查找 Draco 压缩的 GLB（小文件优先解析，找够目标数量或扫满预算即返回，结果按大小升序）。
 */
export function findDracoGlbs(modelsDir, opts = {}) {
  const limit = opts.limit ?? 10
  const all = listGlbsBySize(modelsDir)
  // 优先扫最小的文件；若小文件都不是 Draco，最多解析 maxInspect 个（或全部小中文件）
  const maxInspect = opts.maxInspect ?? all.length
  const publicDir = opts.publicDir ?? path.resolve(modelsDir, '..')
  const found = []
  let inspected = 0
  for (const item of all) {
    if (inspected >= maxInspect) break
    inspected++
    const info = inspectGlbCompression(item.filePath)
    if (info && info.draco) {
      found.push({
        filePath: info.path,
        relUrl: toPublicUrl(info.path, modelsDir, publicDir),
        sizeBytes: info.sizeBytes,
      })
      if (found.length >= limit && inspected >= Math.min(maxInspect, 200)) {
        // 已扫完前 200 个最小文件且找够 limit，直接返回（都是小体积代表）
        if (all.length > 200) break
      }
    }
  }
  found.sort((a, b) => a.sizeBytes - b.sizeBytes)
  return found.slice(0, Math.max(limit, found.length))
}

export function findSmallestDracoGlb(modelsDir) {
  const all = listGlbsBySize(modelsDir)
  const publicDir = path.resolve(modelsDir, '..')
  for (const item of all) {
    const info = inspectGlbCompression(item.filePath)
    if (info && info.draco) {
      return {
        filePath: info.path,
        relUrl: toPublicUrl(info.path, modelsDir, publicDir),
        sizeBytes: info.sizeBytes,
      }
    }
  }
  return null
}
