// node --import tsx tools/shift-audit.mjs
// Fourteen days, ten seeds, no browser or renderer. Each run starts with
// the same menu, hours, stock and one full-time barista.
import assert from 'node:assert/strict'
import {
  chooseEvent, createGame, hire, margin, nextDay, openDay, openingHelp,
  tick, validateGame,
} from '../src/sim/index.ts'
import {repeatCandidates} from '../src/sim/products.ts'
import {pantrySpecial,startPantrySpecial} from '../src/backroomAdvice.ts'

function tradingDay(game) {
  assert.equal(openingHelp(game),null)
  assert.equal(openDay(game),null)
  while(game.phase!=='report'){
    if(game.event) {
      const free=game.event.options.findIndex(choice=>!choice.cost)
      assert.notEqual(free,-1)
      assert.equal(chooseEvent(game,free),null)
    }
    tick(game,1900)
  }
  assert.ok(validateGame(game))
}

function run(seed,mode) {
  const game=createGame(seed)
  assert.equal(hire(game,'jo'),null)
  const result={cash:0,profit:0,served:0,pantry:0,bakery:0,pastries:0,mugs:0,repeats:0,specials:0}
  for(let day=1;day<=14;day++){
    if(mode==='specials'||mode==='both'){
      for(const [id,stock] of Object.entries(game.inventory)){
        if(stock.lots[0]?.expires!==day+1)continue
        const choice=pantrySpecial(game,id)
        if(!choice)continue
        assert.equal(startPantrySpecial(game,id,choice.recipe.id),null)
        result.specials++
      }
    }
    tradingDay(game)
    const ledger=game.today
    result.cash=game.money
    result.profit+=margin(ledger)
    result.served+=ledger.served
    result.pantry+=ledger.wasteAtClose.pantry
    result.bakery+=ledger.wasteAtClose.bakery
    result.mugs+=ledger.byProduct.mug??0
    for(const p of game.products)if(p.category==='bakery')result.pastries+=ledger.byProduct[p.id]??0
    if(day===14)break
    const repeats=new Set()
    if(mode==='repeats'||mode==='both')for(const row of repeatCandidates(game))repeats.add(row.id)
    result.repeats+=repeats.size
    assert.equal(nextDay(game,undefined,repeats),null)
  }
  return result
}

const summaries={}
for(const mode of ['baseline','repeats','specials','both']){
  const runs=Array.from({length:10},(_,i)=>run((i+1)*19+4,mode))
  summaries[mode]=Object.fromEntries(Object.keys(runs[0]).map(key=>{
    const mean=runs.reduce((sum,row)=>sum+row[key],0)/runs.length
    return [key,Number(mean.toFixed(2))]
  }))
}
console.table(summaries)
