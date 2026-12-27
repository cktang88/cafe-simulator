// Run with node --import tsx tools/check-bar.ts after rebaking the stations.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Box3, Mesh, Vector3 } from 'three'
import { espressoSpout, espressoTrayY } from '../src/world/bar.ts'
import { applyAOBytes } from '../src/world/backAO.ts'

import {barLayout} from '../src/world/barLayout.ts'
import {stations} from './stations.ts'

for(const {id:name,level,kind,halfWidth,halfDepth,station:group} of stations(process.argv[2])){
  const outlets=barLayout(level).groups.map(x=>x*.001)
  const ports=new Set<string>()
  const labels=new Set<number>()
  let boiler=false
  const bounds = new Box3().setFromObject(group)
  assert(bounds.min.x>=-halfWidth && bounds.max.x<=halfWidth, name+' width')
  assert(bounds.min.z>=-halfDepth && bounds.max.z<=halfDepth, name+' depth')
  assert(Math.abs(bounds.min.y)<.0001, name+' should stand on the counter')

  const bytes = readFileSync('public/bar/'+name+'.ao')
  const matched = applyAOBytes(group,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  assert(matched, name+' needs an updated bake via tools/bake-bar.ts')

  const point = new Vector3()
  let triangles = 0
  for (const mesh of group.children) {
    assert(mesh instanceof Mesh)
    triangles += mesh.geometry.index.count/3
    const {position,normal,uv,color} = mesh.geometry.attributes
    for (const buffer of [position,normal,uv,color])
      assert(buffer.array.every(Number.isFinite), mesh.name+' has a nonfinite attribute')
    for (let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i)
      if(mesh.name.endsWith('/ labels')){
        const cell=Math.floor(uv.getX(i)*3)+Math.floor((1-uv.getY(i))*2)*3
        labels.add(cell)
      }
      if(mesh.name.endsWith('/ gauge')&&uv.getX(i)>.5)boiler=true
      if (kind==='espresso') {
        // Leave a 92mm diameter service cup below the split outlet.
        for(const x of outlets){
          const r = Math.hypot(point.x-x,point.z-espressoSpout.z)
          assert(r>.046 || point.y<=espressoTrayY+.0001 || point.y>=espressoSpout.y-.002,mesh.name+' intersects the service cup')
          if(Math.abs(point.y-espressoSpout.y)<.0005 && mesh.name.endsWith('/ rubber'))
            for(const sign of [-1,1])if(Math.hypot(point.x-x-.025*sign,point.z-espressoSpout.z)<.0005)ports.add(x+'-'+sign)
        }
      } else if (point.y>.0005) {
        assert(Math.abs(point.x)>=.26 || point.z<-.12,mesh.name+' intersects the tea workspace')
      }
    }
  }
  assert.equal(labels.size,kind==='tea'?6:4,'each syrup needs its own print area')
  assert.equal(boiler,kind==='espresso'&&level===2,'independent boiler scale on dual boiler')
  if(kind==='espresso')assert.equal(ports.size,(level+1)*2,'missing split spout')
  assert(triangles<=200000 && group.children.length<=40,name+' geometry budget')
  console.log(name,triangles,'triangles,',group.children.length,'batches')
}
