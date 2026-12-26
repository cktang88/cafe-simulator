import {designForPiece, finish, orientation, startingPiece, type InteriorDesign, type Piece, type PieceKey} from '../sim/design'
import type {Plan} from '../sim/renovation'

export type RecordBook={present:Plan;before:Plan[];after:Plan[];merge?:string;time:number}
export type Action=
  | {edit:Plan;merge?:string;time:number}
  | 'undo'|'redo'

export function book(plan:Plan):RecordBook{
  return {present:plan,before:[],after:[],time:0}
}
export function history(b:RecordBook,action:Action):RecordBook{
  const {present,before,after}=b
  if(action==='undo'){
    if(!before.length)return b
    return {present:before.at(-1)!,before:before.slice(0,-1),after:[present,...after],time:0}
  }
  if(action==='redo'){
    if(!after.length)return b
    return {present:after[0],before:[...before,present],after:after.slice(1),time:0}
  }
  if(same(action.edit,present))return b
  // A whole thumb drag is one change, even if the input fired 120 times.
  const continued=action.merge&&action.merge===b.merge&&action.time-b.time<650
  return {present:action.edit,before:continued?before:[...before.slice(-63),present],after:[],time:action.time,merge:action.merge}
}
export const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
export function arrange(p:Plan,a:number,destination:string|number|null):Plan{
  const layout=p.layout.slice(),pieces=p.pieces.slice()
  if(typeof destination==='number'){
    const b=destination
    ;[layout[a],layout[b]]=[layout[b],layout[a]]
    ;[pieces[a],pieces[b]]=[pieces[b],pieces[a]]
  }else if(layout[a]!==destination){
    layout[a]=destination
    pieces[a]=startingPiece(destination,a)
  }
  return {...p,layout,pieces}
}

export function detail(p:Plan,slot:number,values:Partial<Piece>|'reset'):Plan{
  if(!p.layout[slot])return p
  const pieces=p.pieces.slice()
  const piece:Piece=orientation(pieces[slot])
  if(values!=='reset'){
    Object.assign(piece,pieces[slot],values)
    for(const k of Object.keys(piece)){
      if(k==='angle'&&piece.angle===undefined)delete piece.angle
      if(k==='turns'||k==='angle')continue
      const key=k as PieceKey
      if(piece[key]===p.design[key]||piece[key]===undefined)delete piece[key]
    }
  }
  pieces[slot]=Object.keys(piece).length===1&&!piece.turns?null:piece
  return {...p,pieces}
}
export function replaceScheme(p:Plan,design:InteriorDesign,clearExtras=false):Plan {
  const pieces=clearExtras?p.pieces.map(piece=>piece?.turns||piece?.angle!=null?orientation(piece):null):p.pieces
  return {...p,design:{...design},pieces}
}
export function finishFor(p:Plan,index:number){
  return designForPiece(p.design,p.pieces[index])
}

// Copy only intentional overrides. A tint edit leaves the next table's
// thickness, curve, lamps and angles alone.
export function repeatFinish(p:Plan,slot:number){
  const source=p.pieces[slot]
  if(!source||!p.layout[slot])return {plan:p,count:0}
  const patch=finish(source)
  if(!Object.keys(patch).length)return {plan:p,count:0}
  const pieces=p.pieces.slice()
  let count=0
  for(let i=0;i<p.layout.length;i++){
    if(i===slot||p.layout[i]!==p.layout[slot])continue
    const before=pieces[i]
    if(!Object.keys(patch).some(k=>before?.[k as PieceKey]!==patch[k as PieceKey]))continue
    pieces[i]={turns:0,...before,...patch}
    count++
  }
  return {plan:count?{...p,pieces}:p,count}
}
