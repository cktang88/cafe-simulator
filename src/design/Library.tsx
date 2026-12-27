import {Drawings} from './Drawings'
import {Check,ChevronRight} from 'lucide-react'
import {Logo} from '../Art'
import type {Brand} from '../sim'
import {hasFinish,type InteriorDesign} from '../sim/design'
import type {Plan} from '../sim/renovation'
import {replaceScheme} from './history'
import type {houseStyles} from './logoPalette'

type PaintProps={brand:Brand;plan:Plan;edit:(p:Plan)=>void;palette:ReturnType<typeof houseStyles>}
export function LogoPaint({brand,plan,edit,palette}:PaintProps){
  const {mixed:next,matched,restore}=palette
  return <button className="logo-paint" aria-label="Match my logo" aria-pressed={matched}
    aria-description={matched?'On for all styles. '+restore:'Tint the bar, machine, ceramics, seating and menu with your logo color.'}
    onClick={()=>edit(replaceScheme(plan,matched?palette.original:next))}>
    <span className="logo-sample" aria-hidden style={{backgroundColor:next.paper}}>
      <Logo brand={brand} paper={next.paper} size={38}/>
      <span>{[next.panels,next.enamel,next.upholstery,next.ceramic].map((color,i)=><i key={i} style={{backgroundColor:color}}/>)}</span>
    </span>
    <span><strong>Match my logo</strong>
      <small>{matched?'On for all styles · '+restore:'Bar, machine, ceramics, seats & menu'}</small></span>
    {matched?<Check size={18}/>:<ChevronRight size={18}/>}
  </button>
}

export function Library({brand,plan,edit,plans,palette}:PaintProps&{plans:()=>void}){
  const customized=plan.pieces.filter(hasFinish).length
  return <>
    <p>Choose a style or <button className="library-plan" onClick={plans}>try a floor plan</button>.</p>
    <LogoPaint brand={brand} plan={plan} edit={edit} palette={palette}/>
    <Drawings plan={plan} edit={edit}/>
    <div className="study-list">
      {palette.styles.map(({name,note,design})=>{
        const chosen=palette.active?.design===design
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
