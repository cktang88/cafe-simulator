import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGame } from '../sim'
import { benchRecipe, benchStroke, benchTask } from './backBench'

test('the bench covers all bakery bases and keeps custom/off-menu recipes selectable by ID',()=>{
  const g=createGame()
  const {recipes}=benchRecipe(g.products)
  assert.ok(recipes.length>=10)
  for(const product of recipes) assert.ok(benchTask(product)?.action,product.base)
  const custom={...recipes[3],id:'my-cake',flavor:'rose',special:true,enabled:true}
  g.products.push(custom)
  assert.equal(benchRecipe(g.products).recipe,custom)
  custom.enabled=false
  assert.equal(benchRecipe(g.products,'my-cake').recipe,custom)
  assert.notEqual(benchRecipe(g.products).recipe,custom)
  assert.equal(benchRecipe([]).recipe,undefined)
})

test('strokes use a reversible motion and reject the wrong direction or a short release',()=>{
  for(const stroke of ['across','up','down'] as const) {
    const x=stroke==='across'?1:0
    const y=stroke==='across'?0:stroke==='up'?-1:1
    const drag=(n:number)=>benchStroke(stroke,x*n,y*n,100)
    assert.equal(drag(3).moved,false)
    assert.equal(drag(25).progress,.25)
    assert.equal(drag(-170).complete,false)
    assert.equal(drag(77).complete,false)
    assert.equal(drag(79).complete,true)
    assert.equal(drag(170).progress,1)
    assert.equal(benchStroke(stroke,90,110*x,100).complete,false)
    assert.equal(benchStroke(stroke,85,85,100).complete,false)
  }
})
