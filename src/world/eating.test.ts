import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {seating} from './seating'
import {placeSetting} from './placeSetting'
import {amountLeft} from './tableware'
import {drinking} from './sip'
import {eating} from './eating'
import {dispose} from './build'
import type {TableMoment} from './guestMotion'

async function setup(turns=0,pastime:TableMoment['pastime']='break'){
  const game=createGame()
  const room=new T.Group(),root=new T.Group()
  game.decor.layout=['bistro']
  const seat=seating(game.decor.layout,[{turns}])[0].seats[0]
  root.position.set(seat.x,.018,seat.z)
  root.rotation.y=seat.yaw
  room.add(root)
  game.visits.Eli={day:1,rating:5,favorite:'matcha-iced'}
  const guest={customer:'Eli',portrait:2,party:1,since:450,until:530,pastry:'cookie',portions:1}
  let ready!:()=>void
  const loaded=new Promise<void>(r=>{ready=r})
  const meal=placeSetting(game,seat,guest,0,pastime,()=>ready())
  room.add(meal.root)
  await loaded
  const snack=meal.snack!,drink=meal.drink!
  const table:TableMoment={furniture:'bistro',drink,snack,pastime,checking:false,visitProgress:0,visitRate:.02}
  const bite=eating(root,2,.2,'f'),sip=drinking(root,2,.2)
  const head=new T.Vector3(0,1.2,.049),rotation=new T.Quaternion(.5,.5,.5,.5)
  function step(dt:number,coffee=true){
    if(coffee)sip.prepare(bite.busy?0:dt,table)
    bite.prepare(dt,table,!!sip.state.grip)
    sip.move(head,rotation)
    bite.move(head,rotation)
    room.updateMatrixWorld()
    assert.ok(!(sip.state.grip&&bite.state.reach),'both hands occupied')
  }
  step(0)
  return {table,room,step,bite,sip,snack,drink}
}

test('a check-in before the pickup leaves the pastry intact, after pickup it lets the guest finish',async()=>{
  for(const count of [5,12,20,29]){
    const {table,room,step,bite,snack}=await setup()
    table.visitProgress=.125
    for(let i=0;i<200&&!bite.busy;i++)step(.05,false)
    assert.ok(bite.busy,'guest did not start picking up the first bite')
    for(let i=0;i<count;i++)step(.05,false)
    const taken=count>12
    assert.equal(snack.piece.visible,taken)
    if(count%2)table.interrupted=true
    else table.checking=true
    let prior=bite.state.reach
    for(let i=0;i<120;i++){
      step(.05,false)
      assert.ok(Math.abs(bite.state.reach-prior)<.179)
      prior=bite.state.reach
    }
    assert.equal(snack.level,taken?1:0)
    assert.equal(snack.piece.visible,false)
    assert.equal(bite.busy,false)
    dispose(room)
  }
})

test('a full seated visit alternates food, conversation or work and coffee without draining a resting cup',async()=>{
  for(const [i,activity] of (['laptop','break','read','chat'] as const).entries()){
    const {table,room,step,bite,sip,snack,drink}=await setup(i,activity)
    const dt=[.12,.05,.16,.277][i]
    let raised=0,open=0,swallows=0,bites=0,last=0
    const actual=new T.Vector3(),at=new T.Vector3()
    for(let t=0;t<56;t+=dt){
      table.visitProgress=Math.min(1,t*.02)
      table.tableTime=t
      table.company=activity==='chat'
      const left=amountLeft(drink)
      step(dt)
      if(snack.level>last){bites++;last=snack.level}
      if(snack.piece.visible){
        snack.piece.getWorldPosition(actual)
        snack.plate.worldToLocal(actual)
        assert.ok(snack.piece.position.distanceTo(actual)<.00001)
        if(bite.state.lift>.95){
          snack.piece.getWorldPosition(at)
          assert.ok(at.y>1.09)
        }
      }
      if(bite.state.open>.6)open++
      if(sip.state.lift>.97)raised++
      if(left!==amountLeft(drink)){
        assert.ok(amountLeft(drink)<left)
        assert.ok(sip.state.lift>.9)
        swallows++
      }
    }
    assert.ok(raised>1&&open>1&&swallows&&bites>=3,JSON.stringify({activity,raised,open,swallows,bites}))
    assert.equal(snack.level,5)
    assert.ok(!snack.piece.visible)
    assert.equal(sip.state.lift,0)
    dispose(room)
  }
})
