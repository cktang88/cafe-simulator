import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {createGame} from '../sim'
import {servedProduct,platePlace,waterPlace} from './placeSetting'
import {tablePlace} from './tableware'
import {local,seating} from './seating'
import {distance} from './castPath'

test('each mixed ticket fits a plate, vase and saucer for every seat across rotations',()=>{
  const layout=['sofa','bench','communal','stool','bistro']
  for(let turns=0;turns<4;turns++){
    const fixtures=seating(layout,layout.map(()=>({turns})))
    for(const f of fixtures){
      const vase=f.item==='stool'?local(f,.388,.068):
        local(f,.018,f.item==='sofa'||f.item==='bench'?.358:.03)
      for(let mask=0;mask<2**f.seats.length;mask++){
        const dishes=f.seats.flatMap((seat,i)=>{
          const activity=mask&(1<<i)?'laptop':'chat'
          return [tablePlace(f.item,seat,activity),platePlace(f.item,seat,activity)]
        })
        const waters=f.seats.map(s=>waterPlace(f.item,s))
        for(const [i,glass] of waters.entries()){
          const label=f.item+' '+mask+' water '+i
          assert(distance(glass,vase)>.094,label+' vs vase')
          for(const p of dishes)assert(distance(glass,p)>.113,label+' vs place setting')
          for(const p of waters.slice(i+1))assert(distance(glass,p)>.086,label+' vs other water')
        }
        for(const [i,p] of dishes.entries()){
          const label=f.item+' '+mask+' '+i
          assert.ok(distance(p,vase)>.129,label+' vase')
          for(const q of dishes.slice(i+1))assert.ok(distance(p,q)>.154,label+' overlap')
        }
      }
    }
  }
})

test('after a recipe retires served guests can still finish their drink or pastry',()=>{
  const g=createGame()
  for(const id of ['latte-hot','matcha-iced','muffin']){
    const item=g.products.find(p=>p.id===id)!
    const visit={favorite:item.id,base:item.base,temp:item.temp,day:1,rating:4}
    assert.equal(servedProduct(g,visit),item)
    g.products.splice(g.products.indexOf(item),1)
    const fallback=servedProduct(g,visit)
    assert.equal(fallback?.base,item.base)
    assert.equal(fallback?.temp,item.temp)
    assert.equal(fallback?.category,item.category)
  }
})

