import type {View} from '../room'
import type {Action} from '../walkInput'
import type {Spot} from '../places'
import type {ShelfZone} from '../backView'
import type {Point} from '../seating'
import type {tableGains} from '../../acoustics'
import type {Framing,Update} from './state'

export type Screen={
  width:number;height:number;dpr:number
  hidden:boolean;blocked:boolean;reduced:boolean;audio:boolean
}
export type Request=
  | {kind:'start';canvas:OffscreenCanvas;root:string;quality:boolean}
  | {kind:'update';state:Update;frame:Framing;id:number;stamp:string}
  | {kind:'screen';screen:Screen}
  | {kind:'move';path:Action[]}

export type Reply=
  | {kind:'error';reason:string}
  | {kind:'sync'}
  | {kind:'present';view:View;speaker:string;bay:string;id:number;guest?:string;station:string;receipt:string;pickedUp?:string}
  | {kind:'film';image?:ImageData}
  | {kind:'spot';target:Spot|null;id:number}
  | {kind:'grip';x:number;y:number;w?:number;h?:number;id:number}
  | {kind:'shelves';zones:ShelfZone[];id:number}
  | {kind:'door';angle?:number;audible:boolean}
  | {kind:'listen';place?:string;eye?:Point;front?:Point}
  | {kind:'voices';actors:Parameters<typeof tableGains>[0];moving:boolean}
