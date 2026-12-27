import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay,startOrder,validateGame,tick,MINUTES_PER_SECOND} from './index'
import {acknowledgment,brief,familiarVoice,inPassing,pickupVoice,waitingVoice} from './voice'
import {guestLine,respond} from './dialogue'
import {greeting} from './dialogue'
import {bookPickup} from './customers'

test('a regular changes phrasing without changing the drink, consuming randomness or changing a saved line',()=>{
  const g=createGame(82)
  openDay(g)
  const o=g.orders[0]
  o.quote='The usual, please!'
  o.modifier='Oat milk'
  o.regular=true
  const before=structuredClone(o),seed=g.seed
  g.visits[o.customer]={favorite:o.items[0].productId,day:1,rating:5,reply:'confirm'}
  const lines=new Set(),spoken=new Set()
  for(let i=1;i<=8;i++){
    g.regulars[o.customer]=i
    const line=guestLine(g,o)
    assert.equal(line,familiarVoice(g,o))
    assert.equal(line,guestLine(structuredClone(g),structuredClone(o)))
    lines.add(line)
    spoken.add(acknowledgment(g,o,true))
  }
  assert.ok(lines.size>=7)
  assert.equal(spoken.size,8)
  assert.equal(g.seed,seed)
  assert.deepEqual(o,before)
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.ok(spoken.has(o.answer))
})

test('prioritize a real order conflict over variety and never invent recognition on a new visit',()=>{
  const g=createGame(5)
  openDay(g)
  const o=g.orders[0]
  o.quote='My usual is off the menu. I’ll try the latte.'
  o.regular=true
  g.visits[o.customer]={favorite:'cocoa-hot',day:1,rating:5}
  assert.equal(guestLine(g,o),o.quote)
  assert.equal(greeting(g,o),o.quote)
  o.quote='The usual, please!'
  g.regulars[o.customer]=1
  assert.doesNotMatch(guestLine(g,o),/usual|by now/)
  o.quote='No tables? I’ll take it to go.'
  o.wantsSeat=true;o.takeaway=true;o.regular=false
  assert.equal(greeting(g,o),o.quote)
  assert.equal(guestLine(g,o),o.quote)
})

test('short acknowledgments rotate for hurried and quiet guests, even if the same service is repeated',()=>{
  const g=createGame(12)
  openDay(g)
  const o=g.orders[0]
  for(const [rush,reserved] of [[true,false],[false,true],[false,false]]){
    const heard=new Set<string>()
    for(let visits=0;visits<8;visits++){
      g.regulars[o.customer]=visits
      heard.add(brief(g,o,rush,reserved))
    }
    assert.equal(heard.size,8)
  }
})

test('tapping a card, stepping aside, and returning to the bar use distinct cues after reload',()=>{
  const g=createGame(721)
  openDay(g)
  const o=g.orders[0]
  o.patience=23
  o.activity='phone'
  const arrival=o.quote
  const checkout=guestLine(g,{...o,checkoutAt:g.time+1})
  assert.match(checkout,/card|tap|wallet/)
  assert.equal(startOrder(g,o.id),null)
  g.time+=.95
  const paid=guestLine(g,o)
  assert.notEqual(paid,arrival)
  assert.notEqual(paid,checkout)
  const old=structuredClone(g)
  old.time+=22
  assert.doesNotMatch(guestLine(old,old.orders[0]),/order go through|order here|next in|tap|where I should be waiting/)
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.equal(o.patience,23)
  const reload=JSON.parse(JSON.stringify(g))
  assert(validateGame(reload))
  assert.equal(guestLine(reload,reload.orders[0]),o.answer)
  const ready=guestLine(g,{...o,status:'ready'})
  assert.notEqual(ready,paid)
  assert.notEqual(ready,o.answer)
})

test('repeated service rotates quick replies, long waits and pickups without consuming an arrival',()=>{
  const g=createGame(254)
  openDay(g)
  const o={...g.orders[0],activity:'break' as const,persona:'Commuter',takeaway:true,party:1,regular:false}
  const seed=g.seed
  for(const phrase of [()=>inPassing(g,o,false,false),()=>inPassing(g,o,false,true),
    ()=>waitingVoice(g,{...o,paid:5,paidAt:g.time},true),()=>pickupVoice(g,o,false)]){
    const lines=new Set()
    for(let i=0;i<6;i++){g.regulars[o.customer]=i;lines.add(phrase())}
    assert.equal(lines.size,6)
  }
  assert.equal(g.seed,seed)
})

test('a caller hears the promised time and can talk in person on arrival',()=>{
  for(const kind of ['bakery','matcha','merch'] as const){
    const g=createGame(83)
    openDay(g)
    assert(bookPickup(g,kind,435))
    const o=g.orders.at(-1)!
    assert.match(guestLine(g,o),/7:15 AM/)
    assert(respond(g,o.id,'chat'))
    assert(!o.answer)
    tick(g,(o.pickupAt!-g.time)/MINUTES_PER_SECOND)
    assert.equal(o.status,'ready')
    assert(validateGame(g))
    assert.match(guestLine(g,o),kind==='bakery'?/phone order/:kind==='merch'?/gifts/:/matchas/)
    assert.equal(respond(g,o.id,'confirm'),null)
    assert.equal(o.patience,48)
  }
})

test('a lone guest steps aside without talking about an imaginary line',()=>{
  const g=createGame(42)
  openDay(g)
  const o=g.orders[0]
  assert.equal(startOrder(g,o.id),null)
  const second={...o,id:'n',customer:'Ivy',paid:undefined,status:'waiting' as const}
  for(const takeaway of [true,false]){
    o.takeaway=takeaway
    const lines=[]
    for(let visit=1;visit<=6;visit++){
      g.regulars[o.customer]=visit
      assert.doesNotMatch(waitingVoice(g,o,false),/the next person|out of the line/)
      g.orders.push(second)
      lines.push(waitingVoice(g,o,false))
      g.orders.pop()
    }
    assert.match(lines.join(' '),/the next person|out of the line/)
  }
})

