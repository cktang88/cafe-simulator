import {loading} from './readiness'
import * as T from 'three'

export const RGB_MAGIC = 0x32414f43 // COA2, linear RGB irradiance multipliers
export const AO_MAGIC = 0x31414f43 // COA1
export type BakeMesh = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>

// The baker and loader intentionally share mesh selection and traversal order.
// Meshes animated independently or added after a bake can opt out with noBake.
export function staticMeshes(root: T.Object3D): BakeMesh[] {
  const meshes: BakeMesh[] = []
  root.traverse(o => {
    const mesh = o as BakeMesh
    if (!mesh.isMesh || mesh.userData.noBake || mesh.userData.shared ||
        (o as T.InstancedMesh).isInstancedMesh || (o as T.SkinnedMesh).isSkinnedMesh ||
        !mesh.material.isMeshStandardMaterial || mesh.material.transparent ||
        !mesh.geometry.attributes.position || !mesh.geometry.attributes.normal) return
    meshes.push(mesh)
  })
  return meshes
}

const tinted = new WeakSet<T.BufferGeometry>()

export function applyAOBytes(root: T.Object3D, bytes: ArrayBuffer): boolean {
  const meshes = staticMeshes(root)
  const offset = (2 + meshes.length) * 4
  if (bytes.byteLength < offset) return false
  const header = new Uint32Array(bytes, 0, 2 + meshes.length)
  const factors = new Uint8Array(bytes, offset)
  const rgb = header[0] === RGB_MAGIC
  if ((!rgb && header[0] !== AO_MAGIC) || header[1] !== meshes.length ||
      meshes.some((m,i) => header[i+2] !== m.geometry.attributes.position.count) ||
      meshes.reduce((n,m) => n + m.geometry.attributes.position.count,0) * (rgb ? 3 : 1) !== factors.length) return false
  // If several placements share a primitive, each needs its own lighting.
  const unique = new Set<T.BufferGeometry>()
  const repeated = new Set<T.BufferGeometry>()
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh) return
    if (unique.has(mesh.geometry)) repeated.add(mesh.geometry)
    unique.add(mesh.geometry)
  })
  // A palette may be shared with moving doors, stock or furniture outside
  // this bake. Enabling vertex colors on those other geometries would sample
  // a missing attribute. Only clone materials which need that flag changed.
  // Station templates already consume vertex colors and retain their shared
  // geometry/material references when lighting arrives after cloning.
  const local = new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>()
  for (const mesh of meshes) {
    if (repeated.has(mesh.geometry)) mesh.geometry = mesh.geometry.clone()
    const source = mesh.material
    if (!source.vertexColors) {
      let baked = local.get(source)
      if (!baked) {
        baked = source.clone()
        baked.vertexColors = true
        baked.onBeforeCompile = source.onBeforeCompile
        baked.customProgramCacheKey = source.customProgramCacheKey
        local.set(source,baked)
      }
      mesh.material = baked
    }
  }
  let cursor = 0
  for (const {geometry} of meshes) {
    const count = geometry.attributes.position.count
    if (!tinted.has(geometry)) {
      const old = geometry.attributes.color
      const color = new T.Float32BufferAttribute(new Float32Array(3 * count),3)
      for (let i=0;i<count;i++) {
        const j = cursor+i
        const r = rgb ? factors[j*3]/128 : factors[j]/255
        const g = rgb ? factors[j*3+1]/128 : r
        const b = rgb ? factors[j*3+2]/128 : r
        if (old) color.setXYZ(i,old.getX(i)*r,old.getY(i)*g,old.getZ(i)*b)
        else color.setXYZ(i,r,g,b)
      }
      geometry.setAttribute('color', color)
      tinted.add(geometry)
    }
    cursor += count
  }
  return true
}

const buffers = new Map<string,Promise<ArrayBuffer>>()
export function bounceData(path:string){
  let task=buffers.get(path)
  if(!task){
    const loader=new T.FileLoader().setResponseType('arraybuffer')
    task=loader.loadAsync((import.meta.env?.BASE_URL ?? 'public/')+path) as Promise<ArrayBuffer>
    buffers.set(path,task)
    task.catch(()=>buffers.delete(path))
  }
  return task
}
export async function applyAO(root: T.Object3D, path: string) {
  if (typeof document === 'undefined') return false
  return loading(bounceData(path).then(data=>applyAOBytes(root,data)))
}
