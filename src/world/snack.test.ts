import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createGame} from '../sim'
import {seating} from './seating'
import {placeSetting} from './placeSetting'
import {dispose} from './build'
import {mealStage} from './snack'
import {finishDrink} from './tableware'

test('a party gets separate servings, plate contact and crumbs at its own rotation',async()=>{
  const g=createGame()
  const seats=seating(g.decor.layout).find(f=>f.item==='bistro')!.seats
  const room=new T.Group()
  const guest={customer:'Eli',portrait:3,party:2,until:550,since:450,portions:1,pastry:'bagel'}
  g.visits.Eli={day:1,rating:4,favorite:'latte-hot',party:2,round:[
    {favorite:'matcha-iced',base:'matcha',temp:'iced',itemName:'Iced matcha',modifier:'Oat milk'},
  ]}
  let ready!:()=>void
  const meal=new Promise<void>(r=>{ready=r})
  const lead=placeSetting(g,seats[0],guest,0,'chat',()=>ready())
  const second=placeSetting(g,seats[1],guest,1,'chat',()=>assert.fail('only one pastry on ticket'))
  room.add(lead.root,second.root)
  await meal
  const snack=lead.snack!
  assert.equal(second.snack,undefined)
  assert.ok(second.drink&&lead.drink)
  assert.equal(lead.drink.name,'table-latte-hot')
  assert.equal(second.drink.name,'table-matcha-iced')
  assert.equal(lead.drink.getObjectByName('vessel')?.userData.iced,false)
  assert.equal(second.drink.getObjectByName('vessel')?.userData.iced,true)
  assert.equal(snack.side,-1)
  assert.equal(snack.level,0)
  assert.ok(snack.pickup.y>.03)
  const crumbs=snack.plate.getObjectByName('buttery flakes') as T.Mesh
  assert.ok(!snack.piece.visible&&!crumbs.visible)
  assert.ok(!snack.advance(mealStage(0)))
  const x=snack.pickup.x
  assert.ok(snack.advance(mealStage(.51)))
  assert.ok(snack.pickup.x>x)
  assert.ok(crumbs.visible)
  const count=crumbs.geometry.drawRange.count
  assert.ok(!snack.advance(mealStage(.4)))
  assert.ok(snack.advance(mealStage(.97)))
  assert.ok(crumbs.geometry.drawRange.count>count)
  assert.equal(snack.level,5)
  assert.equal(snack.plate.getObjectByName('torn crumb')!.parent!.visible,false)
  assert.ok(finishDrink(lead.drink,.81))
  assert.ok(!finishDrink(lead.drink,.67))
  assert.ok(finishDrink(lead.drink,.99))
  dispose(room)
})
