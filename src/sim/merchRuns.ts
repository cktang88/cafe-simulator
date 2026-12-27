import {log} from './common'
import {merchSpace,printLocked} from './deliveries'
import {previousPrint,printProof} from './merchPrint'
import type {Brand,Game,Gift,Order,Product} from './types'

// Only the artwork and package travel with a guest. A purchase is no
// longer stock and must not reserve a shelf or prevent editing a design.
export function packedGift(g:Game,p:Product,qty:number):Gift {
  return {base:p.base,color:p.color,qty,printed:printProof(p.printed??g.brand),
    ...(p.edition?{edition:{...p.edition}}:{})}
}

// Starter samples follow the owner's selection during identity setup.
// For existing shops, freeze the prior mark before changing the signs.
// This also covers stock and open tickets from older saves with no proof.
export function setBranding(g:Game,next:Brand,setup=false){
  if(JSON.stringify(printProof(next))===JSON.stringify(printProof(g.brand))){
    g.brand=next
    return 0
  }
  let changed=0
  for(const p of g.products){
    if(p.category!=='merch')continue
    // Starter and legacy designs may have reached zero while still
    // carrying a standing order, before an explicit proof was recorded.
    if(!printLocked(g,p)&&!p.refill){delete p.printed;continue}
    const sample=setup&&g.day===1&&g.phase==='planning'&&p.id==='mug'&&p.stock===4&&!p.sold
    if(sample)delete p.printed
    else p.printed??=printProof(g.brand)
    if(previousPrint(p,next))changed++
  }
  g.brand=next
  if(changed)log(g,'Branding updated. '+changed+(changed===1?' design keeps':' designs keep')+' the previous print. Review in Merch.')
  return changed
}

// Gifts stay sealed at the pass. Only food and prepared drinks are
// spoiled by a cancellation. Old saves could fill a shelf while its last
// box was packed. Honor those paid deliveries before returning the box.
export function returnGifts(g:Game,o:Order){
  if(o.status==='waiting')return 0
  let recovered=0
  for(const line of o.items){
    const p=g.products.find(p=>p.id===line.productId)
    if(p?.category!=='merch')continue
    const restored=Math.min(line.qty,merchSpace(g,p,o))
    p.stock+=restored
    recovered+=restored*p.cost
    if(restored)log(g,restored+' × '+line.name+' returned to stock unopened.')
    if(restored<line.qty)log(g,(line.qty-restored)+' × '+line.name+' donated at cost. Stockroom full.','loss')
  }
  return recovered
}

// The last unit leaves the stock count at the start of packing, before
// handoff. Its print must survive until the customer actually receives it.
export function releasePrints(g:Game,o:Order){
  for(const line of o.items){
    const p=g.products.find(p=>p.id===line.productId)
    if(p?.printed&&!printLocked(g,p))delete p.printed
  }
}
