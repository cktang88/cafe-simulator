import * as T from 'three'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AO_MAGIC, RGB_MAGIC, staticMeshes } from '../src/world/backAO.ts'

function baker(indirect: boolean) {
  const source = fileURLToPath(new URL(indirect?'./bakeBounce.cpp':'./bakeAO.cpp',import.meta.url))
  const output = resolve(dirname(source),'../node_modules/.cache/'+(indirect?'cafe-bounce':'cafe-ao'))
  if (existsSync(output) && statSync(output).mtimeMs > statSync(source).mtimeMs) return output
  mkdirSync(dirname(output),{recursive:true})
  const include = process.env.EMBREE_INCLUDE ? ['-I', process.env.EMBREE_INCLUDE] : []
  const temp = output+'-'+process.pid
  const compile = spawnSync(process.env.CXX || 'c++', [
    '-O3','-fopenmp','-std=c++17',...include,source,process.env.EMBREE_LIBRARY || '-lembree4','-o',temp,
  ], {stdio:'inherit'})
  if (compile.status !== 0) throw compile.error ?? Error('Install the Embree 4 development headers and library before baking.')
  renameSync(temp,output)
  return output
}

// Positions and full emitter spans in metres. A globe uses radius instead
// of the two spanning vectors of a rectangular area source.
type XYZ = [number,number,number]
export type BakeLight = {at:XYZ; power:number; color?:number} & ({u:XYZ; v:XYZ}|{radius:number}|{sun:true})
export interface BounceOptions {
  lights:BakeLight[]
  base?:number
  direct?:number
  bounce?:number
  bounces?:number
  albedo?:(material:T.MeshStandardMaterial)=>T.Color
}

/** Bake once offline, then apply the resulting file with applyAO in the game. */
export function bakeAO(root: T.Object3D, path: string, options: {
  samples?: number; radius?: number; strength?: number
  indirect?: BounceOptions
  // A probe grid can reuse the unmodified scene as an occluder and
  // measure only the supplied positions and directions.
  probes?: T.BufferGeometry
} = {}) {
  const {samples = 64, radius = .45, strength = .83, indirect} = options
  const meshes = staticMeshes(root)
  if (!meshes.length || samples < 1 || radius <= 0) throw Error('No geometry or invalid sampling settings')
  const first = meshes.reduce((n,m) => n + m.geometry.attributes.position.count,0)
  if(options.probes){
    const probe=options.probes
    if(!indirect||!probe.index||probe.index.count||!probe.attributes.position.count||
        probe.attributes.normal.count!==probe.attributes.position.count)
      throw Error('Probes need a bounce shader, positions, directions and an empty index')
    meshes.push(new T.Mesh(probe,new T.MeshStandardMaterial()))
  }
  const n = first+(options.probes?.attributes.position.count??0)
  const nidx = meshes.reduce((n,m) => n + (m.geometry.index ?? m.geometry.attributes.position).count,0)
  const colorStart = 8+24*n+4*nidx
  const lightStart = colorStart+12*n
  if (indirect && (!indirect.lights.length || indirect.lights.length>samples))
    throw Error('Supply at least one light and at least one sample per light')
  const source = new ArrayBuffer(indirect ? lightStart+16+52*indirect.lights.length : colorStart)
  if (indirect) {
    const {lights,base=.524,direct=.515,bounce=.904}=indirect
    new Uint32Array(source,lightStart,1).set([lights.length])
    new Float32Array(source,lightStart+4,3).set([base,direct,bounce])
    const data = new Float32Array(source,lightStart+16)
    lights.forEach((light,i)=>{
      const tint=new T.Color(light.color??0xffffff).multiplyScalar(light.power)
      const span='u' in light ? [...light.u,...light.v] : [0,0,0,0,0,0]
      if('sun' in light&&!Math.hypot(...light.at))throw Error('Supply a nonzero sun direction')
      data.set([...light.at,...span,tint.r,tint.g,tint.b,'radius' in light?light.radius:'sun' in light?-2:-1],i*13)
    })
  }
  const colors = indirect ? new Float32Array(source,colorStart,3*n) : null
  new Uint32Array(source,0,2).set([n,nidx/3])
  const vertices = new Float32Array(source,8,6*n)
  const indices = new Uint32Array(source,8+24*n,nidx)
  root.updateWorldMatrix(true,true)
  const p = new T.Vector3()
  let v=0, idx=0
  for (const {geometry, material, matrixWorld} of meshes) {
    const albedo = indirect && (indirect.albedo?.(material) ??
      material.color.clone().multiplyScalar((material.map ? .64 : 1)*(1-.67*material.metalness)))
    const tint = geometry.attributes.color
    const {position, normal} = geometry.attributes
    const nm = new T.Matrix3().getNormalMatrix(matrixWorld)
    for (let j=0;j<position.count;j++) {
      if (colors && albedo) {
        const index=3*(v+j)
        colors[index]   = Math.min(.92, albedo.r*(tint?.getX(j)??1))
        colors[index+1] = Math.min(.92, albedo.g*(tint?.getY(j)??1))
        colors[index+2] = Math.min(.92, albedo.b*(tint?.getZ(j)??1))
      }
      p.fromBufferAttribute(position,j).applyMatrix4(matrixWorld).toArray(vertices,(v+j)*6)
      p.fromBufferAttribute(normal,j).applyNormalMatrix(nm).toArray(vertices,(v+j)*6+3)
    }
    for (let j=0;j<(geometry.index ?? position).count;j++) indices[idx++] = v + (geometry.index?.getX(j) ?? j)
    v += position.count
  }
  const args = [String(samples),String(radius),String(strength)]
  if (indirect?.bounces !== undefined) {
    if (!Number.isInteger(indirect.bounces) || indirect.bounces<0) throw Error('Expected nonnegative diffuse bounce count')
    args.push(String(indirect.bounces))
  }
  if(options.probes){
    if(args.length<4)args.push('1')
    args.push(String(first))
  }
  const bytes = (options.probes?n-first:n)*(indirect?3:1)
  const result = spawnSync(baker(!!indirect), args, {
    input:Buffer.from(source), maxBuffer:Math.max(bytes*2,1024*1024),
    env:{...process.env, OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || '3'},
  })
  if (result.status !== 0 || result.stdout?.length !== bytes)
    throw result.error ?? Error('Baker exited ' + result.status + ' ' + result.stderr?.toString())
  if(options.probes){
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,result.stdout)
    console.log(path,nidx/3,'occluder triangles,',n-first,'probe directions,',(n-first)*samples,'hemisphere samples')
    return
  }
  const header = new Uint32Array([indirect?RGB_MAGIC:AO_MAGIC, meshes.length, ...meshes.map(m => m.geometry.attributes.position.count)])
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,Buffer.concat([Buffer.from(header.buffer),result.stdout]))
  console.log(path, meshes.length, 'meshes,', nidx/3, 'triangles,', n, 'vertices,', n*samples, 'hemisphere samples')
}
