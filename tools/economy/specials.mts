// Isolate drink choice from traffic. Same weekday, weather, stock and staff.
import assert from 'node:assert/strict'
import {addProduct,chooseEvent,createGame,editProduct,forecast,hire,nextDay,openDay,tick,validateGame,type Game} from '../../src/sim/index.ts'
import {decodeSave} from '../../src/state.ts'
import {localSave} from '../../src/shiftArchive.ts'
import {ledger} from '../../src/sim/common.ts'
import {postSeasonal,seasonalMenu} from '../../src/management/seasonalMenu.ts'

function trade(g:Game){
  assert.equal(openDay(g),null)
  while(g.phase!=='report'){
    if(g.event)assert.equal(chooseEvent(g,g.event.options.findIndex(c=>!c.cost)),null)
    tick(g,1200)
  }
  assert.ok(validateGame(g))
}

function trial(seed:number,day:number,recipe:number,rotating:boolean){
  const g=createGame(seed)
  g.day=day
  for(const stock of Object.values(g.inventory))for(const lot of stock.lots)if(lot.expires)lot.expires+=day-1
  g.today=ledger(day)
  g.history=Array.from({length:day-1},(_,i)=>ledger(i+1))
  assert.equal(hire(g,'jo'),null)
  const item=seasonalMenu({...g,day:recipe}).ideas[0]
  assert.equal(addProduct(g,item),null)
  const p=g.products.at(-1)!
  assert.equal(rotating?postSeasonal(g,p.id,g.day):editProduct(g,p.id,{special:true}),null)
  const atEight=forecast(g,8)
  const stock=g.inventory[recipe===15?'berries':'syrup']
  const before=stock.qty
  trade(g)
  return {item:p.name,atEight,cups:g.today.byProduct[p.id]??0,used:before-stock.qty}
}

const totals=[]
const n=Number(process.env.SEEDS??24)
assert.ok(Number.isInteger(n)&&n>0)
for(const recipe of [15,43]){
  let full=0,standard=0,used=0,old=0
  for(let i=0;i<n;i++){
    const seed=23+19*i
    const peak=trial(seed,recipe,recipe,true)
    const away=trial(seed,recipe===15?43:15,recipe,true)
    const ordinary=trial(seed,recipe,recipe,false)
    assert.equal(peak.atEight,away.atEight)
    assert.equal(peak.atEight,ordinary.atEight)
    assert.deepEqual(away,trial(seed,recipe===15?43:15,recipe,false))
    full+=peak.cups
    standard+=ordinary.cups
    used+=peak.used
    old+=ordinary.used
  }
  totals.push({drink:recipe===15?'Iced berry matcha':'Hazelnut mocha',shifts:n,
    peakCups:full,ordinaryCups:standard,ingredient:recipe===15?'berries (g)':'syrup (ml)',
    peakUsed:used,ordinaryUsed:old})
}
console.table(totals)

// Reopen every report from the actual local format. Two loops through
// all four seasons should reuse four recipe IDs and the same menu slots.
let game=createGame(23)
assert.equal(hire(game,'jo'),null)
const count=game.products.length
const ids=new Map<string,string>()
for(let day=1;day<=112;day++){
  if(day>1)assert.equal(nextDay(game),null)
  const page=seasonalMenu(game)
  if(day%14===1){
    const pick=page.choices.find(c=>c.p===page.ideas[0])!
    assert.equal(postSeasonal(game,pick.id,page.until),null)
  }
  const special=game.products.find(p=>p.rotation)!
  assert.equal(special.rotation!.through,page.until)
  const name=page.current.name
  if(ids.has(name))assert.equal(special.id,ids.get(name))
  ids.set(name,special.id)
  trade(game)
  assert.equal(special.enabled,day%14!==0)
  const original={game,stage:'play'} as const
  const reloaded=decodeSave(localSave(original))
  assert.ok(reloaded&&JSON.stringify(reloaded)===JSON.stringify(original))
  game=reloaded.game
}
assert.equal(ids.size,4)
assert.equal(game.products.length,count+4)
console.log('112 shifts, eight rotations, four reusable recipes. Every report reloaded.')
