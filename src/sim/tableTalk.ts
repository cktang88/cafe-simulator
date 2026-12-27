import {adjustReputation,cents,log,money} from './common'
import {activityNow,atmosphere,preferenceRoll} from './house'
import {character} from './dialogue'
import {focusSpot,hasOutlet} from './tables'
import {available} from './products'
import {foodChoices,requiredChoice} from './foodChoices'
import type {Game,Guest,Result} from './types'

export type TableReply='water'|'chat'|'pastry'|'volume'
const choices:TableReply[]=['water','chat','pastry','volume']
export function validCheckIn(q:Guest){
  return q.attention===undefined || q.attention!==null&&typeof q.attention==='object'&&
    !Array.isArray(q.attention)&&choices.includes(q.attention.kind)&&typeof q.attention.line==='string'&&
    !!q.attention.line.trim()&&q.attention.line.length<=175
}

export function tableOffer(g:Game,q:Guest){
 if(q.pastry||q.shortened||g.phase!=='open'||g.time+2>=Math.min(g.closeHour*60,q.until))return
 const visit=g.visits[q.customer]
 if(!visit?.temp||activityNow(g,q)==='call')return
 // An extra plate is shared. A special is only relevant if the whole
 // table can eat it. Match each seat to the same choices as its drink.
 const diets=Array.from({length:q.party},(_,i)=>i?
   foodChoices(q.customer+'#'+i,visit.round?.[i-1]):foodChoices(q.customer,visit))
 return g.products.filter(p=>p.enabled&&p.category==='bakery'&&available(g,p)>0&&
   diets.every(diet=>requiredChoice(p,diet)!==null))
   .sort((a,b)=>Number(a.price>(q.mealLeft??Infinity))-Number(b.price>(q.mealLeft??Infinity))||
     Number(b.special)-Number(a.special)||b.stock-a.stock)[0]
}

export function tableContext(g:Game,q:Guest){
 const activity=activityNow(g,q)
 const tone=character(q)
 const chatty=tone==='chatty'
 const crowded=focusSpot(g,q,atmosphere(g).noise).noise>.54
 const elapsed=g.time-(q.since??g.time)
 const window=g.time+4>=Math.min(q.until,g.closeHour*60)
 const response=()=>{
   if(q.shortened)return 'I’m just packing up. It got a bit loud in here.'
   if(window)return q.party>1?'We’re heading out in a minute.':'I should get going in a minute.'
   if(activity==='call')return 'Hang on, the sound’s cutting out… Can you hear me now?'
   if(activity==='laptop'){
     if(crowded)return 'Do you know when this rush usually dies down?'
     if(!hasOutlet(g.decor,q))return 'I should have charged this before I left.'
     return elapsed>20?'I keep rewriting the same paragraph.':'Oh, this outlet works. Perfect.'
   }
   if(activity==='read')return crowded?'I’ve read that line three times.':
     chatty?'Do you know this author? I can’t put it down.':'Just one more chapter…'
   if(activity==='chat')return elapsed>14?'Wait, you two have met before?':'We haven’t seen each other in ages.'
   if(activity==='phone')return 'Sorry, I’m just sending directions to a friend.'
   if(g.weather==='Heat')return 'It feels so good to be out of that sun.'
   if(g.weather==='Rain')return 'I’ll let that shower pass before I head out.'
   if(tone==='particular')return 'Could I get a clean napkin?'
   return chatty?'Have you always lived around here?':'It’s nice to sit down for a bit.'
 }
 return {activity,tone,chatty,crowded,window,line:q.attention?.line??response()}
}

// A single optional visit to a table. The check was settled at the register.
// A pastry sold here extends the same receipt, with no second cover or tip.
export function attend(g:Game,name:string,kind:TableReply,quote?:{id:string,price:number}):Result{
 const q=g.guests.find(q=>q.customer===name)
 if(!q||g.event||!['open','closing'].includes(g.phase))return 'This table is no longer available.'
 if(q.attention)return 'You’ve already checked on this table.'
 if(!choices.includes(kind))return 'Choose how to check on this table.'
 const {activity,chatty,tone,crowded,window}=tableContext(g,q)
 const quiet=activity==='read'||activity==='laptop'||tone==='reserved'
 const roll=preferenceRoll(name,1019+g.day)
 let line='',feedback='',delta=0
 if(kind==='volume'){
   if(activity!=='call'&&activity!=='chat')return 'This table is already quiet.'
   if(activity==='call'){
     line='Oh, of course. I’ll call them back later.'
     q.activity='phone'
   }else{
     line='Sorry. We’ll keep it down.'
     q.activity='chat';q.lowVoices=true
   }
   if(!crowded&&g.house?.sound!=='quiet'&&tone==='particular'){
     line='We can keep it down. I didn’t realize we were that loud.'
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
     line=q.party>1?'Actually, yes. We can split one.':'I was eyeing that in the case. Yes, please!'
     log(g,name+' added '+p.name+' at the table · '+money(p.price)+'.','sale')
   }else line=expensive?
     'No thanks. A little more than I wanted to spend.':'I’m all set, thank you.'
 }else if(kind==='chat'){
   if(q.shortened)line='Thanks for asking. I’ll try an earlier start next time.'
   else if(window)line='I really do have to run. Take care!'
   else if(activity==='call'||quiet&&!chatty){
     line=activity==='call'?'Sorry, can we talk after this call?':activity==='read'?
       'Let me finish this chapter first.':'Sorry, I need to concentrate.'
     if(activity==='call'||tone==='reserved'&&roll<.48){delta=-1;feedback='I’d have liked a little more space while I was sitting down.'}
   }else if(activity==='chat')line='All good! We’re trying to plan our next trip together.'
   else if(chatty){
     line='I live around the corner. I was hoping to find a place like this.'
     feedback='They took the time to stop by my table and get to know me.';delta=1
   }else line='Everything’s good, thanks. I’ll let you get back to it.'
 }else{
   line=activity==='call'?'Thanks. Just leave it here.':q.party>1?'Water for everyone? Thanks!':
     'Perfect, thank you. I was just about to ask.'
   if(!q.shortened&&(g.weather==='Heat'||tone==='particular'||roll<.22)){
     delta=1;feedback='They brought water and fresh napkins over without me having to ask.'
   }
 }
 q.attention={kind,line}
 if(delta&&q.ratingIndex!==undefined){
   const before=g.today.ratings[q.ratingIndex]
   const rating=Math.min(5,Math.max(1,before+delta))
   g.today.ratings[q.ratingIndex]=g.visits[name].rating=rating
   adjustReputation(g,(rating-before)*.024)
   if(q.feedback||roll<.38)q.feedback=feedback
 }
 return null
}
