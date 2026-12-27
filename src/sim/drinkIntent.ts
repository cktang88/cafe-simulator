import {cents,clamp,preferenceRoll} from './common'
import {caffeinated} from './foodChoices'
import {icedPreference} from './seasons'
import type {Game,Product} from './types'

// Draw the outing before checking what happens to be in stock. A café
// selling one thing can build a following without every passer-by needing it.
type Aim='Coffee'|'Caffeine'|'Tea'|'Matcha'|'Hot'|'Iced'|'Light'|'Browse'
function purpose(role:string,morning:boolean,evening:boolean,iced:boolean,roll:number):Aim {
  const weather=iced?'Iced':'Hot'
  switch(role){
    case 'Commuter': case 'Shift worker':
      return roll<.62?'Coffee':roll<.85?'Caffeine':roll<.95?weather:'Browse'
    case 'Office run':
      return roll<.5?'Coffee':roll<.74?'Caffeine':roll<.85?'Matcha':roll<.93?weather:'Browse'
    case 'Family':
      return roll<.17?'Coffee':roll<.37?'Tea':roll<.54?'Light':roll<.8?weather:'Browse'
    case 'Student':
      return roll<.19?'Coffee':roll<.4?'Caffeine':roll<.59?'Matcha':roll<.72?'Tea':roll<.9?weather:'Browse'
    case 'Cyclist':
      return roll<.24?'Coffee':roll<.39?'Caffeine':roll<.63?'Light':roll<.91?weather:'Browse'
    case 'Visitor':
      return roll<.18?'Coffee':roll<.36?'Tea':roll<.52?'Light':roll<.72?weather:'Browse'
    case 'Foodie':
      return roll<.21?'Coffee':roll<.35?'Matcha':roll<.46?'Tea':roll<.63?weather:'Browse'
    default:
      if(morning)return roll<.46?'Coffee':roll<.63?'Caffeine':roll<.72?'Tea':roll<.88?weather:'Browse'
      if(evening)return roll<.13?'Coffee':roll<.35?'Tea':roll<.6?'Light':roll<.83?weather:'Browse'
      return roll<.32?'Coffee':roll<.43?'Caffeine':roll<.55?'Matcha':roll<.68?'Tea':roll<.88?weather:'Browse'
  }
}

export function drinkIntent(g:Game,name:string,role:string,tolerance:number){
  const roll=(n:number)=>preferenceRoll(name,7200+g.day*31+n)
  const early=g.time<600,late=g.time>=960
  const commute=role==='Commuter'||role==='Shift worker'||role==='Office run'
  const cold=roll(0)<icedPreference[g.weather]+(early?-.11:late?.06:.03)
  const aim=purpose(role,early,late,cold,roll(1))
  const flexible=roll(2)
  const social=g.campaigns.some(c=>c.id==='social')
  const trust=clamp((g.reputation-3.4)/1.1,0,1)
  // One person's allowance covers their own drink (including add-ons)
  // and food. A shopper can separately allow for one gift per visit.
  const outing=role==='Foodie'||role==='Visitor'?.48:role==='Office run'?.32:role==='Student'?-.24:0
  const drink=cents((4.36+1.64*roll(3)+outing)*tolerance)
  const meal=cents(drink+(1.75+3.6*roll(4))*tolerance)
  const gift=cents((17+8*roll(5)+(role==='Visitor'?4:0))*tolerance)
  const heard=roll(6)
  function known(p:Product){
    // Awareness grows with paid sales, not copies on the menu. A little
    // lift for a chalkboard or local ad, capped even in an established shop.
    const acclaim=clamp(p.sold/120,0,1)*trust
    return heard<(acclaim*.16+(p.special?(social?.14:.055):0))*(commute?.45:1)
  }
  function matches(p:Product){
    switch(aim){
      case 'Coffee':return p.category==='coffee'&&(!p.decaf||!commute||flexible>.74)
      case 'Caffeine':return !!p.ingredients.beans||caffeinated(p)
      case 'Tea':return p.category==='tea'
      case 'Matcha':return p.category==='matcha'
      case 'Light':return p.category==='other'||p.base==='herbal-tea'||p.temp==='iced'&&p.category==='tea'
      case 'Hot':return p.temp==='hot'
      case 'Iced':return p.temp==='iced'
      default:return true
    }
  }
  // A close substitute is still more attractive than settling for the
  // only drink left. Preserve some flexible visits in small shops.
  function interest(p:Product){
    const same=cold===(p.temp==='iced')
    // A strong temperature preference also applies to alternatives.
    // A hot coffee and a sparkling drink serve different morning needs.
    if(!same&&aim!=='Browse'){
      const chilled=p.temp==='iced'&&(p.category==='other'||p.base==='matcha-tonic')
      if(flexible<(chilled?.67:.24))return known(p)?.5:0
    }
    if(matches(p))return 1
    if(known(p))return .8
    if(same&&cold&&p.category==='other'&&!commute&&flexible>.51)return .43
    if(aim==='Tea'||aim==='Matcha'){
      if((p.category==='matcha'||p.category==='tea')&&flexible>.16)return .58
      if(p.category==='coffee'&&flexible>.47)return .28
    }
    if(aim==='Coffee'&&flexible>.57&&caffeinated(p))return .32
    if((aim==='Iced'||aim==='Hot')&&flexible>.59)return .23
    return flexible>(commute?.97:.77)?.2:0
  }
  const reason:Record<Aim,string>={
    Coffee:'wanted '+(cold?'iced':'hot')+' coffee'+(early&&commute?' before work.':'.'),
    Caffeine:'needed a caffeinated drink.',
    Tea:'came in for tea.',
    Matcha:'came in for matcha.',
    Light:'wanted juice or an herbal tea.',
    Hot:'wanted something hot.',
    Iced:'wanted something cold.',
    Browse:'couldn’t find a drink.',
  }
  return {aim,interest,drink,meal,gift,reason:reason[aim]}
}
