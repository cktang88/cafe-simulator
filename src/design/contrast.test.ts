import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contrast,readable,printColors} from './contrast'
import {collections,oak} from '../sim/design'

test('printed prices stay legible for every gray and submitted house pigment, retaining readable choices',()=>{
  const pigments=[...Object.values(collections).flatMap(p=>Object.values(p.design).filter(s=>typeof s==='string'&&s.startsWith('#'))) as string[],
    ...Array.from({length:256},(_,n)=>'#'+n.toString(16).padStart(2,'0').repeat(3))]
  for(const bg of pigments)for(const fg of [bg,'#b09b83','#735378','#361813','#eeffff']){
    const color=readable(bg,fg)
    assert.ok(contrast(bg,color)>=4.5,[bg,fg,color].join(', '))
    if(contrast(bg,fg)>=4.5)assert.equal(color,fg)
  }
})
test('changing print color on a low-contrast menu never alters the saved paper or chalk color',()=>{
  for(const board of ['paper','slats','chalk'] as const){
    const d=Object.freeze({...oak,board,ink:'#aaaaaa',paper:'#aaaaab'})
    const {ink,ground,accent,adjusted}=printColors(d)
    assert.ok(adjusted)
    assert.equal(ground,board==='chalk'?d.ink:d.paper)
    assert.ok(contrast(ground,ink)>=4.5)
    assert.ok(contrast(ground,accent)>=4.5)
  }
})
