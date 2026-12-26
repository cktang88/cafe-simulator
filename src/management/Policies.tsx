import {ArrowRight, Check, Clock3, Coffee, HandHeart, Laptop, MessagesSquare, Phone, ScrollText, Timer, UsersRound,Utensils} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {Logo} from '../Art'
import {activityNow,atmosphere,clearTable,resetSlot,waitingSeats,defaultHouse,freeQty,occupied,seats,setHouse,type Activity,type Game,type House} from '../sim'
import {slotLabel} from './Decor'
import {floorNotes,hasOutlet,seatSlot} from '../sim/tables'
import {formatTime} from '../sim/common'
import {ingredientCost} from '../sim/inventory'
import {money,type PanelProps} from './common'
import './policies.css'

export function ServicePages({tab,go}:PanelProps){
  const active=tab==='policies'
  return <nav className="service-pages" aria-label="Service">
    <button aria-pressed={!active} onClick={()=>go('hours')}><Clock3 size={17}/>Opening hours</button>
    <button aria-pressed={active} onClick={()=>go('policies')}><ScrollText size={17}/>House rules</button>
  </nav>
}

type Option<K extends keyof House>=[House[K],string,string]
function Decision<K extends keyof House>({opts,name,label,icon:Icon,g,apply}:{
  opts:Option<K>[];name:K;label:string;icon:LucideIcon;g:Game;apply:(p:Partial<House>)=>void
}){
  const value=g.house?.[name]??defaultHouse[name]
  return <div className="rule-line">
    <div className="rule-label"><Icon size={19}/><strong>{label}</strong></div>
    <div role="group" aria-label={label}>
      {opts.map(([v,text])=><button key={v} onClick={()=>apply({[name]:v})} aria-pressed={value===v}
        disabled={g.phase==='closing'||g.phase==='report'}>{v===value&&<Check size={14}/>}{text}</button>)}
    </div>
    <p>{opts.find(([v])=>v===value)?.[2]}</p>
  </div>
}
const pastimes:Record<Activity,string>={
  laptop:'Working',chat:'Catching up',call:'On a call',phone:'Checking messages',read:'Reading',break:'Taking a break',
}
function InTheRoom({game:g,go,checkIn,change}:PanelProps){
  const {label,noise,seated}=atmosphere(g)
  const reserved=occupied(g)-seated
  const dining=g.today.dining
  const cups=freeQty(g,'cups')
  const floor=seats(g)
  const {powered,reflect}=floorNotes(g.decor)
  const service=g.house?.service??'both'
  const activity=g.guests.slice().sort((a,b)=>a.until-b.until)
  const pending=waitingSeats(g)
  const resets=Array.from(new Set((g.clearing??[]).map(resetSlot)))
  const busy=activity.length>0||pending>0
  return <aside className={'table-note'+(busy?' occupied':'')}>
    {!busy&&<><div className="room-stamp"><Logo brand={g.brand} paper="#f4e6c8" size={58}/></div>
    <span>{g.brand.name}</span></>}
    <h3>{g.phase==='planning'?'Before we open':activity.length?'Check on a table':pending?'Clearing up':'In the café'}</h3>
    <div className="seat-count">
      {floor>0?<><b>{seated}</b> seated{activity.length>3?' in '+activity.length+' parties':''} · {reserved?reserved+' held · ':''}{pending?pending+' clearing · ':''}{floor-occupied(g)-pending} free</>:'No seats installed'}
    </div>
    {g.phase==='planning'&&floor>0&&service!=='takeaway'&&
      <p>{powered} by outlets · {reflect<.9?'Soft acoustics':reflect>1.075?'Voices carry':'Moderate echo'}</p>}
    {g.phase!=='planning'&&<div className="din">
      <svg viewBox="0 0 106 25" aria-hidden="true">{Array.from({length:18},(_,i)=>
        <path key={i} d={'M'+(2+i*6)+' 23v-'+(4+i*(i+5)*.047)} stroke={i<=noise*17?i<12?'#365946':'#a74625':'#5c4a3a35'} strokeWidth="3"/>)}</svg>
      {label}
    </div>}
    {activity.length>0&&<>
      <div className="who" role="group" aria-label="Seated guests">
        {activity.map(q=>{
          const slot=seatSlot(q),action=activityNow(g,q)
          const where=slot<0?'':slotLabel(slot)
          const detail=q.shortened?'Packing up':action==='laptop'&&hasOutlet(g.decor,q)?'Working by outlet':pastimes[action]
          const Mark=q.attention?Check:ArrowRight
          return <button key={q.customer} data-visited={!!q.attention}
              aria-label={(q.attention?'Review visit with ':'Check on ')+q.customer}
              aria-description={[where&&'Table '+where,q.party+' seated',detail].filter(Boolean).join(' · ')}
              onClick={e=>checkIn?.(q.customer,e.currentTarget)}>
            <img src={import.meta.env.BASE_URL+'people/portrait'+q.portrait+'.webp'} alt=""/>
            <span className="guest-name"><b>{q.customer}{q.party>1?' + '+(q.party-1):''}</b>{detail}</span>
            <span className="table-id">{where}</span><Mark size={16}/>
          </button>
        })}
      </div>
      {g.phase==='open'&&activity[0].until<g.closeHour*60&&<p>Next departure around {formatTime(activity[0].until)}</p>}
    </>}
    {pending>0&&<>
      <div className="clear-places" role="group" aria-label="Tables being cleared">
        {resets.map(slot=>{
          const parties=g.clearing!.filter(p=>resetSlot(p)===slot)
          const wipe=parties.every(p=>p.returned)
          const ready=Math.max(...parties.map(p=>p.due))
          return <button key={slot} onClick={()=>change(()=>clearTable(g,slot,parties[0].from))}>
            <Utensils size={15}/>{wipe?'Wipe':'Clear'} {slotLabel(slot)}
            <small>Auto {formatTime(ready)}</small>
          </button>
        })}
      </div>
    </>}
    {dining&&<p>{dining.here} for here · {dining.away} to go</p>}
    {service!=='takeaway'&&!floor&&<button className="alert" onClick={()=>go('decor')}>Set out tables<ArrowRight size={15}/></button>}
    {service!=='here'&&<button onClick={()=>go('stock')} className={cups<5?'alert':''}>{cups?cups+' cups available':'Order takeaway cups'} <ArrowRight size={15}/></button>}
    {g.phase==='planning'&&floor>0&&<button onClick={()=>go('decor')}>Plan the seating<ArrowRight size={15}/></button>}
  </aside>
}

export function Policies(props:PanelProps){
  const {game:g,change}=props
  const settings=g.house??defaultHouse
  const apply=(p:Partial<House>)=>change(()=>setHouse(g,p))
  const link={g,apply}
  return <div className="rule-book">
    <InTheRoom {...props}/>
    <div className="rules">
      <Decision name="service" label="Service" icon={Coffee} {...link} opts={[
        ['both','Both','Guests choose. Spare cups keep orders moving when tables fill.'],
        ['here','Dine in','Reserve a seat per person. People on the move may pass you by.'],
        ['takeaway','To go','No tables needed. Each drink uses a cup and lid ('+money(ingredientCost({cups:1}))+').'],
      ]}/>
      <Decision name="complaints" label="Cup issues" icon={HandHeart} {...link} opts={[
        ['remake','Remake','Staff replace one drink. If time or stock runs short, they take 25% off that cup.'],
        ['credit','25% off','Staff offer 25% off one drink so guests can leave on time.'],
      ]}/>
      {settings.service!=='takeaway'&&<>
        <Decision name="tables" label="Table time" icon={Timer} {...link} opts={[
          [0,'No limit','People can linger until closing. Tables turn more slowly.'],
          [90,'90 min','Room for a long catch-up or a study session.'],
          [45,'45 min','Frees seats earlier for the next group.'],
        ]}/>
        <Decision name="sharing" label="Sharing" icon={UsersRound} {...link} opts={[
          ['private','Private','One party per table, even when a chair is free.'],
          ['shared','Communal','Only shared tables seat strangers together.'],
          ['open','Ask first','Offer spare chairs to guests happy to share. Groups stay together.'],
        ]}/>
        <Decision name="clearing" label="Dishes" icon={Utensils} {...link} opts={[
          ['team','Table service','We collect the dishes. Free hands help turn tables between orders.'],
          ['return','Self-return','Most guests bring dishes back. Tables turn faster, with smaller tips.'],
        ]}/>
        <Decision name="laptops" label="Laptops" icon={Laptop} {...link} opts={[
          ['always','Welcome','Work sessions can fill seats for over an hour.'],
          ['offPeak','Off-peak','New guests put laptops away at 8–10 am and noon–2 pm.'],
          ['never','No laptops','Some visitors will take their drink out or work elsewhere.'],
        ]}/>
        <Decision name="calls" label="Calls" icon={Phone} {...link} opts={[
          ['inside','Inside','Phone calls add to the hubbub between tables.'],
          ['outside','Outside','Guests switch to messages while seated.'],
        ]}/>
        <Decision name="sound" label="Voices" icon={MessagesSquare} {...link} opts={[
          ['social','Social','Lively groups can send readers home early.'],
          ['quiet','Keep it low','Groups lower their voices. The bar and queue still make noise.'],
        ]}/>
      </>}
      <p className="rule-posted" role="status">{g.phase==='closing'?'Service is ending. Update rules tomorrow.':
        g.phase==='planning'?'These rules stay in effect until you change them.':
        'New rules apply now. Existing tickets and table times are honored.'}</p>
    </div>
  </div>
}
