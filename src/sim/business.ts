import {utilities} from './openCosts'
import {postAds} from './footfall'
import {onRota,resting,weekdays} from './week'
import {calledIn,scheduled} from './callOut'
import {coverLocked,trialShift} from './relief'
import {
  campaigns, decorCatalog, INTEREST, MAX_HOUR, MAX_LOAN, MAX_STAFF, MIN_HOUR, RENT,
  themes, TRAIN_COST,
} from './catalog'
import { resolveDesign, startingPiece } from './design'
import { canSpend, cents, clamp, formatTime, log, money, planningOnly, spend, spending } from './common'
import { available } from './products'
import { freeQty, ingredientCost } from './inventory'
import { marketShares, withinReach } from './market'
import type { Employee, Game, OwnerFocus, Result, Role } from './types'

export function makeStaff(): Employee[] {
  return [
    {id:'jo', name:'Jo Silva', bio:'Quick on the steam wand. Loves a morning rush.',
      wage:16, speed:82, hospitality:58, role:'barista' as const},
    {id:'mei', name:'Mei Chen', bio:'Knows every regular by name and remembers their order.',
      wage:15, speed:57, hospitality:88, role:'cashier' as const},
    {id:'theo', name:'Theo Davis', bio:'New to coffee. Dependable on a quiet shift.',
      wage:13, speed:51, hospitality:60, role:'all-rounder' as const},
    {id:'ria', name:'Ria Shah', bio:'A former shift lead who can run the whole counter.',
      wage:19, speed:90, hospitality:90, role:'all-rounder' as const},
    {id:'sam', name:'Sam Kim', bio:'Cafe veteran with an eye for detail.',
      wage:16, speed:73, hospitality:74, role:'all-rounder' as const},
  ].map(person => ({...person, startHour:7, endHour:15, hired:false, trainedDay:0, served:0}))
}

const validHour = (hour: number) => Number.isInteger(hour) && hour >= MIN_HOUR && hour <= MAX_HOUR
export function setHours(g: Game, openHour: number, closeHour: number): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  if (!validHour(openHour) || !validHour(closeHour) || openHour >= closeHour)
    return 'Choose whole hours between 5 AM and 11 PM, opening before closing.'
  if(g.today.relief&&!g.today.relief.keep)return 'Undo today’s cover in Team before changing hours.'
  // The prep shift moves with opening. Preserve both the minutes baked
  // before the doors open and the time left on each unfinished tray.
  const shift = (openHour - g.openHour) * 60
  for (const batch of g.batches) {
    batch.readyAt += shift
    if (batch.startedAt !== undefined) batch.startedAt += shift
  }
  g.openHour = openHour
  g.closeHour = closeHour
  g.time = openHour * 60
  for (const e of g.staff) {
    // Keep shifts where possible. A completely disjoint shift moves to opening.
    if (!e.hired || e.startHour >= closeHour || e.endHour <= openHour) {
      e.startHour = openHour
      e.endHour = Math.min(closeHour, openHour + 8)
    } else {
      e.startHour = Math.max(openHour, e.startHour)
      e.endHour = Math.min(closeHour, e.endHour)
    }
  }
  return null
}

export function setBudget(g: Game, dollars: number): Result {
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  if (!Number.isFinite(dollars) || dollars < 0 || dollars > 99999) return 'Use a budget from $0 to $99,999.'
  g.budget = cents(dollars)
  return null
}

export function borrow(g: Game, dollars: number): Result {
  const phaseError = canSpend(g)
  if (phaseError) return phaseError
  const amount = cents(dollars)
  if (!Number.isFinite(amount) || amount <= 0 || cents(g.loan + amount) > MAX_LOAN)
    return `You can borrow up to ${money(MAX_LOAN - g.loan)} more.`
  g.loan = cents(g.loan + amount)
  g.money = cents(g.money + amount)
  g.today.creditChange = cents((g.today.creditChange ?? 0) + amount)
  log(g, `Withdrew ${money(amount)} from the credit line.`)
  return null
}

export function repay(g: Game, dollars: number): Result {
  const amount = cents(dollars)
  const error = canSpend(g, amount)
  if (error) return error
  if (amount <= 0 || amount > g.loan) return 'Choose a payment up to the outstanding balance.'
  g.loan = cents(g.loan - amount)
  g.money = cents(g.money - amount)
  g.today.creditChange = cents((g.today.creditChange ?? 0) - amount)
  log(g, `Repaid ${money(amount)} on the credit line.`)
  return null
}

export function hire(g: Game, id: string): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  const employee = g.staff.find(e => e.id === id && !e.hired)
  if (!employee) return 'Applicant unavailable.'
  if (g.staff.filter(e => e.hired).length >= MAX_STAFF) return `Your team can have up to ${MAX_STAFF} employees.`
  employee.hired = true
  return null
}

export function fire(g: Game, id: string): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  const employee = g.staff.find(e => e.id === id && e.hired)
  if (!employee) return 'Employee unavailable.'
  if(coverLocked(g,id))return 'Undo today’s cover before dismissing this teammate.'
  employee.hired = false
  delete employee.daysOff
  delete employee.learning
  return null
}

export function schedule(g: Game, id: string, startHour: number, endHour: number, role: Role): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  const e = g.staff.find(e => e.id === id && e.hired)
  if (!e) return 'Hire this employee first.'
  if(coverLocked(g,id))return 'Undo today’s cover before changing this shift.'
  if (!validHour(startHour) || !validHour(endHour) || startHour < g.openHour ||
      endHour > g.closeHour || endHour - startHour < 1 || endHour - startHour > 10)
    return 'Choose a shift of 1 to 10 hours within opening hours.'
  if (!['barista','cashier','all-rounder'].includes(role)) return 'Choose a role.'
  Object.assign(e, {startHour, endHour, role})
  return null
}

export function setDaysOff(g:Game,id:string,days:readonly number[]):Result{
  const error=planningOnly(g)
  if(error)return error
  const person=g.staff.find(e=>e.hired&&e.id===id)
  if(!person)return 'Hire this employee first.'
  if(coverLocked(g,id))return 'Undo today’s cover before changing the week.'
  if(!Array.isArray(days)||days.length>7||new Set(days).size!==days.length||
     days.some(n=>!Number.isInteger(n)||n<0||n>6))return 'Choose days of the week.'
  if(days.length)person.daysOff=weekdays.filter(n=>days.includes(n))
  else delete person.daysOff
  return null
}

export function train(g: Game, id: string): Result {
  const error = planningOnly(g) || canSpend(g, TRAIN_COST)
  if (error) return error
  const e = g.staff.find(e => e.id === id && e.hired)
  if (!e) return 'Hire this employee first.'
  if(trialShift(g,id))return 'Hire this teammate after the trial to start training.'
  if(resting(g,e))return 'Training is available on working days.'
  if (e.trainedDay === g.day) return 'One training session per employee per day.'
  if (e.speed === 100 && e.hospitality === 100) return 'Already fully trained.'
  spend(g, 'other', TRAIN_COST)
  e.speed = Math.min(100, e.speed + 8)
  e.hospitality = Math.min(100, e.hospitality + 8)
  e.trainedDay = g.day
  return null
}

export function validFocus(focus:unknown):focus is OwnerFocus {
  return focus==='shared'||focus==='specials'||focus==='requests'
}

export function setOwnerFocus(g:Game,focus:OwnerFocus):Result {
  if (g.event||g.phase!=='planning'&&g.phase!=='open') return 'Choose your role before opening or during service.'
  if (!validFocus(focus)) return 'Choose a role for the owner.'
  if (!g.staff.some(person=>person.hired)) return 'Hire a teammate first.'
  g.ownerFocus=focus
  return null
}

export function onDuty(g: Game, employee: Employee): boolean {
  return (g.phase === 'open' || g.phase === 'closing') && scheduled(g,employee)
}

export function projectedWages(g: Game): number {
  return cents(g.staff.reduce((sum,e) => sum + (onRota(g,e) ? e.wage * (e.endHour - e.startHour) : 0), 0))
}

// Keep one regular hour of relief available in the final hour of a shift.
// Payroll is still due at close. Any ticket running past the new finish
// incurs overtime only after that time.
export function extensionQuote(g:Game,id:string){
  const person=g.staff.find(s=>s.id===id)
  if(!person||g.phase!=='open'||g.event||!onDuty(g,person)||calledIn(g,person)||person.extended||coverLocked(g,id)||
    g.time<(person.endHour-1)*60||person.endHour>=g.closeHour||person.endHour-person.startHour>=10)return
  const cost=person.wage
  const until=person.endHour+1
  const wages=cents(projectedWages(g)+g.today.wages+cost)
  const due=cents(fixedCosts(g).total+cost)
  const overBudget=g.budget?Math.max(0,cents(due+spending(g.today)-g.budget)):0
  const cashGap=Math.max(0,cents(due-g.money))
  const confirmation=JSON.stringify([g.day,id,until,cost,wages,overBudget,cashGap])
  return {cost,until,wages,overBudget,cashGap,confirmation}
}

export function extendShift(g:Game,id:string,confirmation:string):Result{
  const offer=extensionQuote(g,id)
  if(!offer||offer.confirmation!==confirmation)return 'Shift or costs changed. Check the extra hour again.'
  const person=g.staff.find(s=>s.id===id)!
  person.extended=true
  person.endHour=offer.until
  log(g,person.name+' is staying until '+formatTime(offer.until*60)+' today. '+money(offer.cost)+' added to payroll.')
  return null
}

export function fixedCosts(g: Game,doors?:number) {
  const wages = projectedWages(g)
  const interest = cents(g.loan * INTEREST)
  const power=utilities(g,doors)
  return {wages, interest, power, total:cents(RENT + wages + interest + power)}
}

// About 59% of drinks leave in disposable cups across a sample of 140
// opening shifts. Blend the first ten drinks' worth of that starting mix
// with observed drinks (not tickets, which may be group orders or gifts).
function takeawayShare(g: Game, cupStock: number, mustPack: boolean): number {
  if (mustPack) return 1
  if (g.house?.service === 'here' || !cupStock) return 0
  let cups = 5.9, drinks = 10
  for (const day of [...g.history.slice(-2).filter(day => day.day < g.day), g.today]) {
    const d = day.dining
    if (!d || day !== g.today && (!d.cups || !d.ceramics)) continue
    cups += d.cups
    drinks += d.cups + d.ceramics
  }
  return cups / drinks
}

// Match the trading profit shown at close. Stock purchases and capital
// spending affect cash, but we only charge ingredients as they sell or spoil.
// Scheduled wages, interest and rent post on settlement. Any earlier wages
// are overtime already paid to employees finishing their last ticket.
export function tradingTarget(g: Game) {
  const l = g.today
  const due = g.phase === 'report' ? 0 : fixedCosts(g).total
  const overhead = cents(due + l.wages + l.rent + l.advertising + l.other + l.waste)
  const earned = cents(l.sales + l.tips - l.costOfGoods)
  const balance = cents(earned - overhead)

  // Use the same mix as the footfall model. One expensive souvenir shouldn't
  // outweigh a whole coffee board, even when there are few listed drinks.
  const sums = [0,0,0], weights = [0,0,0]
  const cupStock = freeQty(g,'cups')
  const mustPack = g.house?.service === 'takeaway' || !seats(g)
  const canServeDrinks = !mustPack || cupStock > 0
  const cupShare = takeawayShare(g, cupStock, mustPack)
  const cupCost = cupShare * ingredientCost({cups:1})
  for (const p of g.products) {
    if (!p.enabled || !withinReach(p) || (p.temp && !canServeDrinks) || available(g,p) < 1) continue
    const group = p.temp ? 0 : p.category === 'bakery' ? 1 : 2
    const weight = (p.special ? 1.6 : 1) * clamp(1.25 - (p.price/p.suggested - 1)*2, .05, 2.5)
    sums[group] += (p.price - p.cost - (p.temp ? cupCost : 0)) * weight
    weights[group] += weight
  }
  let share = 0, contribution = 0
  for (const [i, fraction] of marketShares.entries()) {
    if (!weights[i]) continue
    share += fraction
    contribution += fraction * sums[i] / weights[i]
  }
  const average = share ? contribution / share : 0
  const count = (amount: number) => amount <= 0 ? 0 : average <= 1e-9 ? Infinity :
    Math.ceil(amount / average - 1e-9)
  return {
    overhead, earned, balance, average, available: share > 0, drinks: weights[0] > 0, cupCost, cupShare,
    items: count(overhead), remaining: count(-balance),
  }
}

export function breakEven(g: Game): number {
  return tradingTarget(g).items
}

export function launchCampaign(g: Game, id: string): Result {
  const campaign = campaigns.find(c => c.id === id)
  if (!campaign) return 'Choose a campaign.'
  if (g.campaigns.some(c => c.id === id)) return 'Campaign already active.'
  const error = canSpend(g, campaign.cost)
  if (error) return error
  if (g.phase === 'closing') return 'Launch the campaign tomorrow.'
  spend(g, 'advertising', campaign.cost)
  postAds(g,campaign)
  g.campaigns.push({id, untilDay:g.day + campaign.days - 1})
  log(g, `${campaign.name} active for ${campaign.days} days.`)
  return null
}

// Upgrades live behind the finishes. Keep the original tier IDs for existing saves.
// A quieter heat pump builds on the felt lining so owners only pay the difference.
export function comfortQuote(g:Game,id:string):number {
  const tier=themes.find(t=>t.id===id)
  if(!tier)return 0
  const credit=Math.max(0,...themes.filter(t=>g.decor.unlocked.includes(t.id)).map(t=>t.cost))
  return Math.max(0,tier.cost-credit)
}
export function setComfort(g:Game,id:string):Result {
  const phaseError=planningOnly(g)
  if(phaseError)return phaseError
  const tier=themes.find(t=>t.id===id)
  if(!tier)return 'Choose an installation.'
  const cost=comfortQuote(g,id)
  if(cost){
    const error=canSpend(g,cost)
    if(error)return error
    spend(g,'improvements',cost)
  }
  for(const t of themes)if(t.cost<=tier.cost&&!g.decor.unlocked.includes(t.id))g.decor.unlocked.push(t.id)
  // Materialize an implicit preset before changing a legacy tier.
  g.decor.design??={...resolveDesign(g.decor.theme)}
  g.decor.theme=id
  return null
}

// Explicit legacy whole-room operation. The player-facing editor uses renovate.
export function setTheme(g: Game, id: string): Result {
  const error=setComfort(g,id)
  if(error)return error
  delete g.decor.design
  return null
}

const furniture = (id: string | null) => decorCatalog.find(item => item.id === id)
export function furnitureQuote(g: Game, slot: number, id: string | null): number {
  const old = g.decor.layout[slot]
  if (old === id) return 0
  return cents((furniture(id)?.cost ?? 0) - (furniture(old)?.cost ?? 0) * .5)
}

export function placeFurniture(g: Game, slot: number, id: string | null): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  if (!Number.isInteger(slot) || slot < 0 || slot >= g.decor.layout.length) return 'Choose a floor tile.'
  if (id !== null && !furniture(id)) return 'Choose a furnishing.'
  const cost = furnitureQuote(g, slot, id)
  const error = canSpend(g, cost)
  if (error) return error
  spend(g, 'improvements', cost)
  if (g.decor.layout[slot] !== id) {
    const piece = startingPiece(id,slot)
    if (piece) g.decor.pieces ??= g.decor.layout.map(()=>null)
    if (g.decor.pieces) g.decor.pieces[slot] = piece
  }
  g.decor.layout[slot] = id
  return null
}

export function seats(g: Game): number {
  return g.decor.layout.reduce((total, id) => total + (furniture(id)?.seats ?? 0), 0)
}

export function occupied(g: Game): number {
  const reserved = g.orders.reduce((sum,o) => sum + (o.takeaway ? 0 : o.party), 0)
  return reserved + g.guests.reduce((sum,guest) => sum + guest.party, 0)
}

export function comfort(g: Game): number {
  const decor = g.decor.layout.reduce((total,id) => total + (furniture(id)?.comfort ?? 0), 0)
  const style = themes.find(t=>t.id===g.decor.theme)?.comfort ?? 0
  return clamp(20 + decor + style - Math.max(0, seats(g) - 18) * 2, 0, 100)
}

export function swapFurniture(g: Game, a: number, b: number): Result {
  const phaseError = planningOnly(g)
  if (phaseError) return phaseError
  const {layout} = g.decor
  if (![a,b].every(slot => Number.isInteger(slot) && slot >= 0 && slot < layout.length))
    return 'Choose valid floor tiles.'
  const old = layout[a]
  layout[a] = layout[b]
  layout[b] = old
  const p = g.decor.pieces
  if (p) [p[a],p[b]] = [p[b],p[a]]
  return null
}
