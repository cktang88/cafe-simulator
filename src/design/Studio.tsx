import {PrintProof} from './PrintProof'
import {useState,useReducer,useRef,useEffect} from 'react'
import {
  Armchair,Check,ChevronLeft,ChevronRight,ClipboardList,Columns3,Compass,Eye,LayoutGrid,
  LampCeiling,Palette,Redo2,RotateCcw,Store,SwatchBook,Undo2,Wallpaper,X,
} from 'lucide-react'
import {money,type Game} from '../sim'
import type {Detail} from '../sim/design'
import {currentPlan,renovationQuote,renovate,type Plan} from '../sim/renovation'
import {type Angle} from '../world/designViews'
import {book,history,same,detail} from './history'
import {Controls,fields,type FieldPage} from './Controls'
import {Library,LogoPaint} from './Library'
import {houseStyles} from './logoPalette'
import {FloorPlans} from './FloorPlans'
import {PlanGrid} from './PlanGrid'
import {Viewfinder} from './Viewfinder'
import {cash} from '../management/common'
import './studio.css'

const pages=[
  ['library','Styles','House styles',SwatchBook,'entrance'],
  ['colors','Colors','Color palette',Palette,'entrance'],
  ['building','Room','Floors & walls',Wallpaper,'register'],
  ['bar','Counter','Service counter',Columns3,'counter'],
  ['seating','Furniture','Tables & chairs',Armchair,'window'],
  ['lights','Lights','Lighting',LampCeiling,'pendant'],
  ['styling','Décor','Finishing touches',Store,'salon'],
  ['plan','Layout','Floor plan',LayoutGrid,'floor'],
] as const
type Section=typeof pages[number][0]
type Props={game:Game;quality:boolean;exit:()=>void;save:()=>void}
export default function Studio({game,quality,exit,save}:Props){
  const [start]=useState(()=>currentPlan(game.decor))
  const [store,dispatch]=useReducer(history,start,book)
  const p=store.present
  const [section,page]=useState<Section>('library')
  const [angle,look]=useState<Angle>('entrance')
  const [zoom,scale]=useState(1)
  const [compare,original]=useState(false)
  const [review,prompt]=useState<'quote'|'leave'|''>('')
  const [note,notice]=useState('')
  const [plans,showPlans]=useState(false)
  const [slot,at]=useState(()=>Math.max(0,p.layout.indexOf('bistro')))
  const content=useRef<HTMLDivElement>(null)
  const index=pages.findIndex(([key])=>key===section)
  const active=pages[index]
  const palette=houseStyles(p.design,game.brand.color,store.before)
  const scheme=palette.active
  const editing=!same(p,start)
  const {lines,total}=renovationQuote(game,p)
  const included=lines.filter(line=>!line.cost)
  const planning=game.phase==='planning'
  const affordable=total<=0||total<=game.money
  function leave(){
    if(editing)prompt('leave')
    else exit()
  }
  function apply(){
    const error=renovate(game,p)
    if(error){notice(error);return}
    save()
    exit()
  }
  function edit(plan:Plan,merge?:string){
    original(false)
    dispatch({edit:plan,time:performance.now(),merge})
  }
  function set(key:Detail,value:string|number|undefined,continuous?:boolean){
    if(['ink','paper','board','lettering'].includes(key)&&!['tea','sign'].includes(angle))choose('tea')
    if(['sconce','wallLight','art'].includes(key)&&angle!=='gallery')choose('gallery')
    if(['aisle','aisleTint','aisleWidth','rug'].includes(key)&&angle!=='floor')choose('floor')
    if(['dressing','privacy','curtain'].includes(key)&&!['window','glazing'].includes(angle))choose('glazing')
    if(['windowArc','mullions'].includes(key)&&angle!=='window')choose('window')
    if(key==='awning'&&angle!=='street')choose('street')
    if(key==='motif'&&!['sign','street'].includes(angle))choose('sign')
    if((key==='shelving'||key==='taskLight')&&!['entrance','counter','tea','shelves'].includes(angle))choose('shelves')
    edit({...p,design:{...p.design,[key]:value}},continuous?key:undefined)
  }
  function choose(v:Angle){look(v);scale(1)}
  function navigate(id:Section){
    page(id);showPlans(false)
    choose(pages.find(([key])=>id===key)![4])
    if(content.current)content.current.scrollTop=0
  }
  function select(i:number){
    page('plan');at(i);showPlans(false)
    choose(p.layout[i]?'piece':'register')
    if(content.current)content.current.scrollTop=0
  }
  useEffect(()=>{
    const keys=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
        e.stopImmediatePropagation();e.preventDefault()
        if(review)prompt('')
        else leave()
      }else if((e.metaKey||e.ctrlKey)&&['z','y'].includes(e.key.toLowerCase())&&!(e.target instanceof HTMLInputElement)){
        e.preventDefault();original(false)
        dispatch(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo')
      }
    }
    window.addEventListener('keydown',keys,true)
    return ()=>window.removeEventListener('keydown',keys,true)
  })
  return <section className="design-studio" role="dialog" aria-modal="true" aria-label="Design studio">
    <div className="drawing" inert={!!review}>
      <Viewfinder game={game} plan={compare?start:p} view={angle} choose={choose} quality={quality}
        slot={slot} focus={select} zoom={zoom} scale={scale}/>
      <div className="drawing-tools">
        <button aria-label="Leave studio" onClick={leave}><ChevronLeft size={21}/><span>Back</span></button>
        <div>
          <button disabled={!store.before.length} onClick={()=>{original(false);dispatch('undo')}} title="Undo (Ctrl Z)" aria-label="Undo"><Undo2 size={18}/></button>
          <button disabled={!store.after.length} onClick={()=>{original(false);dispatch('redo')}} title="Redo (Ctrl Shift Z)" aria-label="Redo"><Redo2 size={18}/></button>
          <button aria-pressed={compare} disabled={!editing} onClick={()=>original(!compare)} aria-label="Compare original">
            <Eye size={17}/><span>{compare?'Show draft':'Compare'}</span>
          </button>
        </div>
      </div>
      {compare&&<strong className="before-label">Original room</strong>}
    </div>
    <div className="drawing-book" inert={!!review}>
      <header>
        <div><small>Design studio</small><span>{game.brand.name}</span></div>
        <span className="studio-balance">{money(game.money)}</span>
      </header>
      <nav aria-label="Design sections">
        {pages.map(([id,name,title,Icon])=><button key={id} title={title} aria-label={name} aria-pressed={id===section}
          onClick={()=>navigate(id)}><Icon size={22} strokeWidth={1.55}/><span>{name}</span></button>)}
      </nav>
      <div ref={content} className="drawing-pages">
        <div className="folio"><span>{String(index+1).padStart(2,'0')} / 08</span><i/><span>{scheme?.name??'Custom'}</span></div>
        <div className="design-heading"><h2>{active[2]}</h2>
        {editing&&<button aria-label="Revert room" title="Undo all edits" onClick={()=>edit(start)}><RotateCcw size={15}/>Revert</button>}</div>
        {section==='library'?<Library brand={game.brand} plan={p} edit={edit} palette={palette} plans={()=>{navigate('plan');showPlans(true)}}/>:section==='plan'?<>
          <FloorPlans game={game} plan={p} show={plans} toggle={()=>showPlans(!plans)}
            tryPlan={next=>{edit(next);choose('floor')}}/>
          <PlanGrid key={slot+'-'+plans} g={game} plan={p} select={select} edit={edit} slot={slot}
            local={(key,value,continuous)=>edit(detail(p,slot,{[key]:value}),continuous?slot+'-'+key:undefined)}
            open={piece=>choose(piece?'piece':'floor')}/>
        </>:<>
            {section==='seating'&&<button className="drawing-link" onClick={()=>select(slot)}><LayoutGrid size={16}/>Customize one piece<ChevronRight size={14}/></button>}
            {section==='colors'&&<>
              <LogoPaint brand={game.brand} plan={p} edit={edit} palette={palette}/>
              <p>Pick a swatch or enter a hex code. The brush uses your logo ink.</p>
            </>}
            {fields[section as FieldPage].map(([title,keys])=><div key={title} className="studio-chapter">
              <div className="design-group-title"><span>{title}</span></div>
              {keys.some(key=>key==='ink')&&<PrintProof game={game} design={p.design}/>}
              <Controls brand={game.brand.color} design={p.design} fields={keys} edit={set}/>
            </div>)}
        </>}
        <button className="turn-page" onClick={()=>navigate(pages[(index+1)%pages.length][0])}>
          {pages[(index+1)%pages.length][2]} <ChevronRight size={16}/>
        </button>
      </div>
      <footer>
        <button title="Review estimate" className="estimate" onClick={()=>prompt('quote')}>
          <ClipboardList size={18}/>
          <span><small>{total<0?'Trade-in':'Estimate'}</small><b>{total===0&&game.day===1?'Included':cash(Math.abs(total))}</b></span>
        </button>
        <button className="order-design" onClick={()=>editing&&planning?prompt('quote'):leave()}>
          {editing&&planning?'Review changes':'Done'} <ChevronRight size={17}/>
        </button>
      </footer>
      {!planning&&<p className="studio-time">Preview only during service</p>}
    </div>
    {review&&<div className="overlay studio-dialog" onMouseDown={e=>{if(e.currentTarget===e.target)prompt('')}}>
      <div className="order-sheet" role="dialog" aria-modal="true" aria-label={review==='leave'?'Discard design':'Renovation estimate'}>
        <button className="close-review" autoFocus onClick={()=>prompt('')} aria-label="Close estimate"><X size={19}/></button>
        <Compass size={29}/>
        <h2>{review==='leave'?'Leave this design?':'Renovation estimate'}</h2>
        {review==='leave'?<>
          <p>Your changes haven’t been applied to the café.</p>
          <button className="order-design" onClick={()=>prompt('')}>Keep editing</button>
          <button className="decline-design" onClick={exit}>Discard changes</button>
        </>:<>
          {game.day===1&&<p>Finishes are free before opening day. You pay for new furniture.</p>}
          <div className="estimates">
            {!lines.length&&<p>{editing?'Rearranging the floor is free.':'No changes yet.'}</p>}
            {included.length===1&&<div><span>{included[0].name}</span><b>Included</b></div>}
            {included.length>1&&<details className="included-finishes">
              <summary>{included.length} finishes<b>Included</b></summary>
              <p>{included.map(line=>line.name).join(' · ')}</p>
            </details>}
            {lines.filter(line=>line.cost).map(line=><div key={line.name}><span>{line.name}</span><b>{money(line.cost)}</b></div>)}
            <div className="order-total"><span>{total<0?'Refund':'Total'}</span><b>{money(Math.abs(total))}</b></div>
            <div><span>Remaining cash</span><b>{money(game.money-total)}</b></div>
          </div>
          {(!affordable||note)&&<p className="plan-warning">{note||'Reduce the total to fit your budget.'}</p>}
          {!planning&&<p>Make changes before opening.</p>}
          <button disabled={!editing||!planning||!affordable} className="order-design" onClick={apply}><Check size={18}/>Apply design</button>
          <button className="decline-design" onClick={()=>prompt('')}>Keep editing</button>
        </>}
      </div>
    </div>}
  </section>
}
