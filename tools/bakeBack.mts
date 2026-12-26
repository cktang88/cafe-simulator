import {makeKitchen, makeStock} from '../src/world/back.ts'
import {bakeAO} from './bakeAO.ts'

for (const [name,create] of Object.entries({kitchen:makeKitchen,stock:makeStock})) {
  if (process.argv[2] && process.argv[2]!==name) continue
  const group=create()
  let triangles=0
  for (const child of group.children) if ('geometry' in child) {
    const count=((child as import('three').Mesh).geometry.index?.count||0)/3
    if (process.env.DETAIL) console.log(child.name,count)
    triangles+=count
  }
  console.log(name,triangles,'total triangles',group.children.length,'objects',group.userData.colliders.length,'colliders')
  bakeAO(group,'public/back/'+name+'.ao',{radius:.48,strength:.9,samples:Number(process.env.SAMPLES ?? 96)})
}
