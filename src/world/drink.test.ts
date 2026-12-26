import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {makeProducts} from '../sim/products'
import {dispose} from './build'
import {makeDrink, updateDrink, drinkSurface} from './drink'
import {surfaceMap} from './drinkFoam'
import {drinkBlend} from './drinkLiquid'
import {makeVessel, vessel} from './drinkware'

const recipes = makeProducts().filter(p=>p.temp)
test('every vessel sits level and provides a rising, non-overflowing fill profile', () => {
  for (const p of recipes) {
    const cup = vessel(p)
    assert.ok(cup.floor > 0 && cup.floor < cup.level && cup.level < cup.rim,p.id)
    for (let i=1;i<=24;i++) assert.ok(cup.radius(i/24) >= cup.radius((i-1)/24),p.id)
    const g = new T.Group()
    makeVessel(g,cup,false)
    const bounds = new T.Box3().setFromObject(g,true)
    assert.ok(Math.abs(bounds.min.y) < .1 && Math.abs(bounds.max.y - cup.rim) < .5,p.id)
    g.traverse(o=>{
      if (o instanceof T.Mesh) {
        for (const a of Object.values(o.geometry.attributes) as T.BufferAttribute[]) {
          assert.ok(a.array.every(Number.isFinite),p.id)
        }
      }
    })
    dispose(g)
  }
})

test('every recipe fills continuously in place and resets to its empty floor', () => {
  for (const p of recipes) {
    const root = makeDrink(p,false)
    const cup = vessel(p)
    const count = root.getObjectsByProperty('isMesh',true).length
    const height = drinkSurface(root)
    assert.ok(height >= cup.level*.001,p.id)
    for (const fill of [-.1,0,.2,.42,.78,1,1.4]) {
      updateDrink(root,fill,false,17)
      const expected = cup.floor + T.MathUtils.clamp(fill,0,1)*(cup.level-cup.floor)
      assert.ok(Math.abs(drinkSurface(root)*1000-expected) < .0001,p.id)
    }
    updateDrink(root,1,true,21.5)
    assert.equal(drinkSurface(root),height)
    assert.equal(root.getObjectsByProperty('isMesh',true).length,count)
    dispose(root)
  }
})

test('cubes track partial fills while blended drinks keep a smooth surface', () => {
  for (const p of recipes.filter(p=>p.temp==='iced')) {
    const root = makeDrink(p,false)
    const ice = root.getObjectByName('floating-ice')
    const beads = root.getObjectByName('condensation')!
    assert.equal(!!ice,!['frappe','smoothie'].includes(p.base),p.id)
    updateDrink(root,.15,false,.2)
    assert.equal(beads.visible,false)
    if (ice) {
      root.updateMatrixWorld(true)
      const low = new T.Box3().setFromObject(ice,true)
      assert.ok(low.min.y > 0 && low.max.y < .047,p.id)
    }
    updateDrink(root,1,true,2.72)
    assert.equal(beads.visible,true)
    if (ice) {
      root.updateMatrixWorld(true)
      const high = new T.Box3().setFromObject(ice,true)
      assert.ok(high.max.y > .141 && high.max.y < .16,p.id)
    }
    dispose(root)
  }
})

test('milk, syrup and toppings follow the recipe and only appear at the finish', () => {
  const latte = recipes.find(p=>p.id==='latte-hot')!
  for (const topping of ['cream','foam','drizzle','glaze','nuts','chips','berries']) {
    const root = makeDrink({...latte,topping,flavor:'chocolate',milk:'oat'},false)
    const finish = root.getObjectByName('recipe-finish')!
    assert.equal(finish.visible,true)
    if (topping==='foam') assert.ok(drinkSurface(root)>vessel(latte).level*.001)
    else assert.ok(finish.children.length)
    updateDrink(root,.55,false,2)
    assert.equal(finish.visible,false)
    updateDrink(root,1,true,3)
    assert.equal(finish.visible,true)
    dispose(root)
  }
})

test('matcha and mocha leave distinct rosetta leaves and flat whites have a heart', () => {
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)}})
  try {
    for (const id of ['matcha-hot','mocha-hot','flat-white-hot']) {
      const p = recipes.find(x=>x.id===id)!
      const texture = surfaceMap(p,drinkBlend(p),true,true)!
      const canvas = texture.image as HTMLCanvasElement
      const n = canvas.width
      const pixels = canvas.getContext('2d')!.getImageData(0,0,n,n).data
      const milk = (x:number,y:number) => pixels[(Math.round(y*n)*n+Math.round(x*n))*4+2] > 166
      if (id==='flat-white-hot') {
        assert.ok(milk(.5,.46) && milk(.34,.33) && milk(.66,.33))
        assert.ok(!milk(.5,.25),'The two heart lobes should be separate above the center')
      } else {
        for (const x of [.37,.63]) {
          let bands = 0
          for (let j=Math.ceil(.357*n);j<.758*n;j++) {
            if (milk(x,j/n) && !milk(x,(j-1)/n) && milk(x,(j+1)/n)) bands++
          }
          assert.ok(bands >= 4,id+' has too few visible rosetta leaves')
        }
      }
      texture.dispose()
    }
  } finally {
    Reflect.deleteProperty(globalThis,'document')
  }
})

test('berry and rose color the milk under the green tea in both studio and counter lighting',()=>{
  for(const p of recipes.filter(r=>r.base==='matcha')){
    for(const counter of [true,false])for(const flavor of ['berry','rose']){
      const blend=drinkBlend({...p,flavor},counter)
      const [red,green]=blend.top
      assert.ok(green>red+16,'green surface')
      assert.ok(blend.high[1]>blend.high[0]+20,'fresh pour')
      assert.ok(blend.low[0]>blend.low[1]+48,'fruit in the milk')
      assert.ok(blend.middle[1]>blend.low[1]+35,'lighter milk between layers')
    }
  }
})
