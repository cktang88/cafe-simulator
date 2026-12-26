import { occupied, seats } from './business'
import { adjustReputation, canSpend, clamp, log, pick, random, spend } from './common'
import type { Game, Incident, Result } from './types'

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
}
interface Scenario {
  id: string
  title: string
  description: string
  when?: (g: Game) => boolean
  options: Response[]
}

const scenarios: Scenario[] = [
  {
    id:'grinder', title:'A tired grinder',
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
    description:'The router has dropped out again. Someone at a window table needs to join an interview in ten minutes.',
    when:g => g.guests.length > 0,
    options:[
      {label:'Buy a hotspot pass', detail:'Get everyone online. Reputation +0.08.', cost:9, reputation:.08},
      {label:'Point out the library', detail:'Offer directions. Reputation −0.04.', cost:0, reputation:-.04},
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
    id:'band', title:'Acoustic set',
    description:'A touring duo wants to play a short lunchtime set. They’d like two seats by the window for their gear.',
    when:g => seats(g) - occupied(g) >= 2,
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
    id:'shelter', title:'Shelter from the rain',
    description:'Someone is shivering by the window. Two neighbors are organizing a collection of warm drinks.',
    when:g => g.weather === 'Rain' || g.weather === 'Cold',
    options:[
      {label:'Sponsor a round', detail:'Help the neighborhood. Reputation +0.15.', cost:16, reputation:.15},
      {label:'Offer seats', detail:'Let everyone take a break. Traffic +8% today.', cost:0, traffic:1.08},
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
    when:g => seats(g) - occupied(g) >= 4,
    options:[
      {label:'Save a table', detail:'Reserve 4 seats for 1 hour. Reputation +0.12.', cost:0, seats:4, reputation:.12},
      {label:'Hand out menus', detail:'Let them order to go. Traffic +12% today.', cost:0, traffic:1.12},
    ],
  },
  {
    id:'return', title:'A leaky lid',
    description:'A regular returns with a damaged cup and a coffee stain on their sleeve. The new lids may be the wrong size.',
    options:[
      {label:'Cover the cleaning', detail:'Make it right. Reputation +0.09.', cost:10, reputation:.09},
      {label:'Check lids by hand', detail:'Prevent more spills. Prep time +8% today.', cost:0, delay:1.08},
    ],
  },
  {
    id:'bread', title:'A bakery collaboration',
    description:'The bakery next door has a line around the corner. They ask to put up a shared sign with your cafe.',
    when:g => g.products.some(p => p.category === 'bakery' && p.enabled),
    options:[
      {label:'Split the cost', detail:'A cross-promotion brings 28% more traffic today.', cost:15, traffic:1.28},
      {label:'Swap recommendations', detail:'Help guests find both shops. Reputation +0.04.', cost:0, reputation:.04},
    ],
  },
]

export function scheduleIncident(g: Game, first: boolean): number {
  const at = g.time + (first ? 95 : 182) + random(g) * 117
  return at < g.closeHour*60 - 50 ? at : 1441
}

export function triggerIncident(g: Game): void {
  const candidates = scenarios.filter(s => !g.recentIncidents.includes(s.id) && (!s.when || s.when(g)))
  const scene = pick(g, candidates)
  g.recentIncidents = [...g.recentIncidents.slice(-4), scene.id]
  const options: Incident['options'] = scene.options.map(({label,detail,cost}) => ({label,detail,cost}))
  g.event = {id:scene.id, title:scene.title, description:scene.description, options}
}

export function chooseEvent(g: Game, index: number): Result {
  const incident = g.event
  if (!incident) return 'No active event.'
  const response = scenarios.find(s => s.id === incident.id)?.options[index]
  if (!Number.isInteger(index) || !response) return 'Choose a response.'
  const error = canSpend(g, response.cost)
  if (error) return error
  spend(g, 'other', response.cost)
  if (incident.id === 'grinder' && index === 0) g.equipment.espresso.condition = 100
  if (response.reputation) adjustReputation(g, response.reputation)
  if (response.delay) g.delay = clamp(g.delay * response.delay, .6, 2)
  if (response.traffic) {
    g.demand *= response.traffic
    g.nextArrival = g.time + (g.nextArrival - g.time) / response.traffic
  }
  if (response.seats) {
    g.guests.push({customer:incident.title, portrait:9, party:response.seats, until:g.time+60})
  }
  if (response.patience) {
    for (const order of g.orders) order.patience = Math.max(1, order.patience + response.patience)
  }
  log(g, `${incident.title} · ${response.label}. ${response.detail}`)
  g.event = null
  g.nextIncident = scheduleIncident(g, false)
  return null
}

export function validIncidentId(id: string): boolean {
  return scenarios.some(s => s.id === id)
}

export function matchesIncident(incident: Incident): boolean {
  const scene = scenarios.find(s => s.id === incident.id)
  return !!scene && incident.title === scene.title && incident.description === scene.description &&
    Array.isArray(incident.options) && incident.options.length === scene.options.length &&
    scene.options.every(({label,detail,cost}, i) => {
      const option = incident.options[i]
      return option && option.label === label && option.detail === detail && option.cost === cost
    })
}
