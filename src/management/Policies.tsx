import {guestPhoto} from '../guestPhoto'
import {ArrowRight, Check, Clock3, Coffee, HandHeart, Laptop, MessagesSquare, Music, Phone, ScrollText, Timer, UsersRound,Utensils} from 'lucide-react'
import type {LucideIcon} from 'lucide-react'
import {useState} from 'react'
import {Logo} from '../Art'
import {activityNow,atmosphere,clearTable,resetSlot,waitingSeats,defaultHouse,freeQty,occupied,seats,setHouse,type Activity,type Game,type House} from '../sim'
import {slotLabel} from './Decor'
import {floorNotes,hasOutlet,seatSlot} from '../sim/tables'
import {quieterRoom} from '../sim/house'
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
function Decision<K extends keyof House>({opts,name,label,icon:Icon,g,apply,compact}:{
  opts:Option<K>[];name:K;label:string;icon:LucideIcon;g:Game;apply:(p:Partial<House>)=>void;compact?:boolean
}){
  const value=g.house?.[name]??defaultHouse[name]
  return <div className="rule-line" data-rule={name}>
    <div className="rule-label"><Icon size={19}/><strong>{label}</strong></div>
    <div role="group" aria-label={label}>
      {opts.map(([v,text,tip])=><button key={v} onClick={()=>apply({[name]:v})} aria-pressed={value===v} aria-description={tip}
        disabled={g.phase==='closing'||g.phase==='report'}>{v===value&&<Check size={14}/>}{text}</button>)}
    </div>
    {!compact&&<p>{opts.find(([v])=>v===value)?.[2]}</p>}
  </div>
}
const pastimes:Record<Activity,string>={
  laptop:'Working',chat:'Catching up',call:'On a call',phone:'Checking messages',read:'Reading',break:'Taking a break',
}
function HouseSound({game:g,change}:PanelProps){
  const {label,noise,calls,prep,queue}=atmosphere(g)
  const [recent,remember]=useState('')
  const link={g,compact:true,apply:(p:Partial<House>)=>change(()=>{
    const issue=setHouse(g,p)
    if(!issue)remember(Object.keys(p)[0])
    return issue
  })}
  const live=g.phase!=='planning'
  const voices=g.house?.sound==='quiet'
  const music=g.house?.music??'soft'
  const distracted=g.guests.find(q=>q.noiseAt!==undefined)
  const suggestion=distracted&&quieterRoom(g,distracted)?.id
  const tables=g.house?.service!=='takeaway'||g.guests.length>0
  const bustle=calls?'Phone calls carry across tables.':
    voices&&noise>=.71&&(queue||prep)?'Groups are quieter. The counter is still busy.':
    voices?'Groups are keeping their voices down.':'Loud groups can send readers home early.'
  return <section className="house-mix" aria-label="Café sound">
    <div className="mix-heading">
      <strong>Café sound</strong>
      {live&&<div className="din" role="status">
        <svg viewBox="0 0 106 25" aria-hidden="true">{Array.from({length:18},(_,i)=>
          <path key={i} d={'M'+(2+i*6)+' 23v-'+(4+i*(i+5)*.047)} stroke={i<=noise*17?i<12?'#365946':'#a74625':'#5c4a3a35'} strokeWidth="3"/>)}</svg>
        {label}
      </div>}
    </div>
    {tables&&<>
      <Decision name="sound" label="Voices" icon={MessagesSquare} {...link} opts={[
        ['social','Social','Groups can chat freely.'],
        ['quiet','Keep it low','Groups lower their voices.'],
      ]}/>
      <Decision name="calls" label="Calls" icon={Phone} {...link} opts={[
        ['inside','Inside','Guests may call from their table.'],
        ['outside','Outside','Guests switch to messages while seated.'],
      ]}/>
    </>}
    <Decision name="music" label="Music" icon={Music} {...link} opts={[
      ['off','Off','Speakers off.'],
      ['soft','Soft','Background music.'],
      ['lively','Lively','Louder music can distract readers.'],
    ]}/>
    <p className="mix-feedback" aria-live="polite">{distracted?
      distracted.customer+(suggestion==='soft'?' can’t focus. Try softer music.':suggestion==='outside'?' can hear the call. Take calls outside.':
        suggestion==='off'?' can’t focus. Try turning the music off.':
        suggestion==='quiet'?' can’t focus. Try quieter voices.':' is waiting for the noise to settle.'):
      recent==='calls'&&tables?
      g.house?.calls==='outside'?'Callers switch to messages while seated.':'Guests may take calls at their table.':
      recent==='sound'&&tables?bustle:
      music==='lively'?'Louder music can distract readers.':
      music==='off'?'Speakers off. Café sounds continue.':
      recent==='music'||g.house?.service==='takeaway'?'Background music at the counter.':
      live?bustle:'These rules set the volume for guests.'}</p>
  </section>
}

function InTheRoom({game:g,go,checkIn,change}:PanelProps){
  const {seated}=atmosphere(g)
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
    {activity.length>0&&<>
      <div className="who" role="group" aria-label="Seated guests">
        {activity.map(q=>{
          const slot=seatSlot(q),action=activityNow(g,q)
          const where=slot<0?'':slotLabel(slot)
          const detail=q.shortened?'Packing up':q.noiseAt!==undefined?'Distracted by noise':action==='laptop'&&hasOutlet(g.decor,q)?'Working by outlet':pastimes[action]
          const Mark=q.attention?Check:ArrowRight
          return <button key={q.customer} data-visited={!!q.attention}
              aria-label={(q.attention?'Review visit with ':'Check on ')+q.customer}
              aria-description={[where&&'Table '+where,q.party+' seated',detail].filter(Boolean).join(' · ')}
              onClick={e=>checkIn?.(q.customer,e.currentTarget)}>
            <img loading="lazy" src={guestPhoto(q.portrait,q.customer)} alt=""/>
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
    {service!=='takeaway'&&!floor&&g.phase==='planning'&&<button className="alert" onClick={()=>go('decor')}>Set out tables<ArrowRight size={15}/></button>}
    {service!=='here'&&<button onClick={()=>go('visit:stock/cups')} className={cups<5?'alert':''}>{cups?cups+' cups available':'Order takeaway cups'} <ArrowRight size={15}/></button>}
    {g.phase==='planning'&&floor>0&&<button onClick={()=>go('decor')}>Plan the seating<ArrowRight size={15}/></button>}
  </aside>
}

export function Policies(props:PanelProps){
  const {game:g,change,go}=props
  const settings=g.house??defaultHouse
  const apply=(p:Partial<House>)=>change(()=>setHouse(g,p))
  const link={g,apply}
  const noChairs=settings.service==='here'&&!seats(g)
  const noCups=(settings.service==='takeaway'||!seats(g))&&!freeQty(g,'cups')&&g.products.some(p=>p.enabled&&p.temp)
  return <div className="rule-book">
    <HouseSound {...props}/>
    <InTheRoom {...props}/>
    <div className="rules">
      <Decision name="service" label="Service" icon={Coffee} {...link} opts={[
        ['both','Both','Guests choose. Spare cups keep orders moving when tables fill.'],
        ['here','Dine in','Reserve a seat per person. People on the move may pass you by.'],
        ['takeaway','To go','No tables needed. Each drink uses a cup and lid ('+money(ingredientCost({cups:1}))+').'],
      ]}/>
      {g.phase!=='closing'&&(noChairs||noCups)&&<div className="service-warning" role="status">
        {noChairs?'No seats for dine-in orders. Choose Both or To go.':
          'No cups for new drinks.'+(seats(g)?' Choose Both to serve drinks at tables.':'')}
        {!noChairs&&<button onClick={()=>go('visit:stock/cups')}>Restock cups <ArrowRight size={15}/></button>}
      </div>}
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
      </>}
      <p className="rule-posted" role="status">{g.phase==='closing'?'Service is ending. Update rules tomorrow.':
        g.phase==='planning'?'These rules stay in effect until you change them.':
        'New rules apply now. Existing tickets and table times are honored.'}</p>
    </div>
  </div>
}
