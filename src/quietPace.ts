import {lull,minutesPerSecond} from './sim/featured'
import type {Game} from './sim/types'

// A large browser tick at 4× can advance two seconds. Keep that room
// before an incident or closing and three seconds before a walk-in.
function limit(g:Game,quiet:NonNullable<ReturnType<typeof lull>>){
  const buffer=2*minutesPerSecond(g)
  return Math.min(quiet.stop,quiet.until-buffer,g.nextIncident-buffer)
}

// Keep the simulation and actor mixer on one speed. The owner's
// deliberate half-speed setting stays in force through a lull.
export function quietPace(g:Game,speed:number,enabled:boolean){
  if(!enabled||speed<1||speed>=4||g.orders.length)return speed
  const quiet=lull(g)
  return quiet&&g.time<limit(g,quiet)?4:speed
}

export function nextSeconds(g:Game,speed:number,actual:number){
  const quiet=lull(g)
  if(!quiet)return 0
  const rate=minutesPerSecond(g)
  const normal=Math.max(0,(quiet.until-g.time)/rate)
  const fast=actual===speed?0:Math.max(0,(limit(g,quiet)-g.time)/rate)
  return Math.max(1,Math.ceil(fast/actual+(normal-fast)/speed))
}
