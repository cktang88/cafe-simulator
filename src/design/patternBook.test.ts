import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../sim'
import {currentPlan,renovationQuote,renovate,validPlan} from '../sim/renovation'
import {collections} from '../sim/design'
import {readShelf,saveShelf,readDrawing,writeDrawing,maxBytes,validTitle} from './patternBook'

test('a shared drawing keeps geometry, finishes, pieces and costs without changing the open shop',()=>{
  const g=createGame()
  g.day=3
  const plan=currentPlan(g.decor)
  plan.design={...collections.mill.design,corner:10,diameter:244}
  plan.layout[2]='bistro'
  plan.pieces[2]={turns:2,table:'oval',bend:47,upholstery:'#A33444'}
  const drawing=readDrawing(writeDrawing({title:'   Early  Spring   ',plan}))!
  assert.equal(drawing.title,'Early Spring')
  assert.deepEqual(drawing.plan,plan)
  assert.notEqual(drawing.plan,plan)
  const quote=renovationQuote(g,plan)
  assert.deepEqual(renovationQuote(g,drawing.plan),quote)
  assert.equal(g.decor.layout[2],null)
  const cash=g.money
  assert.equal(renovate(g,drawing.plan),null)
  assert.equal(g.money,cash-quote.total)
  assert.deepEqual(currentPlan(g.decor),plan)
})

test('only complete room data crosses into the editor',()=>{
  const plan=currentPlan(createGame().decor)
  const drawing=JSON.parse(writeDrawing({title:'Corner House',plan}))
  assert.equal(readDrawing('{'),null)
  assert.equal(readDrawing(JSON.stringify(plan)),null)
  assert.equal(readDrawing(' '.repeat(maxBytes+1)),null)
  assert.equal(validTitle(' \u200b'),false)
  assert.equal(validTitle('The Blue Café'),true)
  assert.equal(validTitle('A'.repeat(41)),false)
  for(const changes of [
    {version:2},{title:{}},{plan:{...plan,pieces:[]}},
    {plan:{...plan,layout:Array(12).fill('unknown')}},
    {plan:{...plan,design:{...plan.design,wall:'url(test)'}}},
    {plan:{...plan,design:{...plan.design,bend:-20}}},
  ])assert.equal(readDrawing(JSON.stringify({...drawing,...changes})),null)
  const edited=readDrawing(JSON.stringify({...drawing,money:99,plan:{...plan,loan:0}}))!
  assert.deepEqual(Object.keys(edited.plan),['design','layout','pieces'])
  assert.equal(validPlan({...plan,pieces:Array(12)}),false)
})

test('a tab with stale drawings, a blocked browser or a malformed library cannot erase anything',()=>{
  let data:string|null=null
  const storage=()=>({getItem:()=>data,setItem:(_k:string,s:string)=>data=s})
  const d={title:'Garden',plan:currentPlan(createGame().decor)}
  const tab=readShelf(storage)
  const next=saveShelf(tab,[d],storage)!
  assert(next.canWrite)
  assert.equal(saveShelf(tab,[],storage),null)
  assert.deepEqual(readShelf(storage).drawings,[d])
  assert.deepEqual(saveShelf(next,[],storage)?.drawings,[])
  data='[42]'
  assert.equal(saveShelf(readShelf(storage),[d],storage),null)
  assert.equal(data,'[42]')
  assert.equal(readShelf(()=>{throw Error('blocked')}).canWrite,false)
  assert.equal(saveShelf(tab,[d],()=>{throw Error('quota')}),null)
})

test('earlier drawings keep their existing glass, newer ones preserve a complete window treatment',()=>{
  const g=createGame()
  g.day=2
  const plan=currentPlan(g.decor)
  const old=JSON.parse(writeDrawing({title:'First room',plan}))
  for(const key of ['shelving','taskLight','dressing','privacy','curtain'])delete old.plan.design[key]
  const migrated=readDrawing(JSON.stringify(old))!
  assert.deepEqual(migrated.plan,plan)
  assert.equal(renovationQuote(g,migrated.plan).total,0)
  for(const dressing of ['open','linen','shutters','etched'] as const){
    const design={...plan.design,dressing,privacy:620,curtain:'#f7efd0'}
    const restored=readDrawing(writeDrawing({title:'Street side',plan:{...plan,design}}))!
    assert.deepEqual(restored.plan.design,design)
    assert.equal(renovationQuote(g,restored.plan).total,dressing==='open'?0:72)
  }
  for(const changes of [{privacy:390},{dressing:'linen'},{dressing:'linen',privacy:400},{...plan.design,privacy:1800}]){
    old.plan.design={...migrated.plan.design,...changes}
    if(!('curtain' in changes))delete old.plan.design.curtain
    assert.equal(readDrawing(JSON.stringify(old)),null)
  }
})

test('old drawings keep a bare aisle until a complete inlay is specified',()=>{
  const p=currentPlan(createGame().decor)
  const old=JSON.parse(writeDrawing({title:'Before trim',plan:p}))
  for(const key of ['aisle','aisleTint','aisleWidth'])delete old.plan.design[key]
  delete old.plan.design.sconce;delete old.plan.design.wallLight
  const migrated=readDrawing(JSON.stringify(old))!
  assert.equal(migrated.plan.design.sconce,'none')
  assert.equal(migrated.plan.design.aisle,'none')
  old.plan.design.aisle='mosaic'
  assert.equal(readDrawing(JSON.stringify(old)),null)
  old.plan.design.aisleTint='#123456'
  old.plan.design.aisleWidth=1040
  assert.equal(readDrawing(JSON.stringify(old))!.plan.design.aisle,'mosaic')
})

test('legacy tabletops stay timber and custom stone, tile and edging survive a drawing',()=>{
  const g=createGame()
  g.day=3
  const plan=currentPlan(g.decor)
  const old=JSON.parse(writeDrawing({title:'Bistro',plan}))
  for(const k of ['tabletop','topTint','edging'])delete old.plan.design[k]
  assert.deepEqual(readDrawing(JSON.stringify(old))!.plan,plan)
  old.plan.design.edging='classic'
  assert.equal(readDrawing(JSON.stringify(old)),null)
  plan.design.topTint='#aabbcc'
  assert.equal(renovationQuote(g,plan).total,0)
  plan.pieces[7]={turns:0,topTint:'#cedefe'}
  assert.equal(renovationQuote(g,plan).total,0)
  plan.design.tabletop='marble'
  plan.design.edging='trim'
  assert.equal(renovationQuote(g,plan).total,56+8)
  plan.pieces[7]={turns:0,tabletop:'petal',edging:'metal',topTint:'#fffede'}
  const restored=readDrawing(writeDrawing({title:'Inlay',plan}))!
  assert.deepEqual(restored.plan,plan)
  assert.equal(renovationQuote(g,restored.plan).total,56+8)
  assert.equal(renovate(g,restored.plan),null)
  assert.equal(renovationQuote(g,restored.plan).total,0)
})
