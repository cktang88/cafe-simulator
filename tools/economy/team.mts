// Run the same quick-prep owner and matched seeds against several rotas.
// DAYS=28 SEEDS=4 node --import tsx tools/economy/team.mts
import assert from 'node:assert/strict'
import {fresh,decodeSave} from '../../src/state.ts'
import {
  arrangeCover,cashChange,chooseEvent,coach,hire,margin,nextDay,onDuty,openDay,
  refer,referralOffer,reliefRequest,schedule,serveOrder,setDaysOff,startOrder,
  tick,validateGame,type Game,
} from '../../src/sim/index.ts'
import {atRegister} from '../../src/sim/checkout.ts'
import {cents} from '../../src/sim/common.ts'
import {skills,trained} from '../../src/sim/coaching.ts'

type Plan={
  jo?:'full'|'weekday'|'mentor'
  theo?:'full'|'weekend'
  coach?:true
  cover?:'owner'|'trial'
  referrals?:true
  call?:true
}
const plans:Record<string,Plan>={
  daily:{jo:'full'},
  help:{jo:'full',cover:'owner'},
  network:{jo:'full',cover:'owner',referrals:true},
  relief:{jo:'full',cover:'trial',referrals:true},
  call:{jo:'full',call:true},
  weekdays:{jo:'weekday'},
  rotation:{jo:'weekday',theo:'weekend'},
  trainee:{theo:'full'},
  coach:{theo:'full',coach:true},
  mentor:{theo:'full',jo:'mentor',coach:true},
}

function setup(g:Game,p:Plan){
  if(p.jo){
    assert.equal(hire(g,'jo'),null)
    if(p.jo==='weekday')assert.equal(setDaysOff(g,'jo',[5,6]),null)
    if(p.jo==='mentor')assert.equal(schedule(g,'jo',7,10,'barista'),null)
  }
  if(p.theo){
    assert.equal(hire(g,'theo'),null)
    if(p.theo==='weekend')assert.equal(setDaysOff(g,'theo',[0,1,2,3,4]),null)
  }
}

function planning(g:Game,p:Plan){
  const theo=g.staff.find(e=>e.id==='theo')!
  if(p.coach&&!theo.learning){
    const need=skills.find(skill=>!trained(theo,skill))
    if(need)assert.equal(coach(g,'theo',need),null)
  }
  const request=p.cover&&reliefRequest(g)
  if(request){
    const trial=request.choices.find(c=>c.trial)
    const standIn=p.cover==='trial'&&trial?trial.person.id:'owner'
    assert.equal(arrangeCover(g,standIn,request.confirm),null)
  }
  const group=p.referrals&&referralOffer(g)
  if(group)assert.equal(refer(g,group.choices[0].p.id,group.quote),null)
  assert.ok(validateGame(g))
}

function service(g:Game,p:Plan){
  assert.equal(openDay(g),null)
  let steps=0
  while(g.phase!=='report'){
    assert.ok(++steps<1200)
    if(g.event){
      assert.ok(validateGame(g))
      const call=p.call&&g.event.id==='sick'&&g.money>=g.event.options[0].cost
      const choice=call?0:g.event.options.findIndex(o=>!o.cost)
      assert.equal(chooseEvent(g,choice),null)
    }
    // Cover gaps the same way under every plan. Finish owner work even
    // if a colleague clocks in while assembling a round.
    const solo=!g.staff.some(e=>onDuty(g,e))
    for(const o of [...g.orders])if(o.status==='ready')assert.equal(serveOrder(g,o.id),null)
    const next=g.orders.find(atRegister)
    if(solo&&next&&!g.orders.some(o=>o.assigned==='player'))assert.equal(startOrder(g,next.id),null)
    // Check at each real second while alone and every three otherwise.
    tick(g,solo||g.orders.some(o=>o.assigned==='player')?1:3)
  }
  assert.ok(validateGame(g))
}

function play(p:Plan,seed:number,days:number){
  let g=fresh(seed).game
  let money=g.money
  setup(g,p)
  const result=[]
  for(let day=1;day<=days;day++){
    if(day>1)assert.equal(nextDay(g),null)
    planning(g,p)
    service(g,p)
    const l=g.today
    assert.equal(g.money,cents(money+cashChange(l)))
    money=g.money
    const handoffs=l.served-Object.values(l.byEmployee??{}).reduce((a,b)=>a+b,0)
    const missed=(l.lostByReason['Long line']??0)+(l.lostByReason['Timed out']??0)
    const welcomed=Object.values(l.welcomes??{}).reduce((n,note)=>n+note.count,0)
    const dayOff=Number(!!l.relief&&!l.relief.keep)
    const skill=Number(!!l.lessons?.theo?.finished)
    const referral=l.referral?.paid??0
    result.push({served:l.served,lost:l.lost,line:missed,owner:handoffs,welcomed,
      crewHours:Object.values(l.hours??{}).reduce((a,b)=>a+b,0),wages:l.wages,premium:l.weekPremium??0,
      trading:margin(l),rating:g.reputation,
      dayOff,skill,referral,sick:Number(!!l.sick),
      trial:Number(!!l.relief?.cover?.trial),call:l.sick?.relief?.paid??0})
    if(day%7===0){
      const text=JSON.stringify({stage:'play',game:g})
      const saved=decodeSave(text)
      assert.ok(saved)
      g=saved.game
    }
  }
  return result
}
const days=Number(process.env.DAYS??28),seeds=Number(process.env.SEEDS??4)
assert.ok(Number.isSafeInteger(days)&&days>0&&Number.isSafeInteger(seeds)&&seeds>0)
const summaries=Object.entries(plans).map(([plan,p])=>{
  const sample=Array.from({length:seeds},(_,i)=>play(p,23+i*19,days)).flat()
  type Day=typeof sample[number]
  const mean=(key:keyof Day)=>cents(sample.reduce((n,d)=>n+d[key],0)/sample.length)
  const total=(key:keyof Day)=>cents(sample.reduce((n,d)=>n+d[key],0)/seeds)
  return {plan,served:mean('served'),lost:mean('lost'),line:mean('line'),
    owner:mean('owner'),welcomed:mean('welcomed'),hours:mean('crewHours'),
    wages:mean('wages'),premium:mean('premium'),trading:mean('trading'),rating:mean('rating'),
    covers:total('dayOff'),trials:total('trial'),referred:total('referral'),
    signed:total('skill'),sick:total('sick'),calls:total('call')}
})
if(process.env.JSON)console.log(JSON.stringify(summaries))
else console.table(summaries)
