import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../sim'
import {currentPlan,renovationQuote} from '../sim/renovation'
import {collections} from '../sim/design'
import {arrange,book,detail,finishFor,history,repeatFinish,replaceScheme} from './history'

test('one undo replays a continuous gesture and forks an edit without mutating the saved layout',()=>{
  const plan=currentPlan(createGame().decor)
  let h=book(plan)
  for(let i=0;i<=100;i++){
    h=history(h,{edit:detail(h.present,7,{corner:i}),merge:'corner',time:i*17})
  }
  assert.equal(h.before.length,1)
  assert.equal(finishFor(h.present,7).corner,100)
  h=history(h,'undo')
  assert.deepEqual(h.present,plan)
  assert.equal(h.present.pieces[7],null)
  assert.equal(finishFor(history(h,'redo').present,7).corner,100)
  h=history(h,{edit:arrange(plan,7,'sofa'),time:4000})
  assert.equal(h.after.length,0)
  assert.equal(h.present.layout[7],'sofa')
  assert.equal(plan.layout[7],'bistro')
})
test('new schemes keep local choices, and a reset preserves orientation',()=>{
  const g=createGame()
  const p=currentPlan(g.decor)
  const seat=detail(p,7,{turns:2,trim:'#112233'})
  const moved=arrange(seat,7,2)
  assert.equal(renovationQuote(g,moved).total,0)
  const next=replaceScheme(moved,collections.archive.design)
  assert.equal(finishFor(next,2).trim,'#112233')
  assert.equal(finishFor(next,2).wood,collections.archive.design.wood)
  assert.deepEqual(detail(next,2,'reset').pieces[2],{turns:2})
  assert.deepEqual(replaceScheme(next,p.design,true).pieces[2],{turns:2})
  assert.equal(arrange(next,2,null).pieces[2],null)
  assert.equal(next.pieces[7],null)
})

test('extending edited finishes only touches matching pieces and preserves orientation and individual differences',()=>{
  const g=createGame()
  g.day=2
  const plan=currentPlan(g.decor)
  const custom=detail(detail(plan,6,{corner:63,turns:3}),7,{upholstery:'#132a32',bend:38,turns:1})
  const {plan:all,count}=repeatFinish(custom,7)
  assert.equal(count,3)
  assert.deepEqual(all.pieces[6],{upholstery:'#132a32',bend:38,turns:3,corner:63})
  assert.deepEqual(all.pieces[9],{upholstery:'#132a32',bend:38,turns:0})
  assert.deepEqual(all.pieces[11],all.pieces[9])
  assert.equal(all.pieces[3],null)
  assert.equal(custom.pieces[6]?.upholstery,undefined)
  assert.equal(renovationQuote(g,all).total,32)
  assert.equal(repeatFinish(all,7).plan,all)
  assert.equal(repeatFinish(custom,0).plan,custom)
  assert.equal(repeatFinish(custom,2).count,0)
  const state=history(book(custom),{edit:all,time:76})
  assert.deepEqual(history(state,'undo').present,custom)
})
