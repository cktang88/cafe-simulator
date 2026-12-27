import {ownerLoad} from './ownerShift'
import {shiftStart} from './callOut'
import {steadyHours} from './relief'
import {trained} from './coaching'
import {remembers} from './familiar'
import {cents,preferenceRoll} from './common'
import {drinkStation} from './equipment'
import {preparation,techniqueScore,type Step} from './preparation'
import type {Employee,Game,Order,Product,Temp} from './types'

// Only describe something a guest can see or taste. The ticket's actual
// ingredients stay authoritative for oat milk, decaf and other substitutions.
const concerns={
  cool:['Sorry, mine’s barely warm. Could you check it?', 'My drink was lukewarm.', 'Could you make sure mine comes out hot today?'],
  hot:['This is really hot. I can’t take a sip yet.', 'It was much too hot to drink.', 'A little cooler than last time, please.'],
  weak:['Mine tastes a bit thin. Could you check it?', 'My drink tasted watered down.', 'Could you check the measure? Mine was weak last time.'],
  strong:['That’s a bit stronger than I expected.', 'It was too strong for me.', 'Could you go easy on mine this time?'],
  sour:['That first sip was pretty sharp. Is the shot okay?', 'The coffee tasted sour.', 'The last shot was a bit sharp. Could you check this one?'],
  bitter:['There’s a bitter taste at the end. Could you check it?', 'There was a bitter aftertaste.', 'Could you watch the brew time? It was bitter last time.'],
  lumpy:['There are little clumps at the bottom of mine.', 'I could still taste the powder.', 'Could you give it a good whisk for me?'],
  chunky:['I’m finding big pieces in mine. Could you blend it longer?', 'Mine still had big chunks in it.', 'Could you blend mine a little longer this time?'],
  icy:['There’s a lot of ice in mine. Could you use less?', 'Too much ice in my drink.', 'Easy on the ice, please.'],
  short:['Mine looks a bit low. Is that a full serving?', 'My cup came up short.', 'Could you check the fill on this one?'],
  melted:['The ice is melting. Has this been sitting here long?', 'The ice had melted by pickup.', 'Can you call my name as soon as that’s ready?'],
} as const
export type Concern=keyof typeof concerns
export type Remedy='remake'|'credit'
export function validConcern(kind:unknown):kind is Concern {
  return typeof kind==='string'&&Object.hasOwn(concerns,kind)
}
// Use the original visit's recipe, which can outlive a menu edit.
export function fitsDrink(kind:Concern,base:string|undefined,temp:Temp|undefined){
  if(typeof base!=='string'||!temp)return false
  switch(kind){
    case 'hot': case 'cool': return temp==='hot'
    case 'icy': case 'melted': return temp==='iced'
    case 'chunky': return base==='smoothie'||base==='frappe'
    case 'lumpy': return base.startsWith('matcha')||base==='cocoa'
    default: return true
  }
}
export const spoken=(kind:Concern)=>concerns[kind][0]
export const complaint=(kind:Concern)=>concerns[kind][1]
export const followUp=(kind:Concern)=>concerns[kind][2]

// The remedy applies to the affected cup alone, even on an office order.
// Keep the quoted prices for the original receipt and its ingredients.
export function discount(o:Order){
  const supplement=o.modifier==='Extra shot'?1:o.modifier==='Oat milk'?.75:0
  return cents((o.items[0].price+supplement)*.25)
}
export const amountDue=(o:Order)=>o.remedy==='credit'?cents(o.total-discount(o)):o.total

function symptom(p:Product,s:Step,low:boolean):Concern|undefined {
  switch(s.action){
    case 'steam': return low?'cool':'hot'
    case 'whisk': return low?'lumpy':undefined
    case 'blend': return low?'chunky':undefined
    case 'dose':
      if(s.unit==='°C')return low?'weak':'bitter'
      return low?'weak':'strong'
    case 'brew':
      if(p.base==='filter')return low?'weak':undefined
      return low?p.ingredients.tea?'weak':'sour':'bitter'
    case 'pour':
      if(s.liquid==='concentrate'||s.liquid==='matcha')return low?'weak':'strong'
      return low?'short':'weak'
    case 'finish':
      if(s.unit==='g')return low?undefined:'icy'
      if(s.unit==='ml'&&low)return 'short'
      // A crooked leaf on a latte does not change how the coffee tastes.
      return
  }
}

// Read the measured result of each manual step before throwing away the
// gauge state. A fussy guest notices a weaker miss. Tiny errors never count.
export function taste(p:Product,o:Order,readings:readonly number[],exacting:boolean):Concern|undefined{
  if(!p.temp)return
  const steps=preparation(p,o)
  if(steps.length!==readings.length)return
  let worst=exacting?.53:.34
  let issue:Concern|undefined
  for(const [i,s] of steps.entries()){
    const n=readings[i]
    if(!Number.isFinite(n)||n<s.min||n>s.max)return
    const score=techniqueScore(s,n)
    if(score>=worst)continue
    const next=symptom(p,s,n<s.target)
    if(!next)continue
    worst=score
    issue=next
  }
  return issue
}

// A perfect drink can deteriorate on the pass. Leave enough time to move
// between tickets, even at 4×. Blended drinks soften before loose ice does.
export function cupProblem(g:Game,o:Order,exacting:boolean):Concern|undefined{
  if(o.status!=='ready'||o.remedy)return
  if(o.concern)return o.concern
  const held=g.time-(o.cupAt??o.readyAt)
  if(held<5)return
  const p=g.products.find(p=>p.id===o.items[0].productId)
  if(!p?.temp)return
  const cold=p.temp==='iced'
  const fast=cold ? p.base==='frappe'||p.base==='smoothie' : p.base==='espresso'||p.base==='cortado'
  const outside=cold?g.weather==='Heat':g.weather==='Cold'
  const grace=(fast?8:11)+(o.takeaway?1:0)-(outside?1:0)-(exacting?2:0)+2*preferenceRoll(o.customer,415)
  if(held<grace)return
  return cold?'melted':'cool'
}

// A rare request on staffed tickets. Pressure, worn equipment and a long
// shift matter. A trained barista has more consistent results and a readback
// avoids many mistakes. Rendering, pausing and reloading never reroll a cup.
export function staffConcern(g:Game,o:Order,p:Product,e:Employee,exacting:boolean):Concern|undefined{
  if(!p.temp||o.patience===60)return
  const rush=Math.min(4,Math.max(0,g.orders.length-1))
  const wear=1-g.equipment[drinkStation(p)].condition/100
  const fatigue=Math.min(3,Math.max(0,(g.time-shiftStart(g,e))/60-steadyHours(g,e)))
  const skill=(e.speed*.65+e.hospitality*.35)/100
  const base=.007+.008*rush+.017*wear+.005*fatigue
  const familiar=remembers(g,o,e)
  const check=o.reply==='confirm'?.45:familiar==='usual'?.8:familiar?.55:1
  const learned=trained(e,drinkStation(p)==='espresso'?'coffee':'drinks')
  const chance=(learned?.72:1)*base*(1.55-skill)*(e.role==='barista'?.75:1)*(exacting?2:1)*check
  if(preferenceRoll(o.customer+' '+o.id,809+g.day)>=chance)return
  return fault(o,p)
}

function fault(o:Order,p:Product):Concern{
  if(o.modifier==='Light ice')return 'icy'
  if(o.modifier==='Extra hot')return 'cool'
  if(p.base==='smoothie'||p.base==='frappe')return 'chunky'
  if(p.base==='matcha'||p.base==='matcha-tonic'||p.base==='cocoa')return 'lumpy'
  if(p.temp==='hot'&&(p.ingredients.milk||p.ingredients.oat))return 'cool'
  return p.ingredients.tea?'bitter':'weak'
}

// Quick prep follows the same care and wear rules as the rest of the bar.
// Manual work already uses the measured dose, draw and heat. A remake
// completes the recovery and never starts a loop of replacement cups.
export function quickConcern(g:Game,o:Order,p:Product,exacting:boolean):Concern|undefined{
  if(!p.temp||o.patience===60||o.precision!==null||o.remedy||o.concern)return
  const worn=1-g.equipment[drinkStation(p)].condition/100
  const rush=Math.min(5,g.orders.filter(q=>q!==o&&q.status!=='ready').length)
  const hours=(g.time-g.openHour*60)/60
  const fatigue=hours<3?0:Math.max(0,Math.min(10,ownerLoad(g)-6))
  const rehearsed=g.today.tasting?.[drinkStation(p)]===p.id&&hours<2
  const chance=(.003+.005*rush+.035*worn*worn+.003*fatigue)*(exacting?1.72:1)*
    (o.reply==='confirm'?.4:1)*(rehearsed?.52:1)
  return preferenceRoll(o.customer+' '+o.id,2153+g.day)<chance?fault(o,p):undefined
}
