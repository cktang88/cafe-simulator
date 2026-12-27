import {preferenceRoll} from './common'
import type {Visit} from './types'

// The first two lines of each exchange are for a chance encounter. The
// last pair picks up the same subject on a subsequent visit.
type Exchange=[string,string,string,string]
export const threads:Record<string,Exchange[]>={
  Commuter:[
    ['How’s the commute?','They moved my stop two blocks. Got my steps in, at least.','Still making that extra walk?','Back to the old stop! I almost walked right past it.'],
    ['Heading into town?','Yes, first day at a new job. Trying not to show up too early.','Settling into the new job?','I know where the good lunch spot is now. That helps.'],
    ['Is this your usual route?','They’re fixing the bridge. Today I tried the little ferry.','Have they opened the bridge?','Yes, but I’m sticking with the ferry. I like seeing the water.'],
    ['Off somewhere special?','I’m picking up my grandad at the station. He’s never seen my flat.','Did your grandad like the place?','He fixed a squeaky door and made me dinner. So I think so!'],
  ],
  Student:[
    ['What are you studying?','Architecture. One more model to build before the review.','How did the model turn out?','They liked the windows. I got the idea sitting here.'],
    ['What’s on the reading list?','A whole stack of short stories. Think I’ll start with the shortest.','Find a favorite story?','The long one! I stayed up to finish it.'],
    ['What are you working on?','I’m making a short film about the people on my street.','How did the film turn out?','Our florist stole the show. She’s got flawless comic timing.'],
    ['Anything coming up at school?','I’m auditioning for a play. I know everybody’s lines except mine.','How did the audition go?','I got the part! Now I actually have to learn those lines.'],
  ],
  Freelancer:[
    ['Working on something interesting?','A book cover. I’ve been moving the title around all morning.','Did they like the cover?','They went with my first sketch, of course.'],
    ['How’s work treating you?','I’m on a deadline. I keep promising myself a day off.','Did you get that day off?','I finally took the whole afternoon. Went swimming.'],
    ['What’s on your desk today?','I’m drawing a map for the market. The stalls keep moving.','Did they print your map?','They did. Someone put it on a tote bag too.'],
    ['Working close by?','I’m photographing a tiny flat upstairs. I’ve got one hour of good light.','Did you get the light you needed?','Just. Then I spent an hour taking pictures of their cat.'],
  ],
  Visitor:[
    ['What brought you here?','My sister lives across town. Apparently this is her favorite stop.','How’s your sister?','She made me promise to bring her along next time.'],
    ['Exploring the neighborhood?','I’m looking for a record store someone told me about.','Find that record store?','Yes! It was tucked behind the flower shop.'],
    ['What’s on your list today?','My mum grew up here. I’m trying to find the house in this photo.','Did you find your mum’s house?','Yes. The cherry tree she planted is taller than the house.'],
    ['What have you seen so far?','Mostly bus stops! I’m trying to find the entrance to the old theater.','Did you make it to the theater?','Yes, just as they were selling the last two tickets.'],
  ],
  'Office run':[
    ['Big day at work?','We have a new starter. I’m trying to remember everybody’s order.','How’s the new colleague doing?','They taught us three shortcuts on the first day.'],
    ['Where’s the office?','Just around the corner. You might have seen the moving vans.','All moved in yet?','Almost. My desk is still made of boxes.'],
    ['Whose turn is it tomorrow?','We’re drawing names. I’ve managed to pick myself three times.','Still picking your own name?','No, we made a sign-up sheet. I’m back on it today.'],
    ['How’s the office this week?','We’ve gone paperless. I’m trying to give away a box of staplers.','Did you find a home for the staplers?','Our local school took the lot. Even the one that jams.'],
  ],
  Foodie:[
    ['Do you bake too?','I started a sourdough starter. It’s taking over my kitchen.','How’s the starter doing?','I made a loaf that actually rose!'],
    ['Trying anything new lately?','I’m learning to taste coffee. Still a bit lost on the fruit notes.','Any luck tasting those notes?','I finally picked out stone fruit in a filter coffee.'],
    ['What have you been baking?','I’m trying to copy my aunt’s lemon cake from her handwritten notes.','How was the lemon cake?','I finally figured out that her cup was a teacup.'],
    ['Doing any cooking lately?','I’ve promised my friends fresh pasta. I haven’t made it in years.','How did pasta night go?','It took four of us to roll it out. Everyone stayed for seconds.'],
  ],
  Neighbor:[
    ['What’s new on the block?','The community garden has a few plots left. I put my name down.','Did you get a garden plot?','I did. I’ll be up to my ears in tomatoes soon.'],
    ['How’s your day going?','I’m on my way to meet a rescue dog. Wish me luck.','How was the dog?','We brought her home. She owns the couch now.'],
    ['What’s happening on the street?','We’re putting a little book exchange outside our building.','How’s the book exchange going?','Three cookbooks and a detective novel disappeared before lunch.'],
    ['Heading somewhere nearby?','My neighbor’s teaching me to fix a lamp I found on the curb.','Did you get the lamp working?','Yes. It just needed a new switch. Looks lovely in my hallway.'],
  ],
  Family:[
    ['Any plans after this?','We’re taking a kite to the park. All we need is a little wind.','Did you get the kite up?','Yes! Getting it out of the tree was harder.'],
    ['Fun day out?','We’re off to choose a birthday cake. Everyone has an opinion.','Did you agree on a cake?','Half chocolate, half lemon. A diplomatic triumph.'],
    ['Where are you headed?','We’re choosing a bigger tank for our goldfish.','Did the goldfish get more room?','Yes. There’s a tiny castle in there.'],
    ['Any projects at home?','We’re building a cardboard city. The train station needs a roof.','How’s the city coming along?','The station’s done. Now there’s a bakery on every corner.'],
  ],
  'Shift worker':[
    ['Long day?','I’m covering nights for a friend. I’ve lost track of the days.','Still working nights?','Back to days. I forgot how good mornings can be.'],
    ['Busy at work?','We’re training two people today. I’m doing all the talking.','How’s the new team doing?','So well that I finally got a proper break today.'],
    ['What’s keeping you busy?','I’ve got the keys this week. I’m learning the closing routine.','Got the hang of closing?','Yes. The trick is to count the till before the cleaners arrive.'],
    ['Got a day off coming up?','Finally. I’ve booked my first pottery class.','How was pottery?','I made a mug. The handle came off so now it’s a little plant pot.'],
  ],
  Cyclist:[
    ['How’s the ride?','I’m testing a new route along the river. The headwind is brutal.','Still taking the river route?','I do the loop in reverse now. Tailwind all the way home.'],
    ['Out for a long ride?','Just a few miles to test the gears. I fixed them myself.','How are those gears?','Smooth as anything. Even on that hill.'],
    ['Where are you riding next?','I’ve signed up for my first long ride. I’m still choosing the route.','How did the long ride go?','I missed one turn. A very friendly farmer put me right.'],
    ['Trying out a route today?','I’m scouting a flat route for my friend. They’ve just got a bike.','Did your friend enjoy the route?','They loved it. I had trouble keeping up on the way home.'],
  ],
}

// A pending topic refers to the first conversation, even if the guest
// comes back on a different errand. The journal reveals only what the
// guest has actually told the owner so far.
export function story(visit?:Visit){
  if(visit?.topic===undefined||!visit.persona)return
  return threads[visit.topicAs??visit.persona]?.[visit.topic]
}

// An owner can ask the first question at the till or once the guest
// settles in. Both places offer the same subject for the same visit.
export function startTopic(name:string,role:string,priorVisits:number,conversations?:number,
  preorder=false):[string,string,number]{
  const series=threads[role]??threads.Neighbor
  // Booked office rounds start with the new hire or the office move.
  const pool=preorder&&role==='Office run'?2:series.length
  const offset=Math.floor(preferenceRoll(name,43)*pool)
  const index=(offset+(conversations??Math.floor(priorVisits/2)))%pool
  const topic=series[index]
  return [topic[0],topic[1],index]
}
