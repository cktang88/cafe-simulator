import {validPlan,type Plan} from '../sim/renovation'
import {oak,pieceKeys,type InteriorDesign,type Piece} from '../sim/design'

export const shelfKey='cafedays.studio.v1'
export const maxBytes=64*1024
export type Drawing={title:string;plan:Plan}
const format='cafe-days-interior'
const clean=(title:string)=>title.trim().replace(/\s+/gu,' ')
export function validTitle(title:string){
  return clean(title).length<=40&&/[^\p{White_Space}\p{Cc}\p{Cf}\p{Mn}]/u.test(title)
}

// Extract only the pattern, furniture and placement fields. Cash, stock and
// unrelated save data cannot affect the imported room or its estimate.
function decode(value:unknown):Drawing|null{
  if(!value||typeof value!=='object'||Array.isArray(value))return null
  const {title,plan}=value as Partial<Drawing>
  if(typeof title!=='string'||!validTitle(title)||!validPlan(plan))return null
  const design=Object.fromEntries(Object.keys(oak).map(k=>[k,plan.design[k as keyof InteriorDesign]])) as InteriorDesign
  const pieces=plan.pieces.map(p=>{
    if(!p)return null
    const cleanPiece:Piece={turns:p.turns}
    for(const k of pieceKeys)if(Object.hasOwn(p,k))Object.assign(cleanPiece,{[k]:p[k]})
    return cleanPiece
  })
  return {title:clean(title),plan:{design,layout:[...plan.layout],pieces}}
}

export function readDrawing(text:string):Drawing|null{
  if(text.length>maxBytes)return null
  try{
    const data=JSON.parse(text)
    return data?.format===format&&data.version===1?decode(data):null
  }catch{return null}
}

export function writeDrawing(drawing:Drawing){
  const stored=decode(drawing)
  if(!stored)throw Error('Check the name and room before exporting.')
  return JSON.stringify({format,version:1,...stored},null,2)
}

type Shelf={drawings:Drawing[];canWrite:boolean;original:string|null}
type StoragePort=Pick<Storage,'getItem'|'setItem'>
export function readShelf(storage:()=>StoragePort=()=>localStorage):Shelf{
  try{
    const original=storage().getItem(shelfKey)
    if(original===null)return {drawings:[],canWrite:true,original}
    const data=JSON.parse(original)
    if(Array.isArray(data)){
      const drawings:Drawing[]=[]
      for(const entry of data){
        const value=decode(entry)
        if(!value)throw Error('Unrecognized drawing')
        drawings.push(value)
      }
      return {drawings,canWrite:true,original}
    }
  }catch{/* Private browsing or an unreadable pattern book. */}
  return {drawings:[],canWrite:false,original:null}
}

export function saveShelf(shelf:Shelf,drawings:Drawing[],storage:()=>StoragePort=()=>localStorage){
  if(!shelf.canWrite)return null
  try{
    const port=storage(),original=JSON.stringify(drawings)
    if(port.getItem(shelfKey)!==shelf.original)return null
    port.setItem(shelfKey,original)
    return {drawings,canWrite:true,original}
  }catch{return null}
}
