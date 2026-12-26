import type {Employee,Game} from './types'

// Monday is zero. Saves from before weekly scheduling have no days off.
export const weekdays=[0,1,2,3,4,5,6] as const
export function resting(g:Game,e:Employee){
  return e.daysOff?.includes((g.day-1)%7)??false
}
export function onRota(g:Game,e:Employee){
  return e.hired&&!resting(g,e)
}
export function shiftsPerWeek(e:Employee){
  return 7-(e.daysOff?.length??0)
}
