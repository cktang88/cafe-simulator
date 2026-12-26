import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {createGame} from '../sim'
import {Dough} from './pastryKit'
import {shapePastry} from './pastryBases'
import {trayPastry} from './pastryTray'

test('every bagel detail level leaves the center hollow and seats seeds on the crust before baking',()=>{
  const product=createGame().products.find(p=>p.id==='bagel')!
  for(const [detail,tray] of [[true,false],[false,false],[false,true]]){
    const dough=new Dough(product,detail,tray)
    shapePastry(dough)
    const surface=dough.survey()
    assert.equal(surface.height(0,0),-1)
    assert.ok(surface.height(34,0)>36)
    assert.ok(surface.size.x>109&&surface.size.x<132)
  }
  const plain=trayPastry({...product,topping:''},true)
  const hot=trayPastry(product,true)
  const cooled=trayPastry(product,false)
  assert.equal(plain.garnish,undefined)
  assert.ok(hot.garnish)
  assert.deepEqual(hot.garnish.attributes.position.array,cooled.garnish?.attributes.position.array)
})

test('changing the flour stencil affects the crown of the loaf while preserving its shape and scoring',t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');Reflect.deleteProperty(globalThis,'Path2D')})
  const g=createGame()
  const product=g.products.find(p=>p.id==='bread')!
  const bake=(logo:string)=>{
    const dough=new Dough(product,true,false,{...g.brand,logo})
    shapePastry(dough)
    return dough.piecesForTray()[0].attributes
  }
  const a=bake('leaf'),b=bake('wheat')
  assert.deepEqual(a.position.array,b.position.array)
  let changed=0
  for(let i=0;i<a.color.count;i++)if(a.color.getY(i)!==b.color.getY(i)){
    assert.ok(a.position.getY(i)>40)
    assert.ok(Math.abs(a.position.getX(i))<23)
    changed++
  }
  assert.ok(changed>75)
})
