import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  arrangeCover,chooseEvent,closeDay,coach,createGame,extensionQuote,fire,hire,nextDay,
  openDay,projectedWages,reliefRequest,schedule,setHours,tick,train,undoCover,validateGame,type Game,
} from './index'
import {cents} from './common'
import {planStaff} from './service'
import {longShifts,steadyHours} from './relief'

function reload(g:Game):Game{
  const save=JSON.parse(JSON.stringify(g))
  assert.ok(validateGame(save))
  return save
}
function finish(g:Game){
  g.nextIncident=1441 // Isolate scheduled shifts from illness and other disruptions.
  for(let i=0;i<100&&g.phase!=='report';i++){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(o=>!o.cost)),null)
    tick(g,1200)
  }
  assert.equal(g.phase,'report')
  reload(g)
}
function week(id='jo',days=4){
  // A stretch without a sick call. Attendance interruptions have separate tests.
  const g=createGame(13)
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

test('Cover the last two hours, restore the shift tomorrow and get a fresh teammate',()=>{
  let g=week()
  const offer=reliefRequest(g)!
  assert.deepEqual(offer.request,{id:'jo',late:false,start:13,end:15,story:0})
  const late=g.history.reduce((h,d)=>h+(d.lateMinutes?.jo??0)/60,0)
  assert.equal(offer.savings,cents(32+8*late))
  assert.equal(arrangeCover(g,'owner',offer.confirm),null)
  assert.equal(projectedWages(g),96)
  assert.equal(steadyHours(g,g.staff[0]),5)
  assert.equal(g.staff[0].endHour,13)
  assert.ok(fire(g,'jo'))
  assert.ok(schedule(g,'jo',7,10,'barista'))
  assert.ok(setHours(g,5,20))
  g=reload(g)
  assert.equal(openDay(g),null)
  assert.ok(undoCover(g))
  g=reload(g)
  finish(g)
  assert.equal(g.today.wages,96)
  assert.equal(g.staff[0].endHour,15)
  assert.deepEqual(g.today.hours,{jo:6})
  assert.equal(nextDay(g),null)
  assert.equal(projectedWages(g),cents(128+8*(6+late)))
  assert.equal(steadyHours(g,g.staff[0]),6)
  assert.equal(reliefRequest(g),undefined)
  assert.equal(openDay(g),null)
  finish(g)
  assert.equal(nextDay(g),null)
  assert.equal(steadyHours(g,g.staff[0]),5)
})

test('A paid applicant really works the gap, returning to the applicant book with the experience',()=>{
  let g=week('theo')
  const saved=structuredClone(g.staff[1])
  const offer=reliefRequest(g)!
  assert.equal(offer.request.late,true)
  assert.equal(arrangeCover(g,'mei',offer.confirm),null)
  g=reload(g)
  assert.equal(projectedWages(g),6*13+2*15)
  assert.equal(g.staff[1].startHour,7)
  assert.equal(g.staff[1].endHour,9)
  assert.ok(train(g,'mei'))
  assert.ok(coach(g,'mei','counter'))
  assert.equal(openDay(g),null)
  g=reload(g)
  finish(g)
  assert.ok((g.today.byEmployee?.mei??0)>0)
  assert.equal(g.today.hours?.mei,2)
  assert.deepEqual({...g.staff[1],served:0},saved)
  assert.equal(g.staff[1].served,g.today.byEmployee!.mei)
  assert.equal(nextDay(g),null)
  const late=g.history.reduce((h,d)=>h+(d.lateMinutes?.theo??0)/60,0)
  assert.equal(projectedWages(g),cents(8*13+6.5*(6+late)))
  assert.equal(hire(g,'mei'),null)
  assert.equal(g.staff[1].served,g.history.at(-1)!.byEmployee!.mei)
})

test('Offer a contiguous shift extension before hiring relief. Respect team and hour limits.',()=>{
  const g=week()
  assert.equal(hire(g,'theo'),null)
  assert.equal(schedule(g,'theo',8,13,'barista'),null)
  const q=reliefRequest(g)!
  assert.equal(q.choices[0].person.id,'theo')
  assert.equal(q.choices[0].cost,26)
  assert.equal(arrangeCover(g,'theo',q.confirm),null)
  assert.equal(g.staff[2].endHour,15)
  assert.equal(projectedWages(g),6*16+7*13)
  assert.equal(undoCover(g),null)
  assert.equal(g.staff[2].endHour,13)
  assert.equal(g.staff[0].endHour,15)
  assert.equal(schedule(g,'theo',7,11,'barista'),null)
  assert.equal(hire(g,'ria'),null)
  assert.ok(arrangeCover(g,'theo',q.confirm))
  assert.deepEqual(reliefRequest(g)!.choices,[])
  assert.equal(arrangeCover(g,'owner',reliefRequest(g)!.confirm),null)
  assert.equal(undoCover(g),null)
  reload(g)
})

test('Keep the rota or skip a request with identical consequences. The next note is different.',()=>{
  const g=week(),skipped=reload(g)
  assert.equal(arrangeCover(g,'keep',reliefRequest(g)!.confirm),null)
  assert.equal(steadyHours(g,g.staff[0]),4.5)
  assert.equal(undoCover(g),null)
  assert.equal(arrangeCover(g,'keep',reliefRequest(g)!.confirm),null)
  assert.equal(openDay(g),null)
  assert.equal(openDay(skipped),null)
  assert.deepEqual(g,skipped)
  for(let i=0;i<4;i++){
    if(i){
      assert.equal(reliefRequest(g),undefined)
      assert.equal(openDay(g),null)
    }
    finish(g)
    assert.equal(nextDay(g),null)
  }
  assert.equal(reliefRequest(g)?.request.story,1)
  assert.equal(reliefRequest(g)?.request.late,true)
})

test('Stop taking new work too close to a promised finish, without blocking other teammates',()=>{
  const g=week()
  assert.equal(arrangeCover(g,'owner',reliefRequest(g)!.confirm),null)
  assert.equal(openDay(g),null)
  const o=g.orders[0]
  g.time=13*60-.5
  o.arrivedAt=g.time-3
  assert.equal(extensionQuote(g,'jo'),undefined)
  assert.deepEqual(planStaff(g),[])
  g.staff[1].hired=true
  g.orders.push({...o,id:'more'})
  const plan=planStaff(g)
  assert.equal(plan.length,1)
  assert.equal(plan[0].employee.id,'mei')
})

test('An undo after reload restores both shifts exactly. Reject malformed or impossible cover.',()=>{
  const g=week(),before=JSON.stringify(g)
  assert.equal(arrangeCover(g,'ria',reliefRequest(g)!.confirm),null)
  assert.equal(undoCover(g),null)
  assert.equal(JSON.stringify(g),before)
  assert.equal(arrangeCover(g,'ria',reliefRequest(g)!.confirm),null)
  const h=reload(g)
  assert.equal(undoCover(h),null)
  assert.equal(JSON.stringify(h),before)
  const r=g.today.relief!
  for(const bad of [{id:'eve'},{late:true},{end:16},{story:88},{keep:true},
    {cover:{...r.cover!,id:'jo'}},{cover:{...r.cover!,start:3}},{cover:{...r.cover!,trial:false}}]){
    const badSave=structuredClone(g)
    Object.assign(badSave.today.relief!,bad)
    assert.equal(validateGame(badSave),false)
  }
})
