// Compare the opening sample with the same shop trading continuously.
// Set SEEDS, DAYS or JSON to vary the run and retain individual observations.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {atRegister} from '../../src/sim/checkout'
import {atBreak,keepPlaying,projection,simulate,setPace,startShift} from '../../src/sim/featured'
import {onTheWay,phoneOffers} from '../../src/sim/phone'
import {MINUTES_PER_SECOND,chooseEvent,createGame,hire,margin,nextDay,schedule,serveOrder,
  setHours,takeOrders,tick,validateGame,type Game} from '../../src/sim/index'
import {hoursForecast} from '../../src/management/shiftPlan'

const seeds=Number(process.env.SEEDS??12),days=Number(process.env.DAYS??4)
assert(Number.isInteger(seeds)&&seeds>0&&Number.isInteger(days)&&days>0)
const modes=['normal','full','peak','peak-full','dawn','dawn-full','short','short-full','crew','crew-keep','crew-full','phone','absent']
type Sample={mode:string;seed:number;day:number;expected:number;accepted:number;calls:number;
  served:number;lost:number;timeouts:number;sales:number;profit:number;preview:boolean}
const rows:Sample[]=[]
const ok=(failure:string|null)=>assert.equal(failure,null)
function trade(g:Game,mode:string,seed:number){
  const budget=hoursForecast(g),expected=budget.values.find(v=>v.open)!.expected
  ok(startShift(g))
  const edge=g.time+60
  let accepted=0,calls=0,preview=false
  for(let i=0;i<15000&&g.phase!=='report';i++){
    if(g.event){
      const book=mode==='phone'&&phoneOffers.some(id=>id===g.event!.id)
      ok(chooseEvent(g,book?0:g.event.options.findLastIndex(o=>o.cost===0)))
      if(book){
        calls++
        assert(g.orders.some(o=>onTheWay(g,o)))
      }
    }
    if(atBreak(g)){
      const frozen=JSON.stringify(g)
      const estimate=projection(g)
      assert.equal(estimate.error,null)
      assert.equal(JSON.stringify(g),frozen,'Preview made a live edit')
      if(mode.includes('keep'))ok(keepPlaying(g))
      else{
        // Reload so the estimate and the settlement are separate replays,
        // even when a preview has already been cached.
        const reloaded:Game=JSON.parse(frozen)
        assert(validateGame(reloaded))
        ok(simulate(reloaded))
        ok(simulate(g))
        assert.deepEqual(JSON.parse(JSON.stringify(reloaded)),JSON.parse(JSON.stringify(g)))
        assert.equal(estimate.served,g.today.served)
        assert.equal(estimate.sales,g.today.sales)
        assert.equal(estimate.lost,g.today.lost)
        preview=true
        break
      }
    }
    const line=g.orders.filter(atRegister)
    if(mode!=='absent'&&line[0]&&g.time-line[0].arrivedAt>=1.5){
      ok(takeOrders(g,line[0].id))
      if(g.time<edge)accepted+=line.length
    }
    for(const o of [...g.orders]){
      if(o.status==='ready'&&!o.missedCall)ok(serveOrder(g,o.id))
    }
    tick(g,.75/MINUTES_PER_SECOND)
  }
  assert.equal(g.phase,'report')
  assert(validateGame(g))
  const {day,today:d}=g
  if(mode==='absent'){
    assert.equal(d.served,0)
    assert.equal(d.sales,0)
  }else assert.equal(d.lostByReason['Timed out']??0,0,mode+' '+seed+' day '+day)
  rows.push({mode,seed,day,expected,accepted,calls,served:d.served,lost:d.lost,
    timeouts:d.lostByReason['Timed out']??0,sales:d.sales,profit:margin(d),preview})
}
for(const mode of modes.filter(m=>!process.env.ONLY||process.env.ONLY===m)){
  for(let i=0;i<seeds;i++){
    const seed=123+375*i
    const g=createGame(seed)
    if(mode.includes('peak'))ok(setHours(g,8,12))
    if(mode.includes('dawn'))ok(setHours(g,5,10))
    if(mode.includes('short'))ok(setHours(g,8,10))
    if(mode.includes('full'))ok(setPace(g,'day'))
    if(mode.includes('crew')){
      ok(hire(g,'jo'))
      ok(schedule(g,'jo',g.openHour,g.closeHour,'barista'))
    }
    for(let day=1;day<=(mode==='absent'?1:days);day++){
      if(day>1)ok(nextDay(g))
      trade(g,mode,seed)
    }
  }
  const sample=rows.filter(row=>row.mode===mode)
  const mean=(field:keyof Omit<Sample,'mode'|'preview'>)=>
    (sample.reduce((sum,r)=>sum+r[field],0)/sample.length).toFixed(2)
  console.log(mode.padEnd(11),'expected',mean('expected'),'accepted',mean('accepted'),
    'served',mean('served'),'lost',mean('lost'),'profit',mean('profit'))
}
console.log(rows.length,'valid receipts,',rows.filter(x=>x.preview).length,'matched previews and reloads,',
  'accepted calls',rows.reduce((n,r)=>n+r.calls,0))
if(process.env.JSON)writeFileSync(process.env.JSON,JSON.stringify(rows,null,2)+'\n')
