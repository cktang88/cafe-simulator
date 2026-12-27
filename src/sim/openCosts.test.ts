import {test} from 'node:test'
import assert from 'node:assert/strict'
import {closeDay,createGame,dismissOrder,fixedCosts,hire,margin,nextDay,openDay,RENT,setHours,tick,validateGame} from './index'
import {tradingTarget} from './business'
import {utilities,utilityRate} from './openCosts'
import {cents} from './common'

test('the lease covers a normal day, the meter only counts extra quarters',()=>{
  const g=createGame()
  assert.equal(fixedCosts(g).total,RENT)
  assert.equal(utilities(g),0)
  assert.equal(setHours(g,5,23),null)
  assert.equal(utilities(g,13*60),0)
  assert.equal(utilities(g,13*60+.1),cents(utilityRate/4))
  assert.equal(utilities(g,13*60+15),cents(utilityRate/4))
  assert.equal(utilities(g),10*utilityRate)
  assert.equal(fixedCosts(g).total,RENT+10*utilityRate)
  assert.equal(tradingTarget(g).overhead,fixedCosts(g).total)
  assert.equal(setHours(g,18,23),null)
  assert.equal(utilities(g),0)
})

test('closing early releases unspent power without waiving the shift or charging twice',()=>{
  const g=createGame()
  setHours(g,5,23)
  hire(g,'jo')
  openDay(g)
  const base=g.money
  dismissOrder(g,g.orders[0].id)
  g.time=13*60+16
  const {power,total,wages}=fixedCosts(g,g.time)
  assert.equal(power,1.38)
  assert.equal(wages,128)
  assert.equal(closeDay(g),null)
  assert.equal(g.phase,'report')
  assert.equal(g.today.power,power)
  assert.equal(g.today.other,power)
  assert.equal(g.today.wages,wages)
  assert.equal(g.money,cents(base-total))
  assert.equal(margin(g.today),cents(-total-g.today.waste))
  assert.equal(tradingTarget(g).overhead,cents(total+g.today.waste))
  assert(validateGame(g))
  const copy=structuredClone(g)
  copy.today.power=10
  assert(!validateGame(copy))
  nextDay(g)
  setHours(g,8,12)
  assert(validateGame(g))
  assert.equal(g.today.power,undefined)
  assert.equal(fixedCosts(g).power,0)
})

test('the meter stops at closing even if the bar is finishing a ticket',()=>{
  const g=createGame()
  setHours(g,5,23)
  openDay(g)
  g.time=14*60
  g.orders[0].arrivedAt=g.time
  closeDay(g)
  tick(g,80)
  assert.equal(g.phase,'report')
  assert(g.time>g.today.lastCall!)
  assert.equal(g.today.power,utilityRate)
  assert(validateGame(g))
})
