import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addProduct,createGame,designProduct,editProduct,validateGame} from './index'
import {housePour,pours,validPour,type Pour} from './pours'

test('milk art defaults survive old saves and can be changed without remaking recipes',()=>{
  const g=createGame(28)
  const legacy=JSON.parse(JSON.stringify(g))
  assert(validateGame(legacy))
  for(const [id,design] of Object.entries({
    'latte-hot':'tulip','flat-white-hot':'heart','matcha-hot':'rosetta','mocha-hot':'rosetta','cortado-hot':'heart'
  })){
    const p=g.products.find(x=>x.id===id)!
    assert.equal(housePour(p),design)
    const {ingredients,cost}=p
    for(const pour of pours){
      assert.equal(editProduct(g,p.id,{pour}),null)
      assert.equal(housePour(p),pour)
      assert.equal(p.cost,cost)
      assert.deepEqual(p.ingredients,ingredients)
      assert(validateGame(JSON.parse(JSON.stringify(g))))
    }
  }
})

test('new drinks carry the pour through a variation and drop it when the milk is hidden',()=>{
  const g=createGame()
  const p=g.products.find(x=>x.id==='matcha-hot')!
  const signature={...p,name:'Garden',milk:'oat' as const,pour:'heart' as const}
  assert.equal(addProduct(g,signature),null)
  assert.equal(g.products.at(-1)?.pour,'heart')
  assert.equal(g.products.at(-1)?.milk,'oat')
  for(const variation of [{temp:'iced' as const},{topping:'foam'},{topping:'cream'},{base:'espresso'}]){
    const direct={...signature,...variation}
    assert(!validPour(direct))
    const normalized=designProduct(direct)
    assert.equal(normalized.pour,undefined)
    assert.equal(housePour(normalized),undefined)
  }
  assert(validateGame(g))
})

test('invalid patterns and unsupported drinks are rejected without partial changes',()=>{
  const g=createGame()
  for(const [id,pour] of [['espresso-hot','plain'],['latte-iced','tulip'],['latte-hot','swirl'],['cookie','heart']]){
    const edited=structuredClone(g)
    assert.ok(editProduct(edited,id,{pour:pour as Pour,price:88}))
    assert.deepEqual(edited,g)
    const p=edited.products.find(x=>x.id===id)!
    p.pour=pour as Pour
    assert(!validateGame(edited))
    assert(addProduct(g,{...p,name:'Test'}))
  }
})
