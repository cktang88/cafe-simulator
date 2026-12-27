import {preferenceRoll} from './common'
import {complaint} from './cupCheck'
import {character} from './dialogue'
import {activityNow,atmosphere} from './house'
import {startTopic,story} from './stories'
import {focusSpot,hasOutlet} from './tables'
import type {Game,Guest,Visit} from './types'

interface Chat {
  question:string
  answer:string
  // A new subject or a follow-up. Other exchanges leave memory alone.
  topic?:number|'follow'
  reaction?:'interrupted'|'welcome'
}

function setting(g:Game,q:Guest){
  const activity=activityNow(g,q)
  const tone=character(q)
  const visits=g.regulars[q.customer]??0
  const last=g.visits[q.customer]
  const visit=last?.day===g.day&&!last.takeaway?last:undefined
  const noise=focusSpot(g,q,atmosphere(g).noise).noise
  const elapsed=g.time-(q.since??g.time)
  const earlyClose=g.today.lastCall!==undefined
  const leaving=earlyClose||g.time+4>=Math.min(q.until,g.closeHour*60)
  // The words survive a second tap, a saved game and a change of speed.
  // Returning on another day gives a regular a different turn of phrase.
  const say=(...lines:string[])=>lines[(Math.floor(preferenceRoll(q.customer,883)*lines.length)+visits)%lines.length]
  return {activity,tone,visits,visit,crowded:noise>.54,elapsed,earlyClose,leaving,say}
}

type Setting=ReturnType<typeof setting>

function chattingWithFriends(q:Guest,s:Setting){
  const {say,visit:v}=s
  if(v?.persona==='Family')return say(
    'We’re voting on where to go next.',
    'This is the first time we’ve all sat down today.',
    'You were right. We had time to stop.')
  if(v?.persona==='Office run')return say(
    'I left my notes at the office. Did you bring yours?',
    'Can we talk about something other than work?',
    'One more thing before we head back…')
  if(v?.persona==='Visitor')return say(
    'Which way did we come in? I’ve turned the map around.',
    'Is this the place you were telling me about?',
    'Should we walk back or take the bus?')
  if(q.party===3)return say(
    'Wait, you two have met before?', 'Do the two of you have plans after this?',
    'That makes three of us. What are the odds?')
  if(v?.round?.some(c=>c.temp!==v.temp))return 'How’s yours? I almost ordered that too.'
  if(q.portions===1)return s.elapsed<5?'Want to split this down the middle?':'Do you want the last bite?'
  return say(
    'So, did you end up going?', 'How’s the new place working out?',
    'We should do this more often.', 'I thought that was next week!',
    'Hang on, start from the beginning.', 'No way. What did you say?')
}

function plate(g:Game,q:Guest,s:Setting){
  const {say,elapsed,visit:v}=s
  const base=q.pastry?g.products.find(p=>p.id===q.pastry)?.base:v?.temp===null?v.base:undefined
  if(!base)return
  if(base==='bread')return say('I’m thinking toast in the morning.', 'This’ll go nicely with dinner.')
  if(elapsed>6)return say('I’m saving the last bite.', 'I ate that much too quickly.', 'I’m glad I got something to eat.')
  if(base==='croissant')return say('I’m going to get flakes everywhere.', 'Look at all those layers.', 'I can smell the butter.')
  if(base==='cookie')return say('I like the edges best.', 'I’ll start with the crisp bit.', 'I told myself I’d only eat half.')
  if(base==='cake'||base==='tart')return say('I’m going to take my time with this.', 'This is almost too pretty to eat.')
  if(base==='muffin'||base==='bun')return 'I’m starting at the top.'
  if(base==='bagel')return 'That’s got a good chew to it.'
  return say('That smells good.', 'I had a hard time choosing.', 'I’ve been looking forward to this.')
}

function settled(g:Game,q:Guest,s:Setting){
  const {visit:v,elapsed,say,tone}=s
  if(v?.rating&&v.rating<3)return say('I’d like a moment, please.', 'I could use a minute.')
  if(tone==='particular'&&v?.modifier&&elapsed<8){
    if(v.modifier==='Extra shot')return 'Now I can really taste the espresso.'
    if(v.modifier==='Decaf')return 'Thanks for keeping track of my decaf.'
    if(v.modifier==='Oat milk')return 'I like the oat milk you use.'
    if(v.modifier==='Extra hot')return 'I’ll let mine cool for a minute.'
    if(v.modifier==='Light ice')return 'That’s just enough ice, thanks.'
    if(v.modifier==='Half sweet')return 'Half sweet works much better for me.'
  }
  if(g.weather==='Heat'&&v?.temp==='iced')return say(
    'This is exactly what I needed in this heat.', 'I’m glad I went with ice today.')
  if(g.weather==='Rain')return say('I might let this shower pass.', 'I picked a good time to come in.')
  if(g.weather==='Cold'&&v?.temp==='hot'&&elapsed<=8)return 'I’m warming my hands on the cup.'
  if(tone==='particular')return say('I could use a fresh napkin.', 'I could do with a little water.', 'One more napkin would be lovely.')
  const food=plate(g,q,s)
  if(food)return food
  if(v?.persona==='Cyclist')return 'It’s nice to be off my feet for a bit.'
  if(v?.persona==='Shift worker')return 'I’ve been looking forward to this break.'
  if(v?.persona==='Commuter')return 'I’m early for once. Nice to sit down.'
  if(v?.persona==='Visitor'&&s.visits===1)return 'I’d have walked right past here if I hadn’t looked up.'
  if(tone==='chatty'&&s.visits>1)return say('Glad I caught you again.', 'It’s good to be back.')
  return say('Just taking five.', 'I needed a little break.', 'It feels good to sit down.',
    'I’ve got a few minutes to myself.', 'I could sit here a while.', 'I’m all settled, thanks.')
}

function atTable(g:Game,q:Guest,s:Setting){
  const {activity,visit:v,crowded,elapsed,say}=s
  if(q.shortened)return q.activity==='laptop'?'I’m saving my work. It got a bit loud for me.':
    'It’s hard to concentrate with all the noise.'
  if(q.noiseAt!==undefined)return activity==='laptop'?
    say('It’s getting a bit loud. I’ll give it a few minutes.', 'I’m hoping it quiets down. I need to finish this today.'):
    say('I’ve read this line three times now.', 'It’s hard to follow the story over the noise.')
  if(s.earlyClose)return s.activity==='laptop'?'I thought I had more time to finish this.':'Oh, are you closing early?'
  if(s.leaving)return q.party>1?'We’re heading out in a minute.':'I should get going in a minute.'
  if(activity==='call')return say('Hang on, I’m losing you…', 'Can you hear me now?',
    'Sorry, say that again?', 'Let me check and call you back.')
  if(v?.concern&&v.remedy!=='remake')return complaint(v.concern)
  if(v?.remedy==='remake'&&elapsed<6)return 'Thanks for making that second cup.'
  if(activity==='laptop'){
    if(crowded)return say('I can hear every word over there.', 'Is it usually this loud?', 'I should’ve brought headphones.')
    if(!hasOutlet(g.decor,q))return elapsed>20?'I’m down to the last bit of battery.':
      say('I should have charged this before I left.', 'I can manage on battery for a bit.')
    if(elapsed<4)return say('Oh, this outlet works. Perfect.', 'Let me get plugged in.', 'I can charge up here. Great.')
    return say('I need to get this sent off.', 'I’m nearly there. One last pass.',
      'I’ve been staring at this for too long.', 'That’s the busy bit done.')
  }
  if(activity==='read')return crowded?say('I’ve read the same line three times.', 'I keep losing my place.'):
    s.tone==='chatty'?say('I could use a break from this.', 'Let me mark my page.', 'Oh, hi! I lost track of time.'):
    say('Just one more chapter…', 'I can’t put this down.', 'Let me mark my page.',
      'I’ve just got to the good bit.', 'I finally have time to start this.')
  if(activity==='chat'&&q.party>1)return chattingWithFriends(q,s)
  if(activity==='phone'){
    if(q.activity==='call')return s.tone==='chatty'?'Sorry about that call. I’m done now.':'I’m just texting them back.'
    if(s.tone==='chatty')return say('Just sending one last message. There.', 'Oh, hi. I can put this down.',
      'I was going to send a photo of this to a friend.')
    if(v?.persona==='Visitor')return 'I’m checking the map before I head out.'
    if(v?.persona==='Commuter')return 'Just checking when I have to leave.'
    return say('One second, I’m halfway through a message.', 'I’ve got a few texts to catch up on.',
      'I’m just sending a quick reply.', 'Sorry, I didn’t see you there.', 'Hang on, I need to send this.')
  }
  return settled(g,q,s)
}

function talk(g:Game,q:Guest,s:Setting):Chat{
  const {activity,tone,say,visit:v,crowded}=s
  if(q.shortened)return {question:'Sorry about the noise. How are you doing?',
    answer:q.activity==='laptop'?'I’ll finish this at home. Thanks for asking.':'I’ll try coming in earlier next time.'}
  if(q.noiseAt!==undefined)return {question:'Would it help if I quieted things down?',
    answer:activity==='laptop'?'Yes, please. I’d love to finish this here.':'That would be lovely. I’m trying to read.'}
  if(s.leaving)return {question:'All set before you go?',answer:s.earlyClose?'I’ll gather my things.':
    q.party>1?'Yes, we should get moving. Thanks!':'I really do have to run. Take care!'}
  if(activity==='call')return {question:'Have a moment?',answer:'Sorry, can we talk after this call?',reaction:'interrupted'}
  if(v?.concern)return v.remedy==='remake'?
    {question:'How’s the fresh cup?',answer:v.rating>=4?'Much better. Glad I said something.':'Better, thanks. I’ll finish this one.'}:
    {question:'How did it turn out?',answer:v.remedy==='credit'?'I appreciate the discount. Still not quite how I like it.':
      'I wish we’d sorted it out at the counter.'}
  const group=q.party>1
  if(v&&v.rating<=2)return {question:'How are things going?',answer:'It’s been a bit disappointing, honestly.'}
  if(crowded&&(activity==='read'||activity==='laptop'))return {
    question:'Is it too loud over here?',
    answer:activity==='read'?'A bit. I might put the book away for now.':'Yes. I’ll try to finish what I can.'}
  if(v?.reply==='quick')return {question:'Have everything you need?',answer:group?
    'Yes, we’re going to keep this short.':'Yes, thanks. I’ll let you get back to it.'}
  if(tone==='reserved'&&v?.reply==='chat')return {question:'All set here?',answer:'Yes, thank you.'}
  if(tone==='reserved')return {
    question:activity==='chat'?'Mind if I join in?':activity==='read'?'Can I ask what you’re reading?':
      activity==='laptop'?'Can I interrupt for a moment?':activity==='phone'?'Got a second?':'Mind if I stop for a moment?',
    answer:activity==='chat'?say('We’re in the middle of something. Thanks, though.', 'It’s a bit personal, sorry.'):
      activity==='phone'?say('I need to finish this message.', 'Sorry, I need to get back to someone.'):
      activity==='read'?say('I’d like to get back to my book.', 'Oh, just something I picked up. Excuse me.'):
      activity==='laptop'?say('I’m trying to concentrate, sorry.', 'I’m about to lose my train of thought.'):
      say('I’d prefer some quiet, thanks.', 'I just need a moment to myself.'),reaction:'interrupted'}
  if(activity==='laptop'&&tone!=='chatty'){
    if(!hasOutlet(g.decor,q))return {question:'Doing okay on battery?',
      answer:s.elapsed>20?'Just long enough to save this.':'I’ve got enough charge to finish, I think.'}
    return {question:'How’s work going?',answer:say(
      'Sorry, I need to concentrate.', 'Almost there. Let me finish this first.',
      'I’m a little pressed for time.', 'I’m trying to stay in the flow.')}
  }
  if(activity==='read'&&tone!=='chatty')return {question:'Enjoying the book?',answer:say(
    'It’s good. Let me finish this chapter.', 'I’m hooked. I’ll be here a while.',
    'Too early to tell yet.', 'Ask me again once I’ve finished!')}
  if(activity==='phone'&&tone!=='chatty')return {question:'Everything okay?',answer:say(
    'Yes, sorry. Just replying to someone.', 'All good. I need to send this.',
    'Thanks, I’ll be done in a minute.')}
  const brief:Chat=group?{question:'How’s everyone doing?',answer:say('Great. We’ve got a lot to catch up on.',
    'We’re all set, thank you.', 'We don’t get to do this very often. It’s nice.')}:
    {question:'Everything all right here?',answer:say('All good, thank you.', 'Yes, thanks for checking.',
      'I’m good. I’ll let you get back to it.', 'Just enjoying the break, thanks.')}
  if(!v?.persona||!s.visits)return brief

  // A guest may have told us a whole story at the counter, or politely
  // declined. Neither is an invitation to advance another chapter today.
  if(v.reply==='chat'||(v.conversations??0)>=s.visits)return brief
  const pending=story(v)
  if(pending)return {question:pending[2],answer:pending[3],topic:'follow',reaction:'welcome'}
  if(tone==='brisk')return brief
  if(tone==='particular'){
    if(!v.base)return brief
    if(v.base==='bread')return {question:'Happy with the loaf?',answer:'Yes, that crust is just right.'}
    if(!v.temp)return {question:'How’s the pastry?',answer:'Good. I like that it isn’t too sweet.'}
    if(v.modifier==='Light ice')return {question:'How’s the ice?',answer:'Just enough. Thanks for going light on it.'}
    if(v.modifier==='Half sweet')return {question:'Is that sweet enough?',answer:'Yes. I can taste everything else now.'}
    if(v.modifier==='Decaf')return {question:'How’s the decaf?',answer:'I’d order it again. Thanks for checking.'}
    if(v.modifier==='Extra shot')return {question:'How’s the extra shot?',answer:'That’s the kick I was after.'}
    if(v.modifier==='Extra hot')return {question:'Hot enough for you?',answer:'Yes. I can take my time with this one.'}
    if(v.modifier==='Oat milk')return {question:'How’s the oat milk?',answer:'Works nicely in this. Thank you.'}
    return {question:group?'Did everyone get the right order?':'Did we get your order right?',
      answer:group?'Yes, everyone has theirs.':v.reply==='confirm'?'Exactly right. I liked that you read it back.':
        v.temp==='iced'?'Yes, nice and cold.':'Just as I asked, thanks.'}
  }
  if(group&&tone!=='chatty'){
    if(v.round?.some(cup=>cup.temp!==v.temp))return {question:'How did the drinks turn out?',answer:'We’re still debating who picked better.'}
    if(q.portions===1)return s.elapsed<5?
      {question:'Sharing that one?',answer:'Yes. We might have to measure the pieces!'}:
      {question:'Was one enough to split?',answer:'Just. We’re still negotiating the last bite.'}
    if(g.day%7===6||g.day%7===0)return {question:'Enjoying the weekend?',answer:'We finally found a day we could all do this.'}
    return brief
  }
  const [question,answer,topic]=startTopic(q.customer,v.persona,s.visits-1,v.conversations)
  return {question,answer,topic,reaction:tone==='chatty'?'welcome':undefined}
}

export function tableContext(g:Game,q:Guest){
  const s=setting(g,q)
  const line=q.attention?.line??atTable(g,q,s)
  const chat:Chat=q.attention?{question:'',answer:line}:talk(g,q,s)
  return {...s,chatty:s.tone==='chatty',window:s.leaving,line,chat}
}

export function rememberTableChat(v:Visit,chat:Chat){
  if(chat.topic==='follow'){
    delete v.topic
    delete v.topicAs
  }else if(chat.topic!==undefined){
    v.topic=chat.topic
    v.topicAs=v.persona
    v.conversations=(v.conversations??0)+1
  }
}
