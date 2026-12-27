import {monogram} from './print'
import type {Brand,Product,ProductDesign} from './types'
import {choices,type InteriorDesign} from './design'

export const printStyles=['house','symbol','letters','label'] as const
export type PrintStyle=typeof printStyles[number]

// Snapshot type and ornament at design time. Redecorating a shop should
// never reprint the shirts the player already bought for the old room.
export interface Edition {
  style:PrintStyle
  ink?:string
  size?:'small'|'large'
  lettering?:InteriorDesign['lettering']
  motif?:InteriorDesign['motif']
}

export function validEdition(category:string,e?:Edition){
  if(e===undefined)return true
  return category==='merch'&&!!e&&typeof e==='object'&&!Array.isArray(e)&&
    Object.keys(e).every(k=>['style','ink','size','lettering','motif'].includes(k))&&
    (e.size===undefined||e.size==='small'||e.size==='large')&&
    printStyles.includes(e.style)&&(e.ink===undefined||typeof e.ink==='string'&&/^#[0-9a-f]{6}$/i.test(e.ink))&&
    (e.style==='label'||e.style==='letters'?choices.lettering.includes(e.lettering!):e.lettering===undefined)&&
    (e.style==='label'?choices.motif.includes(e.motif!):e.motif===undefined)
}

export function edition(style:PrintStyle,house:Pick<InteriorDesign,'lettering'|'motif'>,ink?:string,size?:Edition['size']):Edition|undefined{
  if(style==='house'&&!ink&&!size)return undefined
  return {style,...(ink?{ink}:{}),...(size?{size}:{}),
    ...(style==='label'||style==='letters'?{lettering:house.lettering}:{}),
    ...(style==='label'?{motif:house.motif}:{})}
}

// Keep only the parts of the mark used by this logo. A saved pen sketch
// can be much larger than the preset logo actually sent to the printer.
export function printProof(b:Brand):Brand{
  return {name:b.name,logo:b.logo,color:b.color,
    ...(b.layout&&{layout:b.layout}),
    ...(b.logo==='monogram'&&b.initials&&{initials:b.initials}),
    ...(b.logo==='drawing'&&b.strokes&&{strokes:b.strokes.map(points=>points.slice())})}
}

export function productBrand(p:ProductDesign & Pick<Product,'printed'>,shop:Brand){
  return p.printed??shop
}

// An ink override ignores later changes to the house color. Mark-only
// goods can still change when a rename changes an automatic monogram.
function artwork(b:Brand,e?:Edition){
  const style=e?.style??'house'
  return JSON.stringify([
    b.logo,b.logo==='drawing'?b.strokes:b.logo==='monogram'?monogram(b):'',
    style==='symbol'?'':b.name.trim().normalize().replace(/\s+/g,' '),
    style==='house'?(b.layout??'seal'):'',
    (e?.ink??b.color).toLowerCase()
  ])
}

export function previousPrint(p:Product,shop:Brand){
  return !!p.printed&&artwork(p.printed,p.edition)!==artwork(shop,p.edition)
}

// A different impression is a new item for the till, the shelf and the
// sales history. If the same current edition already exists, refill it.
export function sameBlank(p:Product,q:Product){
  const a=p.edition,b=q.edition
  return p.base===q.base&&p.color.toLowerCase()===q.color.toLowerCase()&&
    (a?.style??'house')===(b?.style??'house')&&a?.size===b?.size&&
    a?.lettering===b?.lettering&&a?.motif===b?.motif&&a?.ink?.toLowerCase()===b?.ink?.toLowerCase()
}
