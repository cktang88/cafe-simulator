import type { Entry, Game, Ledger, Result } from './types'

const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'})
const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high))
export const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export const money = (n: number) => usd.format(n)
export const weekday = (day: number) => weekdays[(day-1) % 7]

export function formatTime(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24
  const mm = String(Math.floor(minutes % 60)).padStart(2,'0')
  return `${hour % 12 || 12}:${mm} ${hour < 12 ? 'AM' : 'PM'}`
}

export function log(g: Game, text: string, kind: Entry['kind'] = 'info'): void {
  g.log.unshift({day:g.day, time:g.time, text, kind})
  if (g.log.length > 100) g.log.length = 100
}

// Replaying a supplier quote should not roll a different afternoon because
// one more customer could afford a latte. Give each walk-in and handoff a
// private stream after the break. The main stream stays with store events.
// Familiarity, reputation, stock and the line still affect actual choices.
export type Draws=Pick<Game,'seed'>
export function afternoonDraws(g:Game,source:string):Draws{
  if(!g.afternoon)return g
  return {seed:preferenceRoll(source,g.afternoon.seed)*4294967296}
}

export function random(g: Draws): number {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0
  return g.seed / 4294967296
}
export function pick<T>(g: Draws, values: readonly T[]): T {
  return values[Math.floor(random(g) * values.length)]
}
export function weighted<T>(g: Draws, values: T[], weight: (value: T) => number): T | undefined {
  const weights = values.map(weight)
  let target = random(g) * weights.reduce((a,b) => a+b, 0)
  return values.find((_, i) => (target -= weights[i]) < 0)
}

export function adjustReputation(g: Game, change: number): void {
  g.reputation = clamp(Math.round((g.reputation + change) * 1000) / 1000, 1, 5)
}

export function canSpend(g: Game, amount = 0): Result {
  if (g.phase === 'report') return 'Start a new day first.'
  if (!Number.isFinite(amount)) return 'Enter a valid amount.'
  return amount > 0 && cents(amount) > g.money ? `You need ${money(amount)} for that.` : null
}

type Expense = keyof Pick<Ledger,'wages'|'rent'|'supplies'|'advertising'|'improvements'|'other'>
export function spend(g: Game, type: Expense, amount: number): void {
  const cost = cents(amount)
  g.money = cents(g.money - cost)
  g.today[type] = cents(g.today[type] + cost)
}

export function planningOnly(g: Game): Result {
  return g.phase === 'planning' ? null : 'Make this change before opening.'
}

export function ledger(day: number): Ledger {
  return {day, stockFlow:{used:{}}, byEmployee:{}, sales:0, tips:0, wages:0, rent:0, supplies:0, advertising:0,
    improvements:0, other:0, served:0, lost:0, waste:0, costOfGoods:0, ratings:[], byProduct:{}, productNames:{}, lostByReason:{}}
}

export function spending(l: Ledger): number {
  return cents(l.wages + l.rent + l.supplies + l.advertising + l.improvements + l.other)
}

export function teamTips(l: Ledger): number {
  return cents(Object.values(l.staffTips ?? {}).reduce((a,b)=>a+b,0))
}

export function profit(l: Ledger): number {
  return cents(l.sales + l.tips - spending(l))
}

export function cashChange(l: Ledger): number {
  return cents(profit(l) + (l.creditChange ?? 0) + (l.supplierDrawn ?? 0) - (l.supplierPaid ?? 0))
}

// Profit after goods consumed, independently of when stock was paid for.
// Capital purchases affect cash flow but don't get counted in this estimate.
export function margin(l: Ledger): number {
  return cents(profit(l) + l.supplies + l.improvements - l.costOfGoods - l.waste)
}

export const lossReasons = [
  'Long line','No drinks','Sold out','No seating','No cups','High prices','Declined','Timed out',
  'Dine-in only','To go only','Laptop policy','Bakery selection',
] as const
export type LossReason = typeof lossReasons[number]

export function recordLoss(g: Game, reason: LossReason, message: string): void {
  const reasons = g.today.lostByReason
  reasons[reason] = (reasons[reason] ?? 0) + 1
  g.today.lost++
  log(g, message, 'loss')
}

// Keep habits stable for a named guest while leaving the simulation RNG
// untouched by frame rate, previews, dialogue and background animation.
export function preferenceRoll(name:string,salt=0):number{
  let n=11726813+salt
  for(let i=0;i<name.length;i++)n=Math.imul(n^name.charCodeAt(i),16777619)
  n=Math.imul(n^(n>>>16),0x21f0aaad)
  return ((n^(n>>>15))>>>0)/4294967296
}
