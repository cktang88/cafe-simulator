import assert from 'node:assert/strict'
import {test} from 'node:test'
import {guestRecords, normalize} from './guestbook'
import {createGame} from './sim/game'

test('keeps the remembered order after retirement or a change of name',()=>{
  const g=createGame()
  g.regulars={Ivy:3,Kate:1,Theo:2}
  g.visits={
    Ivy:{day:3,rating:4,favorite:'recipe-1',itemName:'Café floréal',party:2,modifier:'Oat milk',
      wantsSeat:true,takeaway:true,oat:true,decaf:true},
    Kate:{day:3,rating:5,favorite:'latte-hot',itemName:'My latte',wantsSeat:false,takeaway:false},
    Theo:{day:2,rating:5,favorite:'latte-hot',itemName:'Latte',takeaway:false,wantsSeat:true},
  }
  const original=JSON.stringify(g)
  const [ivy,kate,theo]=guestRecords(g)
  assert.equal(ivy.portrait,0)
  assert.equal(ivy.order,'2 × Café floréal · Oat milk')
  assert.ok(ivy.keywords.includes(normalize('  CAFE FLOREAL  ')))
  assert.deepEqual(ivy.notes,['To go · Wanted a seat','Prefers oat milk and decaf','Retired from the menu'])
  assert.equal(kate.order,'My latte')
  assert.deepEqual(kate.notes,['For here · Wanted takeaway','Now called Latte'])
  assert.deepEqual(theo.notes,['For here'])
  assert.equal(JSON.stringify(g),original)
})

test('handles legacy visits without assuming a service method or party size',()=>{
  const g=createGame()
  g.regulars={'Leo C.':5,Iman:2,Bea:1}
  g.visits={
    'Leo C.':{day:4,favorite:'latte-hot',rating:3},
    Iman:{day:5,favorite:'matcha-hot',rating:4},
    Bea:{day:3,favorite:'recipe-7',rating:5},
  }
  const [iman,leo,bea]=guestRecords(g)
  assert.equal(iman.name,'Iman')
  assert.equal(iman.portrait,3)
  assert.equal(leo.portrait,4)
  assert.equal(leo.order,'Latte')
  assert.deepEqual(leo.notes,[])
  assert.equal(bea.order,'Retired item')
  assert.equal(bea.portrait,undefined)
})

test('the guest note remembers a replacement without changing the favorite',()=>{
  const g=createGame()
  g.regulars.Ivy=1
  g.visits.Ivy={day:1,rating:4,favorite:'latte-hot',concern:'cool',remedy:'remake'}
  const [entry]=guestRecords(g)
  assert.equal(entry.order,'Latte')
  assert.ok(entry.keywords.includes('lukewarm'))
  assert.ok(entry.keywords.includes('remade'))
})

test('a group visit is searchable without mixing up who ordered oat milk',()=>{
  const g=createGame()
  g.regulars.Ivy=2
  g.visits.Ivy={day:1,rating:4,favorite:'latte-hot',party:2,round:[
    {favorite:'recipe-8',itemName:'Lavender Fog',base:'latte',temp:'iced',modifier:'Oat milk'},
  ]}
  const [entry]=guestRecords(g)
  assert.equal(entry.order,'Latte')
  assert.deepEqual(entry.notes,['Also ordered Lavender Fog (oat milk)'])
  assert.ok(entry.keywords.includes('lavender fog'))
})
