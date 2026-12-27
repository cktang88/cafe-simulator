import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,defaultHouse,setHouse,allowsLaptops,activityNow,atmosphere,validateGame} from './index'
import {MINUTES_PER_SECOND,tick} from './index'
import {attend,quietForGuest,tableContext,tableOffer} from './tableTalk'
import {quieterRoom,respondToNoise,seatingTime} from './house'
import type {Guest} from './types'

test('posted rules persist and old saves retain normal service',()=>{
  const g=createGame()
  assert.ok(!g.house)
  assert.ok(validateGame(g))
  assert.equal(setHouse(g,{service:'here',tables:45,laptops:'offPeak'}),null)
  assert.deepEqual(g.house,{...defaultHouse,service:'here',tables:45,laptops:'offPeak'})
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  for(const [key,value] of [['service','walk'],['laptops',false],['tables','0'],['calls','never'],['sound','loud'],['music','blasting'],['unknown',0]] as const){
    const damaged=structuredClone(g)
    Object.assign(damaged.house!,{[key]:value})
    assert.equal(validateGame(damaged),false)
    const snapshot=JSON.stringify(g)
    assert.ok(setHouse(g,{[key]:value}))
    assert.equal(JSON.stringify(g),snapshot)
  }
  const hours=[7.99,8,9.99,10,11.99,12,13.99,14]
  assert.deepEqual(hours.map(h=>allowsLaptops(g,h*60)),[true,false,false,true,true,false,false,true])
})

test('house music is saved, with the original room balance for legacy shops and a quieter room when off',()=>{
  const g=createGame(7)
  setHouse(g,{service:'here'})
  openDay(g)
  const first=g.orders[0]
  first.activity='read'
  serve(g,first)
  g.guests.push(...['Guest1','Guest2'].map((customer,i):Guest=>({
    customer,portrait:i,activity:'chat',party:i===0?3:2,until:g.time+45,
  })))
  delete g.house!.music
  assert.ok(validateGame(g))
  const usual=atmosphere(g)
  assert.equal(setHouse(g,{music:'off'}),null)
  assert.ok(atmosphere(g).noise<usual.noise)
  assert.equal(setHouse(g,{music:'soft'}),null)
  assert.deepEqual(atmosphere(g),usual)
  respondToNoise(g)
  const reader=g.guests[0]
  assert.ok(!reader.shortened)
  const before=g.today.ratings[0]
  assert.equal(setHouse(g,{music:'lively'}),null)
  assert.ok(atmosphere(g).noise>usual.noise)
  assert.ok(!reader.shortened)
  assert.equal(g.today.ratings[0],before)
  assert.ok(reader.noiseAt)
  const pending=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(pending))
  const asked=structuredClone(g)
  const guest=asked.guests[0]
  assert.equal(attend(asked,guest.customer,'chat'),null)
  assert.match(tableContext(asked,guest).line,/trying to read/)
  assert.equal(quieterRoom(asked,guest)?.id,'soft')
  assert.equal(quietForGuest(asked,guest,'soft'),null)
  assert.equal(guest.noiseAt,undefined)
  assert.equal(guest.until,reader.until)
  assert.equal(asked.today.ratings[0],before)
  assert.equal(asked.money,g.money)
  assert.ok(attend(asked,guest.customer,'water'))
  const saved=JSON.parse(JSON.stringify(asked))
  assert.ok(validateGame(saved))
  assert.match(tableContext(saved,saved.guests[0]).line,/better|think again/)
  assert.equal(setHouse(saved,{music:'lively'}),null)
  assert.match(tableContext(saved,saved.guests[0]).line,/getting loud/)
  const noisy=structuredClone(saved)
  assert.equal(attend(saved,'Guest1','volume'),null)
  assert.match(tableContext(saved,saved.guests[0]).line,/back to my book/)
  assert.ok(noisy.guests[0].noiseAt)
  noisy.time=noisy.guests[0].noiseAt
  respondToNoise(noisy)
  assert.match(tableContext(noisy,noisy.guests[0]).line,/head out/)
  assert.equal(noisy.today.ratings[0],before-1)
  assert.equal(setHouse(pending,{music:'soft'}),null)
  const changed=structuredClone(pending)
  assert.ok(quietForGuest(pending,pending.guests[0],'soft'))
  assert.deepEqual(pending,changed)
  assert.equal(pending.guests[0].noiseAt,undefined)
  assert.equal(pending.today.ratings[0],before)
  const at=reader.noiseAt
  g.nextArrival=g.time+30
  delete g.approaching
  tick(g,(at-g.time+.1)/MINUTES_PER_SECOND)
  assert.equal(reader.shortened,true)
  assert.equal(quieterRoom(g,reader),undefined)
  assert.equal(g.today.ratings[0],before-1)
  const restored=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(restored))
  assert.equal(restored.house?.music,'lively')
  assert.equal(setHouse(restored,{music:'lively'}),null)
  assert.equal(restored.today.ratings[0],before-1)
})

test('a full room may need more than one change, without restarting the grace period or hanging up on previews',()=>{
  const g=createGame(7)
  setHouse(g,{service:'here',music:'lively'})
  openDay(g)
  const ticket=g.orders[0]
  ticket.activity='read'
  serve(g,ticket)
  const reader=g.guests[0]
  assert.equal(attend(g,reader.customer,'water'),null)
  const caller:Guest={customer:'Vera',portrait:4,activity:'call',party:1,since:g.time,until:g.time+30}
  g.guests.push(caller,...['Amy','Grace','Lisa'].map((customer,i):Guest=>({
    customer,portrait:i,activity:'chat',party:3,until:g.time+45,
  })))
  respondToNoise(g)
  const at=reader.noiseAt
  assert.ok(at)
  const before=structuredClone(g)
  assert.equal(quieterRoom(g,reader)?.id,'quiet')
  assert.deepEqual(g,before)
  assert.equal(quietForGuest(g,reader,'quiet'),null)
  assert.equal(atmosphere(g).noise,1)
  assert.equal(reader.noiseAt,at)
  assert.match(tableContext(g,reader).line,/still pretty loud/)
  assert.equal(quieterRoom(g,reader)?.id,'outside')
  assert.equal(caller.activity,'call')
  assert.equal(quietForGuest(g,reader,'outside'),null)
  assert.equal(caller.activity,'phone')
  assert.equal(reader.noiseAt,at)
  assert.equal(quieterRoom(g,reader)?.id,'off')
  assert.equal(quietForGuest(g,reader,'off'),null)
  assert.equal(reader.attention?.kind,'water')
  assert.equal(reader.noiseAt,undefined)
  assert.equal(reader.until,before.guests[0].until)
  assert.equal(quieterRoom(g,reader),undefined)
  assert.equal(g.money,before.money)
  assert.deepEqual(g.today,before.today)
  assert.ok(validateGame(g))
})

test('a call ends and conversations shorten a reader’s stay once',()=>{
  const g=createGame()
  const guest=(customer:string,activity:Guest['activity'],party=1):Guest=>({
    customer,party,portrait:3,since:g.time,until:g.time+66,activity,
  })
  const call=guest('John','call'),reader=guest('Pearl','read')
  g.guests=[call,reader]
  assert.equal(activityNow(g,call),'call')
  g.time+=10
  assert.equal(activityNow(g,call),'phone')
  assert.equal(atmosphere(g).calls,0)
  g.guests.push(...['Amy','Grace','Lisa'].map(name=>guest(name,'chat',3)))
  assert.equal(atmosphere(g).label,'Loud')
  assert.equal(setHouse(g,{sound:'quiet'}),null)
  const quieter=atmosphere(g).noise
  assert.ok(quieter<1)
  assert.equal(setHouse(g,{sound:'social'}),null)
  respondToNoise(g)
  assert.ok(reader.noiseAt)
  assert.equal(reader.shortened,undefined)
  g.time=reader.noiseAt
  respondToNoise(g)
  assert.ok(reader.until<g.time+18)
  assert.equal(g.log.length,1)
  const end=reader.until
  respondToNoise(g)
  assert.equal(reader.until,end)
  assert.equal(g.log.length,1)
})

import {arrive,pickupProduct} from './customers'
import {openDay,finishOrder,startOrder,serveOrder,occupied,freeQty,type Game,type Order} from './index'

function serve(g:Game,o:Order){
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,1),null)
  assert.equal(serveOrder(g,o.id),null)
}

test('a handoff counts tickets and drink vessels separately and a posted change honors the existing deal',()=>{
  const g=createGame(22)
  assert.equal(setHouse(g,{service:'here',tables:45}),null)
  assert.equal(openDay(g),null)
  const first=g.orders[0],cups=g.inventory.cups.qty
  assert.equal(first.takeaway,false)
  assert.equal(occupied(g),1)
  assert.equal(freeQty(g,'cups'),cups)
  assert.equal(pickupProduct(g,'matcha'),undefined)
  first.activity='laptop'
  first.persona='Freelancer'
  assert.equal(setHouse(g,{service:'takeaway',tables:0}),null)
  serve(g,first)
  assert.equal(g.guests[0].until,g.time+45)
  assert.equal(occupied(g),1)
  for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
  for(let i=0;i<100&&!g.orders.some(o=>o.party>1);i++){
    g.orders=[]
    arrive(g)
  }
  const o=g.orders[0]
  assert.ok(o.takeaway&&o.party>1)
  assert.equal(freeQty(g,'cups'),cups-o.party)
  serve(g,o)
  assert.equal(g.inventory.cups.qty,cups-o.party)
  assert.equal(g.guests.length,1)
  assert.deepEqual(g.today.dining,{here:1,away:1,ceramics:1,cups:o.party})
  assert.ok(validateGame(g))
  g.today.dining!.cups=4
  assert.ok(!validateGame(g))
})

test('different guests adapt to each posted rule or give a specific reason for leaving',()=>{
  const g=createGame(541)
  for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
  for(const service of ['both','here','takeaway'] as const){
    assert.equal(setHouse(g,{service,laptops:'never',calls:'outside'}),null)
    let sat=0,went=0
    for(let i=0;i<450;i++){
      arrive(g)
      const o=g.orders.shift()
      if(!o)continue
      assert.notEqual(o.activity,'laptop')
      assert.notEqual(o.activity,'call')
      if(o.takeaway)went++
      else sat++
    }
    assert.equal(!sat,service==='takeaway')
    assert.equal(!went,service==='here')
  }
  for(const cause of ['Dine-in only','To go only','Laptop policy'])assert.ok(g.today.lostByReason[cause]>1)
})

test('no seats or cups routes the owner to a way to reopen',()=>{
  const g=createGame(55)
  for(const p of g.products){p.enabled=p.id==='latte-hot';p.special=false}
  g.decor.layout.fill(null)
  assert.equal(setHouse(g,{service:'here'}),null)
  assert.match(openDay(g)!,/takeaway/)
  assert.equal(setHouse(g,{service:'takeaway'}),null)
  g.inventory.cups={qty:0,par:0,lots:[]}
  g.decor.layout[0]='bench'
  for(const p of g.products)p.stock=0
  assert.match(openDay(g)!,/cups/)
  assert.equal(setHouse(g,{service:'both'}),null)
  assert.equal(openDay(g),null)
  assert.equal(g.orders[0].takeaway,false)
  assert.ok(validateGame(g))
})

test('table service remembers the number of real pastries on the side of a drink',()=>{
  const g=createGame(954)
  for(const p of g.products){p.enabled=['latte-hot','croissant'].includes(p.id);p.special=false}
  setHouse(g,{service:'here'})
  openDay(g)
  for(let i=0;i<400;i++){
    g.orders=[]
    arrive(g)
    const order=g.orders[0]
    if(order?.items[1]?.productId!=='croissant')continue
    serve(g,order)
    const q=g.guests[0]
    assert.equal(q.pastry,'croissant')
    assert.equal(q.portions,order.items[1].qty)
    assert.ok(validateGame(g))
    q.portions=q.party+1
    assert.ok(!validateGame(g))
    q.portions=1
    q.pastry='latte-hot'
    assert.ok(!validateGame(g))
    return
  }
  assert.fail('Could not find a seated breakfast order')
})

import {closeDay} from './game'
test('dine-in reviews wait for departure and update once for guests who cannot work',()=>{
  let g:Game|undefined
  for(let seed=1;seed<90;seed++){
    const run=createGame(seed)
    setHouse(run,{service:'here'})
    openDay(run)
    if(!run.orders.length)continue
    const ticket=run.orders[0]
    if(ticket.takeaway)continue
    ticket.activity='laptop'
    serve(run,ticket)
    if(run.guests[0].feedback){g=run;break}
  }
  assert.ok(g)
  assert.ok(validateGame(g))
  assert.equal(g.log.filter(e=>e.kind==='review').length,0)
  const damaged=structuredClone(g)
  damaged.guests[0].ratingIndex=1
  assert.equal(validateGame(damaged),false)
  const who=g.guests[0].customer
  const before=g.today.ratings[0],cash=g.money,score=g.reputation
  g.guests.push(...['Guest1','Guest2','Guest3'].map((customer,i):Guest=>({
    customer,portrait:i,activity:'chat',party:3,until:g.time+45,
  })))
  respondToNoise(g)
  assert.ok(g.guests[0].noiseAt)
  assert.equal(g.guests[0].shortened,undefined)
  g.nextArrival=g.time+30
  delete g.approaching
  tick(g,(g.guests[0].noiseAt-g.time+.1)/MINUTES_PER_SECOND)
  assert.ok(g.guests[0].shortened)
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  respondToNoise(g)
  assert.equal(g.today.ratings[0],before-1)
  assert.equal(g.visits[who].rating,before-1)
  assert.ok(g.reputation<score)
  assert.equal(g.money,cash)
  assert.equal(closeDay(g),null)
  const posted=g.log.filter(e=>e.kind==='review')
  assert.equal(posted.length,1)
  assert.ok(posted[0].text.includes(who+' · '+(before-1)+'★'))
  assert.match(posted[0].text,/quieter/)
  assert.ok(validateGame(g))
})

test('a call ended by the owner cannot resume when posted rules change',()=>{
  const g=createGame()
  const caller:Guest={customer:'Vera',activity:'call',portrait:2,party:1,since:g.time,until:g.time+24}
  g.guests.push(caller)
  assert.equal(atmosphere(g).calls,1)
  setHouse(g,{calls:'outside'})
  assert.equal(atmosphere(g).calls,0)
  setHouse(g,{calls:'inside'})
  assert.equal(activityNow(g,caller),'phone')
})

test('a short visit includes time to carry a cup, with table limits applied after comfort',()=>{
  assert.equal(seatingTime('Commuter','break',0,0,.83),15)
  assert.equal(seatingTime('Shift worker','break',.15),15)
  assert.equal(seatingTime('Commuter','break',1),14*1.4)
  assert.equal(seatingTime('Freelancer','laptop',1,45,1.09),45)
  assert.ok(seatingTime('Student','laptop',.5,90,.62)<seatingTime('Student','laptop',.5,90,1.09))
})

test('a reader stays after a noisy group settles, and a later interruption gets its own time',()=>{
  const g=createGame(7)
  setHouse(g,{service:'here'})
  openDay(g)
  const first=g.orders[0]
  first.activity='read'
  serve(g,first)
  g.nextArrival=g.time+30
  delete g.approaching
  const reader=g.guests[0]
  const end=reader.until,stars=g.today.ratings[0]
  g.guests.push(...['Guest1','Guest2'].map((customer,i):Guest=>({
    customer,portrait:i,activity:'chat',party:i===0?3:2,until:g.time+45,
  })))
  setHouse(g,{music:'lively'})
  assert.ok(reader.noiseAt)
  const at=reader.noiseAt
  assert.ok(at-g.time>=4.5&&at-g.time<7.5)
  assert.equal(tableOffer(g,reader),undefined)
  assert.match(tableContext(g,reader).chat.question,/quiet/)
  assert(validateGame(g))
  const saved=JSON.parse(JSON.stringify(g)) as Game
  for(const bad of [g.time-1,g.time+8,'450',null]) {
    const damaged=structuredClone(g)
    Object.assign(damaged.guests[0],{noiseAt:bad})
    assert(!validateGame(damaged))
  }
  tick(g,(at-g.time-.05)/MINUTES_PER_SECOND)
  assert.equal(reader.noiseAt,at)
  assert.equal(attend(g,'Guest1','volume'),null)
  assert.equal(reader.noiseAt,undefined)
  tick(g,1/MINUTES_PER_SECOND)
  assert.equal(reader.shortened,undefined)
  assert.equal(reader.until,end)
  assert.equal(g.today.ratings[0],stars)
  g.guests.push({customer:'Guest3',portrait:7,activity:'chat',party:3,until:g.time+45})
  respondToNoise(g)
  assert.ok(Number(reader.noiseAt)>g.time+4)
  // A long skip and many regular ticks must agree on the outcome.
  const skip=structuredClone(saved)
  tick(skip,9/MINUTES_PER_SECOND)
  for(let i=0;i<90;i++)tick(saved,.1/MINUTES_PER_SECOND)
  assert.deepEqual(skip.guests,saved.guests)
  assert.deepEqual(skip.today.ratings,saved.today.ratings)
  assert.equal(skip.today.ratings[0],stars-1)
  assert.equal(skip.guests[0].noiseAt,undefined)
  assert.equal(skip.guests[0].shortened,true)
  assert(validateGame(skip))
})
