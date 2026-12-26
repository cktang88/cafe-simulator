import {canSpend} from './common'
import {resolveDesign,type InteriorDesign} from './design'
import {available} from './products'
import type {Game,Product,Result} from './types'

export type RackStyle = InteriorDesign['retail']
export type Facing = {product:Product; count:number}
export interface Rack {
  shelves:(Facing|null)[]
  shirt:Facing|null
  tote:Facing|null
}

export function rackStyle(g:Game){
  return resolveDesign(g.decor.theme,g.decor.design).retail
}

// The window specials are separate. Even a tiny shop with a full board
// can still hang a new shirt at the front of the rail.
export function setSpotlight(g:Game,id:string,on:boolean):Result {
  const problem=canSpend(g)
  if(problem)return problem
  const item=g.products.find(p=>p.id===id&&p.category==='merch')
  if(!item)return 'Choose a merchandise design.'
  if(on&&(!item.enabled||rackStyle(g)==='none'))
    return item.enabled?'Add a retail display first.':'List the item first.'
  if(on){
    for(const p of g.products)if(p.spotlight)delete p.spotlight
    item.spotlight=true
  }else delete item.spotlight
  return null
}

export function stocked(g:Game,category:'bakery'|'merch'){
  return g.products.filter(p=>p.enabled&&p.category===category)
    .map((product,index)=>({product,index,count:Math.max(0,available(g,product))}))
    .sort((a,b)=>Number(!!b.count)-Number(!!a.count) ||
      Number(!!b.product.spotlight)-Number(!!a.product.spotlight) ||
      Number(b.product.special)-Number(a.product.special) ||
      (b.product.id.startsWith('custom-')?b.index:-1)-(a.product.id.startsWith('custom-')?a.index:-1))
}

// Left to right on the base, then lower and upper ledges at the center.
// The shallow ledges take cups, the bottom bays have room for a cap bill.
const positions:Record<string,number[]>={
  mug:[0,2,4,3,1], hat:[1,2,0], bottle:[2,3,0,1], cup:[3,4,2,0,1],
}
const capacity:Record<string,number>={cup:5,bottle:5,mug:4,hat:3}

export function displayGoods(g:Game,style=rackStyle(g)):Rack {
  const rack:Rack={shelves:Array(5).fill(null),shirt:null,tote:null}
  if(style==='none')return rack
  for(const {product,count} of stocked(g,'merch')){
    if(!count)continue
    const {base}=product
    if(base==='shirt'||base==='tote'){
      rack[base]??={product,count:1}
      continue
    }
    const place=product.spotlight ? base==='hat'?1:3 : positions[base].find(i=>!rack.shelves[i])
    if(place!==undefined)rack.shelves[place]={product,count:Math.min(count,capacity[base])}
  }
  return rack
}

// The same plan drives the order book, aisle and guests. An item with no
// facing can still be requested at the till. Only visible, affordable stock
// can encourage a guest to shop for gifts in the first place.
export function giftDisplay(g:Game,gifts:Product[]){
  const visible=new Set<Product>()
  if(gifts.length){
    const {shelves,shirt,tote}=displayGoods(g)
    for(const line of [...shelves,shirt,tote])if(line)visible.add(line.product)
  }
  const attention=(p:Product)=>visible.has(p)?p.spotlight?1.25:1:.68
  const interest=gifts.reduce((best,p)=>Math.max(best,attention(p)),0)
  return {visible,interest,attention}
}
