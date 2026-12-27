import {committedThrough,distribute,openingLift} from '../sim/footfall'
import {oneHour} from '../sim/hourClock'
import {scheduled} from '../sim/callOut'
import {fixedCosts,forecast,MAX_HOUR,MIN_HOUR,spending,type Campaign,type Game} from '../sim'
import {remainingArrivals} from '../sim/customers'
import {tradingTarget} from '../sim/business'
import {cents} from '../sim/common'

export function hoursForecast(game: Game, fromNow = false) {
  const live = fromNow && game.phase === 'open'
  const first = live ? Math.floor(game.time/60) : MIN_HOUR
  const last = live ? game.closeHour : MAX_HOUR
  const values = Array.from({length: last - first}, (_, index) => {
    const hour = first + index
    return {
      hour, expected: live ? remainingArrivals(game,hour) : forecast(game,hour),
      open: game.openHour <= hour && game.closeHour > hour,
      staff: game.staff.filter(e => scheduled(game,e,live?Math.max(game.time,hour*60):hour*60)),
    }
  })
  const open = values.filter(v => v.open)
  if(game.phase==='planning'&&oneHour(game)){
    const {expected,scale}=distribute(open.map(v=>v.expected))
    for(const v of open)v.expected=v.hour===game.openHour?expected:v.expected*scale
  }
  const peak = (rows: typeof open) => rows.reduce((a,b) => a.expected >= b.expected ? a : b)
  const start=game.today.sick?.relief?.start
  const arrival=live&&start&&start>game.time?{
    hour:start/60,staff:game.staff.filter(e=>scheduled(game,e,start)),
  }:undefined
  return {
    values,arrival,
    total: open.reduce((sum,v) => sum + v.expected, 0),
    peak: peak(values), busiest: peak(open),
  }
}

// A swap can leave the same number on shift. Use the actual names on the
// next rota, including a temporary extension, rather than its headcount.
export function nextHandoff({values,arrival}:ReturnType<typeof hoursForecast>) {
  const current=values[0].staff
  const slot=values.find(v=>v.staff.length!==current.length||v.staff.some(p=>!current.includes(p)))
  const next=arrival&&(!slot||arrival.hour<=slot.hour)?arrival:slot
  if(!next)return
  return {
    hour:next.hour,
    joining:next.staff.filter(p=>!current.includes(p)),
    leaving:current.filter(p=>!next.staff.includes(p)),
    staff:next.staff,
  }
}

// Finance includes the closing bills in the amount committed today.
// No second charge for an already running campaign, even on its first day.
export function budgetLeft(g: Game, cost = 0) {
  const pending = g.phase === 'report' ? 0 : fixedCosts(g).total
  return g.budget ? cents(g.budget - spending(g.today) - pending - cost) : null
}

// A packing slip is not a second ledger. Use the same closing bills, money
// already spent and opt-out as Finance. Free work and refunds need no warning.
export function overBudget(g: Game, cost: number) {
  return cost > 0 ? Math.max(0,-(budgetLeft(g,cost) ?? 0)) : 0
}

export function extraItems(g: Game, cost: number) {
  const {average} = tradingTarget(g)
  return average > 1e-9 ? Math.ceil(cost / average - 1e-9) : Infinity
}

// Compare two forecasts with the same menu, weather, existing promotions
// and trading hours. A launch can't bring forward the next scheduled guest.
// For the first partial hour, scale by the fraction of an hour remaining.
// Half-hour waves and the size of a party can vary in actual service.
export function campaignEstimate(game: Game, offer: Campaign) {
  const active = game.campaigns.find(c => c.id === offer.id)
  const untilDay = active?.untilDay ?? game.day + offer.days - 1
  const baseline = active ? {...game, campaigns:game.campaigns.filter(c => c.id !== offer.id)} : game
  const promoted = active ? game : {...game, campaigns:[...game.campaigns, {id:offer.id, untilDay}]}
  const start = game.phase === 'planning' ? game.openHour : game.phase === 'open' ?
    Math.max(committedThrough(game),game.time)/60 : game.closeHour
  const sample=game.phase==='open'&&oneHour(game)&&start<game.openHour+1
  let extra=sample?(openingLift(baseline,offer)?.extra??0):0
  for(let h=Math.max(Math.floor(start),game.openHour+Number(sample));h<game.closeHour;h++){
    extra += (forecast(promoted,h)-forecast(baseline,h))*Math.min(1,h+1-start)
  }
  return {
    active:!!active, untilDay, extra:Math.max(0,extra),
    items:extraItems(game,offer.cost),
    remaining:budgetLeft(game,active ? 0 : offer.cost),
  }
}

// Find the busiest short window per person behind the counter, including
// the player. Don't count the person whose shift we're about to replace.
export function rushShift(game: Game, employeeId: string) {
  const hours = hoursForecast(game).values.filter(v=>v.open)
  const length = Math.min(3,hours.length)
  const score = (start:number) => hours.slice(start,start+length)
    .reduce((sum,h) => sum+h.expected/(1+h.staff.filter(p=>p.id!==employeeId).length),0)
  let first = 0
  for(let i=1;i<=hours.length-length;i++)if(score(i)>score(first))first=i
  const start = hours[first].hour
  return {start, end:start+length}
}
