import type {InteriorDesign} from '../sim/design'
import {contrast} from './contrast'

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
