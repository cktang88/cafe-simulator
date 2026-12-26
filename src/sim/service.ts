import { comfort, onDuty } from './business'
import { adjustReputation, cents, clamp, log, money, pick, random, recordLoss, spend } from './common'
import { drinkStation, useEquipment } from './equipment'
import { consume, ingredientCost, shortage } from './inventory'
import type { Employee, Game, Order, Result } from './types'

function stockIssue(g: Game, order: Order): Result {
  for (const item of order.items) {
    const product = g.products.find(p => p.id === item.productId)
    if (!product || (!product.temp && product.stock < item.qty)) return `${item.name} is out of stock.`
  }
  return shortage(g, order.ingredients, false)
}

export function orderBlocker(g: Game, order: Order): Result {
  if (order.status !== 'waiting') return 'Already in progress.'
  if (g.orders.some(o => o.assigned === 'player' && o.status === 'making')) return 'Finish your current order first.'
  return stockIssue(g, order)
}

function durationFactor(g: Game, order: Order, employee: Employee): number {
  const drink = Object.keys(order.ingredients).length > 0
  const role = employee.role === 'barista' && drink ? .7 :
    employee.role === 'cashier' && !drink ? .6 : employee.role === 'all-rounder' ? .88 : 1
  const fatigue = 1 + Math.max(0, g.time/60 - employee.startHour - 5) * .05
  return role * (1.94 - employee.speed * .011) * fatigue
}

function start(g: Game, order: Order, employee?: Employee): void {
  consume(g, order.ingredients)
  for (const item of order.items) {
    const product = g.products.find(p => p.id === item.productId)!
    if (product.temp) useEquipment(g, drinkStation(product), item.qty)
    else product.stock -= item.qty
  }
  order.status = 'making'
  order.assigned = employee?.id ?? 'player'
  if (employee) order.duration = cents(order.duration * durationFactor(g, order, employee))
  order.startedAt = g.time
  order.readyAt = g.time + order.duration
}

export function startOrder(g: Game, id: string): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order) return 'This ticket is no longer open.'
  const error = orderBlocker(g, order)
  if (error) return error
  start(g, order)
  return null
}

export function finishOrder(g: Game, id: string, accuracy: number): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order || order.assigned !== 'player' || order.status !== 'making') return 'No active prep for this ticket.'
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1) return 'Invalid timing score.'
  order.precision = accuracy
  order.readyAt = g.time
  order.status = 'ready'
  return null
}

const employeeOn = (g: Game, order: Order) => g.staff.find(e => e.id === order.assigned)
const ticketCost = (g: Game, order: Order) => cents(ingredientCost(order.ingredients) +
  order.items.reduce((sum,item) => {
    const p = g.products.find(p => p.id === item.productId)!
    return sum + (p.temp ? 0 : p.cost * item.qty)
  }, 0))

function removeTicket(g: Game, order: Order): void {
  const employee = employeeOn(g, order)
  if (employee && g.time > employee.endHour * 60) {
    spend(g, 'wages', (g.time / 60 - employee.endHour) * employee.wage)
  }
  g.orders.splice(g.orders.indexOf(order), 1)
}

function lose(g: Game, order: Order, declined: boolean): void {
  if (order.status !== 'waiting') {
    g.today.waste = cents(g.today.waste + ticketCost(g, order))
  }
  removeTicket(g, order)
  adjustReputation(g, declined ? -.028 : -.047)
  recordLoss(g, declined ? 'Declined' : 'Timed out',
    declined ? `Turned away ${order.customer}.` : `${order.customer} left after waiting too long.`)
}

export function dismissOrder(g: Game, id: string): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order) return 'This ticket is no longer open.'
  lose(g, order, true)
  return null
}

function rate(g: Game, order: Order, employee?: Employee): number {
  const elapsed = (g.time - order.arrivedAt) / order.patience
  const hospitality = employee ? employee.hospitality : 76
  const room = order.takeaway ? 0 : (comfort(g) - 50)/90
  const price = order.items[0].price / g.products.find(p => p.id === order.items[0].productId)!.suggested
  const value = clamp((1.04 - price)*1.8, -.8, .4)
  // Near misses still get credit. Repeatedly stopping at the beginning
  // of each step produces an under-extracted or unfinished order.
  const rushed = order.precision===null?0:Math.max(0,1-order.precision/.68)
  const care = (hospitality - 65)/105 + (order.precision ?? 0)*.32 - 1.68*rushed*rushed
  const variation = (random(g) - .5)*1.18
  return clamp(Math.round(4.6 + room + value + care - elapsed*elapsed*2.55 + variation), 1, 5)
}

function review(g: Game, order: Order, rating: number): void {
  const good = order.takeaway ? ['Packed up and ready in no time!', 'Best stop on my route.', 'Worth the detour.'] :
    ['Loved the atmosphere.', 'I could spend all day here.', 'The perfect place to catch up.']
  const fair = ['A good stop. I’d come back.', 'Nice little find on this block.', 'Friendly service.']
  const bad = order.precision!==null && order.precision<.36 ?
    ['The order felt rushed.', 'I was hoping for more care with my order.'] :
    g.time-order.arrivedAt > .52*order.patience ?
      ['The wait was a little long.', 'I was hoping for faster service.', 'Too slow for my lunch break.'] :
      ['A bit expensive for what I got.', 'I expected a little more for the price.']
  log(g, `${order.customer} · ${rating}★ “${pick(g, rating >= 5 ? good : rating >= 4 ? fair : bad)}”`, 'review')
}

export function serveOrder(g: Game, id: string): Result {
  const order = g.orders.find(o => o.id === id)
  if (!order || order.status !== 'ready') return 'This order isn’t ready yet.'
  const employee = employeeOn(g, order)
  const rating = rate(g, order, employee)
  const care = order.precision===null?1:clamp(order.precision/.5,0,1)
  const tipChance = ((rating - 2) * .21 + (order.regular ? .08 : 0))*care
  const gratuity = random(g) < tipChance ? (.07 + random(g)*.13) : 0
  const technique = clamp(((order.precision ?? 0)-.3)/.7,0,1)
  const tips = cents(order.total * (gratuity + .1*technique))
  const daily = g.today
  g.money = cents(g.money + order.total + tips)
  daily.sales = cents(daily.sales + order.total)
  daily.tips = cents(daily.tips + tips)
  daily.costOfGoods = cents(daily.costOfGoods + ticketCost(g, order))
  daily.served++
  daily.ratings.push(rating)
  for (const item of order.items) {
    const product = g.products.find(p => p.id === item.productId)!
    product.sold += item.qty
    daily.productNames[product.id] ??= item.name
    daily.byProduct[product.id] = (daily.byProduct[product.id] || 0) + item.qty
  }
  if (employee) employee.served++
  g.regulars[order.customer] = (g.regulars[order.customer] ?? 0) + 1
  g.visits[order.customer] = {day:g.day, favorite:order.items[0].productId, rating}
  adjustReputation(g, (rating - g.reputation) * .024)
  if (!order.takeaway) {
    const stay = order.persona === 'Freelancer' ? 98 : order.persona === 'Student' ? 78 : 31
    const until = g.time + stay * (.65 + random(g)*.75)
    g.guests.push({customer:order.customer, portrait:order.portrait, party:order.party, until})
  }
  removeTicket(g, order)
  if (random(g) < .18) review(g, order, rating)
  log(g, `${order.customer} paid ${money(order.total)}${tips ? ' + ' + money(tips) + ' tip' : ''}.`, 'sale')
  return null
}

// Give the owner first pick before a free employee takes the oldest ticket.
// Even a shift ending mid-order finishes the ticket, with overtime in wages.
export const pickupAt = (order: Order) => order.arrivedAt + (order.patience === 60 ? 10.5 : 2.25)
export function processOrders(g: Game): void {
  for (const order of [...g.orders]) {
    if (order.status === 'making' && g.time >= order.readyAt) {
      order.status = 'ready'
      if (order.assigned !== 'player') {
        serveOrder(g,order.id)
        continue
      }
    }
    if (g.time >= order.arrivedAt + order.patience) lose(g, order, false)
  }
  const idle = g.staff.filter(e => onDuty(g,e) && !g.orders.some(o => o.assigned === e.id))
  for (const order of g.orders) {
    if (!idle.length) break
    if (order.status !== 'waiting' || pickupAt(order) > g.time || stockIssue(g, order)) continue
    idle.sort((a,b) => durationFactor(g,order,a) - durationFactor(g,order,b))
    start(g, order, idle.shift())
  }
}
