import {useLayoutEffect,useRef,useState} from 'react'
import {Undo2} from 'lucide-react'
import {cancelReferral,refer,referralOffer} from '../sim'
import {groupName,plannedReferral} from '../sim/referrals'
import {ProductArt} from '../Art'
import {cash,useQuote,type PanelProps} from './common'
import './relief.css'

export function Introduction({game:g,change}:Pick<PanelProps,'game'|'change'>){
  const booked=g.today.referral
  const offer=referralOffer(g)
  const [picked,select]=useState('')
  const choice=offer?.choices.find(c=>c.p.id===picked)??offer?.choices[0]
  const note=useRef<HTMLElement>(null)
  const prev=useRef(booked)
  useLayoutEffect(()=>{
    if(prev.current===booked)return
    prev.current=booked
    note.current?.querySelector('button')?.focus({preventScroll:true})
    note.current?.scrollIntoView({block:'nearest'})
  },[booked])
  const book=useQuote(JSON.stringify([offer?.quote,choice?.p.id]),()=>{
    if(offer&&choice)change(()=>refer(g,choice.p.id,offer.quote))
  })
  if(g.phase!=='planning')return null
  if(booked){
    const planned=plannedReferral(g)
    return <section className="cover-booked" role="status" ref={note}>
      <span>
        <strong>{groupName(booked.id)} · {booked.declined?'Passed':planned?'At opening':'Unavailable'}</strong>
        {planned?<small>3 × {planned.p.name} · {cash(planned.sale)} on pickup</small>:!booked.declined&&
          <small>Check the menu and stock. The group will skip this visit if you open now.</small>}
      </span>
      <button type="button" className="mg-link" onClick={()=>change(()=>cancelReferral(g))}>
        <Undo2 size={15}/>Undo
      </button>
    </section>
  }
  if(!offer||!choice)return null
  return <section className="cover-request club-offer" aria-label="Group order" ref={note}>
    <div className="cover-story">
      <img alt="" src={import.meta.env.BASE_URL+'people/staff-portrait'+g.staff.indexOf(offer.person)+'.webp'}/>
      <div>
        <strong>{offer.name} · {offer.person.name.split(' ')[0]}</strong>
        <blockquote>“{offer.invitation}”</blockquote>
        <small>{offer.afterCover?'After you covered the shift':'A personal introduction'} · Pickup at opening</small>
      </div>
    </div>
    <div className="cover-actions">
      <div className="club-menu" role="group" aria-label="Pick an item">
        {offer.choices.map(({p})=><button key={p.id} type="button"
          aria-label={p.name} aria-pressed={choice.p===p} onClick={()=>select(p.id)}>
          <ProductArt product={p} brand={g.brand} size={49}/>
        </button>)}
        <div aria-live="polite">
          <strong>3 × {choice.p.name}</strong>
          <small>{cash(choice.cost)} supply cost</small>
        </div>
      </div>
      <div>
        <button type="button" className="mg-link" onClick={()=>change(()=>refer(g,'decline',offer.quote))}>Pass</button>
        <button type="button" className="mg-primary" {...book}>Take order · {cash(choice.sale)}</button>
      </div>
    </div>
  </section>
}
