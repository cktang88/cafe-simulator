import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  chooseEvent,coach,createGame,extensionQuote,fire,hire,nextDay,onDuty,openDay,projectedWages,
  reliefRequest,schedule,setDaysOff,tick,train,validateGame,type Game,
} from './index'
import {cents} from './common'
import {openingPlan} from './opening'
import {longShifts,steadyHours} from './relief'
import {onRota,resting,shiftsPerWeek} from './week'
import {liveShift} from '../management/liveShift'
import {hoursForecast} from '../management/shiftPlan'

function end(g:Game){
  g.nextIncident=1441 // Isolate scheduled shifts from illness and other disruptions.
  for(let i=0;i<100&&g.phase!=='report';i++){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.equal(g.phase,'report')
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
}

test('A recurring weekend break changes payroll, coverage and tomorrow’s forecast, then restores a fresh barista',()=>{
  const g=createGame(13)
  hire(g,'jo')
  hire(g,'mei')
  assert.equal(setDaysOff(g,'jo',[6,5]),null)
  assert.equal(setDaysOff(g,'mei',[0,1,2,3,4]),null)
  const [jo,mei]=g.staff
  assert.deepEqual(jo.daysOff,[5,6])
  assert.equal(shiftsPerWeek(jo),5)
  assert.equal(shiftsPerWeek(mei),2)
  let starts=0
  while(g.day<=8){
    const weekend=g.day===6||g.day===7
    const duty=weekend?mei:jo,away=weekend?jo:mei
    const late=g.day===5?g.history.reduce((n,day)=>n+(day.lateMinutes?.jo??0),0):0
    assert.equal(projectedWages(g),cents(duty.wage*(8+late/120)))
    assert.equal(onRota(g,away),false)
    assert.equal(resting(g,away),true)
    assert.equal(hoursForecast(g).values.filter(v=>v.staff.includes(away)).length,0)
    if(g.day===5){
      assert.equal(longShifts(g,jo),4)
      assert.equal(steadyHours(g,jo),4.5)
    }
    if(g.day===8){
      assert.equal(longShifts(g,jo),0)
      assert.equal(steadyHours(g,jo),5)
      assert.equal(reliefRequest(g),undefined)
    }
    assert.equal(openDay(g),null)
    assert.equal(onDuty(g,duty),true)
    assert.equal(onDuty(g,away),false)
    assert.equal(extensionQuote(g,away.id),undefined)
    assert.deepEqual(liveShift(g).assignments.map(row=>row.person),[duty])
    assert.ok(setDaysOff(g,duty.id,[0]))
    end(g)
    assert.equal(g.today.hours?.[away.id],undefined)
    assert.equal(g.today.byEmployee?.[away.id],undefined)
    starts+=g.today.hours?.jo?1:0
    const forecast=openingPlan(g)
    assert.equal(nextDay(g),null)
    assert.equal(projectedWages(g),forecast.fixed.wages)
    assert.equal(g.today.wages,0)
  }
  assert.ok(starts>4)
})

test('An empty week pauses employment and keeps progress. Invalid days and applicant edits have no effect.',()=>{
  const g=createGame()
  const jo=g.staff[0]
  assert.ok(setDaysOff(g,'jo',[1]))
  hire(g,'jo')
  coach(g,'jo','counter')
  assert.equal(openDay(g),null)
  end(g)
  assert.equal(nextDay(g),null)
  const progress=structuredClone(jo.practice)
  assert.ok(progress?.counter)
  assert.equal(setDaysOff(g,'jo',[0,1,2,3,4,5,6]),null)
  assert.equal(shiftsPerWeek(jo),0)
  assert.equal(projectedWages(g),0)
  assert.ok(train(g,'jo'))
  assert.equal(openDay(g),null)
  end(g)
  assert.equal(g.today.wages,0)
  assert.equal(nextDay(g),null)
  assert.deepEqual(jo.practice,progress)
  assert.equal(jo.learning,'counter')
  assert.equal(setDaysOff(g,'jo',[]),null)
  assert.equal(projectedWages(g),128)
  assert.equal(jo.daysOff,undefined)
  for(const bad of [[-1],[7],[2.3],[0,1,1]]){
    assert.ok(setDaysOff(g,'jo',bad))
    const invalid=structuredClone(g)
    invalid.staff[0].daysOff=bad
    assert.equal(validateGame(invalid),false)
  }
  const applicant=structuredClone(g)
  applicant.staff[1].daysOff=[1,2]
  assert.equal(validateGame(applicant),false)
  setDaysOff(g,'jo',[3])
  assert.equal(fire(g,'jo'),null)
  assert.equal(jo.daysOff,undefined)
  assert.deepEqual(jo.practice,progress)
})

test('A worker on a day off cannot appear on a ticket or be called in for a planned shift request',()=>{
  const g=createGame(13)
  hire(g,'jo')
  hire(g,'ria')
  setDaysOff(g,'ria',[0,1,2,3,4])
  assert.equal(schedule(g,'ria',7,13,'all-rounder'),null)
  for(let i=0;i<4;i++){
    openDay(g)
    if(!i){
      tick(g,1.5)
      assert.ok(g.orders.some(o=>o.assigned==='jo'))
      const invalid=structuredClone(g)
      invalid.orders.find(o=>o.assigned==='jo')!.assigned='ria'
      assert.equal(validateGame(invalid),false)
    }
    end(g)
    nextDay(g)
  }
  assert.ok(reliefRequest(g))
  assert.equal(reliefRequest(g)?.choices.some(c=>c.person.id==='ria'),false)
})
