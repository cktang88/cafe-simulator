import assert from 'node:assert/strict'
import test from 'node:test'
import {createGame,validateGame} from './index'
import {emblems,layouts,letters,maxPoints,maxStrokes,monogram} from './print'

test('existing cafés and custom imprints survive a save round trip',()=>{
  const g=createGame()
  for (const logo of emblems) {
    g.brand={name:'L’été à Arles',color:'#ece9e6',logo}
    assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  }
  for (const layout of layouts) {
    g.brand={...g.brand,layout,logo:'monogram',initials:'ÉÅ'}
    assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
    g.brand={...g.brand,logo:'drawing',strokes:[[0,100,33,67],[49,83]]}
    assert.ok(validateGame(JSON.parse(JSON.stringify(g))))
  }
})

test('monograms have up to three letters, including accented and non-Latin initials',()=>{
  const b=createGame().brand
  assert.equal(monogram(b),'HO')
  assert.equal(monogram({...b,name:'E\u0301té & café'}),'ÉC')
  assert.equal(monogram({...b,name:'بيت البن'}),'با')
  assert.equal(monogram({...b,name:'123'}),'C')
  assert.equal(letters('  E\u0301/À雲MORE'),'ÉÀ雲')
})

test('rejects invalid or excessive artwork, even when the drawing is inactive',()=>{
  const g=createGame()
  const invalid=[
    {layout:'poster'}, {initials:''},{initials:'too many'},{initials:'a1'},{initials:1},
    {logo:'drawing'},{strokes:null},{strokes:[]},{strokes:'M0 0Z'},{strokes:[1]},
    {strokes:[[]]},{strokes:[[0,1,2]]},{strokes:[[-1,1]]},{strokes:[[1,101]]},
    {strokes:[[1,null]]},{strokes:[[1,.5]]},{strokes:[['5',3]]},
    {strokes:[Array(2*maxPoints+2).fill(1)]},{strokes:Array(maxStrokes+1).fill([0,0])},
  ]
  for(const bad of invalid)assert.equal(validateGame({...g,brand:{...g.brand,...bad}}),false)
})

test('a name needs a visible glyph and preserves joiners within a real name',()=>{
  for(const name of ['\u200b\u200b','\u200c\u200d',' \u2060\u034f','\u2800','\u3164','\u0301']){
    const g=createGame()
    g.brand.name=name
    assert.equal(validateGame(g),false)
  }
  for(const name of ['دست\u200cساز','👩\u200d🍳','茶屋','Café']){
    const g=createGame()
    g.brand.name=name
    assert.equal(validateGame(g),true)
    assert.equal(g.brand.name,name)
  }
})
