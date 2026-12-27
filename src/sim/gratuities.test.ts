import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {decodeSave} from '../state'
import {tradingTarget} from './business'
import {cents} from './common'
import {
  cashChange, chooseEvent, closeDay, createGame, finishOrder, hire, margin, nextDay,
  openDay, serveOrder, spending, startOrder, teamTips, tick, validateGame, type Game,
} from './index'

function breakfast() {
  const g=createGame(2)
  assert.equal(hire(g,'jo'),null)
  assert.equal(hire(g,'mei'),null)
  assert.equal(openDay(g),null)
  const start=g.money
  const first=g.orders[0].id
  assert.equal(startOrder(g,first),null)
  assert.equal(finishOrder(g,first,1),null)
  assert.equal(serveOrder(g,first),null)
  const owner=g.today.tips
  assert.ok(owner>0)
  assert.equal(teamTips(g.today),0)
  assert.equal(g.money,cents(start+g.today.sales+owner))
  // Tips are voluntary. Observe both workers serving tipped guests
  // instead of binding either one's earnings to a particular walk-in.
  for(let i=0;i<120&&!(g.today.staffTips?.jo&&g.today.staffTips?.mei);i++){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1)
  }
  return {g,owner,start}
}

function reload(g:Game) {
  const saved=decodeSave(JSON.stringify({game:g,stage:'play'}))
  assert.ok(saved)
  return saved.game
}

test('gratuities follow the person serving each ticket, separate from wages and till',()=>{
  const {g,owner,start}=breakfast()
  const l=g.today
  const paid=l.staffTips!
  assert.ok(paid.jo>0&&paid.mei>0)
  assert.equal(teamTips(l),cents(paid.jo+paid.mei))
  assert.ok(g.log.some(e=>e.kind==='sale'&&e.text.includes('tip for Jo')))
  assert.ok(g.log.some(e=>e.kind==='sale'&&e.text.includes('tip for Mei')))
  assert.equal(l.tips,owner)
  assert.equal(l.wages,0)
  assert.equal(g.money,cents(start+l.sales+owner))
  assert.equal(tradingTarget(g).earned,cents(l.sales+owner-l.costOfGoods))
  assert.equal(closeDay(g),null)
  tick(g,120)
  assert.equal(g.phase,'report')
  assert.equal(g.money,cents(start+l.sales+owner-spending(l)))
  assert.equal(g.money,cents(start+cashChange(l)))
  assert.equal(margin(l),tradingTarget(g).balance)
  assert.equal(nextDay(g),null)
  const saved=reload(g)
  assert.deepEqual(saved.history[0].staffTips,paid)
  assert.equal(teamTips(saved.today),0)
  assert.equal(saved.today.tips,0)
})

test('an older shift keeps its booked tips and pays future employee tips directly',()=>{
  const {g,start}=breakfast()
  const booked=cents(g.today.tips+teamTips(g.today))
  g.money=cents(g.money+teamTips(g.today))
  g.today.tips=booked
  delete g.today.staffTips
  delete g.today.byEmployee
  const old=reload(g)
  assert.equal(old.money,g.money)
  assert.equal(teamTips(old.today),0)
  tick(old,60)
  assert.ok(teamTips(old.today)>0)
  assert.equal(old.today.tips,booked)
  assert.equal(old.money,cents(start+old.today.sales+booked))
  assert.deepEqual(reload(old).today,old.today)
})

test('save validation bounds paid gratuities and rejects bogus recipients',()=>{
  const {g}=breakfast()
  assert.ok(validateGame(g))
  for(const staffTips of [null,{jo:0},{jo:-1},{mei:.125},{unknown:1},{ria:1},{jo:g.today.sales}]){
    assert.equal(validateGame({...g,today:{...g.today,staffTips}}),false)
  }
})
