import * as T from 'three'
import {available, type Game, type Product} from '../sim'
import type {Palette} from './interior'
import {labels} from './retailCards'
import {pastryCase} from './retailCase'
import {goods} from './retailGoods'
import {planDisplay, visibleStock} from './retailPlan'

// Avoid rebuilding geometry for a regular frame, or for sales which leave all
// the display facings full. Product edits also invalidate printed price cards.
function watchStock(g:Game){
  const watched=new Map<Product, {stock:number; name:string; price:number; special:boolean; color:string}>()
  return ()=>{
    let updated=false
    for(const p of g.products){
      if(p.temp || !p.enabled)continue
      const stock=available(g,p)
      const old=watched.get(p)
      if(old && old.stock===stock && old.name===p.name && old.price===p.price &&
         old.special===p.special && old.color===p.color)continue
      watched.set(p,{stock,name:p.name,price:p.price,special:p.special,color:p.color})
      updated=true
    }
    for(const product of watched.keys()){
      if(!product.enabled || !g.products.includes(product)){
        watched.delete(product)
        updated=true
      }
    }
    return updated
  }
}

export async function retail(m:Palette,g:Game){
  const root=new T.Group()
  root.name='retail'
  const tickets=labels(m,g.brand)
  const caseGoods=goods(root,g.brand)
  const trays=pastryCase(root,m,caseGoods,tickets)
  const changed=watchStock(g)
  let previous=''
  function sync(){
    const loaded=caseGoods.loaded()
    if(!changed() && previous)return loaded
    const plan=planDisplay(g,m.design.retail)
    const signature=visibleStock(plan)
    if(previous===signature)return loaded
    previous=signature
    tickets.print(plan)
    caseGoods.clear()
    trays(plan)
    caseGoods.draw()
    return true
  }
  sync()
  await caseGoods.ready()
  caseGoods.loaded()
  return {root,sync}
}
