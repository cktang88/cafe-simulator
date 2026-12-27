import {barBlocker,barPlan} from './barFlow'
import {portionsFor} from './round'
import {trained} from './coaching'
import {bases} from './catalog'
import {cents,log,money} from './common'
import {cupProblem,discount,spoken,staffConcern,type Concern,type Remedy} from './cupCheck'
import {character} from './dialogue'
import {drinkStation,timeFactor,useEquipment} from './equipment'
import {respondToNoise} from './house'
import {consume,ingredientCost,shortage} from './inventory'
import type {Employee,Game,Order,Product,Result} from './types'

function replacement(g:Game,o:Order,p:Product,employee?:Employee){
  const station=drinkStation(p)
  const base=bases.find(b=>b.id===p.base)!
  const minutes=base.minutes+(p.topping?.35:0)+(o.modifier==='Extra shot'?.7:0)
  const pace=employee?(1.94-employee.speed*.011)*(employee.role==='barista'?.7:employee.role==='all-rounder'?.88:1):1
  const proficient=employee&&trained(employee,station==='espresso'?'coffee':'drinks')
  const prep=cents(minutes*timeFactor(g,station)*g.delay*pace*(proficient?.88:1))
  const {bar,duration}=barPlan(g,o,employee?.id??'player',prep,true)
  // The person at the register is asking for their own drink again.
  const amounts=portionsFor(p,o.modifier)
  if(o.takeaway)amounts.cups=1
  const cost=ingredientCost(amounts)
  const blocked=(!employee&&barBlocker(g,o))?
    'Finish the drink in progress first.':
    g.time+duration+(employee?.5:2)>=o.arrivedAt+o.patience?
      'They need to leave before another cup would be ready.':shortage(g,amounts)
  return {bar,duration,amounts,cost,blocked,station}
}

export function remedies(g:Game,o:Order){
  const concern=cupProblem(g,o,character(o)==='particular')
  if(!concern||o.assigned!=='player')return
  const p=g.products.find(p=>p.id===o.items[0].productId)
  if(!p?.temp)return
  const {duration,cost,blocked}=replacement(g,o,p)
  return {concern,duration,cost,blocked,discount:discount(o)}
}

// A staff member stays assigned until the same ticket finishes. A new
// ticket would reserve side items twice, double-count tips and orphan seats.
function resolve(g:Game,o:Order,p:Product,concern:Concern,choice:Remedy,employee?:Employee):Result{
  const actor=employee?.name??'You'
  if(choice==='remake'){
    const {bar,duration,amounts,cost,station,blocked}=replacement(g,o,p,employee)
    if(blocked){
      if(!employee)return blocked
      // The customer is in a hurry or the last serving is already held.
      // Staff can still make an immediate adjustment to the price.
      choice='credit'
    }else{
      consume(g,amounts)
      useEquipment(g,station,1)
      g.today.waste=cents(g.today.waste+cost)
      o.precision=null
      o.status='making'
      o.bar=bar
      o.startedAt=g.time
      o.duration=duration
      o.readyAt=g.time+duration
      respondToNoise(g)
    }
  }
  o.concern=concern
  o.remedy=choice
  log(g,o.customer+' · “'+spoken(concern)+'”')
  log(g,actor+(choice==='remake'?' started a fresh cup for ':' took '+money(discount(o))+' off one drink for ')+o.customer+'.')
  return null
}

export function makeRight(g:Game,id:string,choice:Remedy):Result{
  if(g.event||!['open','closing'].includes(g.phase))return 'Finish the current decision first.'
  if(choice!=='remake'&&choice!=='credit')return 'Choose a response to the guest.'
  const o=g.orders.find(q=>q.id===id)
  if(!o||o.assigned!=='player'||o.remedy)return 'This cup has already been handled.'
  const concern=cupProblem(g,o,character(o)==='particular')
  const p=g.products.find(q=>q.id===o.items[0].productId)
  if(!concern||!p?.temp)return 'No issue with this drink.'
  return resolve(g,o,p,concern,choice)
}

export function crewCheck(g:Game,o:Order,employee:Employee){
  if(o.remedy)return false
  const p=g.products.find(q=>q.id===o.items[0].productId)!
  const concern=staffConcern(g,o,p,employee,character(o)==='particular')
  if(concern)resolve(g,o,p,concern,g.house?.complaints??'remake',employee)
  return o.status==='making'
}
