import {guestPhoto} from './guestPhoto'
import {useMemo,useState,type ReactNode} from 'react'
import {ChevronDown,ChevronLeft,ChevronRight,MessageCircle,ReceiptText,Search,Star,UserRoundX} from 'lucide-react'
import {Logo} from './Art'
import {clearSearch} from './management/common'
import {guestRecords,normalize,type GuestRecord} from './guestbook'
import {formatTime,weekday,type Entry,type Game} from './sim'
import './journal.css'

const sections=[
  ['all','All'],['review','Reviews'],['loss','Losses'],['sale','Sales'],['regulars','Regulars'],
] as const
type Section=typeof sections[number][0]

function GuestLine({guest}:{guest:GuestRecord}){
  const {name,count,visit,notes,order,portrait}=guest
  return <li className="guest-line">
    <details onToggle={e=>{
      if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:'nearest'})
    }}>
      <summary>
        {portrait===undefined?<span className="guest-photo">{name[0]}</span>:
          <img className="guest-photo" width={44} height={44} alt="" loading="lazy" src={guestPhoto(portrait,name)}/>}
        <span className="guest-caption">
          <span className="guest-signature"><b>{name}</b><small>{count} {count===1?'visit':'visits'}</small></span>
          <span className="guest-order">{order}</span>
        </span>
        <span className="guest-score" aria-label={visit.rating+' stars'}>{visit.rating}<Star size={13} fill="currentColor" aria-hidden/></span>
        <ChevronDown size={16} className="guest-expand" aria-hidden/>
      </summary>
      <div className="guest-note">
        <strong>Last visit · Day {visit.day}{visit.persona&&' · '+visit.persona}</strong>
        {notes.map(note=><span key={note}>{note}</span>)}
      </div>
    </details>
  </li>
}

function LogLine({entry:e,first}:{entry:Entry;first:boolean}){
  const Symbol={loss:UserRoundX,review:MessageCircle,sale:ReceiptText,info:null}[e.kind]
  return <li className={'journal-item '+e.kind}>
    {first&&<b className="journal-date">Day {e.day} · {weekday(e.day)}</b>}
    <div>
      <span className="journal-time">{formatTime(e.time)}</span>
      {Symbol?<Symbol size={15} aria-label={e.kind}/>:<i aria-label="Note" />}
      <span>{e.text}</span>
    </div>
  </li>
}

function Blank({children}:{children:ReactNode}){
  return <div className="journal-blank">{children}</div>
}

export function Journal({g,reviews=false}:{g:Game;reviews?:boolean}){
  const [section,open]=useState<Section>(reviews?'review':'all')
  const [page,turn]=useState(0)
  const [day,date]=useState(0)
  const [logSearch,findEntry]=useState('')
  const [guestSearch,findGuest]=useState('')
  const [group,choose]=useState('returning')
  const guests=section==='regulars'
  const query=guests?guestSearch:logSearch
  const key=normalize(query)
  // The simulation pauses while this book is open.
  const book=useMemo(()=>guestRecords(g),[g])
  const days=Array.from(new Set(g.log.map(e=>e.day))).sort((a,b)=>b-a)
  const entries=guests?[]:g.log.filter(e=>(section==='all'||e.kind===section)&&(!day||e.day===day)&&normalize(e.text).includes(key))
  const names=!guests?[]:book.filter(person=>person.keywords.includes(key)&&
    (group==='everyone'||(group==='returning'?person.count>1:person.count===1)))
  const total=guests?names.length:entries.length
  const limit=guests?6:8
  const start=page*limit,end=Math.min(total,start+limit)
  const span=start+1===end?String(end):start+1+'–'+end
  const position=total>1?span+' of '+total:String(total)
  const countLabel=guests?(total===1?'guest':'guests'):(total===1?'entry':'entries')
  function filterGuests(value:string){choose(value);turn(0)}
  // Keep a search intact when the match is on a different page of the book.
  const elsewhere=!!key&&!total&&(guests?book.some(p=>p.keywords.includes(key)):g.log.some(e=>normalize(e.text).includes(key)))
  function broaden(){
    turn(0)
    if(guests){
      choose('everyone')
      if(!elsewhere)findGuest('')
    }else{
      open('all')
      date(0)
      if(!elsewhere)findEntry('')
    }
  }
  const noRepeats=guests&&group==='returning'&&!key&&!book.some(p=>p.count>1)
  const noReviews=section==='review'&&!key&&!day&&!g.log.some(e=>e.kind==='review')
  const nothing=noReviews?'No recent reviews yet.':
    noRepeats?'No return visits yet.':
    elsewhere?'Found a match outside this view.':
    guests?'No matching guests.':'No matching notes.'
  const reveal=guests?(elsewhere?'Search all guests':'Show everyone'):(elsewhere?'Search all notes':'Show all notes')
  return <div className="journal">
    <header>
      <Logo brand={g.brand} size={50} paper="#fdf5e5"/>
      <div>
        <small>{section==='review'?'Café rating · '+g.reputation.toFixed(2)+' / 5':g.brand.name}</small>
        <h2 id="shift-journal-title">Shift journal</h2>
      </div>
    </header>
    <nav className="journal-sections" aria-label="Journal sections">
      {sections.map(([id,label])=><button key={id} aria-pressed={section===id} onClick={()=>{open(id);turn(0)}}>{label}</button>)}
    </nav>
    <div className="journal-find">
      <label>
        <Search size={16} aria-hidden/>
        <input type="search" value={query} placeholder={guests?'Name or order':'Search notes'}
          aria-label={guests?'Find guest by name or order':'Search journal'}
          onKeyDown={clearSearch(()=>{turn(0);(guests?findGuest:findEntry)('')})}
          onChange={e=>{turn(0);(guests?findGuest:findEntry)(e.target.value)}}/>
      </label>
      {guests?<select aria-label="Guest visits" value={group} onChange={e=>filterGuests(e.target.value)}>
        <option value="returning">Returning</option>
        <option value="new">First visit</option>
        <option value="everyone">Everyone</option>
      </select>:<select aria-label="Journal day" value={day} onChange={e=>{turn(0);date(Number(e.target.value))}}>
        <option value={0}>All days</option>
        {days.map(d=><option key={d} value={d}>Day {d}</option>)}
      </select>}
    </div>
    <div className="journal-leaf" key={JSON.stringify([section,guests?group:day,key,page])}>
      {total?<ul aria-label={guests?'Guests':'Entries'}>
        {guests?names.slice(start,end).map(p=><GuestLine key={p.name} guest={p}/>):
          entries.slice(start,end).map((e,i)=><LogLine key={i} entry={e} first={!i||e.day!==entries[start+i-1].day}/>)}
      </ul>:<Blank>
        {guests&&!book.length?<p>Serve your first guest to start this book.</p>:
          !guests&&!g.log.length?<p>Open the café to start your first shift.</p>:
          <><p>{nothing}</p>
            <button onClick={broaden}>{reveal} <ChevronRight size={15}/></button></>}
      </Blank>}
    </div>
    <footer className="journal-turn">
      <button aria-label="Previous page" disabled={!page} onClick={()=>turn(page-1)}><ChevronLeft size={17}/> Prev</button>
      <span role="status">{position} {countLabel}</span>
      <button aria-label="Next page" disabled={end===total} onClick={()=>turn(page+1)}>Next <ChevronRight size={17}/></button>
    </footer>
  </div>
}
