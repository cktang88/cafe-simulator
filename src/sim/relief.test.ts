import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  chooseEvent,closeDay,createGame,hire,nextDay,openDay,schedule,tick,validateGame,type Game,
} from './index'
import {longShifts,steadyHours} from './relief'

function reload(g:Game):Game{
  const save=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(save))
  return save
}
function finish(g:Game){
  for(let i=0;i<100&&g.phase!=='report';i++){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.equal(g.phase,'report')
  reload(g)
}
function week(id='jo',days=4){
  const g=createGame(91)
  assert.equal(hire(g,id),null)
  while(g.day<=days){
    assert.equal(openDay(g),null)
    finish(g)
    assert.equal(nextDay(g),null)
  }
  return reload(g)
}

test('Long shifts gradually move up fatigue by one hour at most. A single short day clears it.',()=>{
  const g=week(),e=g.staff[0]
  assert.equal(longShifts(g,e),4)
  assert.equal(steadyHours(g,e),4.5)
  for(let i=0;i<4;i++){
    assert.equal(openDay(g),null)
    finish(g)
    assert.equal(nextDay(g),null)
  }
  assert.equal(steadyHours(g,e),4)
  assert.equal(schedule(g,e.id,7,11,'barista'),null)
  assert.equal(openDay(g),null)
  finish(g)
  assert.equal(g.today.hours?.jo,4)
  assert.equal(nextDay(g),null)
  assert.equal(steadyHours(g,e),5)
  assert.equal(longShifts(g,e),0)
})

test('Early close pays booked hours but only time worked counts towards fatigue',()=>{
  const g=week()
  assert.equal(openDay(g),null)
  assert.equal(closeDay(g),null)
  finish(g)
  assert.ok((g.today.hours?.jo??0)<=1)
  assert.equal(g.today.wages,128)
  assert.equal(nextDay(g),null)
  assert.equal(longShifts(g,g.staff[0]),0)
})

test('Timesheets are optional, bounded to ten hours per person, and only saved at settlement',()=>{
  const g=week()
  for(const shift of g.history)delete shift.hours
  reload(g)
  assert.equal(steadyHours(g,g.staff[0]),5)
  const rows:Record<string,number>[]=[{jo:0},{jo:10.25},{jo:1.53},{eve:7},{jo:1,mei:2,ria:3,theo:4}]
  for(const row of rows){
    g.history[0].hours=row
    assert.equal(validateGame(g),false)
  }
  g.history[0].hours={jo:7.25}
  reload(g)
  g.today.hours={jo:7.25}
  assert.equal(validateGame(g),false)
})
