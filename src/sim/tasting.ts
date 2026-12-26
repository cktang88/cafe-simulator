import {cents,log,money} from './common'
import {drinkStation,useEquipment} from './equipment'
import {consume,freeQty,ingredientCost,shortage} from './inventory'
import {preparation,techniqueScore} from './preparation'
import {preorderPlan} from './preorder'
import type {Game,Order,Product,Result} from './types'

export type DrinkBar=ReturnType<typeof drinkStation>
export const sampleRecipe={takeaway:false,modifier:''}

export function tunedUntil(g:Game){
  return Math.min(g.openHour+2,g.closeHour)*60
}

// A practiced recipe saves the owner a little measuring time. Packaging,
// accompanying pastries, altered recipes and the crew keep normal timing.
export function ownerMinutes(g:Game,o:Order) {
  const tasting=g.today.tasting
  if(!tasting||g.time>=tunedUntil(g)||o.modifier)return o.duration
  const first=o.items[0]
  if(first.productId!==tasting.espresso&&first.productId!==tasting.prep)return o.duration
  const p=g.products.find(p=>p.id===first.productId)
  if(!p?.temp||tasting[drinkStation(p)]!==p.id)return o.duration
  const sides=o.items.slice(1).reduce((n,i)=>n+.8+.4*i.qty,0)
  const saved=Math.max(0,o.duration-sides)*.1
  return Math.max(.1,cents(o.duration-saved))
}

export function tastingIssue(g:Game,p:Product):Result{
  if(g.phase!=='planning')return 'Taste drinks before opening.'
  if(!p.temp||!p.enabled)return 'Choose a drink on the menu.'
  const missing=shortage(g,p.ingredients)
  if(missing)return missing
  const held=preorderPlan(g)?.ticket.ingredients
  if(held&&Object.entries(p.ingredients).some(([id,n])=>freeQty(g,id)-n<(held[id]??0)-1e-6))
    return 'Set aside for the team pickup.'
  return null
}

export interface TestCup {
  day:number
  number:number
  product:Product
  ended:boolean
}

// Commit stock and wear at the same moment as any ticket. Leaving midway,
// reloading or backing out never refunds an already measured cup.
export function beginTasting(g:Game,id:string):TestCup|string{
  const product=g.products.find(p=>p.id===id)
  if(!product)return 'Choose a drink on the menu.'
  const issue=tastingIssue(g,product)
  if(issue)return issue
  const cost=ingredientCost(product.ingredients)
  consume(g,product.ingredients)
  useEquipment(g,drinkStation(product),1)
  const tasting=g.today.tasting??={cost:0,cups:0}
  tasting.cups++
  tasting.cost=cents(tasting.cost+cost)
  g.today.waste=cents(g.today.waste+cost)
  log(g,'Test pour · '+product.name+' · '+money(cost)+' from stock.')
  return {day:g.day,number:tasting.cups,product,ended:false}
}

export function evaluateTasting(p:Product,readings:readonly number[]){
  const steps=preparation(p,sampleRecipe)
  if(!p.temp||steps.length!==readings.length||
    steps.some((step,i)=>!Number.isFinite(readings[i])||readings[i]<step.min||readings[i]>step.max))return
  const checks=steps.map((step,i)=>({step,actual:readings[i],score:techniqueScore(step,readings[i])}))
  const weakest=checks.reduce((a,b)=>a.score<=b.score?a:b)
  const accuracy=checks.reduce((sum,s)=>sum+s.score,0)/checks.length
  return {checks,weakest,ready:weakest.score>=.53&&accuracy>=.78}
}

export function finishTasting(g:Game,cup:TestCup,readings:readonly number[]):Result{
  const tasting=g.today.tasting
  const p=cup.product
  if(cup.ended||!tasting||g.phase!=='planning'||g.day!==cup.day||tasting.cups!==cup.number||!g.products.includes(p))
    return 'This test pour is over.'
  const result=evaluateTasting(p,readings)
  if(!result)return 'Check the measurements.'
  cup.ended=true
  if(result.ready){
    tasting[drinkStation(p)]=p.id
    log(g,p.name+' dialed in for opening.')
  }
  return null
}
