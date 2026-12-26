import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {createGame} from './sim'
import {preparation} from './sim/preparation'
import {prepCommand,prepReading} from './prepActions'

test('station instructions distinguish dry doses, drinks and packaging',()=>{
  const g=createGame()
  function commands(id:string,takeaway=false){
    const p=g.products.find(p=>p.id===id)!
    const order={takeaway,modifier:''}
    return preparation(p,order).map(s=>prepCommand(p,order,s))
  }
  const cues=(id:string,takeaway=false)=>commands(id,takeaway).map(c=>c.kind)
  assert.deepEqual(cues('latte-hot'),['grind','shot','steam','pour'])
  assert.deepEqual(cues('matcha-iced'),['sift','whisk','pour','ice'])
  assert.deepEqual(cues('green-tea-hot'),['heat','steep'])
  assert.deepEqual(cues('filter-hot'),['grind','pour','pour'])
  assert.deepEqual(cues('frappe-iced'),['grind','shot','blend','pour'])
  assert.deepEqual(cues('lemonade-iced'),['press','pour','ice'])
  assert.deepEqual(cues('cookie',true),['pack'])
  assert.deepEqual(cues('cookie'),['plate'])
  assert.deepEqual(cues('shirt'),['pack'])
  assert.equal(commands('green-tea-iced')[1].action,'Lift infuser')
  for(const p of g.products)for(const {stage,action} of commands(p.id)){
    assert(stage&&stage.length<=6)
    assert(action&&action.length<=16)
  }
})

test('readouts use the same precision as the instrument and the right units',()=>{
  assert.equal(prepReading(7.44,'g'),'7.4 g')
  assert.equal(prepReading(18,'g'),'18.0 g')
  assert.equal(prepReading(123.87,'ml'),'124 ml')
  assert.equal(prepReading(17.96,'s'),'18 s')
  assert.equal(prepReading(62.76,'°C'),'63°C')
  assert.equal(prepReading(50.11,'%'),'50%')
})
