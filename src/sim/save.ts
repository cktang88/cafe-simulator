import {threads} from './stories'
import {onTheWay} from './phone'
import {utilities,utilityRate,includedHours} from './openCosts'
import {validDeliveries} from './deliveries'
import {validBar} from './barFlow'
import {onRota,resting} from './week'
import {accepts,lineRequest,portionsFor,upcharge} from './round'
import {reliefPay,scheduled,shiftEnd,travel} from './callOut'
import {skills,practiceLimit,signOff,demoLimit,type Skill} from './coaching'
import {seasonEnd} from './seasons'
import { validEdition } from './merchPrint'
import { validPour } from './pours'
import { fitsDrink, validConcern } from './cupCheck'
import {validCheckIn} from './tableTalk'
import { validReservations } from './tables'
import { activities, validHouse } from './house'
import { validPrint } from './print'
import { validDesign, validPieces } from './design'
import {
  bakeryToppings, bases, BATCH_SIZE, DAWN_MINUTES, campaigns, decorCatalog, flavors, ingredients, LAYOUT_COLUMNS, LAYOUT_ROWS,
  MAX_HOUR, MAX_LOAN, MAX_PRODUCTS, MAX_SPECIALS, MAX_STAFF, MIN_HOUR, themes, toppings,
} from './catalog'
import { makeStaff, occupied, seats, validFocus } from './business'
import { cents, lossReasons, teamTips } from './common'
import { knownCustomer, knownPersona, returningChoice, walkInName } from './customers'
import { drinkStation, equipmentCatalog, ovenCapacity } from './equipment'
import { matchesIncident, validIncidentId } from './events'
import { freeQty, ingredientCost, merge } from './inventory'
import { available, designProduct, unloadAt } from './products'
import type { Brand, Game, Gift, Ledger, Order, Product, Visit } from './types'

// Check saves at the boundary. Never merge arbitrary input into the catalog or
// repair a partly valid save in place. Older versions need an explicit migration.
const MAX_DAY = 100_000
const MAX_AMOUNT = 1_000_000_000
const stockIds = ingredients.map(i => i.id)
const starterIds = new Set(bases.flatMap(b => b.temps.map(t => b.id + (t ? '-' + t : ''))))
const employees = makeStaff()

const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).every(key => !(key in Object.prototype))
const numeric = (n: number, min = 0, max = MAX_AMOUNT) => Number.isFinite(n) && n >= min && n <= max
const integer = (n: number, min = 0, max = MAX_AMOUNT) => Number.isInteger(n) && numeric(n,min,max)
const dollars = (n: number, min = 0, max = MAX_AMOUNT) => numeric(n,min,max) && n === cents(n)
// The largest meal allowance is ($6.48 + $5.35) × 145% × 123%
// in drinkIntent. Include a little room for rounding.
const mealBudget=(left:number,party:number)=>dollars(left,0,22*party)
const named = (v: string, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const color = (v: string) => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v)
const distinct = (values: unknown[]) => new Set(values).size === values.length
const sequenceId = (id: string, prefix: string, seq: number) => {
  if (typeof id !== 'string' || !id.startsWith(prefix)) return false
  const n = Number(id.slice(prefix.length))
  return integer(n,1,seq) && id === prefix+n
}
const productId = (g: Game, id: string) => starterIds.has(id) || sequenceId(id,'custom-',g.sequence)
const sameAmounts = (a: Record<string,number>, b: Record<string,number>) =>
  plain(a) && Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(k => numeric(b[k],.00001) && a[k] === b[k])

function validProof(mark:Brand){
  return plain(mark)&&named(mark.name,22)&&color(mark.color)&&validPrint(mark)&&
    Object.keys(mark).every(key=>['name','logo','layout','color','initials','strokes'].includes(key))
}
function validGift(gift:Gift,party:number){
  return plain(gift)&&Object.keys(gift).every(k=>['base','color','edition','printed','qty'].includes(k))&&
    bases.some(b=>b.id===gift.base&&b.category==='merch')&&integer(gift.qty,1,party)&&
    color(gift.color)&&validEdition('merch',gift.edition)&&validProof(gift.printed)
}

function validProduct(g: Game, p: Product): boolean {
  if (!plain(p) || !productId(g,p.id) || !named(p.name,32) || !dollars(p.price,.5,99.99) || !color(p.color)) return false
  const base = bases.find(b => b.id === p.base)
  if (!base || base.category !== p.category || !base.temps.includes(p.temp) ||
      !flavors.some(f => f.id === p.flavor) || !(base.category === 'bakery' ? bakeryToppings : toppings).some(t => t.id === p.topping)) return false
  if (p.category === 'merch' && (p.flavor || p.topping)) return false
  if (starterIds.has(p.id) && p.id !== base.id + (p.temp ? '-' + p.temp : '')) return false
  if (typeof p.enabled !== 'boolean' || typeof p.special !== 'boolean' || (p.special && !p.enabled)) return false
  if (p.spotlight !== undefined && (p.spotlight !== true || p.category !== 'merch' || !p.enabled)) return false
  if (p.daySpecial !== undefined && (g.phase === 'report' || !p.special || p.category === 'merch' ||
      !['listed','off'].includes(p.daySpecial))) return false
  if(p.rotation!==undefined){
    const r=p.rotation
    if(!plain(r)||!p.temp||p.daySpecial||!p.special||typeof r.listed!=='boolean'||
      (r.through!==g.day&&r.through!==seasonEnd(g.day))||
      (g.phase==='report'&&r.through===g.day))return false
  }
  if (!integer(p.sold) || !integer(p.stock,0,p.temp ? 0 : MAX_AMOUNT) ||
      !integer(p.bakedDay,0,p.category === 'bakery' ? g.day : 0) ||
      !integer(p.refill,0,p.temp ? 0 : p.category === 'merch' ? 100 : 4)) return false
  if (!validPour(p) || !validEdition(p.category,p.edition)) return false
  if (p.printed!==undefined&&(p.category!=='merch'||!validProof(p.printed)))return false
  const recipe = designProduct(p)
  if ((p.milk ?? 'whole') !== recipe.milk || (p.decaf ?? false) !== recipe.decaf) return false
  return p.cost === recipe.cost && p.suggested === recipe.suggested && sameAmounts(p.ingredients,recipe.ingredients)
}

function validPantry(g: Game): boolean {
  if (!plain(g.inventory) || Object.keys(g.inventory).length !== stockIds.length ||
      typeof g.autoRestock !== 'boolean') return false
  for (const i of ingredients) {
    const stock = g.inventory[i.id]
    if (!plain(stock) || !integer(stock.qty) || !integer(stock.par,0,i.pack * 10) ||
        (stock.parDay!==undefined&&!integer(stock.parDay,1,g.day)) ||
        !Array.isArray(stock.lots) || stock.lots.length > Math.max(1,i.shelfLife)) return false
    let qty = 0, expiry = 0
    for (const lot of stock.lots) {
      if (!plain(lot) || !integer(lot.qty,1)) return false
      if (i.shelfLife ? !integer(lot.expires,g.day+1,g.day+i.shelfLife) || lot.expires <= expiry : lot.expires !== 0) return false
      qty += lot.qty
      expiry = lot.expires
    }
    if (qty !== stock.qty) return false
  }
  if (!plain(g.equipment) || typeof g.autoService !== 'boolean' ||
      Object.keys(g.equipment).length !== equipmentCatalog.length || !equipmentCatalog.every(spec => {
    const machine = g.equipment[spec.id]
    return plain(machine) && integer(machine.level,0,spec.levels.length-1) && numeric(machine.condition,0,100)
  })) return false
  const dawn = g.dawnBake
  if (dawn !== undefined && (
    g.phase !== 'planning' || !plain(dawn) || !integer(dawn.bench,1,DAWN_MINUTES) ||
    !Array.isArray(dawn.loads) || !dawn.loads.length || dawn.loads.length > dawn.bench ||
    !dawn.loads.every(job => plain(job) && integer(job.trays,1,4) && numeric(job.from,1,DAWN_MINUTES) &&
      numeric(job.until,job.from+1,DAWN_MINUTES+55)) ||
    dawn.loads.some(job => dawn.loads.reduce((n,j) => n+(j.from<=job.from && j.until>job.from ? j.trays : 0),0) > ovenCapacity(g))
  )) return false
  return Array.isArray(g.batches) && g.batches.length <= ovenCapacity(g) && g.batches.every(batch =>
    plain(batch) && g.products.some(p => p.id === batch.productId && p.category === 'bakery') &&
    integer(batch.qty, BATCH_SIZE, BATCH_SIZE*4) && batch.qty % BATCH_SIZE === 0 &&
    numeric(batch.readyAt,g.openHour*60,g.closeHour*60) &&
    (batch.startedAt === undefined || (numeric(batch.startedAt,g.openHour*60-DAWN_MINUTES,g.time) &&
      batch.startedAt < batch.readyAt && batch.supplierAt === undefined)) &&
    (batch.loadedAt === undefined || (numeric(batch.loadedAt,g.openHour*60,g.time) && batch.loadedAt < batch.readyAt)) &&
    unloadAt(g,batch) >= g.time) && g.batches.reduce((sum,b) => sum+b.qty,0) <= ovenCapacity(g)*BATCH_SIZE
}

const knownStaff=(id:string)=>employees.some(e=>e.id===id)
const request=(s:string)=>['','Oat milk','Decaf','Half sweet','Light ice','Extra hot','Extra shot'].includes(s)
function testedRecipe(g:Game,id:string,station:'espresso'|'prep'){
  if(!productId(g,id))return false
  // Recipes may since have been retired. Historic custom ids are never reused.
  const recipe=g.products.find(p=>p.id===id)
  if(recipe)return !!recipe.temp&&drinkStation(recipe)===station
  if(!starterIds.has(id))return true
  const base=bases.find(b=>b.temps.some(t=>t&&b.id+'-'+t===id))
  return !!base&&drinkStation({category:base.category,base:base.id})===station
}
function validReferral(g:Game,l:Ledger){
  const q=l.referral
  if(q===undefined)return true
  if(!plain(q)||!knownStaff(q.id)||!productId(g,q.product)||l.day<6||l.relief)return false
  const current=l.day===g.day
  if(current&&g.preorder)return false
  if(q.declined!==undefined)return q.declined===true&&q.ticket===undefined&&q.paid===undefined&&q.rating===undefined
  if(current&&g.phase==='planning')return q.ticket===undefined&&q.paid===undefined&&q.rating===undefined
  if(!q.ticket||!sequenceId(q.ticket,'order-',g.sequence))return false
  if(q.paid===undefined)return q.rating===undefined&&current&&(g.phase==='open'||g.phase==='closing')
  if(!dollars(q.paid,0,l.sales))return false
  return q.paid===0?q.rating===undefined:integer(q.rating!,1,5)&&(l.byProduct?.[q.product]??0)>=3
}

function validLeave(g:Game,l:Ledger){
  const sick=l.sick
  if(sick===undefined)return true
  if(!plain(sick)||l.relief||l.day<4||!knownStaff(sick.id)||!numeric(sick.at,MIN_HOUR*60,MAX_HOUR*60-90)||
    !integer(sick.until)||!integer(sick.until/60,Math.ceil((sick.at+90)/60),Math.min(Math.floor(sick.at/60)+10,MAX_HOUR)))return false
  const sub=sick.relief
  if(sub!==undefined){
    if(!plain(sub)||sub.id===sick.id||!knownStaff(sub.id)||sub.start!==travel(sick.at))return false
    const candidate=employees.find(e=>e.id===sub.id)!
    if(sub.paid!==reliefPay(candidate.wage,sub.start,sick.until)||l.wages<sub.paid)return false
  }
  if(l.day!==g.day||g.phase==='report')return true
  const employee=g.staff.find(e=>e.id===sick.id)
  return g.phase!=='planning'&&sick.at<=g.time&&!!employee?.hired&&!resting(g,employee)&&
    employee.startHour*60<=sick.at&&employee.endHour*60===sick.until&&
    (!sub||g.staff.some(e=>e.id===sub.id&&!e.hired))
}

function validCover(g:Game,l:Ledger){
  const r=l.relief
  if(r===undefined)return true
  if(!plain(r)||l.day<5||!knownStaff(r.id)||!integer(r.story,0,2)||typeof r.late!=='boolean'||
    !integer(r.start,MIN_HOUR,MAX_HOUR-2)||!integer(r.end,r.start+2,Math.min(MAX_HOUR,r.start+3)))return false
  if(r.keep!==undefined)return r.keep===true&&!r.cover
  const c=r.cover
  if(c!==undefined&&(!plain(c)||!knownStaff(c.id)||r.id===c.id||c.trial!==undefined&&c.trial!==true||
    !integer(c.start,MIN_HOUR,MAX_HOUR-1)||!integer(c.end,c.start+1,Math.min(MAX_HOUR,c.start+10))))return false
  // Final payroll has already put both workers back on their usual shifts.
  if(l.day!==g.day||g.phase==='report')return true
  const e=g.staff.find(p=>p.id===r.id)
  if(!e?.hired||resting(g,e)||e.extended||r.start<g.openHour||r.end>g.closeHour||
      (r.late?e.startHour!==r.end:e.endHour!==r.start))return false
  const hours=e.endHour-e.startHour+r.end-r.start
  if(hours<8||hours>10||r.end-r.start!==(hours===10?3:2))return false
  if(!c)return true
  const sub=g.staff.find(p=>p.id===c.id)
  if(!sub?.hired||resting(g,sub)||sub.extended||c.start<g.openHour||c.end>g.closeHour)return false
  if(c.trial)return !sub.learning&&!l.lessons?.[c.id]&&sub.startHour===r.start&&sub.endHour===r.end
  return sub.startHour===Math.min(c.start,r.start)&&sub.endHour===Math.max(c.end,r.end)&&
    integer(sub.endHour-sub.startHour-(c.end-c.start),1,r.end-r.start)
}

function validHour(g:Game,l:Ledger){
  const h=l.featured
  if(h===undefined)return true
  if(!plain(h)||h.slot!==undefined&&!integer(h.slot,1,501)||!integer(h.start/60,MIN_HOUR,MAX_HOUR-1)||h.end!==h.start+60||
    h.unavailable!==undefined&&!integer(h.unavailable,0,l.lost)||
    h.scale!==undefined&&!numeric(h.scale,.05,8)||
    (h.wave?(!plain(h.wave)||!numeric(h.wave.from,h.start,h.end)||!integer(h.wave.slot,1,501)||
      !numeric(h.wave.rate,0,500)||!numeric(h.boost!,0,500)):h.wave!==undefined||h.boost!==undefined)||
    !numeric(h.expected,1,500)||!integer(h.served,0,l.served)||!integer(h.lost,0,l.lost)||
    !dollars(h.sales,0,l.sales)||!integer(h.taken,0,10000)||!integer(h.owner,0,h.taken)||
    h.soloCover!==undefined&&(typeof h.soloCover!=='boolean'||h.taken<=h.owner||h.taken<2)||
    h.personal!==undefined&&!integer(h.personal,0,h.owner)||
    !numeric(h.wait,0,h.owner*160)||!integer(h.handoffs,0,h.owner)||
    !numeric(h.hold,0,h.handoffs*160)||!integer(h.handmade,0,h.handoffs)||!numeric(h.skill,0,h.handmade)||
    h.simulated!==undefined&&(h.simulated!==true||h.extended!==undefined)||
    h.extended!==undefined&&h.extended!==true)return false
  const focus=h.focus
  if(focus!==undefined&&(!plain(focus)||focus.role!=='specials'&&focus.role!=='requests'||
    !integer(focus.taken,0,h.taken)||!integer(focus.owner,0,Math.min(focus.taken,h.personal??0))||
    focus.taken-focus.owner>h.taken-h.owner||!integer(focus.passed,0,h.taken+l.lost+8)||
    !numeric(focus.passWait,0,focus.passed*10.5)))return false
  if(l.day!==g.day)return true
  if(g.phase==='planning'||g.pace==='day'&&g.closeHour!==g.openHour+1||h.start!==g.openHour*60||h.end>g.closeHour*60)return false
  if(h.soloCover!==undefined&&(h.extended||g.time<h.end))return false
  if(h.simulated)return g.phase==='report'&&g.time>=g.closeHour*60
  if(h.extended)return g.time>=h.end
  return g.phase!=='open'||g.time<=h.end
}

function validOwnerShift(g:Game,l:Ledger){
  const shift=l.ownerShift
  if(shift===undefined)return true
  if(!plain(shift)||!integer(shift.from/60,MIN_HOUR,MAX_HOUR-1)||
    !numeric(shift.until,shift.from,MAX_HOUR*60+100))return false
  const elapsed=Math.round(shift.until-shift.from)
  if(!integer(shift.solo,0,elapsed)||!integer(shift.work,shift.solo,elapsed))return false
  return l.day<g.day||g.phase==='report'&&shift.from===g.openHour*60&&shift.until===g.time
}

function validStockFlow(g:Game,l:Ledger){
  const flow=l.stockFlow
  if(flow===undefined)return true
  if(!plain(flow)||!plain(flow.used)||
    !Object.entries(flow.used).every(([id,n])=>stockIds.includes(id)&&integer(n,1)))return false
  const {expired}=flow
  if(expired===undefined)return !l.wasteAtClose?.pantry
  return (l.day<g.day||g.phase==='report')&&plain(expired)&&
    Object.entries(expired).every(([id,n])=>ingredients.some(i=>i.id===id&&i.shelfLife)&&integer(n,1))&&
    (!l.wasteAtClose||ingredientCost(expired)===l.wasteAtClose.pantry)
}

function validLateMinutes(g:Game,l:Ledger){
  if(l.lateMinutes===undefined)return true
  const current=l.day===g.day&&g.phase!=='report'
  if(!plain(l.lateMinutes)||current&&g.phase==='planning')return false
  const sub=l.sick?.relief
  const ids=Object.keys(l.lateMinutes)
  if(!ids.length||ids.filter(id=>id!==sub?.id).length>MAX_STAFF)return false
  let paid=sub?.paid??0
  for(const [id,n] of Object.entries(l.lateMinutes)){
    const person=g.staff.find(e=>e.id===id)
    if(!person||id===l.sick?.id||!numeric(n,Number.MIN_VALUE,24*60))return false
    if(current){
      if(!(onRota(g,person)||id===sub?.id)||n>g.time-shiftEnd(g,person))return false
    }else if(l.hours&&!l.hours[id])return false
    paid+=cents(n/60*person.wage)
  }
  return cents(paid+(l.weekPremium??0))<=l.wages
}

function validLedger(g: Game, l: Ledger, day: number): boolean {
  return plain(l) && l.day === day && validStockFlow(g,l) && validOwnerShift(g,l) && validHour(g,l) && validReferral(g,l) && validCover(g,l) && validLeave(g,l) && integer(l.served,0,10000) && integer(l.lost,0,10000) &&
    (l.power===undefined||dollars(l.power,.01,Math.min(l.other,(MAX_HOUR-MIN_HOUR-includedHours)*utilityRate))&&
      (day<g.day||g.phase==='report'&&l.power===utilities(g)))&&
    (l.lastCall===undefined||numeric(l.lastCall,MIN_HOUR*60,MAX_HOUR*60)&&
      (day<g.day||(g.phase==='closing'||g.phase==='report')&&l.lastCall>=g.openHour*60&&l.lastCall<=Math.min(g.time,g.closeHour*60)))&&
    validLateMinutes(g,l)&&
    (l.weekPremium===undefined||(day<g.day||g.phase==='report')&&dollars(l.weekPremium,.01,l.wages))&&
    (l.hours===undefined||plain(l.hours)&&(day<g.day||g.phase==='report')&&
      Object.keys(l.hours).filter(id=>id!==l.sick?.relief?.id).length<=MAX_STAFF&&
      Object.entries(l.hours).every(([id,h])=>knownStaff(id)&&numeric(h,.25,10)&&integer(h*4)))&&
    (l.byEmployee===undefined||plain(l.byEmployee)&&
      Object.entries(l.byEmployee).every(([id,n])=>employees.some(e=>e.id===id)&&integer(n,1,l.served))&&
      Object.values(l.byEmployee).reduce((a,b)=>a+b,0)<=l.served)&&
    (l.checkouts===undefined||plain(l.checkouts)&&
      Object.entries(l.checkouts).every(([id,n])=>knownStaff(id)&&integer(n,1,l.served))&&
      Object.values(l.checkouts).reduce((a,b)=>a+b,0)<=l.served)&&
    (l.lessons===undefined||plain(l.lessons)&&
      Object.entries(l.lessons).every(([id,n])=>knownStaff(id)&&plain(n)&&skills.includes(n.skill)&&
        integer(n.served,0,Math.min(practiceLimit,l.byEmployee?l.byEmployee[id]??0:l.served))&&
        integer(n.demonstrations,0,Math.min(demoLimit,n.served))&&
        (n.observed===undefined||n.observed===true&&!n.finished&&n.served<practiceLimit&&n.demonstrations<demoLimit)&&
        (n.finished===undefined||n.finished===true&&n.served>0)&&
        (n.teacher===undefined?!n.observed&&!n.demonstrations:
          !!(n.observed||n.demonstrations)&&n.teacher!==id&&(n.teacher==='player'||knownStaff(n.teacher)))&&
        (n.served>0||!!n.observed))&&
      Object.values(l.lessons).reduce((sum,n)=>sum+n.served,0)<=l.served)&&
    (l.welcomes===undefined||plain(l.welcomes)&&
      Object.entries(l.welcomes).every(([id,n])=>knownStaff(id)&&plain(n)&&knownCustomer(n.customer)&&
        ['usual','switch','check'].includes(n.kind)&&named(n.drink,32)&&request(n.modifier)&&
        integer(n.count,1,l.byEmployee?(l.byEmployee[id]??0)+(l.checkouts?.[id]??0):l.served))&&
      Object.values(l.welcomes).reduce((a,n)=>a+n.count,0)<=l.served)&&
    (l.dining===undefined || plain(l.dining) && integer(l.dining.here,0,l.served) &&
      integer(l.dining.away,0,l.served-l.dining.here) && integer(l.dining.cups,0,l.dining.away*3) &&
      integer(l.dining.ceramics,0,l.dining.here*3)) &&
    [l.sales,l.tips,l.wages,l.rent,l.supplies,l.advertising,l.other,l.waste,l.costOfGoods].every(n => dollars(n)) &&
    (l.staffTips===undefined||plain(l.staffTips)&&
      Object.entries(l.staffTips).every(([id,n])=>l.served>0&&employees.some(e=>e.id===id)&&dollars(n,.01)&&
        (l.byEmployee===undefined||!!l.byEmployee[id]||!!l.checkouts?.[id]))&&
      // Staff earn up to 20%, rounded separately for each sale.
      teamTips(l)<=cents(.2*l.sales+.005*l.served))&&
    (l.creditChange === undefined || dollars(l.creditChange,-MAX_LOAN,MAX_LOAN)) &&
    (l.supplierDrawn === undefined || dollars(l.supplierDrawn)) &&
    (l.supplierPaid === undefined || dollars(l.supplierPaid)) &&
    (l.tasting===undefined||plain(l.tasting)&&dollars(l.tasting.cost,.01,l.waste)&&integer(l.tasting.cups,1)&&
      [l.tasting.espresso,l.tasting.prep].filter(id=>id!==undefined).length<=l.tasting.cups&&
      (l.tasting.espresso===undefined||testedRecipe(g,l.tasting.espresso,'espresso'))&&
      (l.tasting.prep===undefined||testedRecipe(g,l.tasting.prep,'prep')&&l.tasting.prep!==l.tasting.espresso))&&
    (l.wasteAtClose === undefined || (plain(l.wasteAtClose) && dollars(l.wasteAtClose.bakery) &&
      dollars(l.wasteAtClose.pantry) && cents(l.wasteAtClose.bakery + l.wasteAtClose.pantry + (l.tasting?.cost??0)) <= l.waste)) &&
    dollars(l.improvements,-MAX_AMOUNT) && Array.isArray(l.ratings) && l.ratings.length === l.served &&
    l.ratings.every(n => integer(n,1,5)) && plain(l.byProduct) &&
    plain(l.productNames) && plain(l.lostByReason) &&
    Object.keys(l.productNames).length === Object.keys(l.byProduct).length &&
    Object.entries(l.byProduct).every(([id,count]) => productId(g,id) && integer(count,1) && named(l.productNames[id],32)) &&
    (l.stockMisses===undefined||plain(l.stockMisses)&&
      Object.entries(l.stockMisses).every(([id,n])=>stockIds.includes(id)&&integer(n,1,l.lost))&&
      (l.stockMisses.cups??0)<=(l.lostByReason['No cups']??0)&&
      Object.entries(l.stockMisses).reduce((n,[id,count])=>n+(id==='cups'?0:count),0)<=(l.lostByReason['Sold out']??0))&&
    Object.entries(l.lostByReason).every(([reason,count]) => lossReasons.some(r => r === reason) && integer(count,1)) &&
    Object.values(l.lostByReason).reduce((sum,n) => sum+n, 0) === l.lost
}

function reconcilesSupplierDebt(g: Game): boolean {
  if (g.supplierDebt !== undefined && !dollars(g.supplierDebt)) return false
  let balance = 0
  // The report is a snapshot of today's ledger, also present in history.
  for (let i = 0; i < g.day; i++) {
    const line = i === g.day - 1 ? g.today : g.history[i]
    balance = cents(balance + (line.supplierDrawn ?? 0) - (line.supplierPaid ?? 0))
    if (balance < 0) return false
  }
  if (g.phase === 'report') {
    const last = g.history.at(-1)!
    if (last.supplierDrawn !== g.today.supplierDrawn || last.supplierPaid !== g.today.supplierPaid) return false
  }
  return balance === (g.supplierDebt ?? 0)
}

function validBusiness(g: Game): boolean {
  if (g.ownerFocus!==undefined && !validFocus(g.ownerFocus)) return false
  const d = g.decor
  if (!plain(d) || !Array.isArray(d.layout) || d.layout.length !== LAYOUT_ROWS*LAYOUT_COLUMNS ||
      !d.layout.every(id => id === null || decorCatalog.some(f => f.id === id)) ||
      (d.design !== undefined && !validDesign(d.design)) ||
      (d.pieces !== undefined && !validPieces(d.pieces,d.layout)) ||
      !Array.isArray(d.unlocked) || !distinct(d.unlocked) || !d.unlocked.includes(d.theme) ||
      !d.unlocked.includes('oak') || !d.unlocked.every(id => themes.some(t => t.id === id))) return false
  if (!Array.isArray(g.staff) || g.staff.length !== employees.length || !g.staff.every(e => {
    if (!plain(e)) return false
    const applicant = employees.find(a => a.id === e.id)
    if(e.daysOff!==undefined&&(!e.hired||!Array.isArray(e.daysOff)||e.daysOff.length>7||
      !e.daysOff.every((day,i,days)=>integer(day,0,6)&&(!i||days[i-1]<day))))return false
    if(resting(g,e)&&(e.extended||g.today?.lessons?.[e.id]||g.today?.byEmployee?.[e.id]||g.today?.checkouts?.[e.id]||g.today?.hours?.[e.id]))return false
    if(e.practice!==undefined&&(!plain(e.practice)||
      !Object.entries(e.practice).every(([key,n])=>skills.includes(key as Skill)&&integer(n,1,signOff))))return false
    if(e.learning!==undefined&&(!skills.includes(e.learning)||!e.hired||e.practice?.[e.learning]===signOff))return false
    const current=g.today?.lessons?.[e.id]
    if(current&&(!e.hired||(current.finished?
      e.learning!==undefined||e.practice?.[current.skill]!==signOff:
      e.learning!==current.skill||(e.practice?.[current.skill]??0)<current.served+current.demonstrations)))return false
    return applicant && e.name === applicant.name && e.bio === applicant.bio && e.wage === applicant.wage &&
      (e.extended===undefined||e.extended===true&&e.hired&&(g.phase==='open'||g.phase==='closing')&&
        e.endHour-e.startHour>=2&&g.time>=(e.endHour-2)*60)&&
      typeof e.hired === 'boolean' && ['barista','cashier','all-rounder'].includes(e.role) &&
      integer(e.startHour,g.openHour,g.closeHour-1) && integer(e.endHour,e.startHour+1,Math.min(e.startHour+10,g.closeHour)) &&
      integer(e.trainedDay,0,g.day) && integer(e.served) &&
      integer(e.speed,applicant.speed,100) && integer(e.hospitality,applicant.hospitality,100)
  }) || !distinct(g.staff.map(e => e.id)) || g.staff.filter(e => e.hired).length > MAX_STAFF) return false
  if (!Array.isArray(g.campaigns) || g.campaigns.length > campaigns.length || !g.campaigns.every(p =>
    plain(p) && campaigns.some(c => c.id === p.id && integer(p.untilDay,g.day,g.day+c.days-1))
  ) || !distinct(g.campaigns.map(p => p.id))) return false
  return dollars(g.money,-MAX_AMOUNT) && dollars(g.budget,0,99999) && dollars(g.loan,0,MAX_LOAN) &&
    numeric(g.reputation,1,5) && validLedger(g,g.today,g.day) && Array.isArray(g.history) &&
    g.history.length === g.day - (g.phase === 'report' ? 0 : 1) &&
    g.history.every((l,i) => validLedger(g,l,i+1)) && reconcilesSupplierDebt(g)
}

function validCompanions(q:Pick<Order,'companions'|'party'|'portrait'>){
  const ids=q.companions
  return ids===undefined||Array.isArray(ids)&&ids.length===q.party-1&&ids.length>0&&
    ids.every(id=>integer(id,0,15))&&distinct([q.portrait,...ids])
}

function validTicket(g: Game, o: Order): boolean {
  if (!plain(o) || !validIntent(o) ||
      (o.substitute!==undefined&&(o.substitute!==true||!o.regular||o.preorder||!g.visits?.[o.customer])) ||
      (o.passed!==undefined && (o.passed!==true || o.status!=='waiting')) || (o.takeaway ? o.companions!==undefined : !validCompanions(o)) ||
      (o.reply===undefined)!==(o.answer===undefined) ||
      (o.answer!==undefined&&!named(o.answer,200)) ||
      (o.engaged!==undefined&&(o.engaged!==true||o.reply!=='chat')) ||
      (o.topic!==undefined&&!o.engaged) || (o.activity!==undefined&&!activities.includes(o.activity)) ||
      (o.tableLimit!==undefined&&![0,45,90].includes(o.tableLimit)) || !sequenceId(o.id,'order-',g.sequence) || !integer(o.portrait,0,15) ||
      !knownCustomer(o.customer,o.portrait) || !knownPersona(o.persona) || !named(o.quote,256) ||
      typeof o.regular !== 'boolean' || typeof o.takeaway !== 'boolean' || !integer(o.party,1,3) ||
      !numeric(o.arrivedAt,g.openHour*60,g.time) || !numeric(o.patience,1,100) || !numeric(o.duration,.1,180) ||
      !Array.isArray(o.items) || !integer(o.items.length,1,o.party+2)) return false
  const recipe: Record<string,number> = {}
  let total = 0, drinks=0
  const lines=new Set<string>(),sides=new Set<string>()
  for (const [index,item] of o.items.entries()) {
    if (!plain(item) || !named(item.name,32) || !dollars(item.price,.5,99.99) ||
        !integer(item.qty,1,o.party) || (item.modifier!==undefined&&(!index||!item.modifier))) return false
    const p = g.products.find(p => p.id === item.productId)
    if (!p) return false
    if(!index&&o.concern&&!fitsDrink(o.concern,p.base,p.temp))return false
    const modifier=lineRequest(o,index)
    if(p.temp){
      if(sides.size||!accepts(p,modifier))return false
      const key=p.id+'/'+modifier
      if(lines.has(key))return false
      lines.add(key)
      merge(recipe,portionsFor(p,modifier,item.qty))
      drinks+=item.qty
    }else{
      if(modifier!==''||(!index&&item.qty!==o.party)||sides.has(p.category))return false
      sides.add(p.category)
    }
    total += item.qty * (item.price+upcharge(modifier))
  }
  if(o.cupAt!==undefined&&(!drinks||o.remedy==='remake'||o.status!=='ready'&&o.status!=='packed'||
    !numeric(o.cupAt,o.startedAt,o.readyAt)||o.readyAt-o.cupAt<=.25))return false
  if(drinks&&drinks!==o.party)return false
  if(o.mealLeft!==undefined&&(!drinks||o.takeaway||!mealBudget(o.mealLeft,o.party)))return false
  if(drinks&&o.takeaway)recipe.cups=drinks
  if(o.pickupAt!==undefined){
    const item=o.items[0],p=g.products.find(p=>p.id===item.productId)
    if(!integer(o.pickupAt,Math.ceil(o.arrivedAt),Math.min(g.closeHour*60,o.arrivedAt+19))||
      o.pickupAt%5||!o.takeaway||o.party!==3||o.items.length!==1||item.qty!==3||
      !p||!['bakery','merch','matcha'].includes(p.category)||o.modifier||o.paid!==undefined||
      o.preorder||o.till||o.missedCall||o.checkoutAt!==undefined||o.passed||
      o.status==='ready'&&onTheWay(g,o))return false
  }
  if(o.status==='packed'&&(!onTheWay(g,o)||o.readyAt!==o.startedAt+o.duration))return false
  if(o.preorder!==undefined){
    const plan=g.preorder,item=o.items[0]
    if(o.preorder!==true||!plan||!o.regular||o.customer!==plan.customer||!o.takeaway||
      o.party!==3||o.items.length!==1||o.arrivedAt!==g.openHour*60||
      item.productId!==plan.productId||item.name!==plan.name||item.price!==plan.price||o.modifier!==plan.modifier)return false
  }
  if (cents(total) !== o.total || !sameAmounts(o.ingredients,recipe)) return false
  if(o.missedCall!==undefined&&(o.missedCall!==true||o.status!=='ready'||o.remedy||o.concern||
    !drinks||o.preorder||o.patience===60))return false
  if(o.calledBackAt!==undefined&&(!o.missedCall||!numeric(o.calledBackAt,o.readyAt,g.time)))return false
  if(o.till!==undefined){
    const pay=o.checkoutAt??o.paidAt
    if(!plain(o.till)||!drinks||o.preorder||o.batchAt!==undefined||!pay||
      !numeric(o.till.start,o.arrivedAt,g.time)||!numeric(pay,o.till.start+.1,o.till.start+2)||
      !g.staff.some(e=>e.id===o.till!.id&&scheduled(g,e,o.till!.start)&&scheduled(g,e,pay-1e-6)&&
        (e.role==='cashier'||!g.staff.some(other=>other!==e&&scheduled(g,other,o.till!.start)))))return false
  }
  if(o.checkoutAt!==undefined&&(o.status!=='waiting'||o.paid!==undefined||o.passed||
    !numeric(o.checkoutAt,g.time,g.time+22)))return false
  if(o.ownerPrep!==undefined&&(o.ownerPrep!==true||o.till||o.status!=='waiting'||
    o.checkoutAt===undefined&&o.paid===undefined))return false
  if(o.batchAt!==undefined&&(o.status!=='waiting'||(o.paid===undefined&&o.checkoutAt===undefined)||
    !numeric(o.batchAt,o.checkoutAt??g.time,g.time+22)))return false
  if(o.paid===undefined?o.paidAt!==undefined:
    o.paid!==o.total||o.paidAt===undefined||!numeric(o.paidAt,o.arrivedAt,o.status==='waiting'?g.time:o.startedAt)||o.passed)return false
  if(o.concern&&(!Object.keys(recipe).length||o.status==='waiting'||
      o.status==='making'&&o.remedy!=='remake'&&o.precision===null||o.remedy==='remake'&&o.precision!==null))return false
  if (o.status === 'waiting') return o.assigned === null && o.precision === null && o.startedAt === 0 && o.readyAt === 0
  if (!numeric(o.startedAt,o.arrivedAt,g.time)) return false
  if (o.status === 'ready'||o.status==='packed') return numeric(o.readyAt,o.startedAt,g.time) &&
    (o.assigned==='player'?(o.precision===null||numeric(o.precision,0,1)):
      o.precision===null&&(o.paid!==undefined||o.pickupAt!==undefined)&&o.readyAt===o.startedAt+o.duration&&
      g.staff.some(e=>e.id===o.assigned&&(scheduled(g,e,o.startedAt)||o.remedy==='remake'&&
        !resting(g,e)&&(e.hired||g.today.sick?.relief?.id===e.id))))
  return o.status === 'making' && (o.precision===null||o.assigned==='player'&&!!o.bar&&numeric(o.precision,0,1)) && o.readyAt === o.startedAt + o.duration &&
    o.readyAt >= g.time && (o.assigned === 'player' || g.staff.some(e => e.id === o.assigned &&
      !resting(g,e)&&g.today.sick?.id!==e.id&&(e.hired||scheduled(g,e,o.startedAt)||o.remedy==='remake'&&g.today.sick?.relief?.id===e.id&&o.startedAt>=g.today.sick.relief.start)))
}

function validIntent(v:Order|Visit){
  return (v.concern===undefined?v.remedy===undefined:
    validConcern(v.concern)&&(v.remedy===undefined||v.remedy==='credit'||v.remedy==='remake')) &&
    (v.topic===undefined||integer(v.topic,0,threads.Neighbor.length-1)) && (v.wantsSeat===undefined||typeof v.wantsSeat==='boolean') &&
    (v.reply===undefined||['chat','confirm','quick'].includes(v.reply))
}

function validVisit(g:Game,v:Visit,count:number):boolean{
  if(!plain(v)||!validIntent(v)||!integer(v.day,1,g.day)||!productId(g,v.favorite)||!integer(v.rating,1,5))return false
  if(v.habit!==undefined){
    const h=v.habit
    if(!plain(h)||count<2||!v.base||!h.temp||h.day>v.day||
      Object.keys(h).some(k=>!['day','favorite','itemName','base','temp','modifier','persona','party','takeaway','wantsSeat','oat','decaf','round'].includes(k))||
      !validVisit(g,{...h,rating:v.rating},1))return false
  }
  if(v.hosts!==undefined&&(!plain(v.hosts)||
    !Object.entries(v.hosts).every(([id,h])=>knownStaff(id)&&plain(h)&&integer(h.day,1,v.day)&&
      productId(g,h.item)&&integer(h.meetings,1,count)&&request(h.modifier)&&(h.check===undefined||h.check===true))||
    Object.values(v.hosts).reduce((a,h)=>a+h.meetings,0)>count))return false
  if(v.conversations!==undefined&&!integer(v.conversations,1,count))return false
  if(v.topicAs!==undefined&&(!v.persona||v.topic===undefined||!knownPersona(v.topicAs)))return false
  if(v.concern&&!fitsDrink(v.concern,v.base,v.temp))return false
  if(v.round!==undefined&&(!v.temp||!v.party||v.party<2||!Array.isArray(v.round)||v.round.length!==v.party-1||
      !v.round.every(c=>plain(c)&&productId(g,c.favorite)&&named(c.itemName,32)&&
        (c.oat===undefined||c.oat===true&&!starterIds.has(c.favorite)&&c.modifier!=='Oat milk')&&
        (c.decaf===undefined||c.decaf===true&&!starterIds.has(c.favorite)&&!['Extra shot','Decaf'].includes(c.modifier))&&
        (c.temp==='hot'||c.temp==='iced')&&bases.some(b=>b.id===c.base&&b.temps.includes(c.temp))&&
        (!starterIds.has(c.favorite)||c.favorite===c.base+'-'+c.temp)&&request(c.modifier))))return false
  if(v.base===undefined)return [v.itemName,v.temp,v.persona,v.party,v.takeaway,v.modifier,v.oat,v.decaf]
    .every(field=>field===undefined)
  const base=bases.find(b=>b.id===v.base)
  if(!base||v.temp===undefined||!base.temps.includes(v.temp)||!v.itemName||!named(v.itemName,32)||
      !v.persona||!knownPersona(v.persona)||!v.party||!integer(v.party,1,3)||
      typeof v.takeaway!=='boolean'||typeof v.modifier!=='string'||
      typeof v.oat!=='boolean'||typeof v.decaf!=='boolean')return false
  if(starterIds.has(v.favorite)&&v.favorite!==v.base+(v.temp?'-'+v.temp:''))return false
  // Preferences persist even when the latest purchase is food or retail.
  if(!v.temp)return !v.modifier
  switch(v.modifier){
    case '': case 'Half sweet': return true
    case 'Light ice': return v.temp==='iced'
    case 'Extra hot': return v.temp==='hot'
    case 'Decaf': return v.decaf
    case 'Oat milk': return v.oat
    case 'Extra shot': return !v.decaf
    default: return false
  }
}

function validPreorder(g:Game){
  const plan=g.preorder
  if(plan===undefined)return true
  if(!plain(plan)||!named(plan.name,32)||!named(plan.customer,32)||!walkInName(plan.customer)||
    !dollars(plan.price,.5,99.99)||!integer(plan.until,g.day,g.day+2)||plan.until%7!==5||
    (g.day===plan.until&&g.phase==='report'))return false
  const p=g.products.find(p=>p.id===plan.productId)
  const v=g.visits[plan.customer]
  if(!p?.temp||!v?.persona||g.regulars[plan.customer]<2||v.favorite!==plan.productId||
    plan.price>p.suggested*1.2||typeof plan.modifier!=='string'||returningChoice(p,v)!==plan.modifier)return false
  return g.orders.some(o=>o.preorder)||v.day===(g.phase==='planning'?g.day-1:g.day)
}

function validService(g: Game): boolean {
  if(g.tillFreeAt!==undefined&&(!['open','closing'].includes(g.phase)||
    !numeric(g.tillFreeAt,g.openHour*60,g.time+5)))return false
  if (!Array.isArray(g.orders) || g.orders.length > 8 || !g.orders.every(o => validTicket(g,o)) ||
      !distinct(g.orders.map(o => o.id)) || !distinct(g.orders.map(o => o.customer)) ||
      g.orders.filter(o=>o.till&&o.checkoutAt!==undefined).length>1||
      !distinct(g.orders.flatMap(o=>o.status==='making'&&o.assigned!=='player'?[o.assigned]:
        o.till&&o.checkoutAt!==undefined?[o.till.id]:[])) || !validBar(g)) return false
  if (!Array.isArray(g.guests) || g.guests.length > 48 || !g.guests.every(s =>
    plain(s) && validCheckIn(s) && validCompanions(s) && (s.lowVoices===undefined||s.lowVoices===true&&s.attention?.kind==='volume'&&s.activity==='chat') &&
    (s.activity===undefined||activities.includes(s.activity)) &&
    (s.since===undefined||numeric(s.since,g.openHour*60,g.time)) &&
    (s.mealLeft===undefined||mealBudget(s.mealLeft,s.party)) &&
    (s.gift===undefined||validGift(s.gift,s.party)) &&
    (s.pastry===undefined?s.portions===undefined:
      productId(g,s.pastry)&&s.portions!==undefined&&integer(s.portions,1,s.party)&&
      (!starterIds.has(s.pastry)||bases.some(b=>b.id===s.pastry&&b.category==='bakery'))) &&
    (s.noiseAt===undefined||!s.shortened&&(s.activity==='read'||s.activity==='laptop')&&
      numeric(s.noiseAt,g.time,Math.min(g.time+7.5,s.until))) &&
    (s.shortened===undefined||typeof s.shortened==='boolean') && named(s.customer,32) && integer(s.portrait,0,15) && integer(s.party,1,4) && numeric(s.until,g.time,g.time+180)
  ) || occupied(g) > seats(g) || !validReservations(g) ||
    !distinct([...g.orders,...g.guests].map(q=>q.customer))) return false
  if (!plain(g.regulars) || !plain(g.visits) || Object.keys(g.regulars).length !== Object.keys(g.visits).length ||
      !Object.entries(g.visits).every(([name, v]) => knownCustomer(name) && integer(g.regulars[name],1) &&
        validVisit(g,v,g.regulars[name]))||!validPreorder(g)) return false
  const rated=new Set<number>()
  for(const q of g.guests){
    const i=q.ratingIndex
    if(i===undefined){
      if(q.feedback!==undefined)return false
      continue
    }
    if(!integer(i,0,g.today.ratings.length-1)||rated.has(i)||
      (q.feedback!==undefined&&!named(q.feedback,180)))return false
    const v=g.visits[q.customer]
    if(!v||v.takeaway||v.day!==g.day||v.rating!==g.today.ratings[i])return false
    rated.add(i)
  }
  // A pending tray must begin at a real ingredient delivery. freeQty
  // below also checks that all cumulative tray allocations are covered.
  if (g.batches.some(b=>b.supplierAt!==undefined && (
    b.loadedAt!==undefined || !numeric(b.supplierAt,g.time,b.readyAt) || b.supplierAt>=b.readyAt ||
    !g.deliveries?.some(d=>d.due===b.supplierAt&&g.products.find(p=>p.id===b.productId)!.ingredients[d.id])))) return false
  return stockIds.every(id => freeQty(g,id) >= 0) && g.products.every(p => p.temp || available(g,p) >= 0)
}

export function validateGame(data: unknown): data is Game {
  if (!plain(data)) return false
  const g = data as unknown as Game
  if (g.version !== 1 || (g.pace!==undefined&&g.pace!=='hour'&&g.pace!=='day') || (g.house!==undefined && !validHouse(g.house)) || !integer(g.seed,0,0xffffffff) || !integer(g.sequence) ||
      !plain(g.brand) || !named(g.brand.name,22) || !color(g.brand.color) || !validPrint(g.brand) ||
      !['planning','open','closing','report'].includes(g.phase) || !integer(g.day,1,MAX_DAY) ||
      !integer(g.openHour,MIN_HOUR,MAX_HOUR-1) || !integer(g.closeHour,g.openHour+1,MAX_HOUR) ||
      !numeric(g.time,g.openHour*60,g.closeHour*60+100) ||
      !['Sunny','Overcast','Rain','Heat','Cold'].includes(g.weather)) return false
  if(g.afternoon!==undefined&&(!plain(g.afternoon)||!integer(g.afternoon.seed,0,0xffffffff)||
    !integer(g.afternoon.entered)||!g.today?.featured?.extended||!['open','closing'].includes(g.phase)))return false
  if (!Array.isArray(g.products) || g.products.length > MAX_PRODUCTS || !g.products.every(p => validProduct(g,p)) ||
      !distinct(g.products.map(p => p.id)) || !distinct(g.products.map(p => p.name.toLowerCase())) ||
      g.products.filter(p=>p.rotation).length>1 || g.products.filter(p=>p.spotlight).length>1 ||
      g.products.filter(p => p.special).length > MAX_SPECIALS || !validPantry(g) || !validBusiness(g) || !validDeliveries(g) || !validService(g)) return false
  const recommendation=g.today.referral
  if(recommendation?.ticket){
    const o=g.orders.find(order=>order.id===recommendation.ticket)
    if(recommendation.paid===undefined?(!o||o.party!==3||!o.takeaway||o.preorder||
      o.arrivedAt!==g.openHour*60||o.items.length!==1||o.items[0].productId!==recommendation.product):!!o)return false
  }
  if (g.departures!==undefined && ((g.phase!=='open'&&g.phase!=='closing') ||
      !Array.isArray(g.departures) || g.departures.length>16 ||
      !g.departures.every(d=>plain(d)&&integer(d.portrait,0,15)&&numeric(d.at,g.openHour*60,g.time)) ||
      !distinct(g.departures.map(d=>d.portrait)))) return false
  if (g.approaching!==undefined && (!walkInName(g.approaching) || g.phase!=='open' ||
      g.orders.some(o=>o.customer===g.approaching) || g.guests.some(o=>o.customer===g.approaching))) return false
  if(g.walkIns!==undefined){
    if(g.phase!=='open'||!Array.isArray(g.walkIns)||g.walkIns.length>6||
      (g.walkIns.length&&!g.approaching))return false
    const busy=new Set([...g.orders,...g.guests].map(o=>o.customer))
    if(g.approaching)busy.add(g.approaching)
    for(const q of g.walkIns){
      if(!plain(q)||!numeric(q.after,.01,1440)||!walkInName(q.customer)||busy.has(q.customer)||
          !integer(q.portrait,0,15)||!knownCustomer(q.customer,q.portrait))return false
      busy.add(q.customer)
    }
  }
  const active = g.phase === 'open' || g.phase === 'closing'
  if (!active && (g.orders.length || g.guests.length)) return false
  if (!active) {
    // Every pre-opening timer belongs to one unfinished load in plan order.
    const live = g.dawnBake?.loads.filter(j => j.until > DAWN_MINUTES) ?? []
    const start = g.time - DAWN_MINUTES
    if (live.length !== g.batches.length || g.batches.some((b,i) =>
      b.loadedAt !== undefined || b.startedAt === undefined || b.qty !== live[i].trays * BATCH_SIZE ||
      cents(b.startedAt - start) !== live[i].from || cents(b.readyAt - start) !== live[i].until
    )) return false
  }
  if (g.phase === 'planning' && g.time !== g.openHour*60) return false
  if (g.phase === 'open' && (g.time >= g.closeHour*60 || g.nextArrival < g.time || g.nextIncident < g.time)) return false
  if (g.event !== null && (g.phase !== 'open' || !plain(g.event) || !matchesIncident(g.event,g))) return false
  return numeric(g.nextIncident,0,1441) && numeric(g.nextArrival,0,2500) &&
    Array.isArray(g.recentIncidents) && g.recentIncidents.length <= 5 && g.recentIncidents.every(validIncidentId) &&
    numeric(g.delay,.6,2) && numeric(g.demand,.4,8) && Array.isArray(g.log) && g.log.length <= 100 &&
    g.log.every(entry => plain(entry) && integer(entry.day,1,g.day) && numeric(entry.time,0,1500) &&
      named(entry.text,512) && ['info','sale','loss','review'].includes(entry.kind))
}
