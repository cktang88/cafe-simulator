import {holdForPickup,tick} from './sim/game'
import type {Game,Order} from './sim/types'

// Only the live counter waits for a pickup. No extra game minutes, changes
// to labor or inventory, or wait for the renderer in a forecast.
export function liveStep(g:Game,seconds:number){
  let last:Order|undefined
  tick(g,seconds,(_,sale)=>{
    if(!sale)return
    last=sale
    return holdForPickup
  })
  return last
}

export function finishPickup(g:Game){
  if(g.phase==='closing'&&!g.orders.length)tick(g,.001)
}

