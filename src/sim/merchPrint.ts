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
