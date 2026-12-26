import type {Brand} from '../sim'
import type {Edition} from '../sim/merchPrint'
import {emblem,imprint,nameBlock,printLine,type Impression} from './print'
import {underprint} from './paper'

export type PrintBrand=Brand & {edition?:Edition}
const fonts={
  serif:'"Fraunces Variable", Georgia, serif',sans:'"DM Sans Variable", sans-serif',
  script:'"Caveat Variable", cursive',
}
const path=(d:string,stroke?:number,x=0,y=0,scale=1):Impression=>({d,stroke,x,y,scale})
const star='M0-10Q.8-1 8 0Q.8 1 0 10Q-.8 1-8 0Q-.8-1 0-10Z'
const ticket='M-71-88H71Q71-75 85-75V75Q71 75 71 88H-71Q-71 75-85 75V-75Q-71-75-71-88Z'
const arc='M-58-8A58 58 0 0 1 58-8Z'
const sprig='M0 13Q-13 3-2-12Q11 1 0 13ZM-4 13Q-20 15-20-2Q-7 0-4 13ZM4 13Q20 15 20-2Q7 0 4 13Z'
const wheat='M0 12Q-8 6-8 0Q0 3 0 12ZM2 12Q9 8 10 2Q3 3 2 12ZM-1 3Q-9-3-10-9Q-1-7-1 3ZM2 3Q10-3 10-9Q2-7 2 3ZM0-7Q-6-13 0-18Q6-13 0-7Z'

function ornament(motif:Edition['motif']):Impression[]{
  if(motif==='check'){
    return Array.from({length:11},(_,i)=>path('M-5-5H5V5H-5Z',undefined,10*(i-5),i%2?59:69))
  }
  return [path('M-57 64H-26M26 64H57',3),
    path(motif==='botanical'?sprig:motif==='grain'?wheat:star,undefined,0,64,motif==='grain'?.72:.86)]
}

// A single plate supplies both the SVG in the book and the UV print in
// Three. All coordinates sit within a 200-unit circle unless the backing
// is the rectangular shop label. Complete words keep shaped scripts intact.
export function merchPrint(brand:PrintBrand,ground:string,small=false){
  const {edition:e}=brand
  const ink=e?.ink??brand.color
  const backing=underprint(ground,ink)
  const type=e?.style??'house'
  const family=fonts[e?.lettering??'serif']
  const name=brand.name.trim().normalize().replace(/\s+/g,' ')
  let layers:Impression[]
  if(type==='symbol'){
    layers=[emblem(brand,0,157)]
  }else if(type==='letters'){
    const title=nameBlock(name,10,166,e?.lettering==='script'?70:60,family)
    layers=[emblem(brand,-61,47),path(star,undefined,-46,-59,.71),path(star,undefined,46,-59,.71),
      ...title,path('M-49 63Q-3 59 49 63L21 67Q-9 69-49 63Z')]
  }else if(type==='label'){
    layers=[path(ticket,4.5),path(ticket,1.8,0,0,.913),path(arc,3.3),
      emblem(brand,-32,54),printLine(name,0,21,134,42,family,760),...ornament(e?.motif)]
  }else layers=imprint(brand,small)
  const scale=e?.size==='small'?.69:e?.size==='large'?1.22:1
  return {layers,ink,backing,scale,rect:type==='label'}
}
