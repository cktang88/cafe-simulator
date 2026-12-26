import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {choices,oak,collections} from '../sim/design'
import {dispose} from './build'
import {surfaces} from './interior'
import {tabletop} from './joinery'
import {furnish} from './furnish'

test('the slab stays at service height across radius, shape and edge thickness extremes',()=>{
  const material=new T.MeshBasicMaterial()
  for(const edging of choices.edging)for(const table of choices.table)for(const corner of [0,100])for(const thickness of [24,72]){
    const g=new T.Group()
    const design={...oak,table,corner,thickness,edging}
    const height=tabletop(g,{design,wood:material,brass:material,trim:material} as unknown as ReturnType<typeof surfaces>,.753,.736,.736)
    const b=new T.Box3().setFromObject(g)
    assert.ok(Math.abs(b.max.y-.753)<.0001)
    assert.ok(Math.abs(b.max.x-.368)<.0001)
    assert.ok(Math.abs(height-(.753-thickness*.001))<.0001)
    if(edging!=='classic')assert.ok(Math.abs(b.min.y-height)<.0001)
    assert.equal(!!g.getObjectByName('Table band'),edging==='trim'||edging==='metal')
    dispose(g)
  }
})
test('chair backs, lamp, quilt and table designs keep usable seats in all collections',async()=>{
  const old=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(8,8)}})
  try{
    for(const key of Object.keys(collections)){
      const layout=['bistro','bench','communal','stool','lamp','sofa']
      const f=await furnish(layout,surfaces(key),[{turns:1,bend:100,upholstery:'#222244'}],true)
      assert.equal(f.seats.length,12)
      assert.equal(f.boxes.length,layout.length)
      assert.ok(f.root.getObjectByName('slot-0'))
      f.root.traverse(o=>{
        if(!(o instanceof T.Mesh))return
        const p=o.geometry.attributes.position
        assert.ok(p.count>0)
        assert.ok(p.array.every(Number.isFinite),key+' has valid geometry')
      })
      dispose(f.root)
    }
  }finally{
    T.TextureLoader.prototype.load=old
    Reflect.deleteProperty(globalThis,'document')
  }
})

test('table caps can match the bar or keep their own stone, tile and timber finishes',async()=>{
  const old=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(8,8)}})
  try{
    const {topMaterial}=await import('./finishes')
    const {houseMaterial}=await import('./backDesign')
    const m=surfaces('oak')
    const stock=m.wood.color.clone()
    for(const tabletop of choices.tabletop){
      const d={...oak,tabletop,worktop:'nero' as const}
      const cap=topMaterial(d,m.wood)
      assert.notEqual(cap,m.wood)
      assert.ok(cap.map)
      if(tabletop==='counter'||tabletop==='nero')assert.equal(cap.map.name,'inkstone-d')
      if(tabletop==='marble')assert.equal(cap.map.name,'vein-d')
      if(['petal','checker','hexagon'].includes(tabletop))assert.equal(cap.map.name,'tile:'+tabletop)
      assert.deepEqual(m.wood.color,stock)
    }
    for(const worktop of ['marble','nero'] as const){
      const d={...oak,worktop,tabletop:'counter' as const}
      const bench=houseMaterial('marble',d)!,cap=topMaterial(d,m.wood)
      assert.equal(bench.map?.name,cap.map?.name)
      assert.deepEqual(bench.color,cap.color)
    }
  }finally{
    T.TextureLoader.prototype.load=old
    Reflect.deleteProperty(globalThis,'document')
  }
})
