import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../sim'
import {preparation} from '../sim/preparation'
import {barLayout,coffeeAnchors} from './barLayout'
import {extract,weigh,steamMilk} from './prepEspresso'
import {clearShot} from './prepStage'

test('manual shots, grinder display and steam pitcher move with the purchased machine',()=>{
  const g=createGame(72)
  const product=g.products.find(p=>p.id==='latte-hot')!
  const order={takeaway:false,modifier:''}
  const recipe={order,product,brand:g.brand,detail:false,equipment:g.equipment}
  const steps=preparation(product,order)
  for(const level of [0,1,2]){
    g.equipment.espresso.level=level
    const {offset,groups}=barLayout(level)
    assert.equal(groups.length,1+level)
    const {group,grinder,jug}=coffeeAnchors(level)
    const shot=extract(recipe,steps[1])
    assert.equal(shot.center[0],group)
    assert.equal(shot.live.children.find(c=>c.userData.brew)?.position.x,groups[0]*.001)
    const grind=weigh(recipe,steps[0])
    assert.equal(grind.center[0],grinder)
    assert.ok(Math.abs(grind.dial!.face.position.x+(.4805+offset*.001))<1e-6)
    const steam=steamMilk(recipe,steps[2])
    assert.equal(steam.center[0],jug)
    assert.equal(steam.live.children[0].position.x,(329+offset)*.001)
    for(const s of [shot,grind,steam])clearShot(s)
  }
})
