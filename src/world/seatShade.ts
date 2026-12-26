import {liveAssets} from '../paint'
import type * as T from 'three'
import {applyAOBytes,bounceData} from './backAO'
import {choices,type InteriorDesign} from '../sim/design'

// One small bank for every custom seat. The ordered knots are in percent
// of the rail bend. A stool has no back so it needs just one record.
export const seats=[...choices.chair,'stool'] as const
type Chair=typeof seats[number]
export const bends=[0,50,100]
const records=choices.chair.length*bends.length+1

export function decodeSeats(buffer:ArrayBuffer){
  const head=new DataView(buffer)
  if(head.getUint32(0,true)!==records)throw Error('Incomplete furniture lighting')
  let cursor=4
  const sources=new Map<Chair,Uint8Array[]>()
  for(const kind of seats){
    const row:Uint8Array[]=[]
    for(let i=0;i<(kind==='stool'?1:bends.length);i++){
      const size=head.getUint32(cursor,true)
      cursor+=4
      const packet=new Uint8Array(buffer,cursor,size)
      cursor+=size
      if(size<12||row.length&&size!==row[0].length)throw Error('Mismatched seat profiles')
      row.push(packet)
    }
    sources.set(kind,row)
  }
  if(cursor!==buffer.byteLength)throw Error('Unexpected seat data')
  const recent=new Map<string,ArrayBuffer>()
  return (kind:Chair,bend:number)=>{
    const row=sources.get(kind)!
    const key=kind==='stool'?kind:kind+bend
    const found=recent.get(key)
    if(found)return found
    const t=row.length===1?0:Math.min(2,Math.max(0,bend/50))
    const low=row[Math.floor(t)],high=row[Math.ceil(t)]
    const bytes=new Uint8Array(low)
    const weight=t%1
    if(weight>0)for(let i=0;i<bytes.length;i++)bytes[i]=Math.round(low[i]+(high[i]-low[i])*weight)
    if(recent.size>=32)recent.delete(recent.keys().next().value!)
    recent.set(key,bytes.buffer)
    return bytes.buffer
  }
}

type Lookup=ReturnType<typeof decodeSeats>
let bank:Promise<Lookup>|undefined
export async function chairBank(){
  if(!liveAssets()||!import.meta.env?.BASE_URL)return
  try{
    bank??=bounceData('mat/chairs.ao').then(decodeSeats)
    return await bank
  }catch{bank=undefined;return}
}

export function seatShading(profiles?:Lookup){
  // One shared local material for all chair legs in a given finish.
  // The house keeps the same material without vertex colors on its trim.
  const paints=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>()
  return (root:T.Group,d:InteriorDesign,stool=false)=>{
    if(!profiles)return false
    return applyAOBytes(root,profiles(stool?'stool':d.chair,d.bend),paints)
  }
}
