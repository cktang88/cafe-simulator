import {useRef,useState,type MouseEvent} from 'react'
import {listedPortions} from './sellable'
import {Armchair,ArrowRight,BookOpen,BookMarked,Boxes,ChartNoAxesCombined,ChevronLeft,Clock3,Croissant,Megaphone,ScrollText,Shirt,SwatchBook,Users,Wrench,X} from 'lucide-react'
import {Logo} from '../Art'
import {atmosphere,money,onDuty,seats,weekday,MAX_STAFF,restockQuote} from '../sim'
import {cash,timeLabel,type PanelProps} from './common'
import {budgetLeft} from './shiftPlan'
import Management from './index'
import {Frontispiece} from './Frontispiece'
import './ledger.css'
import './pages.css'

export const tabs=[
 ['menu','Menu',BookOpen,'Menu board'],['bakery','Bakery',Croissant,'Bakery'],['merch','Merch',Shirt,'Merchandise'],
 ['stock','Stock',Boxes,'Stockroom'],['staff','Team',Users,'Your team'],['decor','Décor',Armchair,'Floor & décor'],
 ['marketing','Ads',Megaphone,'Advertising'],['hours','Hours',Clock3,'Hours & rules'],
 ['finance','Finance',ChartNoAxesCombined,'Finances'],['equipment','Gear',Wrench,'Equipment'],
] as const

const number=(i:number)=>String(i+1).padStart(2,'0')
function Directory({game:g,go}:PanelProps){
 const listed=g.products.filter(p=>p.enabled)
 const staff=g.staff.filter(p=>p.hired)
 const low=Math.floor(Math.min(...Object.values(g.equipment).map(s=>s.condition)))
 const stock=restockQuote(g)
 const live=g.phase==='open'||g.phase==='closing'
 const budget=budgetLeft(g)
 const note:Record<typeof tabs[number][0],string>={
   menu:listed.filter(p=>p.temp).length+' drinks',
   bakery:g.batches.length?g.batches.length+' in oven':listed.filter(p=>p.category==='bakery').length+' listed',
   merch:listed.filter(p=>p.category==='merch').length+' listed',
   stock:stock?cash(stock)+' to refill':'Stocked',
   staff:live?staff.filter(p=>onDuty(g,p)).length+' on duty':staff.length+' of '+MAX_STAFF+' hired',
   decor:seats(g)+' seats',
   marketing:g.campaigns.length+' running',
   hours:timeLabel(g.openHour)+' – '+timeLabel(g.closeHour),
   finance:budget===null?'Target off':live?cash(Math.abs(budget))+(budget<0?' over':' left'):cash(g.budget)+' budget',
   equipment:low===100?'Serviced':low+'% minimum',
 }
 return <div className="mg ledger-index">
  <div className="flyleaf">
    <div className="volume-title"><span>House records</span><h3>{g.brand.name}</h3></div>
    <Frontispiece game={g}/>
    <div className="bookplate"><span>{weekday(g.day)} · Day {g.day}</span><i/>{g.weather}</div>
    <div className="office-links">
      {live&&<button onClick={()=>go('policies')} aria-label="House rules">
        <ScrollText size={18}/>House rules <small>{atmosphere(g).label}</small><ArrowRight size={16}/>
      </button>}
      <button onClick={()=>go('studio')}><SwatchBook size={19}/>Design studio <ArrowRight size={16}/></button>
    </div>
  </div>
  <div className="contents">
    <h3>Contents</h3>
    {tabs.map(([id,short,Icon,name],i)=><button key={id} aria-label={short} onClick={()=>go(id)}>
      <small>{number(i)}</small><Icon size={19} strokeWidth={1.55}/>
      <strong>{name}</strong><i/><span>{note[id]}</span>
    </button>)}
  </div>
 </div>
}

type DeskProps=PanelProps & {finish:()=>void;back:()=>void;editing:boolean}
export function Desk(props:DeskProps){
 const {tab,game:g,setup,go,back,finish,editing}=props
 const [finding,setFinding]=useState(false)
 const findStock=()=>{
   setFinding(true)
   if(tab!=='menu')go('menu')
 }
 // A changing slip can put a second purchase or Enter café under the
 // previous tap. Guard that exact spot, leaving keyboard and steppers free.
 const last=useRef<{x:number;y:number;at:number;button:HTMLButtonElement}|null>(null)
 const guard=(e:MouseEvent<HTMLElement>)=>{
   const button=(e.target as Element).closest('button')
   if(!button)return
   // A deliberate keyboard activation (e.g. Order again on a receipt)
   // starts a new interaction even if the next tap uses the old coordinates.
   if(!e.detail){last.current=null;return}
   const {clientX:x,clientY:y,timeStamp:at}=e
   const previous=last.current
   // A revised price on the same order button is safe to accept right
   // away. Suppress only new actions that appeared under the last tap.
   if(previous&&previous.button!==button&&at-previous.at<750&&Math.hypot(x-previous.x,y-previous.y)<18&&
     button.matches('[data-purchase],.ledger>footer button')){
     e.preventDefault()
     e.stopPropagation()
     return
   }
   const current=last.current={x,y,at,button}
   // A slow device can spend a frame rebuilding the menu. Measure the
   // repeat window from when the new action is actually on the screen.
   requestAnimationFrame(now=>{
     if(last.current===current)current.at=Math.max(at,now)
   })
 }
 const enabled=g.products.filter(p=>p.enabled)
 const ready=enabled.filter(p=>listedPortions(g,p)>0)
 const chapter=tab==='policies'?'hours':tab
 const index=tabs.findIndex(([id])=>id===chapter)
 const office=tab==='office'
 const count=enabled.filter(p=>p.special).length
 const title=office?'Office':setup?'Set up your menu':tabs[index]?.[3]
 const mark=setup?'Opening day':weekday(g.day)+' · Day '+g.day
 return <div className={'overlay desk-overlay'+(setup?' setup':'')}>
  <section className={'desk paper ledger'+(office?' directory':'')} role="dialog" aria-modal="true" aria-label={setup?'Set up your menu':'Management'} data-page={tab} onClickCapture={guard}>
    <header>
      {setup?<button onClick={back} className="back-cover" aria-label="Back to identity"><ChevronLeft size={22}/></button>:
        <span className="owner-seal"><Logo brand={{...g.brand,color:'#f2d9a9'}} size={45}/></span>}
      <div><span className="eyebrow">{mark} · {g.brand.name}</span><h2>{title}</h2></div>
      <span className="cash"><small>Cash</small>{money(g.money)}</span>
      {!setup&&<button onClick={()=>go('')} className="back-cover" aria-label="Close panel" title="Close (Esc)"><X size={21}/></button>}
    </header>
    {!office&&<nav className="tabs" aria-label="Notebook index">
      {!setup&&<button className="index-trigger" title="Office index" onClick={()=>go('office')}><BookMarked size={17}/><span>Office</span></button>}
      {tabs.slice(0,setup?3:undefined).map(([id,label,Icon,name],i)=><button key={id}
        title={name} aria-label={label} aria-pressed={id===chapter} onClick={()=>go(id)}>
        <Icon size={19} strokeWidth={1.55}/><span>{label}</span><small aria-hidden>{number(i)}</small>
      </button>)}
    </nav>}
    {office?<Directory {...props}/>:<Management {...props} stockRequest={finding?()=>setFinding(false):undefined}/>}
    {setup&&!editing&&<footer>
      {ready.length?<span><b>{ready.length}</b> ready to sell <i/> {count} special{count===1?'':'s'}</span>:
        <span className="setup-blocked" role="status">{enabled.length?'Every listing is sold out':'No items listed'}</span>}
      <button className="setup-design" onClick={()=>go('studio')}><SwatchBook size={18}/>Design studio</button>
      {ready.length?<button className="solid" onClick={finish}>Enter café<ArrowRight size={17}/></button>:
        <button className="solid" onClick={findStock}>Ready items<ArrowRight size={17}/></button>}
    </footer>}
  </section>
 </div>
}
