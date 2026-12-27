import assert from 'node:assert/strict'
import test from 'node:test'
import {addAndPrepare, addProduct, createGame, editProduct, validateGame} from './index'
import {oak} from './design'
import {edition,printStyles,type Edition} from './merchPrint'

test('merchandise variations retain ink and lettering, never the source inventory or its sales',()=>{
  const g=createGame(2026), cup=g.products.find(p=>p.id==='mug')!
  assert.equal(cup.edition,undefined)
  const house={...oak}
  for(const style of printStyles){
    const print=edition(style,house,'#d5cfff','large')!
    const balance=g.money
    assert.equal(addAndPrepare(g,{...cup,edition:print,name:'Petal · '+style},false,cup.cost),null)
    const made=g.products.at(-1)!
    assert.equal(made.stock,1)
    assert.equal(cup.stock,4)
    assert.equal(made.sold,0)
    assert.equal(balance-g.money,cup.cost)
    assert.deepEqual(made.edition,print)
    print.ink='#111111'
    assert.equal(made.edition?.ink,'#d5cfff')
    assert.equal(editProduct(g,made.id,{price:17.99}),null)
    assert.equal(made.edition?.style,style)
    assert.equal(validateGame(JSON.parse(JSON.stringify(g))),true)
  }
  const label=g.products.at(-1)!
  house.motif='grain'
  assert.equal(label.edition?.motif,oak.motif)
  assert.match(editProduct(g,label.id,{edition:edition('house',house)})!,/variation/)
  assert.equal(label.edition?.style,'label')
  label.stock=0
  assert.equal(editProduct(g,label.id,{edition:edition('house',house)}),null)
  assert.equal(label.edition,undefined)
  assert.equal(validateGame(g),true)
})

test('invalid merchandise marks are rejected on import, edit and creation without a partial sale',()=>{
  const g=createGame(77)
  const mug=g.products.find(p=>p.id==='mug')!
  for(const [id,print] of [
    ['mug',null],['mug',{style:'house',size:'impossible'}],['mug',{style:'extra'}],['mug',{style:'letters',lettering:'thin'}],
    ['mug',{style:'symbol',ink:'blue'}],['mug',{style:'symbol',ink:['#000000']}],
    ['mug',{style:'label',lettering:'script',motif:'none'}],['mug',{style:'house',color:'x'}],
    ['latte-hot',{style:'house'}],['cookie',{style:'symbol'}],
  ] as [string,unknown][]){
    const edition=print as Edition
    const product=g.products.find(p=>p.id===id)!
    const original=structuredClone(g)
    assert.ok(editProduct(g,id,{edition,color:'#886644',price:7}))
    assert.ok(addProduct(g,{...product,name:'Moss',edition}))
    assert.deepEqual(g,original)
    original.products.find(p=>p.id===id)!.edition=edition
    assert.equal(validateGame(original),false)
  }
  assert.equal(mug.color,'#efe4ce')
})
