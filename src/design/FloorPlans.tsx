import {ChevronRight,LayoutGrid,Check} from 'lucide-react'
import {FurnitureArt} from '../management/Decor'
import {cash} from '../management/common'
import {seats,type Game} from '../sim'
import {renovationQuote,type Plan} from '../sim/renovation'
import {floorNotes} from '../sim/tables'
import {arrangeRoom,arrangements,follows} from './arrangements'

export function FloorPlans({game,plan,show,toggle,tryPlan}:{
  game:Game;plan:Plan;show:boolean;toggle:()=>void;tryPlan:(p:Plan)=>void
}){
  const floors=Object.values(arrangements)
  const current=floors.find(f=>follows(plan,f))
  return <section className="floor-ideas" aria-label="Seating layouts">
    <button className="drawings-tab" aria-expanded={show} onClick={toggle}>
      <LayoutGrid size={16}/> Try a floor plan <span>{current?.name??'4 layouts'}</span><ChevronRight size={16}/>
    </button>
    {show&&<div className="plan-studies">
      {floors.map(f=>{
        const next=arrangeRoom(plan,f)
        const after={...game,decor:{...game.decor,...next}}
        const {total}=renovationQuote(game,next)
        return <button className="floor-study" key={f.name} aria-pressed={current===f} onClick={()=>tryPlan(next)}>
          <span className="study-diagram" aria-hidden="true">
            {next.layout.map((id,i)=><span key={i}>
              {id&&<FurnitureArt id={id} slot={i} turns={next.pieces[i]?.turns}/>}
            </span>)}
          </span>
          <span className="study-spec"><strong>{f.name}</strong>
            <small>{seats(after)} seats · {floorNotes(after.decor).powered} by outlets</small>
          </span>
          <span className="study-price">
            {current===f&&<Check aria-hidden="true" size={16}/>}
            {total<0?'−'+cash(-total):cash(total)}
          </span>
        </button>
      })}
      <p>Room totals include trade-ins. Keep the finishes on pieces you reuse.</p>
    </div>}
  </section>
}
