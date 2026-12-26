import type { Game } from '../sim/types'
import type { Shop } from './backKit'

/** A visible bay has a finite facing. Additional supplier cases remain in
 * back stock. An opened unit stays on display until its last portion goes. */
export function facing(b:Shop,g:Game|undefined,id:string,unit:number,index:number,draw:()=>void){
  if(!g){ draw();return }
  b.reveal(()=>g.inventory[id].qty>unit*index,draw)
}
