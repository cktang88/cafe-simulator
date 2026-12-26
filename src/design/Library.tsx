import {Drawings} from './Drawings'
import {Check} from 'lucide-react'
import {collections,type InteriorDesign} from '../sim/design'
import type {Plan} from '../sim/renovation'
import {replaceScheme,same} from './history'

export function Library({plan,edit,plans}:{plan:Plan;edit:(p:Plan)=>void;plans:()=>void}){
  const customized=plan.pieces.filter(p=>p&&Object.keys(p).length>1).length
  return <>
    <p>Choose a palette or <button className="library-plan" onClick={plans}>try a floor plan</button>. Each finish and furnishing is yours to change.</p>
    <Drawings plan={plan} edit={edit}/>
    <div className="study-list">
      {Object.values(collections).map(({name,note,design})=>{
        const chosen=same(design,plan.design)
        return <button key={name} aria-pressed={chosen} onClick={()=>edit(replaceScheme(plan,design))}>
          <Swatch d={design}/>
          <span><strong>{name}</strong><small>{note}</small></span>
          {chosen&&<Check size={18} strokeWidth={2}/>}
        </button>
      })}
    </div>
    {!!customized&&<div className="local-note">
      <p>{customized} {customized===1?'piece keeps its own finish':'pieces keep their own finishes'} when you switch collections.</p>
      <button onClick={()=>edit(replaceScheme(plan,plan.design,true))}>Match all pieces to the room</button>
    </div>}
  </>
}
function Swatch({d}:{d:InteriorDesign}){
  return <div className="fan" aria-hidden>
    {[d.iron,d.panels,d.upholstery,d.wood,d.wall].map((c,i)=><i key={i} style={{
      backgroundColor:c,transform:'rotate('+(-32+i*12)+'deg)',
    }}/>)}
    <b/>
  </div>
}
