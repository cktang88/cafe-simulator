import * as T from 'three'
import {available, type Game, type Product} from '../sim'
import type {Palette} from './interior'
import {labels} from './retailCards'
import {pastryCase} from './retailCase'
import {goods} from './retailGoods'
import {planDisplay, visibleStock} from './retailPlan'
import {retailRack} from './retailRack'
import {group} from './build'

// Avoid rebuilding geometry for a regular frame, or for sales which leave all
// the display facings full. Product edits also invalidate printed price cards.
function watchStock(g:Game){
  const watched=new Map<Product, {stock:number; name:string; price:number; special:boolean; spotlight?:true; color:string;edition:Product['edition']; printed:Product['printed']}>()
  return ()=>{
    let updated=false
    for(const p of g.products){
      if(p.temp || !p.enabled)continue
      const stock=available(g,p)
      const old=watched.get(p)
      if(old && old.stock===stock && old.name===p.name && old.price===p.price &&
         old.special===p.special && old.spotlight===p.spotlight && old.color===p.color && old.edition===p.edition && old.printed===p.printed)continue
      watched.set(p,{stock,name:p.name,price:p.price,special:p.special,spotlight:p.spotlight,color:p.color,edition:p.edition,printed:p.printed})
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
  const trays=pastryCase(root,m,caseGoods,tickets,g)
  const wall=group(root,-4.994,0,-3.215,Math.PI/2)
  wall.name='retail-rack'
  const stock=m.design.retail==='none'?null:goods(wall,g.brand)
  const rack=stock ? retailRack(wall,m,g.brand,stock,tickets) : null
  const changed=watchStock(g)
  let previous=''
  function sync(){
    const loaded=caseGoods.loaded(),rackLoaded=stock?.loaded(),reprinted=trays.board()
    if(!changed() && previous)return loaded||!!rackLoaded||reprinted
    const plan=planDisplay(g,m.design.retail)
    const signature=visibleStock(plan)
    if(previous===signature)return loaded||!!rackLoaded||reprinted
    previous=signature
    caseGoods.clear()
    tickets.print(trays.fill(plan))
    caseGoods.draw(g.products)
    stock?.clear()
    rack?.(plan)
    stock?.draw(g.products)
    return true
  }
  sync()
  await Promise.all([caseGoods.ready(),stock?.ready()])
  caseGoods.loaded()
  stock?.loaded()
  return {root,sync}
}
