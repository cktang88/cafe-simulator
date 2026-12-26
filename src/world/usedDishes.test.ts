import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {clearTable,createGame,openDay,type TableReset} from '../sim'
import {dirtyTables,usedSetting} from './usedDishes'
import {seating} from './seating'
import {leaveDishes} from '../sim/clearing'

function served(chairs:string[],cups:TableReset['cups']='hot',returned=false):TableReset {
  return {chairs,cups,plates:chairs.length,water:true,returned,from:422,due:430}
}

test('empty place settings fit each countertop, with no tall dishes at a self-return place',()=>{
  const g=createGame()
  g.decor.layout=['sofa','bench','bistro','stool','communal']
  for(const fixture of seating(g.decor.layout))for(const seat of fixture.seats) {
    const table=fixture.item==='stool'?1:.753
    for(const temp of [null,'iced','hot'] as const)for(const returned of [true,false]){
      const root=usedSetting(g,seat,served([seat.id],temp,returned),0)
      const bounds=new T.Box3().setFromObject(root)
      assert.equal(root.name,'clear-'+seat.id)
      assert.ok(bounds.min.y>table-.001 && bounds.min.y<table+.002)
      assert.ok(bounds.max.y<table+(returned?.011:.152))
      if(!returned)assert.ok(bounds.max.y>table+.109)
      let draws=0
      root.traverse(obj=>{if(obj instanceof T.Mesh)draws++})
      assert.ok(draws<=(returned?2:7))
    }
  }
})

test('an untouched reset retains its resources, a cleared table disappears while paused',()=>{
  const g=createGame()
  openDay(g)
  g.time=422
  const a=served(['3-0']),b=served(['7-0','7-1'],'iced')
  g.clearing=[a,b]
  const group=new T.Group()
  const resets=dirtyTables(group,g,seating(g.decor.layout).flatMap(f=>f.seats))
  assert.equal(resets.sync(),true)
  const prior=group.getObjectByName('clear-7-1')
  assert.ok(prior)
  assert.ok(group.getObjectByName('clear-3-0'))
  assert.equal(resets.sync(),false)
  assert.equal(clearTable(g,3,a.from),null)
  assert.equal(resets.sync(),true)
  assert.equal(group.getObjectByName('clear-3-0'),undefined)
  assert.equal(group.getObjectByName('clear-7-1'),prior)
  resets.dispose()
  assert.equal(group.children.length,0)
})

test('the same table holds both a finished saucer and a tall empty iced glass after reload',()=>{
  const g=createGame()
  const pair=seating(g.decor.layout).find(f=>f.item==='bistro')!.seats
  g.visits.Ivy={day:1,rating:4,favorite:'latte-hot',party:2,temp:'hot',round:[
    {favorite:'matcha-iced',base:'matcha',temp:'iced',itemName:'Iced matcha',modifier:'Light ice'},
  ]}
  leaveDishes(g,{customer:'Ivy',chairs:pair.map(s=>s.id),portrait:0,party:2,until:g.time})
  const reset:TableReset=JSON.parse(JSON.stringify(g.clearing![0]))
  const [hot,cold]=pair.map((seat,i)=>new T.Box3().setFromObject(usedSetting(g,seat,reset,i)))
  assert.ok(hot.max.y<.753+.1)
  assert.ok(cold.max.y>.753+.14)
})
