import type {Game} from './types'

// Morning plans read the guest book but never change a visit. A simulated
// walk-in can sell a ticket and replace a visit. Only guests seated at the
// start can revise an existing record in place, e.g. after a noise spike.
export function forecastCopy(g:Game,mode:'morning'|'service'):Game {
  const {visits,regulars}=g
  const copy=structuredClone({...g,history:[],log:[],visits:{},regulars:{}})
  // Tomorrow's payroll reads the prior six attendance records at most.
  if(mode==='morning')return {...copy,history:g.history.slice(-6),visits,regulars}
  const scene:Game={...copy,visits:{...visits},regulars:{...regulars}}
  for(const {customer} of g.guests)if(visits[customer])scene.visits[customer]={...visits[customer]}
  return scene
}
