import { useId } from 'react'
import { Cat, ShoppingBag, GlassWater, Coffee, Croissant, Flower2, Leaf, Mountain, Sunrise, Wheat } from 'lucide-react'
import type { Brand,ProductDesign } from './sim'
function Morning({size=24,strokeWidth=1.65,...props}:React.ComponentProps<typeof Sunrise>){
 return <svg width={size} height={size} {...props as React.SVGProps<SVGSVGElement>} viewBox="0 0 24 24" strokeWidth={strokeWidth} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
  <path d="M5.5 15a6.5 6.5 0 0 1 13 0M2 15h20M5 18h14M9 21h6M12 2v3M5 4.4l1.8 2.1M19 4.4l-1.8 2.1M2 9l1.8.8M22 9l-1.8.8"/>
 </svg>
}
export const marks = {sun:Morning,cup:Coffee,leaf:Leaf,peak:Mountain,cat:Cat,flower:Flower2,wheat:Wheat,pastry:Croissant}
export const art=(name:string)=>import.meta.env.BASE_URL+'art/'+name+'.webp'
export const sceneUrl=art
export function Logo({brand,size=44}:{brand:Brand,size?:number}) {
 const Mark=marks[brand.logo as keyof typeof marks]||Sunrise
 const key=useId()
 const label=brand.name.trim().toUpperCase()||'YOUR CAFÉ'
 return <svg width={size} height={size} viewBox="0 0 200 200" aria-label={label+' emblem'} role="img" style={{display:'block',color:brand.color,flexShrink:0}}>
 <circle cx="100" cy="100" r="96" stroke="currentColor" strokeWidth="3.5" fill="none"/>
 <circle cx="100" cy="100" r="89" stroke="currentColor" strokeWidth="1.3" fill="none"/>
 {size>=70&&<>
 <defs><path id={key+'name'} d="M 33,100 A 67,67 0 1 1 167,100"/><path id={key+'bottom'} d="M 22,100 A 78,78 0 0 0 178,100"/></defs>
 <g textAnchor="middle" fontFamily="var(--sans)" fontWeight="850" fill="currentColor">
 <text fontSize={Math.min(21,238/label.length)} letterSpacing={label.length<13?2:0.7}><textPath href={'#'+key+'name'} startOffset="50%">{label}</textPath></text>
 <text fontSize="14" letterSpacing="2.8"><textPath href={'#'+key+'bottom'} startOffset="50%">COFFEE HOUSE</textPath></text>
 </g>
 {[28,172].map(x=><path key={x} transform={'translate('+x+' 106)'} d="M0 -7L2 -2L7 0L2 2L0 7L-2 2L-7 0L-2 -2Z" fill="currentColor"/>)}
 </>}
 <Mark x={size<70?42:55} y={size<70?42:53} width={size<70?116:90} height={size<70?116:90} strokeWidth={1.65}/>
 </svg>
}

const merch=new Set(['cup','mug','bottle','shirt','hat','tote'])
export function ProductArt({product:p,brand,size=56}:{product:ProductDesign,brand:Brand,size?:number}){
 const Icon=merch.has(p.base)?ShoppingBag:p.temp==='iced'?GlassWater:p.temp?Coffee:Croissant
 return <span className="product-art" style={{width:size,height:size,color:brand.color,display:'inline-grid',placeItems:'center'}} role="img" aria-label={p.name}>
 <span style={{width:'63%'}}><Icon strokeWidth={1.3}/></span>
 </span>
}
