import {startTopic,story} from './stories'
import {awaitingPickup,missed,waitPressure} from './checkout'
import {acknowledgment,brief,familiarVoice,firstVoice,inPassing,particularRequest,pickupVoice,waitingVoice} from './voice'
import {lineRequest} from './round'
import {recognitionLine,remembers} from './familiar'
import {onTheWay} from './phone'
import {cents,clamp,formatTime,log} from './common'
import {cupProblem,followUp,spoken} from './cupCheck'
import {atmosphere,preferenceRoll} from './house'
import type {Game,Order,Reply,Result} from './types'

export const replies:Reply[]=['chat','confirm','quick']
type Tone='particular'|'chatty'|'reserved'|'brisk'|'easygoing'
export function character(o:Pick<Order,'customer'>):Tone{
  const roll=preferenceRoll(o.customer,22)
  if(roll<.2)return 'particular'
  if(roll<.415)return 'chatty'
  if(roll<.585)return 'reserved'
  if(roll<.75)return 'brisk'
  return 'easygoing'
}
export function hurry(o:Order){
  return o.persona==='Commuter'||o.persona==='Office run'||o.persona==='Shift worker'||character(o)==='brisk'
}
function readBack(g:Game,o:Order){
  const mixed=o.items[0].qty<o.party
  const items=o.items.map((item,i)=>{
    const p=g.products.find(product=>product.id===item.productId)
    const request=lineRequest(o,i).toLowerCase()
    // A house name can hide the temperature. “Spiced” isn't “iced”,
    // and asking for oat milk doesn't imply which cup to use.
    const overIce=p?.temp==='iced'&&!/\b(?:iced|cold brew|over ice)\b/i.test(item.name)
    const preparation=[request,p?.decaf&&request!=='decaf'&&'decaf',
      p?.milk==='oat'&&request!=='oat milk'&&'oat milk',
      request!=='light ice'&&overIce&&'over ice'].filter(Boolean).join(', ')
    const count=item.qty>1?item.qty+' × ':mixed?(i?'one ':'One '):''
    const sharing=p?.category==='bakery'&&item.qty===1&&o.party>1&&i>0&&!o.takeaway
    if(mixed){
      const duplicate=o.items.some((line,k)=>k!==i&&line.productId===item.productId)
      const standard=duplicate&&!request?'regular ':''
      const decaf=request==='decaf'||p?.decaf?'decaf ':''
      const heat=request==='extra hot'||request==='half sweet'?request+' ':''
      const ice=overIce&&request!=='light ice'?'iced ':''
      const extras=[request==='oat milk'||p?.milk==='oat'?'oat milk':'',
        request==='extra shot'?'an extra shot':request==='light ice'?'light ice':''].filter(Boolean)
      return count+standard+heat+decaf+ice+item.name+(extras.length?' with '+extras.join(' and '):'')+(sharing?' to share':'')
    }
    return count+item.name+(preparation?', '+preparation:'')+(sharing?' to share':'')
  })
  const list=items.length===1?items[0]:items.length===2?items.join(' and '):
    items.slice(0,-1).join(', ')+', and '+items.at(-1)
  const service=o.takeaway?'to go':'for here'
  return list+'. '+(items.length>1||o.party>1?'All '+service:service==='to go'?'To go':'For here')+', right?'
}
export function greeting(g:Game,o:Order){
  const trait=character(o)
  const last=g.visits[o.customer]
  if(o.regular&&last?.concern&&last.favorite===o.items[0].productId&&o.wantsSeat===!o.takeaway){
    if(last.remedy==='remake')return 'Same again, please. That second cup was just right.'
    return (last.remedy==='credit'?'Thanks for the discount last time. ':'')+followUp(last.concern)
  }
  if(o.regular||o.patience===60||o.patience===48||o.wantsSeat!==!o.takeaway)return o.quote
  if(trait==='particular')return particularRequest(g,o)??o.quote
  if(o.activity==='read'&&atmosphere(g).noise>.43)return 'Do you have a quieter spot? I’ve brought a book.'
  return firstVoice(g,o,trait==='reserved')
}

function subject(g:Game,o:Order):[string,string,number?]{
  const last=g.visits[o.customer]
  const pending=story(last)
  if(pending)return [pending[2],pending[3]]
  if(o.regular&&last?.concern){
    if(last.remedy==='remake')return ['How did the second cup turn out?','Much better. I told a friend how you made it right.']
    return ['How was your last drink?',last.remedy==='credit'?
      'It was nice of you to take something off. I hope it’s better today.':
      'I had a problem with it and felt a bit brushed off, honestly.']
  }
  if(o.regular&&g.visits[o.customer]?.rating<=2)
    return ['How was your last visit?','Honestly? A bit disappointing. I’m giving it another try.']
  if(o.activity==='laptop'&&atmosphere(g).noise>.58)
    return ['Is the room working for you?','A little loud. I might finish up at home.']
  if(g.weather==='Rain'&&preferenceRoll(o.customer,g.day+96)<.52)
    return ['Did you beat the rain?','Just missed it. My shoes are soaked.']
  return startTopic(o.customer,o.persona,g.regulars[o.customer]??0,last?.conversations,o.preorder)
}

export function prompts(g:Game,o:Order){
  const talk=subject(g,o)
  const lead=g.regulars[o.customer]?'Good to see you again. ':''
  const options:Record<Reply,string>={
    chat:lead+talk[0],
    confirm:readBack(g,o),
    quick:o.status==='ready'?'All set. I’ll get you on your way.':'I’ll keep it quick for you.',
  }
  return options
}

export function guestLine(g:Game,o:Order):string{
  if(onTheWay(g,o))return o.persona==='Visitor'?'We’ll be there at '+formatTime(o.pickupAt!)+'. All three to go, please.':
    'I’ll be by at '+formatTime(o.pickupAt!)+'. Could you pack them together?'
  if(o.remedy==='remake')return o.status==='ready'?'That looks much better. Thanks for making a fresh one.':
    hurry(o)?'All right. I’ve got a few minutes.':'Thanks. I’ll wait here for the new one.'
  if(o.remedy==='credit')return hurry(o)?'Thanks. I need to get going.':'All right. Thanks for taking something off.'
  if(awaitingPickup(g,o)){
    if(o.calledBackAt!==undefined)return o.activity==='call'||o.activity==='phone'?
      'Sorry, I was on my phone. Thanks for calling again.':
      o.party>1?'We thought someone else had it. Coming now!':'That’s me. Sorry, I missed it the first time.'
    if(missed(g,o))return o.party>1?'Did you hear them call our name?':'Was that my name?'
    return o.activity==='phone'||o.activity==='call'?'Hang on, I’m still at the café.':'I can barely hear over here.'
  }
  const concern=cupProblem(g,o,character(o)==='particular')
  if(concern)return spoken(concern)
  const elapsed=waitPressure(g,o)
  if(o.status==='ready')return pickupVoice(g,o,elapsed>.86)
  if(elapsed>.77)return waitingVoice(g,o,true)
  if(o.pickupAt!==undefined)return o.answer??o.quote
  if(o.reply)return o.answer??o.quote
  if(o.status==='making'&&o.regular){
    const e=g.staff.find(p=>p.id===(o.till?.id??o.assigned))
    const kind=e&&remembers(g,o,e)
    if(e&&kind)return recognitionLine(e,kind,o)
  }
  // Keep the words at the point of sale briefly. Once a guest has
  // stepped aside, don't ask for payment or repeat the order again.
  if(o.checkoutAt!==undefined||o.paid!==undefined&&g.time-o.paidAt!>=.85||
      o.status==='making'&&elapsed>.38)return waitingVoice(g,o,false)
  return o.regular&&o.status==='waiting'?familiarVoice(g,o):o.quote
}

// The immediate answer stays visible for the current exchange. If the
// owner comes back later, the same line as the floor caption takes over.
export function counterLine(g:Game,o:Order,justAnswered=false){
  if(justAnswered&&o.answer&&!o.remedy&&!awaitingPickup(g,o)&&!cupProblem(g,o,character(o)==='particular'))return o.answer
  return guestLine(g,o)
}

export function satisfaction(o:Order):number{
  const trait=character(o)
  if(o.reply==='confirm')return trait==='particular'||o.modifier||o.items.some(item=>item.modifier)?.26:.09
  if(o.reply==='quick')return hurry(o)||trait==='reserved'?.21:.06
  if(o.reply==='chat'){
    if(!o.engaged)return -.05
    return trait==='chatty'||o.regular?.24:.14
  }
  return 0
}

export function respond(g:Game,id:string,reply:Reply):Result{
  const o=g.orders.find(p=>p.id===id)
  if(!o||o.reply||o.remedy||onTheWay(g,o)||g.event||!replies.includes(reply))return 'This conversation has ended.'
  if(awaitingPickup(g,o))return o.calledBackAt===undefined?'Call their name again first.':'They’re on their way to the counter.'
  const trait=character(o)
  if(cupProblem(g,o,trait==='particular'))return 'The guest has a question about their drink.'
  const urgent=waitPressure(g,o)>.59
  let answer=''
  if(reply==='chat'){
    if(urgent||trait==='reserved'||o.activity==='call'||hurry(o)&&trait!=='chatty'&&!o.regular)
      answer=inPassing(g,o,urgent,trait==='reserved')
    else {
      const topic=subject(g,o)
      answer=topic[1]
      o.topic=topic[2]
      o.engaged=true
    }
  }else if(reply==='confirm'){
    const previous=g.visits[o.customer]
    const friend=o.items.find(item=>item.modifier)
    const other=friend?.modifier&&friend.modifier!==o.modifier?
      friend.modifier==='Decaf'?'Yes, '+(friend.qty===1?'one':'two')+' decaf. Thanks for checking.':
      friend.modifier==='Extra hot'?'Yes, extra hot for the '+friend.name+'.':
      friend.modifier==='Half sweet'?'Yes, half sweet for the '+friend.name+'.':
      friend.modifier==='Extra shot'?'Yes, the extra shot goes in the '+friend.name+'.':
      'Yes, '+friend.modifier.toLowerCase()+' for the '+friend.name+'.':undefined
    answer=o.regular&&previous?.concern&&previous.favorite===o.items[0].productId?
      'Yes, thanks for remembering. I appreciate you checking.':
      other??acknowledgment(g,o,trait==='particular')
  }else{
    answer=o.status!=='ready'?brief(g,o,hurry(o)||urgent,trait==='reserved'):
      o.party>1?(o.takeaway?'Got them all. Thanks!':'Thanks. I’ll take these to the table.'):
      urgent||hurry(o)?'Thanks, I’d better get going.':
      o.takeaway?'Thank you. Have a good one!':'Thanks. I’ll find my seat.'
  }
  o.reply=reply
  o.answer=answer
  const response=urgent&&reply==='chat'?0:satisfaction(o)
  // Keep the absolute time to hand an introductory ticket to staff.
  if(o.status==='waiting'&&o.paid===undefined&&o.checkoutAt===undefined&&o.patience<48&&response>0)o.patience=cents(clamp(o.patience+response*7,1,47.99))
  log(g,o.customer+' · “'+answer+'”')
  return null
}
