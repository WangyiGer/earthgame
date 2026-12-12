//! SDF chunk mesher for the diggable lunar test site.
//!
//! This crate intentionally has no wasm-bindgen dependency: it exposes a tiny
//! C ABI (`init_heightmap`, `carve_sphere`, `mesh`, and buffer pointers) so the
//! browser can instantiate the `.wasm` directly with `WebAssembly.instantiate`.
//!
//! Grid layout: x is fastest, then z, then y. A sample is solid when `sdf < 0`.
//! Mesh vertices are local to the chunk (0..size on x/z, 0..height on y).

#![allow(static_mut_refs)]

use std::cmp::{max, min};
use std::mem;
use std::slice;

const MAX_CELLS: usize = 96 * 96 * 96;

#[derive(Default)]
struct MeshData {
    verts: Vec<f32>,
    norms: Vec<f32>,
    uvs: Vec<f32>,
    indices: Vec<u32>,
    heights: Vec<f32>,
}

struct Chunk {
    nx: usize,
    ny: usize,
    nz: usize,
    data: Vec<f32>,
    mesh: MeshData,
}

static mut CHUNK: Option<Chunk> = None;

fn chunk_mut() -> Option<&'static mut Chunk> {
    unsafe { CHUNK.as_mut() }
}

#[no_mangle]
pub extern "C" fn alloc(bytes: usize) -> *mut u8 {
    let mut buffer = Vec::<u8>::with_capacity(bytes);
    let ptr = buffer.as_mut_ptr();
    mem::forget(buffer);
    ptr
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, bytes: usize) {
    if ptr.is_null() || bytes == 0 {
        return;
    }
    unsafe {
        let _ = Vec::<u8>::from_raw_parts(ptr, 0, bytes);
    }
}

/// Build a chunk from per-column surface heights. `heights` is `size * size`
/// f32 values in row-major z/x order, already expressed in chunk-local y.
#[no_mangle]
pub extern "C" fn init_heightmap(
    heights_ptr: *const f32,
    size: u32,
    height: u32,
) -> u32 {
    let nx = size as usize;
    let ny = height as usize;
    let nz = size as usize;
    if nx < 2 || ny < 2 || nz < 2 || nx * ny * nz > MAX_CELLS {
        return 0;
    }
    if heights_ptr.is_null() {
        return 0;
    }

    let heights = unsafe { slice::from_raw_parts(heights_ptr, nx * nz) };
    let mut data = vec![0.0f32; nx * ny * nz];
    for y in 0..ny {
        for z in 0..nz {
            for x in 0..nx {
                let surface = heights[z * nx + x];
                let idx = x + nx * (z + nz * y);
                data[idx] = y as f32 - surface;
            }
        }
    }

    let chunk = Chunk {
        nx,
        ny,
        nz,
        data,
        mesh: MeshData::default(),
    };
    unsafe {
        CHUNK = Some(chunk);
    }
    1
}

/// Convenience path used by Rust tests and flat debug chunks.
#[no_mangle]
pub extern "C" fn init_flat(size: u32, height: u32, surface: f32) -> u32 {
    let nx = size as usize;
    let nz = size as usize;
    if nx < 2 || height < 2 {
        return 0;
    }
    let heights = vec![surface; nx * nz];
    init_heightmap(heights.as_ptr(), size, height)
}

/// Smooth maximum used when unioning carve spheres. Plain `max` leaves a sharp
/// crease where two spheres meet, which reads as a bright hairline on tunnel
/// walls; a small polynomial fillet makes the cave surface continuous.
fn smooth_max(a: f32, b: f32, k: f32) -> f32 {
    if k <= 0.0 {
        return a.max(b);
    }
    let h = (k - (a - b).abs()).max(0.0) / k;
    a.max(b) + h * h * k * 0.25
}

/// Remove solid material inside a sphere. Returns the number of samples changed.
#[no_mangle]
pub extern "C" fn carve_sphere(cx: f32, cy: f32, cz: f32, radius: f32) -> u32 {    let Some(chunk) = chunk_mut() else {
        return 0;
    };
    if radius <= 0.0 {
        return 0;
    }
    let nx = chunk.nx as i32;
    let ny = chunk.ny as i32;
    let nz = chunk.nz as i32;
    let min_x = max(0, (cx - radius).floor() as i32);
    let max_x = min(nx - 1, (cx + radius).ceil() as i32);
    let min_y = max(0, (cy - radius).floor() as i32);
    let max_y = min(ny - 1, (cy + radius).ceil() as i32);
    let min_z = max(0, (cz - radius).floor() as i32);
    let max_z = min(nz - 1, (cz + radius).ceil() as i32);
    if min_x > max_x || min_y > max_y || min_z > max_z {
        return 0;
    }

    let r2 = radius * radius;
    let mut changed = 0u32;
    for y in min_y..=max_y {
        for z in min_z..=max_z {
            for x in min_x..=max_x {
                let dx = x as f32 - cx;
                let dy = y as f32 - cy;
                let dz = z as f32 - cz;
                let dist2 = dx * dx + dy * dy + dz * dz;
                if dist2 > r2 {
                    continue;
                }
                // Sphere SDF is negative inside; negate it so the inside becomes
                // air (positive) and the outside remains unchanged by max().
                let air = radius - dist2.sqrt();
                let idx = x as usize
                    + chunk.nx * (z as usize + chunk.nz * y as usize);
                let next = smooth_max(chunk.data[idx], air, 3.0);
                if next > chunk.data[idx] {
                    chunk.data[idx] = next;
                    changed += 1;
                }
            }
        }
    }
    changed
}

/// Trilinear SDF sample. Negative means solid. Used by the walk controller to
/// find a tunnel floor without collapsing the whole world back to a heightmap.
#[no_mangle]
pub extern "C" fn sdf_at(x: f32, y: f32, z: f32) -> f32 {
    match unsafe { CHUNK.as_ref() } {
        Some(chunk) => sample(chunk, x, y, z),
        None => 1.0,
    }
}

fn sample(chunk: &Chunk, x: f32, y: f32, z: f32) -> f32 {
    let x = x.clamp(0.0, (chunk.nx - 1) as f32);
    let y = y.clamp(0.0, (chunk.ny - 1) as f32);
    let z = z.clamp(0.0, (chunk.nz - 1) as f32);
    let x0 = x.floor() as usize;
    let y0 = y.floor() as usize;
    let z0 = z.floor() as usize;
    let x1 = min(x0 + 1, chunk.nx - 1);
    let y1 = min(y0 + 1, chunk.ny - 1);
    let z1 = min(z0 + 1, chunk.nz - 1);
    let tx = x - x0 as f32;
    let ty = y - y0 as f32;
    let tz = z - z0 as f32;

    let at = |xx: usize, yy: usize, zz: usize| -> f32 {
        chunk.data[xx + chunk.nx * (zz + chunk.nz * yy)]
    };
    let c00 = at(x0, y0, z0) * (1.0 - tx) + at(x1, y0, z0) * tx;
    let c10 = at(x0, y1, z0) * (1.0 - tx) + at(x1, y1, z0) * tx;
    let c01 = at(x0, y0, z1) * (1.0 - tx) + at(x1, y0, z1) * tx;
    let c11 = at(x0, y1, z1) * (1.0 - tx) + at(x1, y1, z1) * tx;
    let c0 = c00 * (1.0 - ty) + c10 * ty;
    let c1 = c01 * (1.0 - ty) + c11 * ty;
    c0 * (1.0 - tz) + c1 * tz
}

fn gradient(chunk: &Chunk, p: [f32; 3]) -> [f32; 3] {
    let e = 0.35;
    let dx = sample(chunk, p[0] + e, p[1], p[2])
        - sample(chunk, p[0] - e, p[1], p[2]);
    let dy = sample(chunk, p[0], p[1] + e, p[2])
        - sample(chunk, p[0], p[1] - e, p[2]);
    let dz = sample(chunk, p[0], p[1], p[2] + e)
        - sample(chunk, p[0], p[1], p[2] - e);
    let mut n = [dx, dy, dz];
    let len = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
    if len > 1.0e-6 {
        n[0] /= len;
        n[1] /= len;
        n[2] /= len;
    } else {
        n = [0.0, 1.0, 0.0];
    }
    n
}

fn push_tri(
    a: u32,
    b: u32,
    c: u32,
    verts: &[f32],
    norms: &[f32],
    indices: &mut Vec<u32>,
) {
    let pa = [
        verts[a as usize * 3],
        verts[a as usize * 3 + 1],
        verts[a as usize * 3 + 2],
    ];
    let pb = [
        verts[b as usize * 3],
        verts[b as usize * 3 + 1],
        verts[b as usize * 3 + 2],
    ];
    let pc = [
        verts[c as usize * 3],
        verts[c as usize * 3 + 1],
        verts[c as usize * 3 + 2],
    ];
    let ab = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    let ac = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    let n = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0],
    ];
    // Degenerate slivers show up as bright hairlines on tunnel walls (DoubleSide
    // + MSAA). They carry no area, so drop them before indexing.
    let area2 = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
    if area2 < 1.0e-10 {
        return;
    }
    let avg = [
        norms[a as usize * 3] + norms[b as usize * 3] + norms[c as usize * 3],
        norms[a as usize * 3 + 1]
            + norms[b as usize * 3 + 1]
            + norms[c as usize * 3 + 1],
        norms[a as usize * 3 + 2]
            + norms[b as usize * 3 + 2]
            + norms[c as usize * 3 + 2],
    ];
    if n[0] * avg[0] + n[1] * avg[1] + n[2] * avg[2] < 0.0 {
        indices.push(a);
        indices.push(c);
        indices.push(b);
    } else {
        indices.push(a);
        indices.push(b);
        indices.push(c);
    }
}

/// Rebuild the isosurface and the per-column top-solid heights.
#[no_mangle]
pub extern "C" fn mesh() -> u32 {
    let Some(chunk) = chunk_mut() else {
        return 0;
    };
    let nx = chunk.nx;
    let ny = chunk.ny;
    let nz = chunk.nz;
    let cell_nx = nx - 1;
    let cell_ny = ny - 1;
    let cell_nz = nz - 1;
    let cell_count = cell_nx * cell_ny * cell_nz;
    let mut cell_vertex = vec![u32::MAX; cell_count];
    let mut mesh = MeshData::default();

    const CORNERS: [[usize; 3]; 8] = [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
    ];
    const EDGES: [(usize, usize); 12] = [
        (0, 1),
        (1, 2),
        (2, 3),
        (3, 0),
        (4, 5),
        (5, 6),
        (6, 7),
        (7, 4),
        (0, 4),
        (1, 5),
        (2, 6),
        (3, 7),
    ];
    let cell_index = |x: usize, y: usize, z: usize| -> usize {
        (y * cell_nz + z) * cell_nx + x
    };
    let at = |x: usize, y: usize, z: usize| -> f32 {
        chunk.data[x + nx * (z + nz * y)]
    };

    for y in 0..cell_ny {
        for z in 0..cell_nz {
            for x in 0..cell_nx {
                let mut vals = [0.0f32; 8];
                let mut solid_count = 0;
                for (i, c) in CORNERS.iter().enumerate() {
                    let v = at(x + c[0], y + c[1], z + c[2]);
                    vals[i] = v;
                    if v < 0.0 {
                        solid_count += 1;
                    }
                }
                if solid_count == 0 || solid_count == 8 {
                    continue;
                }

                let mut sum = [0.0f32; 3];
                let mut hits = 0u32;
                for &(a, b) in EDGES.iter() {
                    let va = vals[a];
                    let vb = vals[b];
                    if (va < 0.0) == (vb < 0.0) {
                        continue;
                    }
                    let denom = va - vb;
                    let t = if denom.abs() < 1.0e-6 {
                        0.5
                    } else {
                        (va / denom).clamp(0.0, 1.0)
                    };
                    let ca = CORNERS[a];
                    let cb = CORNERS[b];
                    sum[0] += ca[0] as f32 + (cb[0] as f32 - ca[0] as f32) * t;
                    sum[1] += ca[1] as f32 + (cb[1] as f32 - ca[1] as f32) * t;
                    sum[2] += ca[2] as f32 + (cb[2] as f32 - ca[2] as f32) * t;
                    hits += 1;
                }
                if hits == 0 {
                    continue;
                }
                let inv = 1.0 / hits as f32;
                let p = [
                    x as f32 + sum[0] * inv,
                    y as f32 + sum[1] * inv,
                    z as f32 + sum[2] * inv,
                ];
                let idx = mesh.verts.len() as u32 / 3;
                let n = gradient(chunk, p);
                mesh.verts.extend_from_slice(&p);
                mesh.norms.extend_from_slice(&n);
                // Oblique planar UVs: (x+z, y+z) varies on every surface
                // orientation, so vertical walls keep texture detail without
                // the axis-switch seams of per-vertex triplanar projection.
                mesh.uvs.push((p[0] + p[2]) / 16.0);
                mesh.uvs.push((p[1] + p[2]) / 16.0);
                cell_vertex[cell_index(x, y, z)] = idx;
            }
        }
    }

    let mut emit_quad = |ids: [usize; 4]| {
        if ids.iter().any(|&i| cell_vertex[i] == u32::MAX) {
            return;
        }
        let a = cell_vertex[ids[0]];
        let b = cell_vertex[ids[1]];
        let c = cell_vertex[ids[2]];
        let d = cell_vertex[ids[3]];
        push_tri(a, b, c, &mesh.verts, &mesh.norms, &mut mesh.indices);
        push_tri(a, c, d, &mesh.verts, &mesh.norms, &mut mesh.indices);
    };

    // One quad per sign-changing grid edge, connecting the four cells around it.
    for y in 1..ny - 1 {
        for z in 1..nz - 1 {
            for x in 0..nx - 1 {
                if (at(x, y, z) < 0.0) == (at(x + 1, y, z) < 0.0) {
                    continue;
                }
                emit_quad([
                    cell_index(x, y - 1, z - 1),
                    cell_index(x, y, z - 1),
                    cell_index(x, y, z),
                    cell_index(x, y - 1, z),
                ]);
            }
        }
    }
    for y in 0..ny - 1 {
        for z in 1..nz - 1 {
            for x in 1..nx - 1 {
                if (at(x, y, z) < 0.0) == (at(x, y + 1, z) < 0.0) {
                    continue;
                }
                emit_quad([
                    cell_index(x - 1, y, z - 1),
                    cell_index(x, y, z - 1),
                    cell_index(x, y, z),
                    cell_index(x - 1, y, z),
                ]);
            }
        }
    }
    for y in 1..ny - 1 {
        for z in 0..nz - 1 {
            for x in 1..nx - 1 {
                if (at(x, y, z) < 0.0) == (at(x, y, z + 1) < 0.0) {
                    continue;
                }
                emit_quad([
                    cell_index(x - 1, y - 1, z),
                    cell_index(x, y - 1, z),
                    cell_index(x, y, z),
                    cell_index(x - 1, y, z),
                ]);
            }
        }
    }

    for z in 0..nz {
        for x in 0..nx {
            let mut top = 0.0f32;
            for y in (0..ny - 1).rev() {
                let a = chunk.data[x + nx * (z + nz * y)];
                let b = chunk.data[x + nx * (z + nz * (y + 1))];
                if a < 0.0 && b >= 0.0 {
                    // Linear crossing between the last solid sample and the first
                    // air sample: this is the surface the walk controller should
                    // stand on, not the solid sample centre.
                    let t = if (a - b).abs() < 1.0e-6 {
                        0.5
                    } else {
                        (a / (a - b)).clamp(0.0, 1.0)
                    };
                    top = y as f32 + t;
                    break;
                }
                if y == 0 && a < 0.0 {
                    top = 0.0;
                }
            }
            mesh.heights.push(top);
        }
    }

    chunk.mesh = mesh;
    1
}

#[no_mangle]
pub extern "C" fn vert_ptr() -> *const f32 {
    chunk_mut()
        .map(|c| c.mesh.verts.as_ptr())
        .unwrap_or(std::ptr::null())
}

#[no_mangle]
pub extern "C" fn vert_count() -> u32 {
    chunk_mut()
        .map(|c| (c.mesh.verts.len() / 3) as u32)
        .unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn norm_ptr() -> *const f32 {
    chunk_mut()
        .map(|c| c.mesh.norms.as_ptr())
        .unwrap_or(std::ptr::null())
}

#[no_mangle]
pub extern "C" fn uv_ptr() -> *const f32 {
    chunk_mut()
        .map(|c| c.mesh.uvs.as_ptr())
        .unwrap_or(std::ptr::null())
}

#[no_mangle]
pub extern "C" fn index_ptr() -> *const u32 {
    chunk_mut()
        .map(|c| c.mesh.indices.as_ptr())
        .unwrap_or(std::ptr::null())
}

#[no_mangle]
pub extern "C" fn index_count() -> u32 {
    chunk_mut()
        .map(|c| c.mesh.indices.len() as u32)
        .unwrap_or(0)
}

#[no_mangle]
pub extern "C" fn height_ptr() -> *const f32 {
    chunk_mut()
        .map(|c| c.mesh.heights.as_ptr())
        .unwrap_or(std::ptr::null())
}

#[no_mangle]
pub extern "C" fn size() -> u32 {
    chunk_mut().map(|c| c.nx as u32).unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_flat(size: usize, height: usize, surface: f32) -> Chunk {
        let mut data = vec![0.0f32; size * height * size];
        for y in 0..height {
            for z in 0..size {
                for x in 0..size {
                    data[x + size * (z + size * y)] = y as f32 - surface;
                }
            }
        }
        Chunk {
            nx: size,
            ny: height,
            nz: size,
            data,
            mesh: MeshData::default(),
        }
    }

    #[test]
    fn flat_surface_generates_geometry() {
        unsafe { CHUNK = Some(make_flat(16, 16, 10.0)) };
        assert_eq!(mesh(), 1);
        let c = chunk_mut().unwrap();
        assert!(c.mesh.verts.len() > 0);
        assert!(c.mesh.indices.len() > 0);
        assert_eq!(c.mesh.heights.len(), 16 * 16);
    }

    #[test]
    fn carving_removes_material() {
        unsafe { CHUNK = Some(make_flat(16, 16, 10.0)) };
        let before = chunk_mut().unwrap().data.clone();
        let changed = carve_sphere(8.0, 9.0, 8.0, 3.0);
        assert!(changed > 0);
        let after = &chunk_mut().unwrap().data;
        assert!(after.iter().zip(before.iter()).any(|(a, b)| a > b));
    }
}
