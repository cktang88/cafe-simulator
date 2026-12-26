import assert from 'node:assert/strict'
import test from 'node:test'
import {ledger} from './common'
import {createGame} from './index'
import {weekly} from './weekly'

function receipt(values:number[]){
  const g=createGame(228)
  g.phase='report'
  g.day=values.length
  g.history=values.map((balance,i)=>({
    ...ledger(i+1),sales:balance>0?balance:0,rent:balance<0?-balance:0,
  }))
  g.today=g.history.at(-1)!
  return g
}

test('week-end recaps use the last seven completed days with no double count or financing intake',()=>{
  const values=[20,-12,30,0,14.48,-2,4]
  const g=receipt(values)
  g.history[0].creditChange=100
  g.history[0].supplies=275.12
  g.history[0].improvements=500
  g.history[5].waste=13.14
  const before=structuredClone(g)
  const first=weekly(g)!
  assert.equal(first.profit,41.34)
  assert.equal(first.delta,undefined)
  assert.equal(first.week,1)
  assert.equal(first.weakest.day,6)
  assert.deepEqual(first.shifts.map(day=>day.name.slice(0,2)),['Mo','Tu','We','Th','Fr','Sa','Su'])
  assert.deepEqual(g,before)
  const next=receipt([...values,...values])
  next.today.tips=.01
  const second=weekly(next)!
  assert.equal(second.delta,.01)
  assert.equal(second.weakest.name,'Tuesday')
  assert.equal(second.weakest.day,9)
  assert.equal(second.zero,30/42)
  next.phase='open'
  assert.equal(weekly(next),undefined)
  for(const days of [1,6,8,15])assert.equal(weekly(receipt(Array(days).fill(0))),undefined)
})

test('zero, profitable and loss-only weeks keep every bar on the chart',()=>{
  for(const n of [-15,0,12]){
    const week=weekly(receipt(Array(7).fill(n)))!
    assert.ok(week.range>0)
    assert.ok(week.zero>=0&&week.zero<=1)
    for(const day of week.shifts){
      const end=week.zero-day.profit/week.range
      assert.ok(end>=0&&end<=1)
    }
  }
})

test('notes explain a recurring pattern without turning one rough shift into a weekly recommendation',()=>{
  const g=receipt([32,64,140,120,23,-4,2])
  for(const l of g.history){
    l.byProduct['latte-hot']=1
    l.productNames['latte-hot']='Retired drink'
  }
  g.history[0].lostByReason={'High prices':50}
  assert.match(weekly(g)!.note!,/Retired drink × 7/)
  for(const l of g.history.slice(1,3)){
    l.lostByReason={'Timed out':3,'Long line':1}
    l.lost=4
  }
  assert.match(weekly(g)!.note!,/8 parties left the queue/)
  for(const l of g.history.slice(4,7)){
    l.lostByReason={'Sold out':5}
    l.stockMisses={beans:5}
    l.lost=5
  }
  assert.match(weekly(g)!.note!,/Espresso beans ran short on 3 days/)
  for(const l of g.history.slice(4,7))delete l.stockMisses
  assert.match(weekly(g)!.note!,/15 parties found a sold-out menu/)
})
