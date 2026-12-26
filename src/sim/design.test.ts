import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comfort,comfortQuote,setComfort,createGame,placeFurniture,setTheme,swapFurniture,validateGame} from './index'
import {collections,designForPiece,validDesign,dimensions,choices,pigments,oak} from './design'
import {currentPlan,renovationQuote,renovate} from './renovation'

test('all starting schemes specify every material, color and radius',()=>{
  assert.deepEqual(Object.keys(oak).sort(),Object.keys({...dimensions,...choices,...pigments}).sort())
  for(const scheme of Object.values(collections))assert.ok(validDesign(scheme.design),scheme.name)
})
test('store fit-out overrides follow furniture without changing the rest of the room',()=>{
  const g=createGame(), money=g.money
  assert.ok(validateGame(g),'legacy game with no Studio edits')
  const plan=currentPlan(g.decor)
  plan.design={...collections.mill.design}
  plan.pieces[7]={turns:3,upholstery:'#ccddff',bend:33}
  assert.equal(renovate(g,plan),null)
  assert.equal(g.money,money)
  plan.layout.fill(null)
  plan.design.wall='#fffaaa'
  assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  assert.equal(swapFurniture(g,7,2),null)
  assert.equal(g.decor.layout[2],'bistro')
  const design=g.decor.design!
  const piece=designForPiece(design,g.decor.pieces?.[2])
  assert.equal(piece.upholstery,'#ccddff')
  assert.equal(piece.bend,33)
  assert.equal(piece.wall,collections.mill.design.wall)
  assert.notEqual(design.bend,33)
  assert.equal(g.decor.pieces?.[2]?.turns,3)
  assert.equal(placeFurniture(g,2,'shelf'),null)
  assert.equal(g.decor.pieces?.[2],null)
  assert.equal(setTheme(g,'fern'),null)
  assert.deepEqual(currentPlan(g.decor).design,collections.fern.design)
})
test('edits are charged once per trade after opening, free to move, and atomic if over budget',()=>{
  const g=createGame()
  g.day=2
  const p=currentPlan(g.decor)
  p.layout.reverse()
  assert.equal(renovationQuote(g,p).total,0)
  p.design.floor='diamond'
  p.design.joint=12
  p.design.tile='#727240'
  assert.equal(renovationQuote(g,p).total,112)
  p.layout[p.layout.indexOf(null)]='lamp'
  p.layout[p.layout.indexOf('stool')]=null
  assert.equal(renovationQuote(g,p).total,112+72-24)
  g.money=80
  const old=structuredClone(g)
  assert.ok(renovate(g,p))
  assert.deepEqual(g,old)
  g.money=180
  assert.equal(renovate(g,p),null)
  assert.equal(g.money,20)
  assert.equal(renovationQuote(g,p).total,0)
  g.phase='open'
  assert.ok(renovate(g,p))
})
test('reject invalid colors, sizes, geometry types, rotations and orphan overrides',()=>{
  for(const bad of [{tile:'red'},{joint:0},{drop:Infinity},{bulb:101},{chair:'ball'},{tileWidth:1e9},{sheen:'<img>'}]){
    const g=createGame()
    g.decor.design=Object.assign({...oak},bad)
    assert.ok(!validateGame(g))
  }
  for(const bad of [{turns:4},{turns:1.5},{turns:1,wall:'#ffffff'},{turns:0,bend:101},{turns:0,constructor:2}]){
    const g=createGame(), plan=currentPlan(g.decor)
    plan.pieces[0]=bad
    assert.ok(renovate(g,plan))
    g.decor.pieces=plan.pieces
    assert.ok(!validateGame(g))
  }
  const g=createGame(), plan=currentPlan(g.decor)
  plan.pieces[2]={turns:1}
  assert.ok(renovate(g,plan))
})

test('comfort installations keep every finish and credit the lining once',()=>{
  const g=createGame()
  const before=comfort(g)
  const opening=currentPlan(g.decor)
  const cash=g.money
  assert.equal(setComfort(g,'fern'),null)
  assert.deepEqual(currentPlan(g.decor),opening)
  assert.equal(comfort(g),before+6)
  assert.equal(comfortQuote(g,'walnut'),165)
  assert.equal(g.money,cash-320)
  const draft=currentPlan(g.decor)
  draft.design={...collections.mill.design}
  draft.pieces[7]={turns:2,upholstery:'#c0ffee',bend:18}
  assert.equal(renovate(g,draft),null)
  assert.equal(setComfort(g,'walnut'),null)
  assert.equal(comfort(g),before+9)
  assert.equal(g.money,cash-485)
  for(const tier of ['fern','oak','walnut'])assert.equal(setComfort(g,tier),null)
  assert.deepEqual(currentPlan(g.decor),draft)
  assert.equal(g.money,cash-485)
  assert.ok(validateGame(g))
  const limited=createGame()
  limited.money=9
  const old=structuredClone(limited)
  assert.ok(setComfort(limited,'fern'))
  assert.deepEqual(limited,old)
})

test('price only the treatments in use on the finished windows',()=>{
  const g=createGame()
  g.day=2
  const plan=currentPlan(g.decor)
  plan.design.curtain='#88aabb'
  plan.design.privacy=660
  assert.equal(renovationQuote(g,plan).total,0)
  plan.design.dressing='shutters'
  assert.equal(renovationQuote(g,plan).total,72)
  assert.equal(renovate(g,plan),null)
  plan.design.curtain='#dae7af'
  assert.equal(renovationQuote(g,plan).total,0)
  plan.design.privacy=640
  assert.equal(renovationQuote(g,plan).total,72)
  plan.design.dressing='linen'
  assert.equal(renovationQuote(g,plan).total,72)
  assert.equal(renovate(g,plan),null)
  plan.design.curtain='#bbccdd'
  assert.equal(renovationQuote(g,plan).total,72)
})

test('inlaid work shares the flooring charge and a loose runner counts as styling',()=>{
  const g=createGame()
  const plan=currentPlan(g.decor)
  plan.design.aisle='none'
  assert.equal(renovate(g,plan),null)
  g.day=2
  plan.design.aisleWidth=1180
  plan.design.aisleTint='#1d3c34'
  assert.equal(renovationQuote(g,plan).total,0)
  plan.design.aisleWidth=1200
  plan.design.aisle='flatweave'
  assert.equal(renovationQuote(g,plan).total,24)
  plan.design.aisle='brass'
  assert.equal(renovationQuote(g,plan).total,112)
  plan.design.floor='hexagon'
  plan.design.aisle='mosaic'
  assert.equal(renovationQuote(g,plan).total,112)
  assert.equal(renovate(g,plan),null)
  plan.design.aisle='none'
  assert.equal(renovationQuote(g,plan).total,112)
})

test('the wall lights share the lighting trade and hidden dimmer settings are free',()=>{
  const g=createGame(),p=currentPlan(g.decor)
  g.day=3
  p.design.sconce='guard'
  p.design.wallLight=125
  p.design.bulb=2700
  assert.equal(renovationQuote(g,p).total,42)
  p.design.sconce='none'
  assert.equal(renovate(g,p),null)
  p.design.wallLight=25
  assert.equal(renovationQuote(g,p).total,0)
})
