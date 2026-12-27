import {cents} from './common'
import type {Game} from './types'

// The lease includes eight hours of lights, water and power each day.
// Use a quarter-hour meter on the extra time the shop is open. Equipment
// stays on during service, even if no one comes through the door.
export const includedHours=8
export const utilityRate=2.75
export function utilities(g:Game,doors=g.today.lastCall??g.closeHour*60){
  const extra=doors-(g.openHour+includedHours)*60
  return cents(Math.max(0,Math.ceil(extra/15))*utilityRate/4)
}
