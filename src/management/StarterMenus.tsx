import {useRef,useState} from 'react'
import {Check,Minus,Plus,Star,Undo2} from 'lucide-react'
import {ProductArt} from '../Art'
import type {PanelProps} from './common'
import {applyListings,drinkList,previewMenu,starterMenus,type Listing} from './starterMenu'

type Menu=typeof starterMenus[number]
type Undo={name:string;before:Listing[];after:Listing[]}

export function StarterMenus({game,change,onApply}:PanelProps & {onApply:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [selection,select]=useState<Menu>(starterMenus[0])
  const [undo,remember]=useState<Undo>()
  const preview=previewMenu(game,selection)
  const {added,removed,before,after,listed,feature}=preview
  const get=(listing:Listing)=>game.products.find(p=>p.id===listing.id)!
  const undoable=undo&&JSON.stringify(drinkList(game))===JSON.stringify(undo.after)
  function replace(next:Listing[],rollback?:Undo){
    change(()=>{
      const problem=applyListings(game,next)
      if(problem)return problem
      remember(rollback)
      dialog.current?.close()
      onApply()
      return null
    })
  }
  return <div className="starter-menus" role="group" aria-label="Starter drink sets">
    <div className="starter-caption">
      <span className="mg-eyebrow">Starter menus</span>
      {undoable&&<button type="button" className="mg-link" onClick={()=>replace(undo.before)}
        aria-label={'Undo '+undo.name}><Undo2 size={14}/> Undo</button>}
    </div>
    <div className="starter-options">
      {starterMenus.map(menu=>{
        const {unchanged,preset,before,after}=previewMenu(game,menu)
        const drink=game.products.find(p=>p.id===(menu.id==='house'?'latte-iced':menu.special))
        return <button key={menu.id} type="button" aria-pressed={unchanged} aria-haspopup={unchanged||preset?undefined:'dialog'}
          title={unchanged?'Your current drinks':preset?'Use '+menu.name:'Preview changes'} onClick={()=>{
            if(unchanged)return
            if(preset)return replace(after,{name:menu.name,before,after})
            select(menu)
            dialog.current?.showModal()
          }}>
          {drink&&<span className="starter-cup" aria-hidden>
            <ProductArt product={drink} brand={game.brand} size={37}/>
          </span>}
          <span>{menu.name}</span>
          {unchanged&&<Check size={14}/>}
        </button>
      })}
    </div>
    <dialog ref={dialog} className="mg-draft starter-proof" aria-labelledby="starter-title"
      onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation()}}>
      <div className="starter-plate">
        <div className="mg-eyebrow">{listed.length} drinks</div>
        <h2 id="starter-title">{selection.name}</h2>
        <div className="starter-illustrations" aria-hidden>
          {[...listed].sort((a,b)=>Number(b.special)-Number(a.special)).slice(0,3)
            .map(p=><ProductArt key={p.id} product={get(p)} brand={game.brand} size={69}/>)}
        </div>
      </div>
      <div className="starter-changes">
        {!!added.length&&<div><h4><Plus size={15}/>Joining the board</h4>
          <p>{added.map(p=>get(p).name).join(' · ')}</p></div>}
        {!!removed.length&&<div><h4><Minus size={15}/>Coming off</h4>
          <p>{removed.map(p=>get(p).name+(p.special?' ★':'')).join(' · ')}</p></div>}
        {feature&&<h4><Star size={15}/>New special · {get(feature).name}</h4>}
        <small>Keep your own recipes and prices. Drinks taken off the board stay in your recipe book.</small>
      </div>
      <div className="starter-actions">
        <button className="mg-link" type="button" onClick={()=>dialog.current?.close()}>Cancel</button>
        <button className="mg-primary" type="button" disabled={!listed.length}
          onClick={()=>replace(after,{name:selection.name,before,after})}>
          <Check size={16}/> Apply starter menu
        </button>
      </div>
    </dialog>
  </div>
}
