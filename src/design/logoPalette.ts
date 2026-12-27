import {collections,oak,type Collection,type InteriorDesign} from '../sim/design'
import type {Plan} from '../sim/renovation'
import {contrast} from './contrast'
import {same} from './history'

// Tint each finish at its own strength. The machine carries the exact
// logo paint. Porcelain gets a wash, cloth picks up more colour and
// the darkest shade goes to the menu. Keep the wood and metals natural.
function tint(base:string,dye:string,strength:number){
  return '#'+[1,3,5].map(i=>{
    const channel=(hex:string)=>parseInt(hex.slice(i,i+2),16)
    return Math.round(channel(base)*(1-strength)+channel(dye)*strength).toString(16).padStart(2,'0')
  }).join('')
}

function printedInk(paper:string,dye:string){
  if(contrast(paper,dye)>=4.5)return dye
  const ground=contrast(paper,'#000000')>contrast(paper,'#ffffff')?'#000000':'#ffffff'
  for(let i=1;i<20;i++){
    const sample=tint(dye,ground,i/20)
    if(contrast(paper,sample)>=4.5)return sample
  }
  return ground
}

// Use only unmodified material choices for the mix. Repeating the action
// or reloading a drawing never tints an already tinted surface a second time.
export function logoPalette(d:InteriorDesign,color:string):InteriorDesign{
  const ink=printedInk(d.paper,color)
  const upholstery={
    leather:tint('#dbb783',color,.63),
    linen:tint('#f1e8d2',color,.43),
    velvet:tint('#241511',color,.74),
    timber:tint(d.wood,color,.36),
  }[d.textile]
  return {
    ...d,ink,upholstery,enamel:color,accent:color,
    panels:tint('#282019',color,.64),
    ceramic:tint('#fff8e6',color,.11),
  }
}

// Several of the default captions name specific colors. In logo mode
// show the materials and silhouettes that still distinguish each room.
const materials:Record<Collection,string>={
  oak:'Fluted oak, opal glass and a fine brass edge.',
  boulevard:'Marble tables, hex tile and bentwood curves.',
  canopy:'Pale ash, rounded edges and a ribbon of greenery.',
  archive:'Red brick, aged brass and warm pools of light.',
  mill:'Flour sacks, petal tile and a crust of oak.',
  fern:'Pale oak, woven cane and linen seats.',
  walnut:'Tufted leather and polished walnut.',
}

// When the owner customizes a mixed color, show the regular swatches
// again. Matching again is always an explicit action.
export function houseStyles(d:InteriorDesign,color:string,before:Plan[]){
  const mixed=logoPalette(d,color)
  const matched=same(d,mixed)
  const styles=(Object.keys(collections) as Collection[]).map(id=>{
    const {name,note,design:base}=collections[id]
    const design=matched?logoPalette(base,color):base
    return {name,note:matched?materials[id]:note,base,design}
  })
  const identify=(design:InteriorDesign)=>styles.find(style=>same(design,style.design))
  const active=identify(d)
  // Only restore the six colors. A chair turn, new wall, etc. made while
  // trying out the palette stays in the draft when it is switched off.
  let source:InteriorDesign|undefined
  let sourceName=''
  if(matched){
    let current=d
    for(let i=before.length-1;i>=-1;i--){
      const prior=before[i]?.design
      // Layout and per-piece edits can leave many copies of the same
      // palette in the book. Keep looking for the actual color change.
      if(prior&&same(current,prior))continue
      // A previously customized swatch can become indistinguishable from
      // a collection after matching. Prefer the player's actual swatch.
      if(prior&&same(current,logoPalette(prior,color))){
        source=prior
        break
      }
      const preset=identify(current)
      if(preset){source=preset.base;sourceName=preset.name;break}
      if(!prior||!same(prior,logoPalette(prior,color)))break
      current=prior
    }
  }
  const {ink,upholstery,enamel,accent,panels,ceramic}=source??oak
  const original={...d,ink,upholstery,enamel,accent,panels,ceramic}
  const restore=sourceName?'Use '+sourceName+' colors':source?'Restore previous colors':'Use Oak & linen colors'
  return {mixed,matched,styles,active,original,restore}
}
