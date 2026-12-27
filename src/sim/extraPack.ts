import {fixedCosts} from './business'
import {ingredients} from './catalog'
import {cents} from './common'
import {packSpace} from './deliveries'
import {ingredientCost} from './inventory'
import {withinReach} from './market'
import {preorderPlan} from './preorder'
import type {Game} from './types'

// Consider one pack for the next opening only, after the normal delivery,
// standing bake and wholesale orders. Never turn one rush into a higher par.
export function extraPack(report:Game,opening:Game,holds:ReadonlySet<string>){
  const misses=report.today.stockMisses
  if(!misses||!opening.autoRestock||holds.has('pantry'))return
  const pickup=preorderPlan(opening)
  const bills=fixedCosts(opening).total
  const reserve=cents(bills+(pickup?.charge??0))
  const drinks=opening.products.filter(p=>p.enabled&&p.temp&&withinReach(p))
  const cup=opening.house?.service==='here'?0:ingredientCost({cups:1})
  const list=ingredients.filter(i=>misses[i.id]>=2).sort((a,b)=>misses[b.id]-misses[a.id])
  for(const item of list){
    const {id,pack,cost}=item
    const stock=opening.inventory[id],remaining=report.inventory[id].qty
    if(!stock.par||!packSpace(opening,item)||remaining>pack*.2||stock.qty>stock.par+pack*.2)continue
    if(id==='cups'&&!cup)continue
    const eligible=drinks.filter(p=>p.price>p.cost+cup&&(id==='cups'||p.ingredients[id]))
    // A sold-out item may have been unlisted at closing. Never order for a
    // board that can no longer use it. A full pack should have a realistic
    // chance of selling through before expiry at the recent pace.
    if(!eligible.length)continue
    let use=0
    if(id==='cups')use=report.today.dining?.cups??0
    else for(const p of eligible)use+=(report.today.byProduct[p.id]??0)*p.ingredients[id]
    if(use===0||item.shelfLife&&use*item.shelfLife<stock.qty+pack)continue
    const balance=cents(opening.money-cost)
    const cashGap=Math.max(0,cents(reserve-balance))
    const planned=cents(report.money-balance+bills)
    const over=opening.budget?Math.max(0,cents(planned-opening.budget)):0
    const offer={item,misses:misses[id],balance,cashGap,over}
    const confirmation=JSON.stringify([report.day,id,pack,cost,stock.qty,stock.par,
      misses[id],opening.money,reserve,opening.budget,over])
    return {...offer,confirmation}
  }
}
