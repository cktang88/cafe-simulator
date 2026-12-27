import {guestPhoto} from './guestPhoto'
import {ReplyList} from './ReplyList'
import {ArrowRight,Clock3,Croissant,GlassWater,MessagesSquare,Volume1} from 'lucide-react'
import {money,type Game} from './sim'
import {attend,quietForGuest,tableContext,tableOffer,type TableReply} from './sim/tableTalk'
import {quieterRoom} from './sim/house'
import type {PanelProps} from './management/common'
import {sound} from './audio'

const actions={
 water:[GlassWater,'Bring water','Water and fresh napkins for you.'],
 chat:[MessagesSquare,'Small talk',''],
 volume:[Volume1,'Keep it quiet','Could we keep it down a bit?'],
 pastry:[Croissant,'Offer pastry',''],
} as const
const captions={laptop:'Working',read:'Reading',chat:'Catching up',call:'On a call',phone:'Checking messages',break:'On a break'}

export function TableTalk({g,name,change,close,fromBook}:{fromBook?:boolean;g:Game;name:string;close:()=>void;change:PanelProps['change']}){
 const back=fromBook?'Back to the tables':'Back to the floor'
 const guest=g.guests.find(q=>q.customer===name)
 if(!guest)return <button className="solid wide" onClick={close}>{back}</button>
 const {activity,line,chat}=tableContext(g,guest)
 const soundRule=quieterRoom(g,guest)
 const pastry=tableOffer(g,guest)
 const options:TableReply[]=['water']
 if(activity!=='call')options.push('chat')
 if(activity==='call'||activity==='chat')options.push('volume')
 if(pastry)options.push('pastry')
 return <div className="counter-talk table-visit">
   <div className="caller">
     <img loading="lazy" src={guestPhoto(guest.portrait,guest.customer)} alt=""/>
     <div><span className="eyebrow">{guest.shortened?'Packing up':guest.noiseAt!==undefined?'Distracted by noise':captions[activity]}</span>
       <h2 id="counter-speaker">{name}{guest.party>1?' + '+(guest.party-1):''}</h2></div>
   </div>
   <blockquote aria-live="polite">“{line}”</blockquote>
   {(!guest.attention||soundRule)&&<ReplyList>
    {soundRule&&<button key={soundRule.id} aria-label={soundRule.label} aria-description={'House rule · '+soundRule.offer}
       onClick={()=>change(()=>quietForGuest(g,guest,soundRule.id))}>
      <Volume1 size={19} strokeWidth={1.6}/><span><b>House rule · {soundRule.label}</b>{soundRule.offer}</span><ArrowRight size={15}/>
    </button>}
    {!guest.attention&&options.map(id=>{
      const [Icon,caption,copy]=actions[id]
      const prompt=id==='pastry'&&pastry?pastry.name+' · '+money(pastry.price):id==='chat'?chat.question:copy
      return <button key={id} aria-label={caption} aria-description={prompt} onClick={()=>change(()=>{
        const error=attend(g,name,id,pastry)
        if(!error&&id==='water')sound.effect('water')
        if(!error&&id==='pastry'&&pastry&&guest.pastry===pastry.id)sound.effect('plate',.76)
        return error
      })}>
        <Icon size={19} strokeWidth={1.6}/><span><b>{caption}</b>{prompt}</span><ArrowRight size={15}/>
      </button>
    })}</ReplyList>}
   {guest.attention?<button className="solid wide" autoFocus onClick={close}>{back} <ArrowRight size={18}/></button>:
    <div className="talk-pause"><Clock3 size={14}/> Time held <i/>
      <button onClick={close}>Give them space</button>
    </div>
   }
 </div>
}
