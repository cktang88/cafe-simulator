import {Leaf,Wheat,Diamond,Grid2X2} from 'lucide-react'
import type {Game} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {money} from '../sim'
import {printColors,readable} from './contrast'

// Keep a life-size type sample next to the ink controls. The player can
// inspect their actual prices even on a small phone or in reduced motion.
export function PrintProof({game,design:d}:{game:Game;design:InteriorDesign}){
  const sample=game.products.find(p=>p.enabled&&p.special)??game.products.find(p=>p.enabled&&!p.temp)??game.products.find(p=>p.enabled)
  const {ground,ink,accent,adjusted}=printColors(d)
  const face=d.lettering==='script'?'var(--written)':d.lettering==='sans'?'var(--sans)':'var(--display)'
  const Ornament={grain:Wheat,botanical:Leaf,line:Diamond,check:Grid2X2}[d.motif]
  return <figure className="print-proof">
    <div style={{background:ground,color:ink,outlineColor:accent}}>
      <b style={{fontFamily:face}}>{game.brand.name}</b>
      <i style={{color:accent}}><Ornament size={13} strokeWidth={1.65}/></i>
      {sample&&<div><span style={{fontFamily:face}}>{sample.name}</span><strong>{money(sample.price)}</strong></div>}
    </div>
    {(adjusted||readable(d.paper,d.ink)!==d.ink)&&<figcaption role="status">Print contrast adjusted for readability. Your chosen colors are saved.</figcaption>}
  </figure>
}
