import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas, Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import type {ProductDesign} from '../sim'
import {dispose} from './build'
import {makeMerch} from './merch'

const brand = {name: 'Lemon & Oak', color: '#285441', logo: 'sun'}
const design:ProductDesign = {
  base: 'mug', name: 'Glaze', color: '#efe4ce', price: 18,
  flavor: '', topping: '', temp: null,
}
const dimensions = {
  cup: [.097, .156], mug: [.127, .097], bottle: [.077, .245],
  hat: [.189, .128], tote: [.399, .606], shirt: [.695, .777],
}

function triangles(root:T.Group) {
  let count = 0
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const g = o.geometry
    for (const a of Object.values(g.attributes) as T.BufferAttribute[]) {
      assert.ok(a.array.every(Number.isFinite))
    }
    count += (g.index?.count ?? g.getAttribute('position').count) / 3
  })
  return count
}

test('merchandise rests at counter height, is centered, and has cheaper shelf models', async () => {
  for (const [base, [width, height]] of Object.entries(dimensions)) {
    const product = {...design, base}
    const full = await makeMerch(product, brand)
    const shelf = await makeMerch(product, brand, false)
    for (const model of [full, shelf]) {
      const box = new T.Box3().setFromObject(model, true)
      const center = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3())
      assert.ok(Math.abs(center.x) < .012 && Math.abs(center.z) < .012, base)
      assert.ok(Math.abs(box.min.y) < .004, base)
      assert.ok(Math.abs(size.x - width) < .02 && Math.abs(size.y - height) < .02, base)
    }
    assert.ok(triangles(shelf) < .45 * triangles(full), base)
    dispose(shelf)
    dispose(full)
  }
})

test('actual logo, tint and unprinted thumbnail use the same geometry', async () => {
  Object.assign(globalThis, {document: {createElement: () => createCanvas(1, 1)}, Path2D})
  try {
    for (const base of Object.keys(dimensions)) {
      const product = {...design, base}
      const printed = await makeMerch(product, brand)
      const blank = await makeMerch(product, {...brand, name: ''})
      assert.equal(triangles(printed), triangles(blank))
      const decals = (root:T.Group) => {
        const textures = new Set<T.Texture>()
        root.traverse(o => {
          if (o instanceof T.Mesh && o.material.map) textures.add(o.material.map)
        })
        return [...textures]
      }
      assert.equal(decals(blank).length, 0)
      const maps = decals(printed)
      assert.equal(maps.length, 1, base)
      const c = maps[0].image as HTMLCanvasElement
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      assert.deepEqual([...data.slice(0, 4)], [239, 228, 206, 255])
      assert.ok(data.some((x, i) => i % 4 === 0 && x === 40 && data[i+1] === 84 && data[i+2] === 65))
      dispose(printed)
      dispose(blank)
    }
  } finally {
    Reflect.deleteProperty(globalThis, 'document')
    Reflect.deleteProperty(globalThis, 'Path2D')
  }
})

test('all pieces carry the same plate in the studio and on the shelf, respecting ink and contrast',async t=>{
  const {merchPrint}=await import('../identity/merchPrint')
  const {printStyles,edition}=await import('../sim/merchPrint')
  const {oak}=await import('../sim/design')
  const {contrast}=await import('../design/contrast')
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  for(const detail of [false,true]){
    const proofs=new Set<string>()
    for(const type of printStyles){
      const ink='#d5dcdc',ground='#ddeeff'
      const print=edition(type,oak,ink)
      const plate=merchPrint({...brand,edition:print},ground)
      assert.equal(plate.ink,ink)
      assert.ok(plate.backing&&contrast(ink,plate.backing)>=4.5)
      let reference=''
      for(const base of Object.keys(dimensions)){
        const root=await makeMerch({...design,base,edition:print,color:ground},brand,detail)
        const textures=new Set<T.Texture>()
        root.traverse(o=>{if(o instanceof T.Mesh&&o.material.map)textures.add(o.material.map)})
        assert.equal(textures.size,1)
        const c=[...textures][0].image as HTMLCanvasElement
        const proof=c.toDataURL()
        if(!reference)reference=proof
        assert.equal(reference===proof,true,base+' uses the same '+type+' plate')
        const ctx=c.getContext('2d')!
        const data=ctx.getImageData(0,0,c.width,c.height).data
        assert.deepEqual([...data.slice(0,4)],[221,238,255,255])
        assert.ok(data.some((v,i)=>i%4===0&&v===213&&data[i+1]===220&&data[i+2]===220))
        dispose(root)
      }
      proofs.add(reference)
    }
    assert.equal(proofs.size,4)
  }
})

test('the same custom artwork reaches the inspection model and aisle after a rebrand',async t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const drawing={name:'Night Train',logo:'drawing',strokes:[[0,10,99,80,75,9]],color:'#741525'}
  const proof=async(p:ProductDesign,b:typeof brand,detail:boolean)=>{
    const root=await makeMerch(p,b,detail)
    let data=''
    root.traverse(o=>{if(o instanceof T.Mesh&&o.material.map)data=o.material.map.image.toDataURL()})
    dispose(root)
    assert(data)
    return data
  }
  for(const detail of [true,false]){
    const old=await proof(design,drawing,detail)
    for(const base of Object.keys(dimensions)){
      const printed={...design,base,printed:drawing}
      assert.equal(await proof(printed,brand,detail)===old,true,base+' uses the original print')
      assert.equal(await proof({...design,base},brand,detail)===old,false,base+' allows a new run')
    }
  }
})
