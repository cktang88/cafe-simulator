// Node geometry checks for trays, shelves and previews. Add --all to
// exercise every recipe. The browser also uses a licensed croissant scan.
import { strict as assert } from 'node:assert'
import { Box3, Mesh, Vector3, type BufferGeometry } from 'three'
import { bases, flavors, bakeryToppings as toppings } from '../src/sim/catalog.ts'
import { makePastry } from '../src/world/pastry.ts'
import { trayPastry } from '../src/world/pastryTray.ts'

const bakery=bases.filter(b=>b.category==='bakery')
const all=process.argv.includes('--all')
const combinations=flavors.flatMap(f=>toppings.map(t=>[f.id,t.id]))
assert.equal(bakery.length,10)
for(const [i,item] of bakery.entries()) {
  const recipes=all ? combinations : [[flavors[i%flavors.length].id,toppings[i%toppings.length].id]]
  let peak=0
  for (const [flavor,topping] of recipes) for(const hot of [false,true]) {
    const id=[item.id,flavor,topping,hot?'oven':'rack'].join('/')
    const {geometry,garnish}=trayPastry({base:item.id,flavor,topping},hot)
    let total=0
    const bounds=new Box3()
    for(const g of [geometry,garnish]){
      if(!g)continue
      for(const buffer of Object.values(g.attributes))
        assert(buffer.array.every(Number.isFinite),id+' has a nonfinite attribute')
      total+=(g.index?.count??g.attributes.position.count)/3
      g.computeBoundingBox()
      bounds.union(g.boundingBox!)
    }
    const dims=bounds.getSize(new Vector3())
    assert(Math.abs(bounds.min.y)<.001 && dims.x<.173 && dims.z<.15 && dims.y<.13,id+' out of scale')
    assert(total<3600,id+' exceeds tray budget with '+total+' triangles')
    if(!hot && topping)assert(garnish,id+' lost its topping')
    if(garnish) {
      const top=geometry.boundingBox!.max.y
      const bottom=garnish.boundingBox!.min.y
      assert(bottom<=top+.001,id+' toppings suspended above the pastry')
    }
    peak=Math.max(peak,total)
  }
  console.log(item.id,'oven and rack',recipes.length,'recipes, maximum',peak,'triangles')
}
for(const detail of [false,true]) {
  for(const [i,item] of bakery.entries()) {
    const recipes=all ? combinations : [[flavors[i%flavors.length].id,toppings[i%toppings.length].id]]
    let highest=0,maxBatches=0
    for(const [flavor,topping] of recipes) {
      const product={name:item.name,base:item.id,temp:null,price:item.price,color:'#fffefe',flavor,topping}
      const group=await makePastry(product,detail)
      const bounds=new Box3().setFromObject(group,true),size=bounds.getSize(new Vector3())
      const center=bounds.getCenter(new Vector3())
      assert(Math.hypot(center.x,center.z)<.00001 && Math.abs(bounds.min.y)<.00001,'off-center '+item.id)
      assert(size.x>.052 && size.z>.04 && size.y>.007 && size.length()<.29,'out of scale '+item.id)
      let tris=0,batches=0
      group.traverse(o=>{
        if(!(o instanceof Mesh))return
        const g:BufferGeometry=o.geometry
        for(const buffer of Object.values(g.attributes))
          assert(buffer.array.every(Number.isFinite),item.id+' has a nonfinite attribute')
        tris+=(g.index?.count??g.attributes.position.count)/3
        batches++
      })
      if(topping==='drizzle' || topping==='glaze') {
        const sauce=group.getObjectByName('icing')
        assert(sauce instanceof Mesh,item.id+' missing drizzle')
        const normals=sauce.geometry.attributes.normal
        let up=0
        for(let j=0;j<normals.count;j++) up+=normals.getY(j)
        assert(up>0,'reversed glaze normals on '+item.id)
      }
      assert(tris>100 && tris<(detail?64000:15000),item.id+' triangle budget exceeded')
      assert(batches<=10,item.id+' material budget exceeded')
      highest=Math.max(highest,tris)
      maxBatches=Math.max(maxBatches,batches)
    }
    console.log(item.id,detail?'preview':'shelf',recipes.length,'recipes, maximum',highest,'triangles,',maxBatches,'batches')
  }
}
