import {adjustReputation,cents,log,money} from './common'
import {activityNow,preferenceRoll,quieterRoom,respondToNoise,setHouse} from './house'
import {rememberTableChat,tableContext} from './tableVoice'
import {available} from './products'
import {forEveryone} from './foodChoices'
import type {Game,Guest,Result} from './types'

export {tableContext}
export type TableReply='water'|'chat'|'pastry'|'volume'
const choices:TableReply[]=['water','chat','pastry','volume']
export function validCheckIn(q:Guest){
  return q.attention===undefined || q.attention!==null&&typeof q.attention==='object'&&
    !Array.isArray(q.attention)&&choices.includes(q.attention.kind)&&typeof q.attention.line==='string'&&
    !!q.attention.line.trim()&&q.attention.line.length<=175
}

export function tableOffer(g:Game,q:Guest){
 if(q.attention||q.pastry||q.shortened||q.noiseAt!==undefined||g.today.lastCall!==undefined||g.phase!=='open'||g.time+4>=Math.min(g.closeHour*60,q.until))return
 const visit=g.visits[q.customer]
 if(!visit?.temp||visit.day!==g.day||visit.takeaway||activityNow(g,q)==='call')return
 if(visit.concern&&visit.remedy!=='remake')return
 // An extra plate is shared. A special is only relevant if the whole
 // table can eat it. Match each seat to the same choices as its drink.
 const fits=forEveryone(q.customer,q.party,visit)
 return g.products.filter(p=>p.enabled&&p.category==='bakery'&&available(g,p)>0&&fits(p))
   .sort((a,b)=>Number(a.price>(q.mealLeft??Infinity))-Number(b.price>(q.mealLeft??Infinity))||
     Number(b.special)-Number(a.special)||b.stock-a.stock)[0]
}

// Following through on a request uses the same visit. Keep any service
// already recorded (e.g. water glasses have to be cleared later).
export function quietForGuest(g:Game,q:Guest,id:string):Result{
 const choice=quieterRoom(g,q)
 if(!choice||choice.id!==id)return 'The room has changed. Check with the guest again.'
 const issue=setHouse(g,choice.rule)
 if(issue)return issue
 const {say,activity}=tableContext(g,q)
 const line=q.noiseAt!==undefined?'That helps a little. It’s still pretty loud.':
   activity==='laptop'?say('Thank you. I can get back to work now.', 'Much better. I can finish this here.'):
   say('That’s better. Now, where was I?', 'Thanks. I can hear myself think again.')
 q.attention={kind:q.attention?.kind??'chat',line}
 return null
}

// A single optional visit to a table. The check was settled at the register.
// A pastry sold here extends the same receipt, with no second cover or tip.
export function attend(g:Game,name:string,kind:TableReply,quote?:{id:string,price:number}):Result{
 const q=g.guests.find(q=>q.customer===name)
 if(!q||g.event||!['open','closing'].includes(g.phase))return 'This table is no longer available.'
 if(q.attention)return 'You’ve already checked on this table.'
 if(!choices.includes(kind))return 'Choose how to check on this table.'
 const {activity,chat,tone,crowded,visit,say}=tableContext(g,q)
 const quiet=activity==='read'||activity==='laptop'||tone==='reserved'
 const roll=preferenceRoll(name,1019+g.day)
 let line='',feedback='',delta=0
 if(kind==='volume'){
   if(activity!=='call'&&activity!=='chat')return 'This table is already quiet.'
   if(activity==='call'){
     line=say('Oh, of course. I’ll call them back later.', 'Sorry! I can finish this by text.',
       'Got it. I’ll call back when I’m outside.')
     q.activity='phone'
   }else{
     line=say('Sorry. We’ll keep it down.', 'Sorry, we got a little carried away.',
       'We’ll talk a little more quietly.', 'Oh, sorry. We didn’t mean to disturb anyone.')
     q.activity='chat';q.lowVoices=true
   }
   if(!crowded&&g.house?.sound!=='quiet'&&tone==='particular'){
     line=activity==='call'?'I’ll hang up. I didn’t realize I was that loud.':
       'We can keep it down. I didn’t realize we were that loud.'
     delta=-1;feedback='Wish they’d mentioned a quiet area when we ordered.'
   }
 }else if(kind==='pastry'){
   const p=tableOffer(g,q)
   if(!p||quote?.id!==p.id||quote.price!==p.price)return 'The pastry selection changed. Please check again.'
   const chance=(q.party>1?.48:quiet?.13:.33)*(g.time-(q.since??0)>9?1:.74)
   const expensive=p.price>(q.mealLeft??Infinity)||p.price>p.suggested*(1.16-.31*roll)
   const accepts=!expensive&&roll<chance
   if(accepts){
     p.stock--;p.sold++;q.pastry=p.id;q.portions=1
     if(q.mealLeft!==undefined)q.mealLeft=cents(q.mealLeft-p.price)
     g.money=cents(g.money+p.price)
     const day=g.today
     day.sales=cents(day.sales+p.price)
     day.costOfGoods=cents(day.costOfGoods+p.cost)
     day.productNames[p.id]??=p.name
     day.byProduct[p.id]=(day.byProduct[p.id]??0)+1
     line=q.party>1?say('Actually, yes. We can split one.', 'One to share would be great.'):
       say('I was eyeing that in the case. Yes, please!', 'Go on then, I’ll have one.', 'That sounds good. Just one, thanks.')
     log(g,name+' added '+p.name+' at the table · '+money(p.price)+'.','sale')
   }else line=expensive?
     'No thanks. A little more than I wanted to spend.':q.party>1?'We’re fine, thanks.':
     say('I’m all set, thank you.', 'Maybe next time.', 'I’ve already eaten, thanks.')
 }else if(kind==='chat'){
   line=chat.answer
   if(visit)rememberTableChat(visit,chat)
   if(chat.reaction==='interrupted'&&(activity==='call'||roll<.48)){
     delta=-1;feedback='I’d have liked a little more space while I was sitting down.'
   }else if(chat.reaction==='welcome'){
     feedback=chat.topic==='follow'?'They remembered what we talked about last time.':
       'They took the time to stop by my table and get to know me.'
     delta=1
   }
 }else{
   line=activity==='call'?say('Thanks. Just leave it here.', 'Right here, thanks.'):
     q.party>1?say('Water for everyone? Thanks!', 'Thank you. I’ll pass these around.',
       'Thanks, we could all use some water.'):
     q.shortened?'Thanks. I was just packing up.':
     activity==='laptop'?say('Thanks, over here away from the keyboard.', 'Let me move my laptop. Thank you.'):
     activity==='read'?say('Thanks. Let me move the book.', 'Perfect. I’ll put that on this side.',
       'Just there, thanks.', 'Let me make a little room.'):
     tone==='particular'?say('Thank you. I needed the napkin too.', 'Perfect, I was just about to ask.'):
     g.weather==='Heat'?say('Thank you. I’m parched.', 'Thanks, it’s scorching out there.'):
     say('That’s very kind, thanks.', 'Right here would be great.', 'Thanks for thinking of it.',
       'Brilliant. I was getting thirsty.', 'Perfect, thank you.')
   if(!q.shortened&&(g.weather==='Heat'||tone==='particular'||roll<.22)){
     delta=1;feedback='They brought water and fresh napkins over without me having to ask.'
   }
 }
 q.attention={kind,line}
 if(kind==='volume')respondToNoise(g)
 // A glass of water doesn't fix a bad drink or reverse an early close.
 if(delta>0&&(g.today.lastCall!==undefined||visit?.concern&&visit.remedy!=='remake'))delta=0
 if(delta&&q.ratingIndex!==undefined){
   const before=g.today.ratings[q.ratingIndex]
   const rating=Math.min(5,Math.max(1,before+delta))
   g.today.ratings[q.ratingIndex]=g.visits[name].rating=rating
   adjustReputation(g,(rating-before)*.024)
   if(rating!==before&&(q.feedback||roll<.38))q.feedback=feedback
 }
 return null
}
