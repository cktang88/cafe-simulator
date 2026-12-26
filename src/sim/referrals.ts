import {onRota} from './week'
import {cents,log,money,planningOnly,preferenceRoll} from './common'
import {bookGroup} from './customers'
import {amountDue} from './cupCheck'
import {ingredientCost,merge,freeQty} from './inventory'
import {available} from './products'
import {reliefRequest} from './relief'
import type {Employee,Game,Order,Product,Result} from './types'

export interface Referral {
  id:string
  product:string
  declined?:true
  ticket?:string
  paid?:number // zero for an uncollected order
  rating?:number
}

interface Group {
  name:string
  invitation:string
  pickup:string
  wants:(p:Product)=>boolean
}

const circles:Record<string,Group>={
  jo:{name:'The running club',
    invitation:'The runners asked where I get my iced coffee. Can we make three for after practice?',
    pickup:'Jo sent us. We’ve just finished our run. Are the three iced coffees ready?',
    wants:p=>p.category==='coffee'&&p.temp==='iced'},
  mei:{name:'Dad’s garden club',
    invitation:'Dad’s taking treats to the garden club. Could we put aside three from the case?',
    pickup:'Mei’s dad sent me for the garden club order. It smells wonderful in here.',
    wants:p=>p.category==='bakery'},
  theo:{name:'The bike co-op',
    invitation:'I told the bike crew about our cold drinks. Could we do three cold ones for the workshop?',
    pickup:'I work with Theo at the co-op. I’ve got room in my basket for three.',
    wants:p=>p.temp==='iced'&&p.category!=='coffee'},
  ria:{name:'The flower stall',
    invitation:'My sister’s back at the market. Could we make three hot drinks for her crew?',
    pickup:'Ria’s sister sent me for the drinks. We’ve got a long day at the market.',
    wants:p=>p.temp==='hot'},
  sam:{name:'The pottery studio',
    invitation:'The studio’s putting together three gift bags for volunteers. Could we supply the mugs?',
    pickup:'Sam put our name down for the mugs. They’re for our studio volunteers.',
    wants:p=>p.base==='mug'},
}

export const groupName=(id:string)=>circles[id].name

// A friend can wait one more day for stock or an open morning. Only
// accepting puts the order on the books. No RNG advances on inspection.
function sponsor(g:Game){
  const week=g.history.slice(-2).reverse()
  for(const day of week){
    const r=day.relief
    if(!r||r.keep||!day.hours?.[r.id])continue
    const person=g.staff.find(e=>e.id===r.id&&onRota(g,e))
    if(person)return {person,afterCover:true}
  }
  // Personal introductions can also grow out of a long working relationship.
  if(g.day<24||g.day%21!==3)return
  const person=g.staff.find(e=>onRota(g,e)&&e.served>=120&&
    g.history.slice(-21).filter(l=>(l.hours?.[e.id]??0)>0).length>=15&&
    preferenceRoll(e.id,971+g.day)<.7)
  if(person)return {person,afterCover:false}
}

function menu(g:Game,e:Employee){
  const group=circles[e.id]
  return g.products.flatMap(p=>{
    if(!group.wants(p)||!p.enabled||p.price>p.suggested*1.25||available(g,p)<3||
        p.temp&&freeQty(g,'cups')<3||p.category!=='merch'&&g.house?.service==='here')return []
    const sale=cents(p.price*3)
    const cost=p.temp?ingredientCost(merge({cups:3},p.ingredients,3)):cents(p.cost*3)
    if(cost>=sale)return []
    return [{p,sale,cost}]
  }).sort((a,b)=>Number(b.p.special)-Number(a.p.special)||
    Number(b.p.id.startsWith('custom-'))-Number(a.p.id.startsWith('custom-'))).slice(0,3)
}

export function referralOffer(g:Game){
  if(g.phase!=='planning'||g.day<6||g.preorder||g.today.relief||g.today.referral||
      g.history.slice(-20).some(l=>l.referral)||reliefRequest(g))return
  const source=sponsor(g)
  if(!source)return
  const {person,afterCover}=source
  const choices=menu(g,person)
  if(!choices.length)return
  const quote=JSON.stringify([g.day,person.id,...choices.map(({p,sale,cost})=>[p.id,sale,cost])])
  return {person,afterCover,choices,quote,...circles[person.id]}
}

export function refer(g:Game,id:string,quote:string):Result{
  const offer=referralOffer(g)
  if(!offer||offer.quote!==quote||id!=='decline'&&!offer.choices.some(c=>c.p.id===id))return 'The menu changed. Review the pickup.'
  g.today.referral=id==='decline'?{id:offer.person.id,product:offer.choices[0].p.id,declined:true}:
    {id:offer.person.id,product:id}
  return null
}
export function cancelReferral(g:Game):Result{
  if(planningOnly(g)||!g.today.referral)return 'There is no group pickup to undo.'
  delete g.today.referral
  return null
}

// A recommendation is tentative. Stock, recipe, team and service rules can
// still change at planning time. Never hold opening hostage to an empty rack.
export function plannedReferral(g:Game){
  const q=g.today.referral
  if(!q||q.declined)return
  const person=g.staff.find(e=>e.id===q.id&&e.hired)
  return person&&menu(g,person).find(c=>c.p.id===q.product)
}
export function queueReferral(g:Game){
  const q=g.today.referral
  if(!q||q.declined)return false
  const item=plannedReferral(g)
  const group=circles[q.id]
  if(!item||!bookGroup(g,item.p,'Visitor',group.pickup)){
    log(g,group.name+' made other plans. The order was no longer available.')
    q.declined=true
    return false
  }
  q.ticket=g.orders.at(-1)!.id
  log(g,group.name+' sent someone for three × '+item.p.name+'.')
  return true
}

export function settleReferral(g:Game,o:Order,rating:number){
  const q=g.today.referral
  if(!q||q.ticket!==o.id||q.paid!==undefined)return
  q.paid=rating?amountDue(o):0
  if(rating)q.rating=rating
  log(g,groupName(q.id)+(rating?' collected the order for '+money(q.paid)+'.':' missed the pickup.'))
}
