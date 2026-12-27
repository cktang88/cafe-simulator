import {DAWN_MINUTES} from './sim/catalog'
import {formatTime} from './sim/common'
import type {ProductionQuote} from './sim/production'
import type {Game} from './sim/types'

// Never promise an upgraded oven's fractional-minute bell a minute early.
export const bellTime=(time:number)=>formatTime(Math.ceil(time))
export const benchTime=(g:Game)=>(g.dawnBake?.bench??0)+' / '+DAWN_MINUTES+' min'
export function bakeNotes(q:ProductionQuote){
  const slot=q.dawn
  if(slot){
    const rest=slot.rest?' · '+slot.rest+' min rest':''
    return slot.hands+' min prep'+rest+' · '+Math.ceil(slot.load.until-slot.load.from)+' min bake'
  }
  return q.supplierAt?'Ingredients due '+bellTime(q.supplierAt)+' · Automatic bake':''
}
export const bakeReady=(q:ProductionQuote)=>q.readyAt?'Ready at '+bellTime(q.readyAt):'Ready before opening'
export const bakedMessage=(q:ProductionQuote)=>q.units+(q.supplierAt?' booked · '+bellTime(q.readyAt!):
  q.readyAt?' in the oven':' ready to sell')
