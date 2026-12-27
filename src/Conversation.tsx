import {guestPhoto} from './guestPhoto'
import {ReplyList} from './ReplyList'
import {ArrowRight, CheckCheck, Clock3, Coffee, MessageCircle, MessagesSquare, ReceiptText} from 'lucide-react'
import {money,type Game,type Order} from './sim'
import {counterLine,guestLine,prompts,replies,respond} from './sim/dialogue'
import {onTheWay} from './sim/phone'
import {makeRight,remedies} from './sim/remake'
import {amountDue} from './sim/cupCheck'
import './conversation.css'

const captions={chat:'Small talk',confirm:'Read it back',quick:'Keep it brief'}
const icons={chat:MessagesSquare,confirm:CheckCheck,quick:Clock3}

export function Conversation({game:g,order:o,change,close}:{
  game:Game;order:Order;change:(fn:()=>unknown)=>void;close:()=>void
}){
  const options=prompts(g,o)
  const count=g.regulars[o.customer]??0
  const issue=remedies(g,o)
  const line=counterLine(g,o)
  const label=onTheWay(g,o)?'Phone order':issue?'Check one drink':o.remedy==='credit'?'New total · '+money(amountDue(o)):
    o.remedy==='remake'?'Fresh cup · '+(o.status==='ready'?'Ready':'In prep'):o.persona
  return <div className="counter-talk">
    <div className="caller">
      <img loading="lazy" src={guestPhoto(o.portrait,o.customer)} alt=""/>
      <div><span className="eyebrow">{count?'Visit '+(count+1)+' · ':''}{label}</span>
        <h2 id="counter-speaker">{o.customer}</h2></div>
    </div>
    <blockquote aria-live="polite">“{line}”</blockquote>
    {issue?<Remedy game={g} order={o} issue={issue} change={change} close={close}/>:
    o.reply||o.remedy||onTheWay(g,o)?<button className="solid wide" onClick={close} autoFocus>Back to the counter <ArrowRight size={18}/></button>:<>
      <ReplyList>
        {replies.map(r=>{
          const Icon=icons[r]
          return <button key={r} aria-label={captions[r]} aria-description={options[r]} onClick={()=>change(()=>respond(g,o.id,r))}>
            <Icon size={19} strokeWidth={1.6}/><span><b>{captions[r]}</b>{options[r]}</span><ArrowRight size={15}/>
          </button>
        })}
      </ReplyList>
      <div className="talk-pause"><Clock3 size={14}/> Time held <i/>
        <button onClick={close}>Back to the counter</button>
      </div>
    </>}
  </div>
}

function Remedy({game,order,issue,change,close}:{
  game:Game;order:Order;issue:NonNullable<ReturnType<typeof remedies>>;change:(fn:()=>unknown)=>void;close:()=>void
}){
  return <>
    <ReplyList>
      <button aria-label="Remake one drink" disabled={!!issue.blocked}
        aria-description={issue.blocked??(Math.ceil(issue.duration)+' min · '+money(issue.cost)+' in supplies')}
        onClick={()=>change(()=>makeRight(game,order.id,'remake'))}>
        <Coffee size={20}/><span><b>Remake one drink</b>{issue.blocked??
          ('I’ll make you a fresh one. About '+Math.ceil(issue.duration)+' min.')}
          {!issue.blocked&&<small>Uses {money(issue.cost)} in supplies</small>}
        </span>{!issue.blocked&&<ArrowRight size={15}/>}
      </button>
      <button aria-label="Take 25% off one drink" aria-description={money(issue.discount)+' off that cup'} onClick={()=>change(()=>makeRight(game,order.id,'credit'))}>
        <ReceiptText size={20}/><span><b>Take 25% off one drink</b>
          I’m sorry. Let me take {money(issue.discount)} off that cup.
        </span><ArrowRight size={15}/>
      </button>
    </ReplyList>
    <div className="talk-pause"><Clock3 size={14}/> Time held <i/>
      <button onClick={close}>Back to the order</button>
    </div>
  </>
}

export function CounterCaption({game:g,order:o,open}:{game:Game;order:Order;open:()=>void}){
  const reply=!onTheWay(g,o)&&!o.remedy&&(!o.reply||remedies(g,o))
  const text=guestLine(g,o)
  return <div className="dialogue">
    <span>{o.customer}</span>
    {reply&&<em aria-hidden="true">Reply <kbd>T</kbd></em>}
    <div className="speech"><MessageCircle size={16} aria-hidden="true"/><p>
      {g.orders.length>1&&<b>{o.customer} </b>}“{text}”
    </p></div>
    <button className="invite" aria-label={(reply?'Reply to ':'Conversation with ')+o.customer}
      aria-description={text} aria-keyshortcuts="T" onClick={open}/>
  </div>
}

export function Speaker({game:g,order:o,open}:{game:Game;order:Order;open:()=>void}){
  return <button className="speaker" title={'Talk to '+o.customer+' (T)'} aria-label={'Talk to '+o.customer}
    aria-description={guestLine(g,o)} aria-keyshortcuts="T" onClick={open}>
    <span data-long={o.customer.length>7||undefined}>{o.customer}</span>
    <MessageCircle size={18} strokeWidth={1.7} fill={o.reply?'#c69c6d57':'none'}/>
    <small>Talk</small>
  </button>
}
