// Offline meshoptimizer pass. Keep vertex identity: the full-detail bake,
// UVs, normals and per-colour enamel can all be shared with the coarse index.
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {MeshoptSimplifier as simplify} from 'meshoptimizer'
import {makeBar,makeTea} from '../src/world/bar'
import {LOD_HEADER} from '../src/world/stationLOD'

await simplify.ready
for(const [id,station] of [['espresso',makeBar()],['tea',makeTea()]] as const){
  const header=[LOD_HEADER,station.children.length]
  const parts:Uint16Array[]=[]
  let full=0,reduced=0,max=0
  for(const child of station.children){
    if(!(child instanceof Mesh))throw Error('Unexpected mesh layout')
    const g=child.geometry
    const {position,normal}=g.attributes
    if(position.count>65535)throw Error('Split the batch before reducing')
    const idx=Uint32Array.from(g.index.array as Uint16Array)
    const triangles=idx.length/3
    const detail=triangles<550 || /markings|gauge|display|graduation|controls/.test(child.name)
    const [indices,error]=detail ? [idx,0] : simplify.simplifyWithAttributes(
      idx,position.array,3,normal.array,3,[.003,.003,.003],null,
      3*Math.ceil(triangles*.17),.0024,['ErrorAbsolute','Permissive','Prune'])
    const keep=indices.length===idx.length
    header.push(position.count,idx.length,keep?0:indices.length)
    if(!keep)parts.push(Uint16Array.from(indices))
    full+=triangles
    reduced+=indices.length/3
    max=Math.max(error,max)
    if(process.env.VERBOSE)console.log(child.name,triangles,indices.length/3,error)
  }
  const encoded=gzipSync(Buffer.concat([Buffer.from(new Uint32Array(header).buffer),...parts.map(a=>Buffer.from(a.buffer))]),{level:9})
  writeFileSync('public/bar/'+id+'.lod',encoded)
  console.log(id,{full,reduced,max,bytes:encoded.length})
}
