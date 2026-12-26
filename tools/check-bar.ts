// Run with node --import tsx tools/check-bar.ts after rebaking the stations.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Box3, Mesh, Vector3 } from 'three'
import { espressoSpout, espressoTrayY, makeBar, makeTea } from '../src/world/bar.ts'
import { applyAOBytes } from '../src/world/backAO.ts'

const stations = [
  ['espresso',makeBar,1.42,.38],
  ['tea',makeTea,1.4,.35],
] as const

for (const [name,model,halfWidth,halfDepth] of stations) {
  const group = model()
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
      if (name==='espresso') {
        // Leave a 92mm diameter service cup below the split outlet.
        const r = Math.hypot(point.x-espressoSpout.x,point.z-espressoSpout.z)
        assert(r>.046 || point.y<=espressoTrayY+.0001 || point.y>=espressoSpout.y-.002,mesh.name+' intersects the service cup')
      } else if (point.y>.0005) {
        assert(Math.abs(point.x)>=.26 || point.z<-.12,mesh.name+' intersects the tea workspace')
      }
    }
  }
  assert(triangles<=200000 && group.children.length<=40,name+' geometry budget')
  console.log(name,triangles,'triangles,',group.children.length,'batches')
}
