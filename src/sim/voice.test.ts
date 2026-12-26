import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay} from './index'
import {acknowledgment,brief,familiarVoice} from './voice'
import {guestLine,respond} from './dialogue'
import {greeting} from './dialogue'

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
