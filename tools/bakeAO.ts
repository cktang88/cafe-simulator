import * as T from 'three'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AO_MAGIC, staticMeshes } from '../src/world/backAO.ts'

function baker() {
  const source = fileURLToPath(new URL('./bakeAO.cpp',import.meta.url))
  const output = resolve(dirname(source),'../node_modules/.cache/cafe-ao')
  if (existsSync(output) && statSync(output).mtimeMs > statSync(source).mtimeMs) return output
  mkdirSync(dirname(output),{recursive:true})
  const include = process.env.EMBREE_INCLUDE ? ['-I', process.env.EMBREE_INCLUDE] : []
  const compile = spawnSync(process.env.CXX || 'c++', [
    '-O3','-fopenmp','-std=c++17',...include,source,process.env.EMBREE_LIBRARY || '-lembree4','-o',output,
  ], {stdio:'inherit'})
  if (compile.status !== 0) throw compile.error ?? Error('Install the Embree 4 development headers and library before baking.')
  return output
}

/** Bake once offline, then apply the resulting file with applyAO in the game. */
export function bakeAO(root: T.Object3D, path: string, options: {
  samples?: number; radius?: number; strength?: number
} = {}) {
  const {samples = 64, radius = .45, strength = .83} = options
  const meshes = staticMeshes(root)
  if (!meshes.length || samples < 1 || radius <= 0) throw Error('No geometry or invalid sampling settings')
  const n = meshes.reduce((n,m) => n + m.geometry.attributes.position.count,0)
  const nidx = meshes.reduce((n,m) => n + (m.geometry.index ?? m.geometry.attributes.position).count,0)
  const source = new ArrayBuffer(8+24*n+4*nidx)
  new Uint32Array(source,0,2).set([n,nidx/3])
  const vertices = new Float32Array(source,8,6*n)
  const indices = new Uint32Array(source,8+24*n,nidx)
  root.updateWorldMatrix(true,true)
  const p = new T.Vector3()
  let v=0, idx=0
  for (const {geometry, matrixWorld} of meshes) {
    const {position, normal} = geometry.attributes
    const nm = new T.Matrix3().getNormalMatrix(matrixWorld)
    for (let j=0;j<position.count;j++) {
      p.fromBufferAttribute(position,j).applyMatrix4(matrixWorld).toArray(vertices,(v+j)*6)
      p.fromBufferAttribute(normal,j).applyNormalMatrix(nm).toArray(vertices,(v+j)*6+3)
    }
    for (let j=0;j<(geometry.index ?? position).count;j++) indices[idx++] = v + (geometry.index?.getX(j) ?? j)
    v += position.count
  }
  const result = spawnSync(baker(), [String(samples),String(radius),String(strength)], {
    input:Buffer.from(source), maxBuffer:Math.max(n*2,1024*1024),
    env:{...process.env, OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || '3'},
  })
  if (result.status !== 0 || result.stdout?.length !== n)
    throw result.error ?? Error('Baker exited ' + result.status + ' ' + result.stderr?.toString())
  const header = new Uint32Array([AO_MAGIC, meshes.length, ...meshes.map(m => m.geometry.attributes.position.count)])
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,Buffer.concat([Buffer.from(header.buffer),result.stdout]))
  console.log(path, meshes.length, 'meshes,', nidx/3, 'triangles,', n, 'vertices,', n*samples, 'rays')
}
