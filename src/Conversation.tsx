import {ArrowRight, CheckCheck, Clock3, MessageCircle, MessagesSquare} from 'lucide-react'
import type {Game,Order} from './sim'
import {guestLine,prompts,replies,respond} from './sim/dialogue'
import './conversation.css'

const captions={chat:'Small talk',confirm:'Read it back',quick:'Keep it brief'}
const icons={chat:MessagesSquare,confirm:CheckCheck,quick:Clock3}

export function Conversation({game:g,order:o,change,close}:{
  game:Game;order:Order;change:(fn:()=>unknown)=>void;close:()=>void
}){
  const options=prompts(g,o)
  const count=g.regulars[o.customer]??0
  return <div className="counter-talk">
    <div className="caller">
      <img src={import.meta.env.BASE_URL+'people/portrait'+o.portrait+'.webp'} alt=""/>
      <div><span className="eyebrow">{count?'Visit '+(count+1)+' · ':''}{o.persona}</span>
        <h2 id="counter-speaker">{o.customer}</h2></div>
    </div>
    <blockquote aria-live="polite">“{o.answer??guestLine(g,o)}”</blockquote>
    {o.reply?<button className="solid wide" onClick={close} autoFocus>Back to the counter <ArrowRight size={18}/></button>:<>
      <div className="replies">
        {replies.map(r=>{
          const Icon=icons[r]
          return <button key={r} aria-label={captions[r]} onClick={()=>change(()=>respond(g,o.id,r))}>
            <Icon size={19} strokeWidth={1.6}/><span><b>{captions[r]}</b>{options[r]}</span><ArrowRight size={15}/>
          </button>
        })}
      </div>
      <div className="talk-pause"><Clock3 size={14}/> Time held <i/>
        <button onClick={close}>Just take the order</button>
      </div>
    </>}
  </div>
}

export function Speaker({order:o,open}:{order:Order;open:()=>void}){
  return <button className="speaker" title={'Talk to '+o.customer+' (T)'} aria-label={'Talk to '+o.customer} onClick={open}>
    <span>{o.customer}</span>
    <MessageCircle size={18} strokeWidth={1.7} fill={o.reply?'#c69c6d57':'none'}/>
  </button>
}
