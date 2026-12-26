import {coldRoom} from './backCooler'
import {pantry} from './backPantry'
import {packingDesk} from './backPacking'
import type { Game } from '../sim'
import { Shop, half, pi } from './backKit'
import { canister, pothos, shelf } from './backProps'

function wallClock(b:Shop,minutes:number) {
  b.cyl([0,0,0],.259,.057,'iron',.254,48,[half,0,0])
  b.cyl([0,0,.031],.237,.012,0xf8ebd5,.237,48,[half,0,0])
  b.ring([0,0,.037],.244,.009,'rubber',42,0)
  for (let i=0;i<60;i++) {
    b.at([0,0,.039],[0,0,i*pi/30],()=>{
      b.box([0,i%5?.217:.206,0],i%5?[.003,.01,.002]:[.007,.031,.003],0x281f17)
    })
  }
  for(const [angle,r,width] of [[minutes/60,.163,.008],[minutes/720,.111,.016]]) {
    b.at([0,0,.044],[0,0,-2*pi*angle],()=>b.box([0,r*.44,width*.2],[width,r*1.12,.003],'rubber'))
  }
  b.cyl([0,0,.049],.021,.009,'rubber',.021,16,[half,0,0])
  b.cyl([0,0,.056],.009,.006,'brass',.009,14,[half,0,0])
  b.cyl([0,0,.068],.238,.002,'glass',.238,42,[half,0,0])
}

export function storeroom(b:Shop,game?:Game) {
  packingDesk(b)
  pantry(b,game)
  coldRoom(b)
  b.deck([-.046,.009,-1.033],[1.141,1.564],'rug',[1,1],[20,33])
  b.at([.58,2.365,-2.445],0,()=>wallClock(b,game?.time??610))
  b.at([-.364,1.997,-2.5],0,()=>shelf(b,1.086,.288,'iron'))
  b.at([.911,1.741,-2.5],0,()=>shelf(b,1.174,.286,'iron'))
  pothos(b,[-.577,1.999,-2.329],1.076,.932)
  pothos(b,[1.34,1.743,-2.326],.953,1.071)
  canister(b,[-.167,1.998,-2.373],.087,.189)
  canister(b,[.037,1.998,-2.372],.084,.223)
}
