import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../sim'
import {keepRecipe,recoverRecipe,clearRecipe,type RecipeDraft} from './recipeDraft'

test('opening recipe drafts carry only valid controls, tied to the shop and original recipe',()=>{
  const g=createGame(42)
  const source=g.products[0]
  const initial:RecipeDraft={tab:'menu',view:'new',recipe:source,name:null,price:null,special:false}
  let text:string|null=null
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  try{
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
      setItem:(_:string,v:string)=>{text=v},getItem:()=>text,removeItem:()=>{text=null},
    }})
    keepRecipe(g,initial)
    const fresh=recoverRecipe(g)!
    assert.equal(fresh.price,null)
    assert.equal(fresh.name,null)
    assert.ok(!('stock' in fresh.recipe))
    assert.ok(!('ingredients' in fresh.recipe))
    assert.ok(!('sold' in fresh.recipe))
    assert.equal(recoverRecipe(createGame(43)),null)
    assert.equal(recoverRecipe({...g,brand:{...g.brand,name:'After hours'}}),null)
    for(const changes of [
      {view:'edit/wrong'}, {view:'copy/'+source.id+'/extra'}, {tab:'merch'}, {tab:'office'},
      {price:.2}, {price:3.555}, {price:100}, {name:'x'.repeat(33)},
    ]){
      keepRecipe(g,{...initial,...changes})
      assert.equal(recoverRecipe(g),null)
    }
    for(const changes of [
      {base:'missing'}, {temp:null}, {flavor:'bad'}, {topping:'bad'}, {color:'0xdeadbeef'},
    ]){
      keepRecipe(g,{...initial,recipe:{...source,...changes}})
      assert.equal(recoverRecipe(g),null)
    }
    const mug=g.products.find(p=>p.id==='mug')!
    const cap={...initial,tab:'merch',recipe:{...mug,edition:{style:'label' as const,ink:'#332200',motif:'grain' as const,lettering:'serif' as const}}}
    keepRecipe(g,cap)
    assert.deepEqual(recoverRecipe(g)?.recipe.edition,cap.recipe.edition)
    keepRecipe(g,{...cap,recipe:{...mug,edition:{...cap.recipe.edition,ink:'invalid'}}})
    assert.equal(recoverRecipe(g),null)
    const edit={...initial,view:'edit/'+source.id,name:'Sundown',price:6.35}
    keepRecipe(g,edit)
    assert.equal(recoverRecipe(g)?.name,edit.name)
    assert.equal(recoverRecipe(g)?.price,edit.price)
    source.price++
    assert.equal(recoverRecipe(g),null)
    keepRecipe(g,{...edit,recipe:{...source,flavor:'rose'}})
    assert.equal(recoverRecipe(g),null)
    keepRecipe(g,edit)
    clearRecipe()
    assert.equal(recoverRecipe(g),null)
    text='{'
    assert.equal(recoverRecipe(g),null)
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('blocked')}})
    keepRecipe(g,edit)
    assert.equal(recoverRecipe(g),null)
    clearRecipe()
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'sessionStorage',descriptor)
    else Reflect.deleteProperty(globalThis,'sessionStorage')
  }
})
