import type {Skill,WorkLesson} from './coaching'
import type {Edition} from './merchPrint'
import type {Pour} from './pours'
// All simulation state is plain JSON. Units are minutes since midnight, dollars,
// and per-ingredient retail units unless a field explicitly names hours.
export type Result = string | null // null = success, otherwise a user-facing reason
export type Phase = 'planning' | 'open' | 'closing' | 'report'
export type Category = 'coffee' | 'tea' | 'matcha' | 'other' | 'bakery' | 'merch'
export type Temp = 'hot' | 'iced' | null
export type Weather = 'Sunny' | 'Overcast' | 'Rain' | 'Heat' | 'Cold'
export interface Brand {
  name: string
  logo: string
  color: string
  layout?: 'seal' | 'wordmark' | 'arch'
  initials?: string
  /** Each pen stroke is a flat list of x, y pairs on a 100 × 100 grid. */
  strokes?: number[][]
}
export interface Ingredient {
  id: string
  name: string
  unit: string
  pack: number // units per pack
  cost: number // dollars per pack
  shelfLife: number // days, 0 for nonperishable
}
export interface Lot { qty: number; expires: number } // expires at start of day (0 = never)
export interface Stock {
  qty: number
  lots: Lot[]
  par: number // target qty for overnight restock
  parDay?: number // date of the most recent target change
}
export interface ProductDesign {
  name: string
  base: string // id of a Base in bases
  flavor: string // id in flavors; '' = plain
  topping: string // id in toppings; '' = none
  temp: Temp
  price: number
  color: string // hex tint on merchandise
  edition?: Edition // ink and artwork selected for this line of merchandise
  milk?: 'whole' | 'oat'
  decaf?: boolean
  pour?: Pour // optional milk art, older recipes use the base drink's pattern
}
export interface Base {
  id: string
  name: string
  category: Category
  price: number // suggested dollars
  ingredients: Record<string, number> // per piece
  cost: number // wholesale cost per merch item
  temps: Temp[]
  minutes: number // prep time per order (baking per batch)
}
export interface Extra { id: string; name: string; ingredients: Record<string, number>; price: number }
export interface Product extends ProductDesign {
  id: string
  category: Category
  enabled: boolean
  special: boolean
  printed?: Brand // wholesale artwork committed to the remaining pieces of this design
  spotlight?: true // first choice of a retail facing
  rotation?: {through:number; listed:boolean} // seasonal drink, revert after this shift
  daySpecial?: 'listed' | 'off' // listing to restore after a one-day feature
  ingredients: Record<string, number>
  cost: number // unit prep cost or merch wholesale
  suggested: number // base value with extras
  stock: number // finished units of baked goods or merch
  bakedDay: number
  refill: number // batches per morning for bakery, target stock for merchandise
  sold: number // lifetime served
}
export interface Batch {
  /** When the tray actually entered the oven, including before opening. */
  startedAt?: number
  /** Oven slot reserved, ingredients still on the way. */
  supplierAt?: number
  /** Set only for a tray loaded by hand during service. */
  loadedAt?: number
  productId: string
  qty: number
  readyAt: number
}
export type Role = 'barista' | 'cashier' | 'all-rounder'
export interface Employee {
  daysOff?: number[] // recurring unpaid days off, Monday = 0
  learning?: Skill
  practice?: Partial<Record<Skill,number>>
  extended?: true // one extra hour this shift, restored after closing payroll
  id: string
  name: string
  bio: string
  wage: number // per hour
  speed: number // 0..100
  hospitality: number // 0..100
  role: Role
  startHour: number
  endHour: number
  hired: boolean
  trainedDay: number
  served: number
}
export interface Decor {
  design?: import('./design').InteriorDesign
  pieces?: import('./design').Pieces
  theme: string // installed comfort tier, also the original room in early saves
  layout: (string | null)[] // decor IDs, row-major
  unlocked: string[] // owned interior upgrades
}
export interface Furniture { id: string; name: string; cost: number; seats: number; comfort: number }
export interface Theme { id: string; name: string; cost: number; installation:string; comfort:number; description:string }
export interface Campaign {
  id: string
  name: string
  description: string
  cost: number
  days: number
  reach: number // demand fraction e.g. .15 = +15%
}
export interface Promotion { id: string; untilDay: number } // inclusive
export interface House {
  service: 'both' | 'takeaway' | 'here'
  laptops: 'always' | 'offPeak' | 'never'
  tables: 0 | 45 | 90
  calls: 'inside' | 'outside'
  sound: 'social' | 'quiet'
  music?: 'off' | 'soft' | 'lively'
  sharing?: 'private' | 'shared' | 'open'
  clearing?: 'team' | 'return'
  complaints?: 'remake' | 'credit'
}
export type Activity = 'laptop' | 'phone' | 'chat' | 'call' | 'read' | 'break'
export type Reply = 'chat' | 'confirm' | 'quick'
export type OwnerFocus = 'shared' | 'specials' | 'requests'
export interface Preorder {
  customer:string
  productId:string
  name:string
  price:number // promised unit price, before the guest's usual modifier
  modifier:string
  until:number // last collection day, inclusive
}
export interface Order {
  substitute?: true // accepted a different order when the usual wasn't available
  bar?: import('./barFlow').BarJob[] // reserved operations on this ticket
  preorder?:true
  concern?: import('./cupCheck').Concern
  remedy?: import('./cupCheck').Remedy
  passed?: true // release this waiting ticket to the team immediately
  chairs?: string[]
  companions?: number[] // portrait IDs in seat order, excluding the lead
  answer?: string
  engaged?: boolean
  // A returning guest can continue the last conversation they actually had.
  topic?: number
  tableLimit?: House['tables']
  mealLeft?: number // food allowance after the round, before any separate gift purchase
  reply?: Reply
  activity?: Activity
  wantsSeat?: boolean
  id: string
  customer: string
  persona: string
  portrait: number
  quote: string
  items: {productId: string; name: string; price: number; qty: number; modifier?:string}[]
  total: number
  modifier: string
  takeaway: boolean
  party: number
  regular: boolean
  arrivedAt: number
  pickupAt?: number // a confirmed phone order, payable on collection
  patience: number // minutes willing to wait for someone to take the order
  paid?: number // tender captured at the register, refundable until collection
  paidAt?: number
  missedCall?: true // guest didn't hear the initial call
  calledBackAt?: number
  till?: {id:string;start:number} // a dedicated cashier accepts a bar ticket
  checkoutAt?: number // cashier has acknowledged this guest and will ring them next
  ownerPrep?: true // owner claimed prep when this payment was queued
  batchAt?: number // synchronize prep once all the guests in this batch have paid
  precision: number | null // optional manual finish score 0..1
  status: 'waiting' | 'making' | 'packed' | 'ready'
  assigned: string | null // null, 'player', or employee id
  duration: number // prep minutes
  startedAt: number
  readyAt: number
  cupAt?: number // first drink was finished before the rest of the tray
  ingredients: Record<string, number>
}
export interface TableReset {
  chairs: string[]
  from: number
  due: number
  cups: Temp
  others?: Exclude<Temp,null>[] // mixed hot and iced returns in chair order, excluding the lead
  plates: number
  water: boolean
  returned: boolean
}
// A seated guest can outlast a sold-out listing and a change of shop logo.
export type Gift=Pick<Product,'base'|'color'|'edition'>&{printed:Brand;qty:number}
export interface Guest {
  gift?: Gift
  mealLeft?: number // remainder from this check, while seated
  attention?: {kind:import('./tableTalk').TableReply;line:string}
  lowVoices?: boolean
  // Index of this sale's provisional rating. Dine-in feedback is only
  // published after the guest has had a chance to use the room.
  ratingIndex?: number
  feedback?: string
  chairs?: string[]
  companions?: number[] // portrait IDs in seat order, excluding the lead
  pastry?: string
  portions?: number
  activity?: Activity
  since?: number
  shortened?: boolean
  noiseAt?: number // when a guest will reconsider a loud table
  customer: string
  portrait: number
  party: number
  until: number
}
export interface Incident {
  id: string
  title: string
  description: string
  options: {label: string; detail: string; cost: number}[]
}
export interface FeaturedHour {
  slot?: number
  scale?: number // preserve the day's total after substituting an average hour
  unavailable?: number // visitors faced an unavailable or unaffordable drink board
  boost?: number // live campaign impressions that can still reach the shop
  wave?: {from:number;slot:number;rate:number}
  start: number
  end: number
  expected: number
  served: number
  lost: number
  sales: number
  owner: number
  personal?: number // owner also chose to prepare this many checks
  wait: number
  focus?: {role:'specials'|'requests'; taken:number; owner:number; passed:number; passWait:number}
  soloCover?: boolean // cover the register during gaps in the team rota
  taken: number
  handoffs: number
  hold: number
  handmade: number
  skill: number
  simulated?: true
  extended?: true
}

export interface Ledger {
  featured?: FeaturedHour
  ownerShift?: import('./ownerShift').OwnerShift
  power?: number // extra utility charges included in other
  lastCall?: number // time the owner closed the doors early
  referral?: import('./referrals').Referral
  sick?: import('./callOut').SickLeave
  relief?: import('./relief').Request // one day's change to the regular rota
  hours?: Record<string,number> // actual time on shift by employee
  lateMinutes?: Record<string,number> // paid time finishing tickets after clock-out
  weekPremium?: number // extra half-rate already included in wages at settlement
  lessons?: Record<string,WorkLesson>
  welcomes?: Record<string,import('./familiar').ReturnNote>
  checkouts?: Record<string,number> // cashier's contribution to another teammate’s handoffs
  byEmployee?: Record<string,number> // completed handoffs by staff, absent on older shifts
  staffTips?: Record<string,number> // direct gratuities by employee, outside shop cash flow
  dining?: {here:number;away:number;cups:number;ceramics:number}
  day: number
  sales: number
  tips: number // gratuities retained in the till
  wages: number
  rent: number
  supplies: number
  advertising: number
  improvements: number
  other: number
  // Financing moves cash separately from sales and operating expenses.
  creditChange?: number
  supplierDrawn?: number
  supplierPaid?: number
  served: number
  lost: number
  waste: number // dollar value, already paid in supplies
  // The value of opening samples is already included in waste.
  tasting?: {cost:number; cups:number; espresso?:string; prep?:string}
  wasteAtClose?: {bakery:number; pantry:number} // earlier saves keep only the total
  costOfGoods: number // dollar value, included in supplies
  ratings: number[] // 1..5
  byProduct: Record<string, number> // pieces sold
  productNames: Record<string,string> // ticket labels survive later menu edits
  lostByReason: Record<string,number>
  // One ingredient per lost order, only when one pack would have put a
  // suitable drink back on the board. Earlier ledgers lack this detail.
  stockMisses?: Record<string,number>
  // Count physical quantities removed from lots, including preparation
  // and remakes. A missing record means an older, unobserved shift.
  stockFlow?: {used:Record<string,number>; expired?:Record<string,number>}
}
export interface Entry { day: number; time: number; text: string; kind: 'sale'|'loss'|'info'|'review' }
export type Station = 'espresso' | 'prep' | 'oven'
export interface EquipmentSpec {
  id: Station
  name: string
  description: string
  serviceCost: number
  wear: number
  levels: {name:string; cost:number; speed:number}[]
}
export interface Game {
  preorder?:Preorder
  house?: House
  version: number
  seed: number
  sequence: number
  brand: Brand
  phase: Phase
  pace?: 'hour' | 'day'
  day: number
  time: number
  openHour: number
  closeHour: number
  weather: Weather
  money: number
  reputation: number // 1..5
  products: Product[]
  inventory: Record<string, Stock>
  deliveries?: import('./deliveries').Delivery[]
  autoRestock: boolean
  equipment: Record<Station,{level:number; condition:number}>
  autoService: boolean
  batches: Batch[]
  /** Planning only. Minutes since the start of the morning bake. */
  dawnBake?: {bench:number; loads:{from:number; until:number; trays:number}[]}
  staff: Employee[] // includes applicants
  ownerFocus?: OwnerFocus // shared service in older saves
  decor: Decor
  campaigns: Promotion[]
  orders: Order[]
  tillFreeAt?: number // terminal reset, even after a same-minute handoff
  guests: Guest[]
  clearing?: TableReset[]
  event: Incident | null // pauses tick until decision
  today: Ledger
  history: Ledger[] // completed days only, most recent last
  log: Entry[] // newest first
  regulars: Record<string, number> // customer -> completed visits
  visits: Record<string, Visit>
  afternoon?: {seed:number; entered:number} // after choosing to continue or simulate at the hour break
  nextArrival: number
  departures?: {portrait:number; at:number}[] // recent walk-outs, at most one per face
  approaching?: string // next walk-in, before the ticket exists
  walkIns?: {after:number;customer:string;portrait:number}[] // minutes behind the previous walk-in
  nextIncident: number
  recentIncidents: string[]
  demand: number
  delay: number
  budget: number // daily spending target
  loan: number // outstanding bank credit
  supplierDebt?: number // balance of signed recovery agreements
}
// The menu can change while friends are seated. Keep the name and
// shape served to each, in the same order as the party's chairs.
export interface CompanionCup {
  oat?:boolean // custom oat or decaf bases can disappear after a sale
  decaf?:boolean
  favorite:string
  itemName:string
  base:string
  temp:Exclude<Temp,null>
  modifier:string
}
export interface Visit {
  topicAs?: string // role on the visit when the conversation started
  conversations?: number // first exchanges, excluding their follow-ups
  habit?: import('./usual').Habit
  round?: CompanionCup[] // excludes the lead, absent for identical rounds
  hosts?: Record<string,import('./familiar').Encounter>
  concern?: import('./cupCheck').Concern
  remedy?: import('./cupCheck').Remedy
  topic?: number
  wantsSeat?: boolean
  reply?: Reply
  day: number
  favorite: string
  rating: number
  // Saves from earlier versions only remember the product ID and rating.
  // A complete record survives a name change or a delisted custom recipe.
  itemName?: string
  base?: string
  temp?: Temp
  persona?: string
  party?: number
  takeaway?: boolean
  modifier?: string
  oat?: boolean
  decaf?: boolean
}
