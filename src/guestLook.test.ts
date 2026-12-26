import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {customerPortrait,portraitRoster,walkInName} from './sim/customers'
import {guestLook} from './guestLook'

test('each walk-in and pickup contact keeps the correct head and their own named portrait',()=>{
  const roster=portraitRoster()
  assert.equal(roster.length,208)
  assert.equal(new Set(roster.map(p=>p.name.toLowerCase())).size,roster.length)
  for(const {portrait,name} of roster){
    assert.match(name,/^[A-Za-z]+$/)
    const look=guestLook(portrait,name)!
    assert.equal(look.name,name)
    assert.equal(look.block,0)
    assert.equal(guestLook((portrait+1)%16,name),undefined)
    if(!walkInName(name)){
      assert.equal(look.slot,undefined)
      continue
    }
    const selected=new Set([look.name])
    for(const initial of 'BCHKPST'){
      const extended=guestLook(portrait,name+' '+initial+'.')!
      assert.equal(customerPortrait(extended.name),portrait)
      assert.equal(extended.block,selected.size)
      const original=guestLook(portrait,extended.name)!
      assert.equal(original.slot,extended.slot)
      selected.add(extended.name)
    }
    assert.equal(selected.size,8)
  }
  assert.equal(guestLook(0,'Event guest'),undefined)
})
