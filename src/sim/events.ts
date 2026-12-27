import {pickupTime} from './phone'
import {sickCall} from './callOut'
import { assignCompanions, hostPortrait } from './party'
import { assignSeats } from './tables'
import { activityNow, respondToNoise } from './house'
import { adjustReputation, canSpend, cents, clamp, log, money, pick, random, spend } from './common'
import { ingredients } from './catalog'
import { bookPickup, customerPortrait, pickupProduct, type Pickup } from './customers'
import { handDelivery, packSpace } from './deliveries'
import { consume, freeQty, ingredientCost } from './inventory'
import { withinReach } from './market'
import { available } from './products'
import type { Game, Guest, Incident, Result } from './types'

// We save the choices as plain data. Keep all effects here so a suspended
// incident still works after closing the browser and loading the save.
interface Response {
  label: string
  detail: string
  cost: number
  reputation?: number
  traffic?: number
  delay?: number
  patience?: number
  seats?: number
  pickup?: Pickup
  resupply?: string
  discardMilk?: boolean
}
interface Scenario {
  id: string
  title: string
  description: string
  when?: (g: Game) => boolean
  options: Response[]
}

function groupBooking(g:Game,id:string,count:number){
  if(g.house?.service==='takeaway'||g.closeHour*60-g.time<60||g.house?.tables===45)return []
  return assignSeats(g,count,'chat',id==='band'?'window':'groupTable',false)
}

function offline(g:Game){
  return g.guests.find(q=>activityNow(g,q)==='laptop'&&q.until>g.time+8)
}

const scenarios: Scenario[] = [
  {
    id:'grinder', title:'A tired grinder',
    when:g=>g.products.some(p=>p.enabled&&p.temp&&!!(p.ingredients.beans||p.ingredients.decaf)),
    description:'The grinder is running hot. A technician on this block has an opening right now.',
    options:[
      {label:'Book a service', detail:'Restore the coffee bar to 100%. Prep time −8% today.', cost:22, delay:.92},
      {label:'Cool it between shots', detail:'Keep trading. New tickets take 20% longer today.', cost:0, delay:1.2},
    ],
  },
  {
    id:'spill', title:'Spill by the door',
    description:'A guest has knocked over their drink on the way out. The floor is safe again, but the guest looks upset.',
    options:[
      {label:'Give a voucher', detail:'Cover the next drink. Reputation +0.07.', cost:5, reputation:.07},
      {label:'Help them clean up', detail:'Take a moment to lend a hand. Everyone in line waits 2 extra minutes.', cost:0, patience:-2},
    ],
  },
  {
    id:'creator', title:'A local food column',
    description:'A neighborhood writer wants to feature your cafe. They can come back on a quiet day or take photos during service.',
    options:[
      {label:'Host the shoot', detail:'More exposure. Traffic +32%, prep time +10% today.', cost:0, traffic:1.32, delay:1.1},
      {label:'Arrange a tasting', detail:'Send a curated selection. Reputation +0.1.', cost:14, reputation:.1},
    ],
  },
  {
    id:'wifi', title:'Wi-Fi is down',
    description:'The router has dropped out. A guest working on a laptop needs to send a file.',
    when:g=>!!offline(g),
    options:[
      {label:'Buy a hotspot pass', detail:'Get everyone online. Reputation +0.08.', cost:9, reputation:.08},
      {label:'Point out the library', detail:'They’ll pack up early. Reputation −0.04.', cost:0, reputation:-.04},
    ],
  },
  {
    id:'market', title:'Market day',
    description:'A parade of shoppers is heading this way. The organizer has space for one more sandwich board.',
    options:[
      {label:'Rent the spot', detail:'Catch the crowds. Traffic +40% today.', cost:18, traffic:1.4},
      {label:'Streamline the counter', detail:'Focus on existing guests. Prep time −5% today.', cost:0, delay:.95},
    ],
  },
  {
    id:'band', title:'Meet the band',
    description:'A touring duo is meeting fans before a show. Could they have two seats by a window?',
    when:g=>g.house?.sound!=='quiet'&&groupBooking(g,'band',2).length===2,
    options:[
      {label:'Make room', detail:'Reserve 2 seats for 1 hour. Traffic +22% today.', cost:0, seats:2, traffic:1.22},
      {label:'Support the tour', detail:'Donate to their travel fund. Reputation +0.1.', cost:12, reputation:.1},
    ],
  },
  {
    id:'rush', title:'Train canceled',
    description:'A platform announcement sends a crowd onto the street. Several people ask if you can squeeze them in.',
    options:[
      {label:'Wave them in', detail:'Traffic +45% today. The queue loses 2 minutes of patience.', cost:0, traffic:1.45, patience:-2},
      {label:'Keep the line moving', detail:'Let your current guests know they can relax. Patience +6 minutes.', cost:0, patience:6},
    ],
  },
  {
    id:'reader', title:'Card reader offline',
    description:'The network is down. Your backup reader can process payments over cellular data for a day fee.',
    options:[
      {label:'Switch readers', detail:'Avoid losing any foot traffic.', cost:11},
      {label:'Take cash only', detail:'Traffic −20% until tomorrow.', cost:0, traffic:.8},
    ],
  },
  {
    id:'shelter', title:'A warm place',
    description:'Someone is shivering by the window. Two neighbors are organizing a collection of warm drinks.',
    when:g => g.house?.service!=='takeaway' && (g.weather === 'Rain' || g.weather === 'Cold'),
    options:[
      {label:'Sponsor a round', detail:'Help the neighborhood. Reputation +0.15.', cost:16, reputation:.15},
      {label:'Share the collection', detail:'Spread the word. Traffic +8% today.', cost:0, traffic:1.08},
    ],
  },
  {
    id:'heat', title:'Hot afternoon',
    description:'The ice machine is struggling to keep up. A nearby restaurant can spare a few sealed bags.',
    when:g => g.weather === 'Heat' || (g.weather === 'Sunny' && g.time >= 12*60),
    options:[
      {label:'Buy the ice', detail:'Keep the bar cool. Prep time −8% today.', cost:8, delay:.92},
      {label:'Refill the trays', detail:'Wait on the machine. Prep time +14% today.', cost:0, delay:1.14},
    ],
  },
  {
    id:'staff', title:'A team member feels ill',
    description:'Someone on shift needs to head home. Another local barista is available to cover the rest of the shift.',
    when:g => g.staff.some(e => e.hired && e.startHour*60 <= g.time && e.endHour*60 > g.time),
    options:[
      {label:'Cover the whole shift', detail:'Pay the replacement a rush premium. No service delays.', cost:24},
      {label:'Split the cover', detail:'Share duties with the replacement. Prep time +25% today.', cost:0, delay:1.25},
    ],
  },
  {
    id:'party', title:'Book club',
    description:'A group of readers would like to use your cafe for their next few meetings. They’ll need a table today.',
    when:g=>groupBooking(g,'party',4).length===4,
    options:[
      {label:'Save a table', detail:'Reserve 4 seats for 1 hour. Reputation +0.12.', cost:0, seats:4, reputation:.12},
      {label:'Hand out menus', detail:'Invite them back later. Traffic +12% today.', cost:0, traffic:1.12},
    ],
  },
  {
    id:'return', title:'A leaky lid',
    when:g=>g.house?.service!=='here',
    description:'A regular returns with a damaged cup and a coffee stain on their sleeve. The new lids may be the wrong size.',
    options:[
      {label:'Cover the cleaning', detail:'Make it right. Reputation +0.09.', cost:10, reputation:.09},
      {label:'Check lids by hand', detail:'Prevent more spills. Prep time +8% today.', cost:0, delay:1.08},
    ],
  },
  {
    id:'bread', title:'A bakery collaboration',
    description:'The bakery next door has a line around the corner. They ask to put up a shared sign with your cafe.',
    when:g => g.products.some(p => p.category === 'bakery' && p.enabled && withinReach(p) && available(g,p)>0),
    options:[
      {label:'Split the cost', detail:'A cross-promotion brings 28% more traffic today.', cost:15, traffic:1.28},
      {label:'Swap recommendations', detail:'Help guests find both shops. Reputation +0.04.', cost:0, reputation:.04},
    ],
  },
  {
    id:'pastry-box', title:'A box for the studio',
    description:'A design studio across the street needs three matching pastries for a client meeting.',
    when:g=>!!pickupProduct(g,'bakery'),
    options:[
      {label:'Take the order', detail:'Reserve three pieces. Pack and serve the pickup ticket for payment.', cost:0, pickup:'bakery'},
      {label:'Keep the display stocked', detail:'Leave the pastries available for walk-ins.', cost:0},
    ],
  },
  {
    id:'tea-run', title:'After yoga',
    description:'Three friends are leaving the yoga studio. They would like the same matcha to take away.',
    when:g=>!!pickupProduct(g,'matcha'),
    options:[
      {label:'Start a pickup ticket', detail:'Reserve ingredients and three cups. Collect payment at handoff.', cost:0, pickup:'matcha'},
      {label:'Decline the call', detail:'Keep the bar free for the current line.', cost:0},
    ],
  },
  {
    id:'gift-box', title:'Welcome gifts',
    description:'A local hotel would like three identical pieces of your merchandise for its new hires.',
    when:g=>!!pickupProduct(g,'merch'),
    options:[
      {label:'Reserve the gifts', detail:'Take three from the shelf. Wrap and hand over the order for payment.', cost:0, pickup:'merch'},
      {label:'Keep the display full', detail:'Save these pieces for individual sales.', cost:0},
    ],
  },
  {
    id:'cooler', title:'Backup cooler',
    description:'The small milk cooler has stopped working. The main fridge has room for all but one unopened liter. The milk is still cold.',
    when:g=>freeQty(g,'milk')>=1000&&freeQty(g,'milk')<=3500,
    options:[
      {label:'Rent a cold box', detail:'Keep the extra liter cold through the shift.', cost:6},
      {label:'Discard the extra milk', detail:'Remove 1 liter from stock and record it as waste.', cost:0, discardMilk:true},
    ],
  },
  {
    id:'oat-drop', title:'Last oat carton',
    description:'A supplier on the next block can make a stop now. The offer includes an express delivery charge.',
    when:g=>freeQty(g,'oat')<700&&packSpace(g,ingredients.find(i=>i.id==='oat')!)>0&&g.products.some(p=>p.enabled&&p.temp&&(p.ingredients.oat||p.ingredients.milk)),
    options:[
      {label:'Request delivery', detail:'Add a fresh 1-liter carton of oat milk immediately.', cost:8, resupply:'oat'},
      {label:'Wait for the usual delivery', detail:'Oat substitutions stop when you run out.', cost:0},
    ],
  },
]

export function scheduleIncident(g: Game, first: boolean): number {
  const at = g.time + (first ? 95 : 182) + random(g) * 117
  return at < g.closeHour*60 - 50 ? at : 1441
}

function description(scene:Scenario,g:Game) {
  const kind=scene.options[0].pickup
  const p=kind&&pickupProduct(g,kind)
  return p?scene.description+' 3 × '+p.name+' · '+money(3*p.price)+'.':scene.description
}

export function triggerIncident(g: Game): void {
  // The generic staff offer remains readable in saves from older shifts.
  const substitution=sickCall(g)
  const pool=scenarios.flatMap(s=>s.id==='staff'?(substitution?[substitution.incident]:[]):[s])
  const candidates = pool.filter((s:Scenario) => !g.recentIncidents.includes(s.id) && (!s.when || s.when(g)))
  const scene = pick(g, candidates)
  g.recentIncidents = [...g.recentIncidents.slice(-4), scene.id]
  const options: Incident['options'] = scene.options.map(({label,detail,cost}) => ({label,detail,cost}))
  g.event = {id:scene.id, title:scene.title, description:description(scene,g), options}
}

export function chooseEvent(g: Game, index: number): Result {
  const incident = g.event
  if (!incident) return 'No active event.'
  const offer=incident.id==='sick'?sickCall(g):undefined
  const scenario:Scenario|undefined=offer?.incident??scenarios.find(s=>s.id===incident.id)
  const response = scenario?.options[index]
  if (!Number.isInteger(index) || !response) return 'Choose a response.'
  const chairs=response.seats?groupBooking(g,incident.id,response.seats):[]
  if(response.seats&&chairs.length!==response.seats)return 'That table is no longer available.'
  if(scenario?.when&&!scenario.when(g))return response.pickup?'The pickup stock is no longer available.':'That offer is no longer available.'
  const error = canSpend(g, response.cost)
  if (error) return error
  // The event pauses time. Recheck availability on resume, particularly
  // when a serialized shift is opened with an incident still on screen.
  if(response.pickup&&!bookPickup(g,response.pickup,pickupTime(g)))return 'The pickup stock is no longer available.'
  let charge=response.cost
  if(response.resupply){
    const delivery=handDelivery(g,response.resupply)
    if(delivery)return delivery
    // Only the express fee is overhead. The carton is a supply purchase.
    charge-=ingredients.find(i=>i.id===response.resupply)!.cost
  }
  if(response.discardMilk){
    if(freeQty(g,'milk')<1000)return 'The milk is reserved for existing tickets.'
    const carton={milk:1000}
    consume(g,carton)
    g.today.waste=cents(g.today.waste+ingredientCost(carton))
  }
  if(offer)g.today.sick=index===0?offer.cover:offer.free
  spend(g, offer?'wages':'other', charge)
  if (incident.id === 'grinder' && index === 0) g.equipment.espresso.condition = 100
  if (response.reputation) adjustReputation(g, response.reputation)
  if (response.delay) g.delay = clamp(g.delay * response.delay, .6, 2)
  if (response.traffic) {
    g.demand *= response.traffic
    g.nextArrival = g.time + (g.nextArrival - g.time) / response.traffic
  }
  if (response.seats) {
    const approaching=g.approaching?customerPortrait(g.approaching):undefined
    const host:Guest={chairs,customer:incident.title,portrait:hostPortrait(g,approaching),party:response.seats,
      since:g.time,activity:'chat',until:g.time+60}
    assignCompanions(g,host,approaching)
    g.guests.push(host)
    respondToNoise(g)
  }
  if(incident.id==='wifi'&&index===1){
    const worker=offline(g)!
    delete worker.noiseAt
    worker.until=g.time+4
    worker.activity='break'
    if(worker.feedback)worker.feedback='I went to the library when the Wi-Fi went down.'
  }
  if (response.patience) {
    for (const order of g.orders) if(order.status==='waiting'&&order.paid===undefined&&order.pickupAt===undefined)order.patience = Math.max(1, order.patience + response.patience)
  }
  log(g, `${incident.title} · ${response.label}. ${response.detail}`)
  g.event = null
  g.nextIncident = scheduleIncident(g, false)
  return null
}

export function validIncidentId(id: string): boolean {
  return id==='sick'||scenarios.some(s => s.id === id)
}

export function matchesIncident(incident: Incident, g:Game): boolean {
  const scene:Scenario|undefined=incident.id==='sick'?sickCall(g)?.incident:scenarios.find(s => s.id === incident.id)
  if(!scene)return false
  // A loaded offer must still have the required stock, schedule and room.
  if(scene.when&&!scene.when(g))return false
  return incident.title === scene.title && incident.description === description(scene,g) &&
    Array.isArray(incident.options) && incident.options.length === scene.options.length &&
    scene.options.every(({label,detail,cost}, i) => {
      const option = incident.options[i]
      return option && option.label === label && option.detail === detail && option.cost === cost
    })
}
