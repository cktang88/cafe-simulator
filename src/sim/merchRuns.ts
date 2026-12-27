import {log} from './common'
import {printLocked} from './deliveries'
import {previousPrint,printProof} from './merchPrint'
import type {Brand,Game,Order} from './types'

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
    if(!printLocked(g,p)){delete p.printed;continue}
    const sample=setup&&g.day===1&&g.phase==='planning'&&p.id==='mug'&&p.stock===4&&!p.sold
    if(!sample)p.printed??=printProof(g.brand)
    if(previousPrint(p,next))changed++
  }
  g.brand=next
  if(changed)log(g,'Branding updated. '+changed+(changed===1?' design keeps':' designs keep')+' the previous print. Review in Merch.')
  return changed
}

// The last unit leaves the stock count at the start of packing, before
// handoff. Its print must survive until the customer actually receives it.
export function releasePrints(g:Game,o:Order){
  for(const line of o.items){
    const p=g.products.find(p=>p.id===line.productId)
    if(p?.printed&&!printLocked(g,p))delete p.printed
  }
}
