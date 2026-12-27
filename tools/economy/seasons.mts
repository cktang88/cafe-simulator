// Compare staffing, menu and investment decisions without mounting the shop.
// node --import tsx tools/economy/seasons.mts
// SEEDS=4 DAYS=70 node --import tsx tools/economy/seasons.mts jo office busy
// HOUR=1 trades a representative hour, then checks projected profit and cash against closing.
// TARGETS=1 accepts each eligible refill target after the morning delivery.
// LOCAL=1 also verifies browser autosaves against the portable JSON file at each weekly reload.
// WEEKLY=1 JSON=1 ... emits a mean per strategy per week, including partial weeks.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {decodeSave, fresh} from '../../src/state.ts'
import {localSave} from '../../src/shiftArchive.ts'
import {
  acceptSupplierCredit, addProduct, borrow, campaigns, cashChange, chooseEvent, editProduct, fixedCosts,
  hire, launchCampaign, margin, MINUTES_PER_SECOND, nextDay, openDay, openingHelp,
  repay, schedule, serveOrder, setAutoService, setHours, setHouse, setRefill,
  startOrder, teamTips, tick, train, upgradeEquipment, validateGame,
  type Game, type House, type Role, type Station,
} from '../../src/sim/index.ts'
import {advanceMorning,openingPlan} from '../../src/sim/opening.ts'
import {atBreak,projection,simulate,startShift} from '../../src/sim/featured.ts'
import {setSuggestedPar,stockAdvice} from '../../src/sim/parAdvice.ts'
import {atRegister} from '../../src/sim/checkout.ts'
import {cents} from '../../src/sim/common.ts'
import {customerPortrait, neighborhoodIndex} from '../../src/sim/customers.ts'
import {prepareToOpen} from '../../src/sim/recovery.ts'
import {preorderPlan, supplyPreorder, cancelPreorder} from '../../src/sim/preorder.ts'

// Jo alone can cover a steady bar throughout. Owner participation, where
// specified, is Quick prep with a one-second reaction time on normal speed.
type Shift = string | [string, number, number, Role]
type Strategy = {
  crew?: Shift[]; hours?: [number,number]; owner?: boolean; price?: number
  ads?: string[]; repeats?: boolean; service?: House['service']; train?:boolean
  repair?:boolean; upgrade?:Station[]; credit?:number; menu?: (g:Game)=>void
  buffer?:boolean; pickups?: boolean; specials?: string[]
}
const ads=campaigns.map(p=>p.id)
const rush:Shift[]=['jo',['mei',7,10,'cashier']]
const pair=['jo','mei']
const trio=[...pair,'ria']
const busy:Strategy={crew:rush,ads,repeats:true,pickups:true}
const expensive:Strategy={...busy,credit:2000,upgrade:['espresso','prep','espresso','prep']}
const strategies:Record<string,Strategy>={
  jo:{}, owner:{crew:[],owner:true}, support:{crew:[['jo',7,10,'barista']],owner:true},
  duo:{crew:pair}, rush:{crew:rush}, three:{crew:trio},
  discount:{price:.8}, premium:{price:1.2}, luxury:{price:1.5},
  here:{service:'here'}, away:{service:'takeaway'},
  short:{hours:[7,10]}, long:{hours:[5,23],crew:[['jo',5,15,'barista'],['sam',15,23,'all-rounder']]},
  office:{ads:['office']}, loyalty:{ads:['loyalty']}, ads:{ads},
  repeats:{repeats:true}, feature:{specials:['latte-hot','cappuccino-hot']},
  boutique:{repeats:true,pickups:true,specials:['mug','croissant']},
  busy, buffer:{...busy,buffer:true}, tuned:{...busy,train:true}, worn:{...busy,repair:false}, upgrade:expensive,
  loan:{...busy,credit:2000}, peak:{...busy,crew:pair}, staff:{...busy,crew:trio},
  deluxe:{...busy,menu(g){
    assert.equal(addProduct(g,{base:'latte',name:'Rose oat cloud',flavor:'rose',temp:'hot',
      topping:'foam',price:6.75,milk:'oat',color:'#925446'}),null)
    assert.equal(editProduct(g,g.products.at(-1)!.id,{special:true}),null)
  }},
}
function setup(g:Game,p:Strategy){
  if(p.hours)assert.equal(setHours(g,...p.hours),null)
  for(const s of p.crew??['jo']){
    const id=typeof s==='string'?s:s[0]
    assert.equal(hire(g,id),null)
    if(typeof s!=='string')assert.equal(schedule(g,...s),null)
  }
  if(p.service)assert.equal(setHouse(g,{service:p.service}),null)
  if(p.repair===false)assert.equal(setAutoService(g,false),null)
  if(p.credit)assert.equal(borrow(g,p.credit),null)
  for(const id of p.upgrade??[])assert.equal(upgradeEquipment(g,id),null)
  if(p.repeats){
    for(const id of ['cookie','croissant'])assert.equal(setRefill(g,id,2),null)
    assert.equal(setRefill(g,'mug',8),null)
  }
  p.menu?.(g)
  if(p.price)for(const item of g.products)if(item.enabled)
    assert.equal(editProduct(g,item.id,{price:p.price*item.suggested}),null)
  for(const id of p.specials??[])assert.equal(editProduct(g,id,{special:true}),null)
}

function decisions(g:Game,p:Strategy) {
  const pickup=preorderPlan(g)
  if(pickup?.issue && supplyPreorder(g,pickup.confirmation))assert.equal(cancelPreorder(g),null)
  const help=openingHelp(g)
  if(help?.offer){
    assert.equal(acceptSupplierCredit(g,help.offer.confirmation),null)
  }else if(help?.starter)assert.equal(prepareToOpen(g,help.starter.confirmation),null)
  if(p.train)for(const e of g.staff)if(e.hired&&g.money>fixedCosts(g).total+100&&
    (e.speed!==100||e.hospitality!==100))assert.equal(train(g,e.id),null)
  for(const id of p.ads??[])if(!g.campaigns.some(c=>c.id===id)&&
     g.money>=campaigns.find(c=>c.id===id)!.cost)assert.equal(launchCampaign(g,id),null)
  if(g.day>1&&p.upgrade&&g.loan&&g.money>=fixedCosts(g).total+300)
    assert.equal(repay(g,Math.min(g.loan,g.money-fixedCosts(g).total-200)),null)
}
function trade(g:Game,p:Strategy){
  assert.equal(process.env.HOUR?startShift(g):openDay(g),null)
  let steps=0,incidents=0
  while(g.phase!=='report'){
    if(++steps>2000)throw Error('Unfinished day '+g.day)
    if(g.event){
      assert.ok(validateGame(g),'Invalid event '+g.event.id+' on day '+g.day)
      const option=g.event.options.findIndex(c=>!c.cost)
      assert.equal(chooseEvent(g,option),null)
      incidents++
    }
    if(process.env.HOUR&&atBreak(g)){
      const frozen=JSON.stringify(g)
      const forecast=projection(g)
      assert.equal(forecast.error,null)
      assert.equal(JSON.stringify(g),frozen)
      const loaded=JSON.parse(frozen)
      assert.equal(simulate(loaded),null)
      assert.equal(simulate(g),null)
      assert.deepEqual(JSON.parse(JSON.stringify(g)),JSON.parse(JSON.stringify(loaded)))
      assert.equal(margin(g.today),forecast.profit)
      assert.equal(g.money,forecast.cash)
      break
    }
    if(p.owner){
      for(const o of [...g.orders]){
        if(o.status==='ready')assert.equal(serveOrder(g,o.id),null)
      }
      const next=g.orders.find(atRegister)
      if(next&&!g.orders.some(o=>o.assigned==='player'))assert.equal(startOrder(g,next.id),null)
    }
    tick(g,p.owner?1:24*60/MINUTES_PER_SECOND)
  }
  assert.ok(validateGame(g),'Invalid report on day '+g.day)
  return incidents
}
function run(name:string,seed:number,days:number) {
  const p=strategies[name]
  assert.ok(p,'Unknown strategy '+name)
  let g=fresh(seed).game
  let money=g.money
  const data=[]
  setup(g,p)
  for(let day=1;day<=days;day++){
    let extra=0
    if(day!==1&&p.buffer){
      const none=new Set<string>()
      const plan=openingPlan(g,none,none,p.pickups,true)
      if(plan.accepted)extra=plan.offer!.item.cost
      assert.equal(advanceMorning(g,none,none,!!p.pickups,plan.accepted),null)
      assert.equal(g.money,plan.balance)
      assert.equal(fixedCosts(g).wages,plan.fixed.wages)
    }else if(day!==1)assert.equal(nextDay(g,undefined,undefined,p.pickups),null)
    decisions(g,p)
    let targets=0
    if(process.env.TARGETS){
      const before=g.money
      for(const a of stockAdvice(g)){
        assert.equal(setSuggestedPar(g,a.item.id,a.key),null)
        targets++
      }
      assert.equal(before,g.money)
    }
    if(process.env.CHECKPOINTS && (day===1||day===63||day===365||day===days)){
      mkdirSync(process.env.CHECKPOINTS,{recursive:true})
      writeFileSync(join(process.env.CHECKPOINTS,`${name}-${seed}-${day}.json`),JSON.stringify({game:g,stage:'play'}))
    }
    const previous={...g.visits}
    const before=Object.keys(previous).length
    const incidents=trade(g,p)
    const l=g.today
    const reasons=l.lostByReason
    assert.equal(cents(money+cashChange(l)),g.money,'Unbalanced cash on day '+day)
    money=g.money
    const count=(cat:string)=>g.products.filter(item=>item.category===cat)
      .reduce((sum,item)=>sum+(l.byProduct[item.id]??0),0)
    const known=Object.keys(g.visits).length
    const visit=Object.entries(g.visits).filter(([_,v])=>v.day===day)
    const guests=visit.filter(([name])=>neighborhoodIndex(name)!=null)
    assert.ok(visit.every(([name])=>customerPortrait(name)!=null))
    const liabilities=cents(g.loan+(g.supplierDebt??0))
    data.push({
      day,extra,targets,premium:l.weekPremium??0,cash:g.money,liabilities,netCash:cents(g.money-liabilities),trading:margin(l),
      served:l.served,lost:l.lost,here:l.dining?.here??0,away:l.dining?.away??0,
      lines:(reasons['Long line']??0)+(reasons['Timed out']??0),
      shortage:(reasons['Sold out']??0)+(reasons['No cups']??0),
      seats:reasons['No seating']??0,price:reasons['High prices']??0,
      sales:l.sales,tips:l.tips,crewTips:teamTips(l),wages:l.wages,ads:l.advertising,supplies:l.supplies,
      capital:l.improvements,other:l.other,waste:l.waste,incidents,
      bakery:count('bakery'),merch:count('merch'),custom:l.byProduct['custom-1']??0,
      rep:g.reputation,owner:l.served-Object.values(l.byEmployee??{}).reduce((a,b)=>a+b,0),
      known,new:known-before,visitors:guests.filter(([,v])=>v.persona==='Visitor').length,
      office:guests.filter(([,v])=>v.persona==='Office run').length,
      regulars:guests.filter(([name])=>g.regulars[name]>=3).length,
      upset:guests.filter(([name])=>(previous[name]?.rating??5)<3).length,
      pantry:l.wasteAtClose?.pantry??0,noCups:reasons['No cups']??0,soldOut:reasons['Sold out']??0,
    })
    if(day%7===0||day===days){
      const save={game:g,stage:'play'} as const
      const text=JSON.stringify(save)
      const loaded=decodeSave(process.env.LOCAL?localSave(save):text)
      assert.ok(loaded,'Failed to load week ending on day '+day)
      if(process.env.LOCAL)assert.ok(JSON.stringify(loaded)===text,'Reload changed day '+day)
      g=loaded.game
    }
  }
  return data
}
type Day=ReturnType<typeof run>[number]
function summarize(name:string,rows:Day[][]) {
  const days=rows.flat()
  const last=rows.map(items=>items.at(-1)!)
  const mean=(k:keyof Day,list=days)=>cents(list.reduce((s,r)=>s+r[k],0)/list.length)
  const stats:Record<string,string|number>={name,through:last[0].day}
  for(const key of Object.keys(last[0]) as (keyof Day)[])if(key!=='day')
    stats[key]=mean(key,['cash','netCash','liabilities','known'].includes(key)?last:days)
  stats.deficits=days.filter(d=>d.cash<0).length
  return stats
}

const n=Number(process.env.SEEDS??2),days=Number(process.env.DAYS??14)
assert.ok(Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(days)&&days>0)
const list=process.argv.slice(2)
const names=list.length?list:['jo','owner','rush','repeats','busy','upgrade']
const rows=names.flatMap(name=>{
  const runs=Array.from({length:n},(_,i)=>run(name,Number(process.env.START??23)+i*19,days))
  if(!process.env.WEEKLY)return [summarize(name,runs)]
  return Array.from({length:Math.ceil(days/7)},(_,week)=>
    summarize(name,runs.map(run=>run.slice(week*7,(week+1)*7))))
})
if(process.env.JSON)console.log(JSON.stringify(rows))
else console.table(rows,['name','through',...(process.env.KEYS?.split(',')??
  ['cash','liabilities','trading','served','lost','lines','waste','rep','new','deficits'])])
