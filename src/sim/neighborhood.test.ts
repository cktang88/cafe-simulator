import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame, launchCampaign, type Game, type Visit} from './index'
import {customerPortrait, setWalkIn} from './customers'

// Fill the same bounded name pool players encounter without duplicating the
// guest list in this test or needing to run several thousand full orders.
function fullBook(){
  const g=createGame(2737)
  for(let i=0;i<2000;i++){
    setWalkIn(g,7*60)
    const name=g.approaching!
    if(g.visits[name])return g
    g.visits[name]={favorite:'latte-hot',day:g.day,rating:1}
    g.regulars[name]=1
  }
  throw Error('Expected a finite walk-in roster')
}
const shop=fullBook()
function neighborhood(){
  const g=structuredClone(shop)
  g.day=8
  for(const [i,v] of Object.values(g.visits).entries()){
    v.rating=i%4===0?1:4
    v.persona=i%5===0?'Office run':'Neighbor'
  }
  return g
}
function draw(g:Game,at:number,n:number,include:(v:Visit,name:string)=>boolean){
  let count=0
  for(let i=0;i<n;i++){
    setWalkIn(g,at)
    const name=g.approaching!
    if(include(g.visits[name],name))count++
  }
  return count
}

test('a full guest book still honors fresh faces, reservations and poor reviews',()=>{
  const g=neighborhood()
  const [today,booked,reserved]=Object.keys(g.visits).slice(1,4)
  g.visits[today].day=g.day
  g.preorder={customer:booked,productId:'latte-hot',name:'Latte',price:4.75,modifier:'',until:12}
  const lead=customerPortrait(reserved)!
  g.guests=[{customer:reserved,portrait:lead,party:2,companions:[(lead+1)%16],until:620}]
  const offLimits=new Set([lead,(lead+1)%16])
  assert.equal(draw(g,8*60,240,(v,name)=>
    v.rating<3||v.day===g.day||name===booked||offLimits.has(customerPortrait(name)!)),0)
})

test('tastings invite existing office groups at the scheduled rush',()=>{
  const g=neighborhood()
  const count=(base:Game,at:number)=>draw(structuredClone(base),at,360,v=>v.persona==='Office run')
  const morning=count(g,8*60),lunch=count(g,12*60)
  const evening=count(g,14*60)
  assert.equal(launchCampaign(g,'office'),null)
  assert.ok(count(g,8*60)>morning*1.65)
  assert.ok(count(g,12*60)>lunch*1.65)
  assert.ok(count(g,14*60)<count(g,8*60))
  assert.ok(count(g,14*60)>=evening)
})

test('loyalty cards keep attracting repeat customers after the last new face has visited',()=>{
  const g=neighborhood()
  const frequent=Object.keys(g.visits).filter((_,i)=>i%7===0)
  for(const name of frequent)g.regulars[name]=6
  const count=(base:Game)=>draw(structuredClone(base),10*60,360,(_,name)=>base.regulars[name]>1)
  const ordinary=count(g)
  assert.equal(launchCampaign(g,'loyalty'),null)
  assert.ok(count(g)>ordinary*1.35)
})
