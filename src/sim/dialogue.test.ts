import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,validateGame,startOrder,finishOrder,serveOrder,type Game,type Order} from './index'
import {character,counterLine,greeting,prompts,respond,guestLine,replies,satisfaction} from './dialogue'
import {callAgain,collectAt} from './checkout'
import {threads,story} from './stories'
import {guestRecords} from '../guestbook'
import {pickupAt} from './service'

function fixture(){
  const g=createGame(913)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  Object.assign(o,{customer:'Ivy',portrait:0,persona:'Neighbor'})
  return {g,o}
}
function pay(g:Game,o:Order){
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.82),null)
  assert.equal(serveOrder(g,o.id),null)
  assert.ok(validateGame(g))
}
test('a real conversation resumes later, survives a skipped turn, then resolves',()=>{
  const {g,o}=fixture()
  const original=structuredClone(o)
  const first=prompts(g,o)
  const seed=g.seed
  const deadline=pickupAt(o)
  assert.equal(respond(g,o.id,'chat'),null)
  assert.equal(g.seed,seed)
  assert.equal(pickupAt(o),deadline)
  assert.equal(guestLine(g,o),o.answer)
  assert.ok(o.engaged)
  assert.ok(o.topic!==undefined)
  const copy=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(copy))
  const {topic}=o
  for(const r of replies)assert.ok(respond(g,o.id,r))
  assert.deepEqual(JSON.parse(JSON.stringify(g)),copy)
  pay(g,o)
  assert.equal(g.visits.Ivy.topic,topic)
  function again(){
    g.guests=[]
    const next={...original,id:'order-'+ ++g.sequence,regular:true}
    g.orders.push(next)
    return next
  }
  const second=again()
  const continuation=prompts(g,second)
  assert.match(continuation.chat,/Good to see you again/)
  assert.ok(!continuation.chat.endsWith(first.chat))
  assert.equal(respond(g,second.id,'confirm'),null)
  pay(g,second)
  assert.equal(g.visits.Ivy.topic,topic)
  const third=again()
  assert.equal(prompts(g,third).chat,continuation.chat)
  assert.equal(respond(g,third.id,'chat'),null)
  assert.notEqual(third.answer,o.answer)
  pay(g,third)
  assert.equal(g.visits.Ivy.topic,undefined)
})
test('a particular guest asks about their actual modifier and appreciates a readback',()=>{
  const {g,o}=fixture()
  Object.assign(o,{customer:'Luca',portrait:4,persona:'Visitor',modifier:'Decaf',patience:24,wantsSeat:!o.takeaway})
  assert.equal(character(o),'particular')
  assert.match(greeting(g,o),/decaf/)
  assert.match(prompts(g,o).confirm,/decaf/)
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.ok(o.patience>24)
  assert.ok(satisfaction(o)>satisfaction({...o,reply:'quick'}))
  assert.equal(guestLine(g,o),o.answer)
})
test('someone in a hurry or keeping to themselves can decline without an interrogation',()=>{
  for(const [name,persona,line] of [['Nia','Visitor',/keeping to myself/],['John','Commuter',/rush/]] as const){
    const {g,o}=fixture()
    Object.assign(o,{customer:name,persona,patience:23})
    assert.equal(respond(g,o.id,'chat'),null)
    assert.equal(o.patience,23)
    assert.match(guestLine(g,o),line)
    assert.ok(satisfaction(o)<0)
    g.time+=20
    assert.match(guestLine(g,o),/waiting|longer/)
  }
})
test('invalid answers and forged callbacks cannot enter the game',()=>{
  const {g,o}=fixture()
  assert.ok(respond(g,'unknown','chat'))
  assert.ok(respond(g,o.id,'invalid' as 'chat'))
  assert.ok(validateGame(g))
  const valid=structuredClone(g)
  for(const update of [{reply:'test'},{answer:'Oops'},{reply:'chat',answer:'Long'.repeat(100)},{topic:-1},{topic:1},{engaged:true}]){
    const copy=structuredClone(valid)
    Object.assign(copy.orders[0],update)
    assert.equal(validateGame(copy),false)
  }
})

test('an earlier answer gives way to the paid wait and pickup, even after a reload',()=>{
  const {g,o}=fixture()
  assert.equal(respond(g,o.id,'chat'),null)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(counterLine(g,o),o.answer)
  assert.equal(finishOrder(g,o.id,.95),null)
  const next=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(next))
  assert.notEqual(counterLine(next,next.orders[0]),o.answer)
  assert.equal(counterLine(next,next.orders[0]),guestLine(g,o))
  const slow={...o,status:'waiting' as const,paidAt:g.time-23,arrivedAt:g.time-24,patience:15}
  assert.notEqual(counterLine(g,slow),o.answer)
  assert.equal(counterLine(g,slow),guestLine(g,slow))
  assert.equal(counterLine(g,slow,true),o.answer)
})

test('a call across the room cannot give a small talk or readback bonus until the guest returns',()=>{
  const {g,o}=fixture()
  o.patience=20
  o.activity='phone'
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.93),null)
  o.missedCall=true
  assert.ok(validateGame(g))
  for(const returning of [false,true]){
    if(returning)callAgain(g,o)
    const before=structuredClone(g)
    for(const r of replies)assert.match(respond(g,o.id,r)!,returning?/on their way/:/name again/)
    assert.deepEqual(before,g)
  }
  g.time=collectAt(o)
  assert.doesNotMatch(counterLine(g,o),/on my phone/)
  assert.equal(respond(g,o.id,'quick'),null)
  assert.equal(counterLine(g,o,true),o.answer)
  assert.notEqual(o.answer,guestLine(g,o))
  assert.doesNotMatch(o.answer!,/listen|wait|nearby/)
})
test('the service choice follows all items when the barista reads back a mixed order',()=>{
  const {g,o}=fixture()
  o.modifier='Light ice'
  o.items=[
    {productId:'matcha-iced',name:'Matcha latte',qty:1,price:5.5},
    {productId:'cookie',name:'Cookie',qty:2,price:3.25},
    {productId:'mug',name:'Ceramic mug',qty:1,price:14},
  ]
  o.takeaway=true
  assert.equal(prompts(g,o).confirm,'Matcha latte, light ice, 2 × Cookie, and Ceramic mug. All to go, right?')
  o.takeaway=false
  assert.match(prompts(g,o).confirm,/All for here, right\?$/)
})
test('an iced house blend keeps its temperature alongside the milk request',()=>{
  const {g,o}=fixture()
  assert.ok(g.products.some(p=>p.id==='matcha-iced'&&p.temp==='iced'))
  o.modifier='Oat milk'
  o.takeaway=true
  o.items=[{productId:'matcha-iced',name:'Spiced honey matcha',qty:1,price:5.5}]
  assert.equal(prompts(g,o).confirm,'Spiced honey matcha, oat milk, over ice. To go, right?')
  o.items[0].name='Iced honey matcha'
  assert.equal(prompts(g,o).confirm,'Iced honey matcha, oat milk. To go, right?')
  o.party=2
  o.items[0].name='Spiced honey matcha'
  o.items.push({...o.items[0],modifier:'Light ice'})
  assert.equal(prompts(g,o).confirm,'One iced Spiced honey matcha with oat milk and one Spiced honey matcha with light ice. All to go, right?')
})
test('a guest remembers how a drink was handled without losing an unfinished story',()=>{
  const {g,o}=fixture()
  const original=structuredClone(o)
  assert.equal(respond(g,o.id,'chat'),null)
  const pending=o.topic
  assert.notEqual(pending,undefined)
  assert.equal(startOrder(g,o.id),null)
  assert.equal(finishOrder(g,o.id,.67),null)
  o.concern='cool'
  assert.match(guestLine(g,o),/warm/)
  assert.equal(serveOrder(g,o.id),null)
  assert.equal(g.visits.Ivy.concern,'cool')
  assert.equal(g.visits.Ivy.topic,pending)
  const next={...original,id:'order-'+ ++g.sequence,regular:true,wantsSeat:!original.takeaway}
  assert.match(greeting(g,next),/hot today/)
  const continuation=prompts(g,next).chat
  const record=g.visits.Ivy
  record.remedy='credit'
  assert.match(greeting(g,next),/discount/)
  assert.equal(prompts(g,next).chat,continuation)
  record.remedy='remake'
  assert.match(greeting(g,next),/second cup/)
  delete record.topic
  assert.match(prompts(g,next).chat,/second cup/)
  assert.equal(greeting(g,{...next,items:[{...next.items[0],productId:'cookie'}]}),next.quote)
})
test('readback preserves oat and decaf in a customized recipe with a third request',()=>{
  const {g,o}=fixture()
  const p=g.products.find(p=>p.id===o.items[0].productId)!
  o.modifier='Half sweet'
  p.milk='oat'
  p.decaf=true
  const words=prompts(g,o).confirm
  assert.match(words,/half sweet/)
  assert.match(words,/oat milk/)
  assert.match(words,/decaf/)
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.match(o.answer!,/Half the syrup/)
})

test('one readback distinguishes a regular coffee, a decaf and a pastry to share',()=>{
  const {g,o}=fixture()
  o.party=2
  o.modifier=''
  o.takeaway=false
  o.items=[
    {productId:'latte-hot',name:'Latte',qty:1,price:4.75},
    {productId:'latte-hot',name:'Latte',qty:1,price:4.75,modifier:'Decaf'},
    {productId:'cookie',name:'Cookie',qty:1,price:3.25},
  ]
  assert.equal(prompts(g,o).confirm,'One regular Latte, one decaf Latte, and one Cookie to share. All for here, right?')
  assert.equal(respond(g,o.id,'confirm'),null)
  assert.match(o.answer!,/decaf/)
})

test('every story has a distinct follow-up and the guest book remembers only what was said',()=>{
  const {g,o}=fixture()
  const topics=new Set()
  for(const [role,series] of Object.entries(threads)){
    assert.equal(series.length,4)
    for(const [i,thread] of series.entries()){
      const last={favorite:o.items[0].productId,day:1,rating:5,topic:i,topicAs:role,persona:'Visitor'}
      g.visits.Ivy=last
      g.regulars.Ivy=1
      assert.equal(story(last),thread)
      assert(prompts(g,o).chat.endsWith(thread[2]))
      const guest=guestRecords(g)[0]
      assert(guest.notes.some(n=>n.includes(thread[1])))
      assert(!guest.notes.some(n=>n.includes(thread[3])))
      topics.add(thread[2])
    }
  }
  assert.equal(topics.size,40)
})

test('a regular can return with a different errand and continue the original topic',()=>{
  const {g,o}=fixture()
  const initial=structuredClone(o)
  assert.equal(respond(g,o.id,'chat'),null)
  const opening=prompts(g,o).chat
  pay(g,o)
  const next=(persona:string)=>{
    g.guests=[]
    const order={...initial,id:'order-'+ ++g.sequence,regular:true,persona,arrivedAt:g.time}
    g.orders.push(order)
    return order
  }
  const visitor=next('Foodie')
  const followup=prompts(g,visitor).chat
  assert.equal(respond(g,visitor.id,'confirm'),null)
  pay(g,visitor)
  assert.equal(g.visits.Ivy.topicAs,'Neighbor')
  assert.equal(g.visits.Ivy.persona,'Foodie')
  for(const bad of [{topic:4},{topicAs:'x'},{topic:undefined},{conversations:20}]){
    const edited=structuredClone(g)
    Object.assign(edited.visits.Ivy,bad)
    assert(!validateGame(edited))
  }
  const later=next('Student')
  assert.equal(prompts(g,later).chat,followup)
  assert.equal(respond(g,later.id,'chat'),null)
  pay(g,later)
  assert.equal(g.visits.Ivy.topicAs,undefined)
  assert.equal(g.visits.Ivy.conversations,1)
  assert(!prompts(g,next('Neighbor')).chat.endsWith(opening))
})
