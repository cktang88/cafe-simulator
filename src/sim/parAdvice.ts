import {ingredients} from './catalog'
import {cents} from './common'
import {inbound} from './deliveries'
import {ingredientCost,setPar} from './inventory'
import {withinReach} from './market'
import {preorderPlan} from './preorder'
import type {Game,Ingredient,Product,Result} from './types'

export interface TargetChange {
  item:Ingredient
  par:number
  target:number
  days:number
  hits:number
  expired:number
  loss:number
  increase:number
  key:string
}

// Oat and decaf can be requests even when no named recipe lists them.
// An enabled bake still needs ingredients for the next tray.
function quantity(g:Game,id:string,p:Product){
  const a=p.ingredients
  if(id==='cups')return Number(!!p.temp&&g.house?.service!=='here')
  if(p.temp&&id==='oat'&&a.milk)return a.milk
  if(p.temp&&id==='decaf'&&a.beans)return a.beans
  return a[id]??0
}

// Use only completed shifts with observed consumption. A restored save
// without this detail has no evidence for a change yet. All targets are
// optional and remain fixed unless the player approves an adjustment.
export function stockAdvice(g:Game):TargetChange[]{
  if(g.phase==='report'||g.event)return []
  const history=g.history.slice(-7).filter(l=>l.stockFlow)
  if(history.length<3)return []
  const pickup=preorderPlan(g)?.ticket.ingredients
  const board=g.products.filter(p=>p.enabled)
  const drinks=board.filter(p=>p.temp&&withinReach(p)&&p.price>p.cost)
  const result:TargetChange[]=[]
  for(const item of ingredients){
    const {id,pack,shelfLife}=item
    const {par,qty,parDay}=g.inventory[id]
    if(!par)continue
    // Repeated clicks or yesterday's missed sales cannot ratchet up
    // an already revised order. Collect fresh evidence at the new par.
    const shifts=parDay?history.filter(l=>l.day>parDay):history
    if(shifts.length<2)continue
    const usage=shifts.map(l=>l.stockFlow!.used[id]??0)
    const peak=Math.max(...usage)
    const total=usage.reduce((a,b)=>a+b,0)
    const expired=shifts.reduce((n,l)=>n+(l.stockFlow!.expired?.[id]??0),0)
    const misses=shifts.map(l=>l.stockMisses?.[id]??0)
    const hits=misses.reduce((a,b)=>a+b,0)
    const days=shifts.length
    let target=par
    if(hits>=4&&misses.filter(Boolean).length>=2&&peak>=par*.8&&misses.slice(-3).some(Boolean)){
      // Raise by one case at a time. A long run of sold-out shifts
      // initially tells us very little about the full level of demand.
      const next=Math.min(10*pack,par+pack)
      if(drinks.some(p=>quantity(g,id,p))&&
        (!shelfLife||total*shelfLife>=days*next))target=next
    }else if(!hits&&expired&&shelfLife){
      const active=board.some(p=>quantity(g,id,p))
      if(!total&&!active&&!pickup?.[id]&&!g.today.stockFlow?.used[id])target=0
      else if(total&&expired>=pack*.5&&shifts.filter(l=>l.stockFlow!.expired?.[id]).length>=2){
        const safe=Math.ceil(Math.max(peak*1.1,pickup?.[id]??0)/pack)*pack
        if(safe<par)target=safe
      }
    }
    if(target===par)continue
    const paid=qty+pack*inbound(g,id)
    const cost=(n:number)=>Math.max(0,Math.ceil((n-paid)/pack))*item.cost
    const increase=cents(cost(target)-cost(par))
    const loss=ingredientCost({[id]:expired})
    const key=JSON.stringify([id,g.day,par,target,days,hits,expired,increase])
    result.push({item,par,target,days,hits,expired,loss,increase,key})
  }
  return result.sort((a,b)=>b.hits-a.hits||b.loss-a.loss)
}

export function setSuggestedPar(g:Game,id:string,key:string):Result{
  const change=stockAdvice(g).find(row=>row.item.id===id)
  if(!change||change.key!==key)return 'Stock changed. Review the refill target again.'
  return setPar(g,id,change.target)
}
