import {lineRequest} from './round'
import {recognitionLine,remembers} from './familiar'
import {cents,clamp,log} from './common'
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
    const preparation=[request,p?.decaf&&request!=='decaf'&&'decaf',
      p?.milk==='oat'&&request!=='oat milk'&&'oat milk',
      !request&&p?.temp==='iced'&&!/iced|cold brew/i.test(item.name)&&'over ice'].filter(Boolean).join(', ')
    const count=item.qty>1?item.qty+' × ':mixed?(i?'one ':'One '):''
    const sharing=p?.category==='bakery'&&item.qty===1&&o.party>1&&i>0&&!o.takeaway
    if(mixed){
      const duplicate=o.items.some((line,k)=>k!==i&&line.productId===item.productId)
      const standard=duplicate&&!request?'regular ':''
      const decaf=request==='decaf'||p?.decaf?'decaf ':''
      const heat=request==='extra hot'||request==='half sweet'?request+' ':''
      const ice=p?.temp==='iced'&&!/iced|cold brew/i.test(item.name)?'iced ':''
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
  if(trait==='particular'){
    switch(o.modifier){
      case 'Decaf':return 'Can you double-check that it’s decaf? I’m sensitive to it.'
      case 'Light ice':return 'Just a few cubes, please. I don’t like it too cold.'
      case 'Extra hot':return 'Could you make it a bit hotter? I have a long walk.'
      case 'Oat milk':return 'Could you make sure you’ve got oat milk on there?'
      case 'Extra shot':return 'You’ve got the extra shot on the ticket, right?'
      case 'Half sweet':return 'Only half the syrup, please. Just a little sweetness.'
      default:return o.items.length>1?'Could you read that back? I think I missed something.':
        o.ingredients.oat?'That one’s made with oat milk, right?':
        o.ingredients.decaf?'That’s the decaf one, yes?':
        o.takeaway?'Did you get that it’s to go?':'For here. Could I check my order with you?'
    }
  }
  if(o.activity==='read'&&atmosphere(g).noise>.43)return 'Do you have a quieter spot? I’ve brought a book.'
  if(trait==='reserved'&&o.activity==='phone')return 'Sorry, I’m in the middle of a message.'
  return o.quote
}

// The first two lines of each exchange are for a chance encounter. The
// last pair picks up the same subject on a subsequent visit.
type Exchange=[string,string,string,string]
const threads:Record<string,Exchange[]>={
  Commuter:[
    ['How’s the commute?','They moved my stop two blocks. Got my steps in, at least.','Still making that extra walk?','Back to the old stop! I almost walked right past it.'],
    ['Heading into town?','Yes, first day at a new job. Trying not to show up too early.','Settling into the new job?','I know where the good lunch spot is now. That helps.'],
  ],
  Student:[
    ['What are you studying?','Architecture. One more model to build before the review.','How did the model turn out?','They liked the windows. I got the idea sitting here.'],
    ['What’s on the reading list?','A whole stack of short stories. Think I’ll start with the shortest.','Find a favorite story?','The long one! I stayed up to finish it.'],
  ],
  Freelancer:[
    ['Working on something interesting?','A book cover. I’ve been moving the title around all morning.','Did they like the cover?','They went with my first sketch, of course.'],
    ['How’s work treating you?','I’m on a deadline. I keep promising myself a day off.','Did you get that day off?','I finally took the whole afternoon. Went swimming.'],
  ],
  Visitor:[
    ['What brought you here?','My sister lives across town. Apparently this is her favorite stop.','How’s your sister?','She made me promise to bring her along next time.'],
    ['Exploring the neighborhood?','I’m looking for a record store someone told me about.','Find that record store?','Yes! It was tucked behind the flower shop.'],
  ],
  'Office run':[
    ['Big day at work?','We have a new starter. I’m trying to remember everybody’s order.','How’s the new colleague doing?','They taught us three shortcuts on the first day.'],
    ['Where’s the office?','Just around the corner. You might have seen the moving vans.','All moved in yet?','Almost. My desk is still made of boxes.'],
  ],
  Foodie:[
    ['Do you bake too?','I started a sourdough starter. It’s taking over my kitchen.','How’s the starter doing?','I made a loaf that actually rose!'],
    ['Trying anything new lately?','I’m learning to taste coffee. Still a bit lost on the fruit notes.','Any luck tasting those notes?','I finally picked out stone fruit in a filter coffee.'],
  ],
  Neighbor:[
    ['What’s new on the block?','The community garden has a few plots left. I put my name down.','Did you get a garden plot?','I did. I’ll be up to my ears in tomatoes soon.'],
    ['How’s your day going?','I’m on my way to meet a rescue dog. Wish me luck.','How was the dog?','We brought her home. She owns the couch now.'],
  ],
  Family:[
    ['Any plans after this?','We’re taking a kite to the park. All we need is a little wind.','Did you get the kite up?','Yes! Getting it out of the tree was harder.'],
    ['Fun day out?','We’re off to choose a birthday cake. Everyone has an opinion.','Did you agree on a cake?','Half chocolate, half lemon. A diplomatic triumph.'],
  ],
  'Shift worker':[
    ['Long day?','I’m covering nights for a friend. I’ve lost track of the days.','Still working nights?','Back to days. I forgot how good mornings can be.'],
    ['Busy at work?','We’re training two people today. I’m doing all the talking.','How’s the new team doing?','So well that I finally got a proper break today.'],
  ],
  Cyclist:[
    ['How’s the ride?','I’m testing a new route along the river. The headwind is brutal.','Still taking the river route?','I do the loop in reverse now. Tailwind all the way home.'],
    ['Out for a long ride?','Just a few miles to test the gears. I fixed them myself.','How are those gears?','Smooth as anything. Even on that hill.'],
  ],
}
function subject(g:Game,o:Order):[string,string,number?]{
  const series=threads[o.persona]??threads.Neighbor
  const pending=g.visits[o.customer]?.topic
  if(pending!==undefined&&series[pending]){
    const topic=series[pending]
    return [topic[2],topic[3]]
  }
  const offset=Math.floor(preferenceRoll(o.customer,43)*series.length)
  const index=(offset+Math.floor((g.regulars[o.customer]??0)/2))%series.length
  const topic=series[index]
  const last=g.visits[o.customer]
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
  return [topic[0],topic[1],index]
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
  if(o.remedy==='remake')return o.status==='ready'?'That looks much better. Thanks for making a fresh one.':
    hurry(o)?'All right. I’ve got a few minutes.':'Thanks. I’ll wait here for the new one.'
  if(o.remedy==='credit')return hurry(o)?'Thanks. I need to get going.':'All right. Thanks for taking something off.'
  const concern=cupProblem(g,o,character(o)==='particular')
  if(concern)return spoken(concern)
  const elapsed=(g.time-o.arrivedAt)/o.patience
  if(elapsed>.86&&o.status==='ready')return 'Is that mine? I really need to get going.'
  if(elapsed>.77)return o.takeaway?'Any idea how much longer?':'I’ve been waiting a while. Did my order go through?'
  if(o.status==='ready')return o.party>1?'Is that everything for us?':'That’s me!'
  if(o.status==='making'&&elapsed>.38)return o.takeaway?'I’ll wait by the pickup counter.':'I’ll just check on my table.'
  if(o.reply)return o.answer??o.quote
  if(o.status==='making'&&o.regular){
    const e=g.staff.find(p=>p.id===o.assigned)
    const kind=e&&remembers(g,o,e)
    if(e&&kind)return recognitionLine(e,kind,o)
  }
  return o.quote
}

// The spoken response survives a second tap on the same ticket. A new
// question or a thank-you at pickup replaces that earlier response.
export function counterLine(g:Game,o:Order){
  if(o.answer&&!o.remedy&&!cupProblem(g,o,character(o)==='particular'))return o.answer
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
  if(!o||o.reply||o.remedy||g.event||!replies.includes(reply))return 'This conversation has ended.'
  const trait=character(o)
  if(cupProblem(g,o,trait==='particular'))return 'The guest has a question about their drink.'
  const urgent=(g.time-o.arrivedAt)/o.patience>.59
  let answer=''
  if(reply==='chat'){
    if(urgent)answer='Sorry, I’m running out of time.'
    else if(trait==='reserved')answer='I’m keeping to myself today, thanks.'
    else if(hurry(o)&&trait!=='chatty'&&!o.regular)answer='I’d love to talk another time. I’m in a rush.'
    else {
      const topic=subject(g,o)
      answer=topic[1]
      o.topic=topic[2]
      o.engaged=true
    }
  }else if(reply==='confirm'){
    const detail:Record<string,string>={
      'Decaf':'Yes, decaf. I’ll sleep better tonight!',
      'Oat milk':'That’s it. Oat milk, please.',
      'Extra shot':'Yes, the extra shot is for a long afternoon.',
      'Light ice':'Just a couple of cubes. Thank you.',
      'Extra hot':'Yes. I’d love it to stay hot a little longer.',
      'Half sweet':'Exactly. Half the syrup is plenty for me.',
    }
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
      other??detail[o.modifier]??(trait==='particular'?'That’s exactly right. Thank you for checking.':
      o.party>1?'Yes, that’s all of us.':'Yes, that’s it. Thanks.')
  }else{
    answer=hurry(o)||urgent?'Thank you! Every minute helps.':trait==='reserved'?'Thanks, I appreciate it.':'There’s no rush, but thanks.'
  }
  o.reply=reply
  o.answer=answer
  const response=urgent&&reply==='chat'?0:satisfaction(o)
  // Keep the absolute time to hand an introductory ticket to staff.
  if(o.patience<52&&response>0)o.patience=cents(clamp(o.patience+response*7,1,52))
  log(g,o.customer+' · “'+answer+'”')
  return null
}
