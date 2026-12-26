// Node geometry smoke test for both preview and display-case detail levels.
import { strict as assert } from 'node:assert'
import { Box3, Mesh, Vector3, type BufferGeometry } from 'three'
import { bases, flavors, toppings } from '../src/sim/catalog.ts'
import { makePastry } from '../src/world/pastry.ts'

const bakery=bases.filter(b=>b.category==='bakery')
assert.equal(bakery.length,8)
for(const detail of [false,true]) {
  for(const [i,item] of bakery.entries()) {
    const product={name:item.name,base:item.id,temp:null,price:item.price,color:'#fffefe',
      flavor:flavors[i%flavors.length].id,topping:toppings[i%toppings.length].id}
    const group=await makePastry(product,detail)
    const bounds=new Box3().setFromObject(group,true),size=bounds.getSize(new Vector3())
    const center=bounds.getCenter(new Vector3())
    assert(Math.hypot(center.x,center.z)<.00001 && Math.abs(bounds.min.y)<.00001,'off-center '+item.id)
    assert(size.x>.052 && size.z>.04 && size.y>.007 && size.length()<.29,'out of scale '+item.id)
    let tris=0,batches=0
    group.traverse(o=>{
      if(!(o instanceof Mesh))return
      for(const buffer of Object.values((o.geometry as BufferGeometry).attributes)) {
        assert(buffer.array.every(Number.isFinite),item.id+' has a nonfinite attribute')
      }
      tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      batches++
    })
    assert(tris>100 && tris<(detail?64000:15000),item.id+' triangle budget exceeded')
    assert(batches<=10,item.id+' material budget exceeded')
    console.log(item.id,detail?'preview':'shelf',tris,'triangles,',batches,'batches')
  }
}
