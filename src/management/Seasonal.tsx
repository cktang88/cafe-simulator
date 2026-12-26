import {useRef,useState} from 'react'
import {Check,ChevronDown,Citrus,Flower2,Leaf,Pencil,Snowflake,Star,X} from 'lucide-react'
import {ProductArt} from '../Art'
import {money,type PanelProps} from './common'
import {endSeasonal,postSeasonal,seasonalMenu} from './seasonalMenu'
import './seasonal.css'

export function Seasonal({game,change,edit,stars}:PanelProps & {edit:(screen:string)=>void;stars:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [selection,select]=useState('')
  const {current,until,iced,choices,best,feature,room,ideas}=seasonalMenu(game)
  const lead=feature??best
  if(!lead)return null
  const pick=choices.find(c=>c.id===selection)??lead
  const {p,count,reason}=pick
  const active=!!p.rotation
  const through=p.rotation?.through
  const sold=game.today.byProduct[p.id]??0
  const Flower={Spring:Flower2,Summer:Citrus,Autumn:Leaf,Winter:Snowflake}[current.name]
  const browse=()=>{
    select(lead.id)
    dialog.current?.showModal()
  }
  const commit=(fn:()=>string|null)=>change(()=>{
    const issue=fn()
    if(!issue)dialog.current?.close()
    return issue
  })
  const star=(id:string,day:number)=>commit(()=>postSeasonal(game,id,day))
  const deadline=lead.p.rotation?.through
  const note=deadline?deadline===game.day?'Until close':'Through day '+deadline:game.weather
  const label=feature?'Manage':!room?'Review stars':lead.reason?'Choose':'Feature today'
  const options=(items:typeof choices)=>items.map(c=>
    <option key={c.id} value={c.id}>{c.p.name}{c.p.rotation?' ★':c.reason?' · '+c.reason:''}</option>)
  const recipes=choices.filter(c=>!ideas.includes(c.p))
  const extras=recipes.filter(c=>c.p.id.startsWith('custom-'))
  const design=(view:string)=>{dialog.current?.close();edit(view)}
  const browseStars=()=>{dialog.current?.close();stars()}
  return <section aria-label="Seasonal special" className="seasonal" data-season={current.name}>
    <button type="button" className="seasonal-drink" data-item="seasonal" aria-haspopup="dialog" aria-label="Browse seasonal drinks"
      onClick={browse}>
      <ProductArt product={lead.p} brand={game.brand} size={60}/>
      <span>
        <span className="mg-eyebrow"><Flower size={13}/>{current.name} · {note}</span>
        <strong>{lead.p.name}<ChevronDown size={14}/></strong>
        <small>{money(lead.p.price)} · {lead.reason||lead.count+' left'}
          {!!feature&&' · '+(game.today.byProduct[lead.id]??0)+' sold'}</small>
      </span>
    </button>
    <button type="button" className="mg-button seasonal-post"
      onClick={()=>!room?stars():feature||lead.reason?browse():star(lead.id,game.day)}>
      {feature?<Check size={15}/>:<Star size={14}/>} {label}
    </button>

    <dialog ref={dialog} className="mg-draft seasonal-sheet" aria-labelledby="seasonal-title"
      onKeyDown={e=>{if(e.key==='Escape')e.stopPropagation()}}>
      <header>
        <span className="mg-eyebrow"><Flower size={15}/>{current.name} · Ends day {until}</span>
        <button type="button" className="mg-icon" aria-label="Close seasonal drinks" onClick={()=>dialog.current?.close()}><X size={19}/></button>
      </header>
      <div className="seasonal-options">
        <h2 id="seasonal-title">Seasonal special</h2>
        <div className="seasonal-hint">
          <p>Guests favor {current.temp?current.temp+' drinks with ':''}{current.flavors.join(' or ')}.</p>
          <small>{game.weather} · Expect more {iced?'iced':'hot'} orders</small>
        </div>
        <div className="seasonal-portrait">
          <ProductArt product={p} brand={game.brand} size={128}/>
          <div>
            <span className="mg-eyebrow">{active?'On the board':pick.matches?'In season':p.temp==='hot'?'Hot':'Iced'}</span>
            <h3>{p.name}</h3>
            <strong>{money(p.price)}</strong>
            <small className={reason?'mg-warn':''}>{reason||count+' portions left'}{!!sold&&' · '+sold+' sold today'}</small>
          </div>
        </div>
        <label className="mg-field">Choose a drink
          <select value={pick.id} onChange={e=>select(e.target.value)}>
            <optgroup label={current.name+' recipes'}>{options(choices.filter(c=>ideas.includes(c.p)))}</optgroup>
            {!!extras.length&&<optgroup label="Your creations">{options(extras)}</optgroup>}
            <optgroup label="From the recipe book">{options(recipes.filter(c=>!extras.includes(c)))}</optgroup>
          </select>
        </label>
        <div className="seasonal-note">
          {feature&&!active?<small>Replaces {feature.p.name} as the seasonal special.</small>:
          !room?<small>Remove a star to make room for this drink.</small>:
          <small>{active?p.rotation!.listed?'Returns to the regular menu.':'Returns to the recipe book.':
            p.enabled&&p.id?'Returns to the regular menu when the special ends.':'Stays in the recipe book when the special ends.'}</small>}
        </div>
        {p.id?<button className="mg-link" type="button" onClick={()=>design('edit/'+p.id)}><Pencil size={14}/> Edit name &amp; price</button>:
          room&&reason!=='Recipe book full'&&<button className="mg-link" type="button" onClick={()=>design('seasonal/'+pick.id)}><Pencil size={14}/> Customize drink</button>}
      </div>
      <footer>
        {active&&<button type="button" className="mg-link" onClick={()=>commit(()=>endSeasonal(game,p.id))}>End special</button>}
        {!room?<button type="button" className="mg-primary" onClick={browseStars}>Review stars</button>:<>
          {through!==game.day&&<button type="button" className={until===game.day?'mg-primary':'mg-button'} disabled={!!reason}
            onClick={()=>star(pick.id,game.day)}>Today only</button>}
          {until!==game.day&&through!==until&&<button type="button" className="mg-primary" disabled={!!reason}
            onClick={()=>star(pick.id,until)}>Through day {until}</button>}
        </>}
      </footer>
    </dialog>
  </section>
}
