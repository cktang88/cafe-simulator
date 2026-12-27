import {DAWN_MINUTES} from './catalog'
import {cents} from './common'
import {ovenCapacity} from './equipment'
import type {Game,Product} from './types'

// Overnight dough has already fermented or chilled. One owner shapes and
// portions the next load while earlier sheets proof or bake. All values are
// minutes. The first fifteen minutes also preheat the oven.
const timing:Record<string,[setup:number,perTray:number,rest:number]>={
  croissant:[6,5,60], bun:[7,5,45], bread:[5,4,45], bagel:[7,6,8],
  cookie:[4,3,10], muffin:[8,3,0], scone:[7,4,12], cake:[10,4,0],
  tart:[9,7,0], brownie:[9,3,0],
}

export const restMinutes=(p:Product)=>timing[p.base][2]

type Dawn=NonNullable<Game['dawnBake']>
type Load=Dawn['loads'][number]
export interface DawnSlot {
  hands:number
  rest:number
  bench:number
  load:Load
}

// The bench runs in booking order, the oven does not. Fit a short bake
// *before* a proofing loaf if all its trays can stay until the bell. The
// earliest possible start can only improve when another load comes out.
function firstRack(loads:Load[],capacity:number,from:number,minutes:number,trays:number){
  const starts=[from,...loads.map(j=>j.until).filter(end=>end>from)].sort((a,b)=>a-b)
  for(const start of starts){
    if(start>DAWN_MINUTES)break
    const until=cents(start+minutes)
    const overlapping=loads.filter(j=>j.from<until&&j.until>start)
    const fits=(at:number)=>overlapping.reduce((n,j)=>n+(j.from<=at&&j.until>at?j.trays:0),trays)<=capacity
    if(fits(start)&&overlapping.every(j=>j.from<=start||fits(j.from)))return {from:start,until,trays}
  }
}

export function dawnWindow(g:Game,p:Product,trays:number,minutes:number){
  const [setup,each,rest]=timing[p.base]
  let limit=0,slot:DawnSlot|undefined
  let error='No more bench time before opening. Bake during service.'
  for(let count=1;count<=4;count++){
    const hands=setup+(each+Number(!!p.flavor)+Number(!!p.topping))*count
    const bench=(g.dawnBake?.bench??0)+hands
    if(bench>DAWN_MINUTES)break
    if(bench+rest>DAWN_MINUTES){
      error='The dough still needs '+rest+' min to rest. Choose a quicker bake or return during service.'
      break
    }
    const load=firstRack(g.dawnBake?.loads??[],ovenCapacity(g),Math.max(15,bench+rest),minutes,count)
    if(!load){
      error='No oven space for that load before opening. Try fewer trays or bake during service.'
      break
    }
    limit=count
    if(trays===count)slot={hands,rest,bench,load}
  }
  return {slot,limit,error:slot?null:error}
}
