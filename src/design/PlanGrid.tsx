import {floorNotes,placeFeatures} from '../sim/tables'
import {fittedBench} from '../world/seating'
import {useState} from 'react'
import {Plus,Move,RotateCw,RotateCcw,PlugZap,Eraser,X} from 'lucide-react'
import {decorCatalog,seats,comfort,type Game} from '../sim'
import type {Plan} from '../sim/renovation'
import type {Detail} from '../sim/design'
import {cash} from '../management/common'
import {FurnitureArt,PowerMark,slotLabel} from '../management/Decor'
import {arrange,detail,finishFor} from './history'
import {Controls,forPiece} from './Controls'

export function PlanGrid({g,plan:p,slot,select,edit,local,open}:{
  g:Game;plan:Plan;slot:number;select:(i:number)=>void;edit:(p:Plan)=>void
  local:(key:Detail,value:string|number|undefined,merge?:boolean)=>void
  open:(piece:boolean)=>void
}){
  const [moving,move]=useState(false)
  const [catalog,show]=useState(false)
  const piece=p.pieces[slot]
  const occupied=p.layout[slot]
  const finish=finishFor(p,slot)
  const hasLamp=finish.arrangement==='lamp'||(occupied==='bench'&&fittedBench(slot,piece?.turns))
  const item=decorCatalog.find(d=>d.id===occupied)
  const after={...g,decor:{...g.decor,...p}}
  const put=(id:string|null)=>{
    edit(arrange(p,slot,id))
    show(false)
    open(!!id)
  }
  return <>
    <div className="plan-count"><span>{seats(after)} seats</span>
      <span><PlugZap size={13}/> {floorNotes(after.decor).powered} by outlets</span>
      <span>{comfort(after)} comfort</span>
    </div>
    <div className="floor-drawing">
      <span>Entrance</span>
      <div className="plan-blocks">
        {p.layout.map((id,i)=>{
          const name=decorCatalog.find(d=>d.id===id)?.name??'Open space'
          const place=slotLabel(i)+' · '+name
          return <button key={i} aria-label={place} aria-pressed={slot===i}
            title={place+(placeFeatures(after.decor,i).power?' · By outlet':'')}
            aria-description={placeFeatures(after.decor,i).power?'Near a power outlet':undefined}
            onClick={()=>{
              if(moving)edit(arrange(p,slot,i))
              move(false)
              show(false)
              select(i)
              if(moving)open(true)
            }}>
            {id?<div><FurnitureArt id={id} slot={i} turns={p.pieces[i]?.turns}/></div>:<Plus size={14}/>}
            <small>{slotLabel(i)}</small><PowerMark decor={after.decor} i={i}/>
          </button>
        })}
      </div><span>Service counter</span>
    </div>
    <div className="piece-id"><strong>{slotLabel(slot)}</strong><h3>{item?.name??'Open space'}</h3>
      {item&&!moving&&<button onClick={()=>show(!catalog)}>{catalog?'Keep':'Change'}</button>}
    </div>
    {item&&!catalog&&<div className="piece-tools">
      <button onClick={()=>move(!moving)}>{moving?<X size={15}/>:<Move size={15}/>}{moving?'Cancel':'Move'}</button>
      <button disabled={moving} onClick={()=>{
        edit(detail(p,slot,{turns:((piece?.turns??0)+3)%4}))
        open(true)
      }}><RotateCw size={15}/>Turn</button>
      <button disabled={moving} onClick={()=>put(null)}><Eraser size={15}/>Remove</button>
    </div>}
    {moving?<p>Choose another space to move or swap. There’s no charge for rearranging the room.</p>:
    !item||catalog?<>
      <div className="piece-catalog">
        {decorCatalog.map(d=><button key={d.id} aria-pressed={d.id===occupied} onClick={()=>put(d.id)}>
          <FurnitureArt id={d.id}/><span>{d.name}</span><small>{cash(d.cost)} · {d.seats?d.seats+' seat'+(d.seats===1?'':'s'):'+'+d.comfort+' comfort'}</small>
        </button>)}
      </div>
      <p>Return a furnishing for half its price. The estimate includes your trade-in.</p>
    </>:<>
      <div className="design-group-title"><span>Only this piece</span>
        <button disabled={!piece||Object.keys(piece).length===1}
          onClick={()=>edit(detail(p,slot,'reset'))}><RotateCcw size={14}/>Match room</button></div>
      <Controls key={slot} fields={forPiece(occupied,hasLamp)} design={finish} patch={piece}
        edit={local} brand={g.brand.color}/>
    </>}
    {seats(after)>18&&<p className="plan-warning">More than 18 seats crowd the floor and reduce comfort.</p>}
  </>
}
