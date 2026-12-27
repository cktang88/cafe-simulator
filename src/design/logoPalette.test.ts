import assert from 'node:assert/strict'
import test from 'node:test'
import {createGame,validateGame} from '../sim'
import {collections,validDesign} from '../sim/design'
import {currentPlan,renovate,renovationQuote} from '../sim/renovation'
import {contrast,printColors} from './contrast'
import {book,detail,finishFor,history,replaceScheme} from './history'
import {houseStyles,logoPalette} from './logoPalette'

test('logo paint repeats across every collection without losing natural finishes or print contrast',()=>{
  for(const {design} of Object.values(collections)){
    for(const color of ['#7d3747','#ffffff','#000000','#ffff00','#4aFEbc','#001efe','#777777']){
      for(const paper of [design.paper,color,'#757575','#000000']){
        const source=Object.freeze({...design,paper})
        const next=logoPalette(source,color)
        assert.ok(validDesign(next))
        assert.deepEqual(logoPalette(next,color),next)
        assert.equal(next.enamel,color)
        assert.equal(next.accent,color)
        if(contrast(paper,color)>=4.5)assert.equal(next.ink,color)
        assert.ok(contrast(paper,next.ink)>=4.5)
        assert.equal(printColors(next).adjusted,false)
        for(const key of Object.keys(source) as (keyof typeof source)[]){
          if(!['ink','accent','enamel','panels','ceramic','upholstery'].includes(key))assert.equal(next[key],source[key])
        }
      }
    }
  }
})

test('one undo restores the draft and applying retains individual furniture, angles and cash',()=>{
  const game=createGame()
  const cash=game.money
  const plan=detail(currentPlan(game.decor),6,{upholstery:'#100807',angle:25})
  const next=replaceScheme(plan,logoPalette(plan.design,game.brand.color))
  assert.notEqual(next.design.upholstery,plan.design.upholstery)
  assert.equal(finishFor(next,6).upholstery,'#100807')
  assert.equal(finishFor(next,7).upholstery,next.design.upholstery)
  assert.equal(next.pieces[6]?.angle,25)
  const h=history(book(plan),{edit:next,time:1})
  assert.deepEqual(history(h,'undo').present,plan)
  assert.deepEqual(history(history(h,'undo'),'redo').present,next)
  assert.equal(renovationQuote(game,next).total,0)
  assert.equal(renovate(game,next),null)
  assert.equal(game.money,cash)
  assert.ok(validateGame(JSON.parse(JSON.stringify(game))))
  assert.deepEqual(currentPlan(game.decor),next)
})

test('later renovations charge only bar, upholstery and styling with no duplicate invoice',()=>{
  const game=createGame()
  game.day=2
  const plan=currentPlan(game.decor)
  const next=replaceScheme(plan,logoPalette(plan.design,game.brand.color))
  const price=85+34+24
  assert.equal(renovationQuote(game,next).total,price)
  game.money=price-1
  assert.ok(renovate(game,next))
  assert.deepEqual(currentPlan(game.decor),plan)
  game.money=price
  assert.equal(renovate(game,next),null)
  assert.equal(game.money,0)
  assert.equal(renovationQuote(game,next).total,0)
})

test('style previews keep the palette until switched off, then restore the chosen style',()=>{
  const game=createGame(),color='#7d3747'
  const plan=currentPlan(game.decor)
  const original=houseStyles(plan.design,color,[])
  assert.equal(original.matched,false)
  const mixed=houseStyles(original.mixed,color,[plan])
  assert.equal(mixed.active?.name,'Oak & linen')
  assert.equal(mixed.matched,true)
  for(const style of mixed.styles){
    const next=houseStyles(style.design,color,[plan,{...plan,design:original.mixed}])
    assert.equal(next.active?.name,style.name)
    assert.equal(next.matched,true)
    assert.equal(next.mixed.enamel,color)
    assert.deepEqual(next.original,style.base)
    assert.deepEqual(houseStyles(style.design,color,[]).original,style.base)
    assert.equal(houseStyles(next.original,color,[]).matched,false)
    assert.deepEqual(houseStyles({...style.design,wall:'#aaaaaa'},color,[plan,{...plan,design:style.design}]).original,
      {...style.base,wall:'#aaaaaa'})
  }
})

test('restore custom paint even when matching made it identical to a preset',()=>{
  const plan=currentPlan(createGame().decor)
  const color='#7d3747'
  const custom={...plan,design:{...plan.design,upholstery:'#161711',enamel:'#21ff32'}}
  const after=logoPalette(custom.design,color)
  const palette=houseStyles(after,color,[plan,custom])
  assert.equal(palette.active?.name,'Oak & linen')
  assert.deepEqual(palette.original,custom.design)
  const turned=detail({...plan,design:after},6,{turns:2,corner:35})
  assert.deepEqual(houseStyles(after,color,[plan,custom,{...plan,design:after},turned]).original,custom.design)
  assert.deepEqual(houseStyles({...after,corner:14},color,[plan,custom,{...plan,design:after}]).original,
    {...custom.design,corner:14})
  assert.equal(houseStyles({...after,ink:'#32effe'},color,[plan,custom]).matched,false)
})
