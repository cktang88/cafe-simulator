import {waitPressure} from './sim/checkout'
import {amountDue} from './sim/cupCheck'
import {character,hurry} from './sim/dialogue'
import {cents,preferenceRoll} from './sim/common'
import type {Game,Order} from './sim/types'

// A handoff happens before anyone has sat down. A few words here can
// acknowledge the service or the cup, but can't predict a later review.
export function goodbye(g:Game,order:Order,rating:number){
 const {customer,modifier,reply,remedy,concern,takeaway}=order
 const trait=character(order)
 const first=g.products.find(p=>p.id===order.items[0].productId)
 const waited=waitPressure(g,order)
 const pick=(...options:string[])=>options[Math.floor(preferenceRoll(customer,239+(g.regulars[customer]??0))*options.length)]
 if(remedy==='remake')return rating>=4?pick('That’s much better. Thanks for making another.','Yes, that’s the one. Thank you!'):
   'Thanks for trying it again.'
 if(remedy==='credit')return rating>=3?'Thanks for taking a little off.':'I appreciate the discount. I wish it tasted better.'
 if(concern)return pick('I’ll take it, but it’s still a bit off.','Okay. I’ll leave it at that.')
 if(rating<=3){
   if(waited>.6)return hurry(order)?pick('I really have to run now.','I’m cutting it close. Thanks.'):
     pick('I was starting to think you’d missed mine.','Quite a wait today.')
   if((order.precision??1)<.36)return first?.temp?'It looks a little different today.':'I’ll take it, thanks.'
   if(first&&order.items[0].price>first.suggested*1.15)return 'A little more than I expected.'
   return pick('Okay, thanks.','Right. Thanks.','All set, then.')
 }
 if(order.preorder)return pick('I’ll take these back to the team. Thanks!','Got the whole order. See you next time!')
 if(modifier&&reply==='confirm'){
   const checked:Record<string,string>={
    'Oat milk':'Thanks for checking the milk for me.',
    Decaf:'Glad you double-checked the decaf.',
    'Light ice':'Just a few cubes. Perfect.',
    'Extra hot':'That should stay warm. Thanks!',
    'Half sweet':'Just enough sweetness. Thank you.',
    'Extra shot':'That extra shot should get me through.',
   }
   if(checked[modifier])return checked[modifier]
 }
 if(reply==='confirm'&&(trait==='particular'||order.party>1))return 'That’s everything. Thanks for checking.'
 if(order.engaged)return order.regular?pick('You remembered! See you soon.','Good catching up with you.'):
   pick('It was nice talking with you.','Thanks for listening.','Glad I stopped in today.')
 if(order.regular&&rating===5)return pick('You know me so well.','See you next time.','Just how I like it.')
 if(trait==='reserved'||order.activity==='call')return pick('Thanks.','Thank you.','Perfect, thanks.')
 if(first?.category==='merch')return pick('I know just who to give this to.','I love the design. Thanks!','That’s coming home with me.')
 if(waited<.29&&hurry(order))return pick('That was quick! Thanks.','Plenty of time to spare.','Right on time. Thank you.')
 if(order.party>1)return takeaway?'I’ll grab the rest. Thanks!':'I’ll take these over to the others.'
 if((order.precision??0)>.88&&first?.temp&&rating===5)return pick('This looks lovely. Thank you.','You made that beautifully.','That was worth waiting for.')
 if(!takeaway){
   if(order.activity==='read')return 'I’ve been saving this chapter.'
   if(order.activity==='laptop')return pick('Time to get some work done.','I’ll go set up at my table.')
   return pick('Thanks, I’ll take a seat.','Just what I needed.','That looks good!')
 }
 if(first?.temp==='iced'&&g.weather==='Heat')return 'That’s exactly what I needed in this heat.'
 if(first?.temp==='hot'&&g.weather==='Cold')return 'Something to warm my hands. Thanks!'
 return pick('Thanks, have a good one!','Take care!','Thanks so much.','Have a good shift!','That looks great. Thanks!')
}

// Read only settled amounts. A 25% recovery applies to one cup and tips
// belong to whoever served it. The queue may change on the next tick.
export function receiptFor(g:Game,order:Order,previousTips:number){
 const rating=g.today.ratings.at(-1)!
 return {
   customer:order.customer,rating,price:amountDue(order),tip:cents(g.today.tips-previousTips),
   line:g.orders.length?'':goodbye(g,order,rating),
 }
}
export type Receipt=ReturnType<typeof receiptFor>
