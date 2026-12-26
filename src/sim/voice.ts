import {preferenceRoll} from './common'
import type {Game,Order} from './types'

// Rehearse the same words at the till, in subtitles and after a reload.
// A guest gets their own starting point, then moves through a set of
// alternatives on repeat visits without spending the next arrival roll.
function wording(g:Game,o:Order,lines:readonly string[],salt:number){
  const start=Math.floor(preferenceRoll(o.customer,salt)*lines.length)
  return lines[(start+(g.regulars[o.customer]??0))%lines.length]
}

const requests:Record<string,string[]>={
 'Decaf':[
   'Can you make mine decaf?',
   'Could you mark the decaf cup for me?',
   'Decaf, please. Even a little regular coffee keeps me up.',
   'Sorry to ask twice. You heard decaf, right?',
   'I’ve had plenty of coffee already. Decaf this time.',
 ],
 'Oat milk':[
   'Could you double-check mine is oat?',
   'Can I get oat milk in that, please?',
   'Oat milk for me. Could you mark it on the cup?',
   'The oat milk makes it taste a little sweeter to me.',
   'You have oat milk today, right?',
 ],
 'Extra hot':[
   'Could you make mine extra hot?',
   'Extra hot, please. I’ll be sipping it slowly.',
   'I like it quite a bit hotter than usual.',
   'Could you get the milk a little hotter?',
   'Mine always cools down before I finish it. Extra hot, please.',
 ],
 'Light ice':[
   'Just a couple of cubes, please.',
   'Could you leave a little room at the top and go easy on the ice?',
   'Less ice for me, if you don’t mind.',
   'A little ice is plenty. I’m a slow drinker.',
   'Could you put light ice on the ticket?',
 ],
 'Extra shot':[
   'Could you put another shot in mine?',
   'One more shot, please. I’ve got a long day.',
   'Does that include the extra shot?',
   'I like the coffee to come through. One extra shot.',
   'Could you check the shot count for me?',
 ],
 'Half sweet':[
   'Could I get half the usual syrup?',
   'A little sweetness is enough. Half sweet?',
   'Would you mind going easy on the syrup?',
   'Could you make that half as sweet?',
   'Half syrup, please. I like to taste the drink underneath.',
 ],
}

const details:Record<string,string[]>={
 'Decaf':[
   'Yes, decaf. I’ll sleep better tonight.',
   'Decaf, that’s right. I can never tell by looking.',
   'Yes. Thanks for checking the beans.',
   'Exactly. I’ve had enough caffeine for today.',
   'Right, the decaf one’s mine.',
   'Yes, I still want the taste, just without the kick.',
   'Perfect. Much easier on me that way.',
   'Decaf is right. Thanks for checking twice.',
 ],
 'Oat milk':[
   'That’s it. Oat milk, please.',
   'Yes, oat. I can taste the difference.',
   'Right, oat for me. Thank you.',
   'Exactly. I’m glad you keep oat around.',
   'Perfect. I always forget to ask until the last second.',
   'Yes, you’ve got the milk right.',
   'Oat, that’s the one. Thanks for checking.',
   'That’s right. It’s the milk I use at home.',
 ],
 'Extra shot':[
   'Yes, a little stronger. That’s it.',
   'Just the one extra shot. Thanks.',
   'That’s the one. I like the stronger taste.',
   'Right. I was up early.',
   'Exactly. That should get me through the day.',
   'Perfect. I really need that extra shot.',
   'Yes, thanks for making sure.',
   'An extra shot is just the thing today.',
 ],
 'Light ice':[
   'Just a couple of cubes. Thank you.',
   'Yes, a little ice goes a long way.',
   'That’s right. I’m trying to keep it from getting watery.',
   'Just enough for it to stay cold, thanks.',
   'Exactly. I take my time with these.',
   'Light ice, yes. That sounds good.',
   'Right. I’d like to taste the last sip, too.',
   'Yes. Thanks for checking the ice.',
 ],
 'Extra hot':[
   'That’s it. I want it to stay hot a little longer.',
   'Yes, I’m a slow sipper.',
   'Thanks. That should stay warm.',
   'Extra hot. Yes, please.',
   'Exactly. A little hotter makes a big difference.',
   'That’s right. I’ll give it a minute before I drink it.',
   'Yes. Mine always gets cold otherwise.',
   'Right, thanks for checking the temperature.',
 ],
 'Half sweet':[
   'Exactly. Half the syrup is plenty for me.',
   'Half the syrup, yes. It’s just enough.',
   'Right. Half the syrup lets the other flavors through.',
   'Half the syrup, please. Thanks for checking.',
   'Yes. Half the syrup makes a difference.',
   'That’s it. Half the syrup instead of the full amount.',
   'Half the syrup is how I make it at home.',
   'Perfect. Half the syrup sounds good.',
 ],
}
const rush:Record<string,string[]>={
  Commuter:['The next bus is in ten minutes.','I made the early train for once.','I’m keeping an eye out for the bus.','The crossing light caught me twice.','I’m trying a new route to work.'],
  'Office run':['I’ve got a call after this.','My inbox is filling up as we speak.','I’ve slipped out between meetings.','I can see my desk from the corner.','We’re swapping desks today.'],
  'Shift worker':['I just clocked out.','My break is going by fast.','I’ve still got half my shift to go.','A quick break before my next shift.','I’m between shifts today.'],
}

export function acknowledgment(g:Game,o:Order,particular:boolean){
  const choices=details[o.modifier]??(o.party>1?[
    'Yes, that’s all of us.', 'You got everyone. Thanks.', 'That’s it for the group.',
    'All accounted for. Thanks for checking.', 'Exactly. I think we’re good.',
    'Right, that’s everything together.', 'Yes. One bill for all of us.', 'That sounds right to me.',
  ]:particular?[
    'That’s exactly right. Thank you for checking.', 'Perfect. Sorry for making you repeat it.',
    'Yes, you got every bit of it.', 'That’s right. I wanted to be sure.',
    'Yes. Thanks for reading it back.', 'It sounds right. I appreciate it.',
    'Exactly. It’s easy to miss one thing.', 'Yes, that’s the one.',
  ]:[
    'Yes, that’s it. Thanks.', 'You’ve got it.', 'That sounds just right.', 'Yes, please.',
    'Perfect. Thank you.', 'Right, that’ll do me.', 'That’s everything for me.', 'That’s the one.',
  ])
  return wording(g,o,choices,174)
}

export function brief(g:Game,o:Order,hurried:boolean,reserved:boolean){
  const lines=hurried?[
    'Thank you! Every minute helps.', 'I appreciate it. I’m cutting it close.',
    'Thanks, I’ll keep an eye out.', 'Perfect. I’m already a bit late.',
    'You read my mind. Thank you.', 'That helps, thanks.', 'Right. I’ll listen for my name.',
    'Great, I might just make it.', 'That would be lovely. Thanks.', 'Thanks. I’ll be right here.',
  ]:reserved?[
    'Thanks, I appreciate it.', 'Perfect, thanks.', 'That would be great.',
    'Thanks. I’ll wait here.', 'Sounds good.', 'That works for me.', 'Lovely.', 'All right, thanks.',
  ]:[
    'There’s no rush, but thanks.', 'Take your time. I’m all right.',
    'Thanks, I have a few minutes.', 'I’ll let you get on with it.',
    'That’s fine. I’ll be nearby.', 'Sure, thanks for that.', 'Sounds good to me.', 'I’ll listen for my order.',
  ]
  return wording(g,o,lines,243)
}

export function particularRequest(g:Game,o:Order):string|undefined{
  if(requests[o.modifier])return wording(g,o,requests[o.modifier],39)
  const here=!o.takeaway
  return wording(g,o,o.items.length>1?[
    'Can we go through that once more?',
    'Could you check everything made it onto the ticket?',
    'That was quite a list. Did you catch it all?',
    'Could you read that back? I think I missed something.',
  ]:o.ingredients.oat?[
    'That one’s made with oat milk, right?', 'Just checking you have oat milk in there.',
  ]:o.ingredients.decaf?[
    'That’s the decaf one, yes?', 'Could you confirm mine is decaf?',
  ]:here?[
    'For here. Could I check my order with you?', 'I’m staying. Did you get all that?',
    'Could I check the total before I sit down?', 'You have that down for here, right?',
    'I’m staying in. Will you call my name?', 'For here, please. Can we go over that once more?',
  ]:[
    'Did you get that it’s to go?', 'To go, please. Could you check the ticket?',
    'I’m taking it with me. Did you catch that?', 'Could we go over the order before I pay?',
    'Will you call my name when it’s ready?', 'To go, please. Have you got that?',
  ],211)
}

// The spoken line is separate from the ticket's intent. In particular
// "usual" is only shorthand when someone actually knows this customer.
export function familiarVoice(g:Game,o:Order):string{
  const last=g.visits[o.customer]
  if(!last||o.quote!=='The usual, please!')return o.quote
  const visits=g.regulars[o.customer]??1
  const item=o.items[0].name
  const name=item.length<=21?item:'one'
  const modifier=o.modifier.toLowerCase()
  const yesterday=g.day-last.day===1
  const timing=o.arrivedAt<720?'Morning':o.arrivedAt<1020?'Afternoon':'Evening'
  const mixed=o.items[0].qty<o.party
  const repeat=last.rating>=4&&(visits>=3||!!last.reply||!!last.hosts)
  const lines=[
    o.takeaway?'Same order, to go.':'I’ll have the same again and stay a bit.',
    yesterday?'Could I get what I had yesterday?':'Could I have the same order again?',
    modifier?'Could you do '+modifier+' again?':timing+'. Can I get the same as last time?',
    o.party>1?(mixed?'We liked that combination. Same again?':'Same order for us again, please.'):
      name!=='one'?'The '+name+' again, please.':'I’ll go with the same one.',
    yesterday?'Back two days in a row. Same again, thanks.':'I’m having what I had last time.',
    o.takeaway?'I’ll take mine with me again.':'I have time to stay again today.',
    repeat?'The usual, please!':'I’d like the same as last time, thanks.',
    modifier?'Same as before, with '+modifier+', please.':timing+'! I’ll stick with what I know.',
    repeat?'You know my order by now.':'Same order as last time, if you can.',
  ]
  return wording(g,o,lines,819)
}

export function firstVoice(g:Game,o:Order,quiet:boolean){
  const line=o.quote,p=g.products.find(p=>p.id===o.items[0].productId)
  if(!p?.temp||p.rotation||o.wantsSeat!==!o.takeaway||o.patience===60||o.patience===48)return line
  if(quiet&&o.activity==='phone')return wording(g,o,[
    'Sorry, I’m in the middle of a message.', 'Sorry, let me just send this.',
    'One second. I’ve got the order on my phone.', 'Just checking one thing on here, sorry.',
    'I’m trying to put my phone away. Sorry.',
  ],518)
  if(line==='Could I work near an outlet?')return wording(g,o,[
    line, 'Is there a plug near the table?', 'I need to charge my laptop while I work.',
    'My battery’s low. Is there an outlet?', 'Could I have a seat near a plug?',
  ],519)
  // Keep specific accommodations, seating concerns and requests intact.
  if(o.activity==='laptop'||line.includes('sharing a table'))return line
  const style=preferenceRoll(o.customer,918+g.day)
  if(style<.16&&o.modifier&&requests[o.modifier])return wording(g,o,requests[o.modifier],111)
  if(style<.31&&o.party>1)return wording(g,o,o.takeaway?[
    'I’m collecting for the others.', 'All together to go, please.', 'We’ll take ours with us.',
    'We’re getting these to go.', 'Could you put them on one ticket?',
  ]:[
    'We’ll take a table if we can.', 'Can we get these together?', 'We haven’t seen each other in a while.',
    'We’ll stay in. Just one bill.', 'We’re hoping to sit together.',
  ],713)
  if(style<.46&&p.name.length<23){
    const item=p.name
    return wording(g,o,[
      'I’ve heard good things about the '+item+'.',
      'Could I try the '+item+'?',
      p.temp==='iced'?'The '+item+' sounds good over ice.':'The '+item+' sounds good right now.',
      'I think I’ll have the '+item+'.',
      'I keep looking at the '+item+'. I’ll take it.',
    ],310)
  }
  if(style<.63){
    if(g.weather==='Rain')return wording(g,o,[
      'I got caught without my umbrella.', 'It’s really coming down out there.',
      'I thought I’d duck in out of the rain.', 'I hope it lets up by the time I leave.',
    ],223)
    if(g.weather==='Heat'&&p.temp==='iced')return 'I could use something cold after that walk.'
    if(g.weather==='Cold'&&p.temp==='hot')return 'I could warm my hands on the cup today.'
    if(o.arrivedAt<510)return 'Smells good in here this early.'
  }
  if(rush[o.persona]&&style<.83)return wording(g,o,rush[o.persona],943)
  return line
}
