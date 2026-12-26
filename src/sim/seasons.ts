import type {ProductDesign,Weather} from './types'

// Two playable weeks per season. A shift keeps its ordinary local weather,
// so even in July a wet morning can change what sells at the counter.
export const calendar=[
  {name:'Spring',flavors:['rose','berry'],temp:null,
    ideas:[['Rose matcha latte','matcha','rose','hot'],['Iced berry infusion','herbal-tea','berry','iced']]},
  {name:'Summer',flavors:['berry','citrus'],temp:'iced',
    ideas:[['Iced berry matcha','matcha','berry','iced'],['Citrus iced tea','black-tea','citrus','iced']]},
  {name:'Autumn',flavors:['cinnamon','hazelnut'],temp:null,
    ideas:[['Cinnamon chai','chai','cinnamon','hot'],['Iced hazelnut latte','latte','hazelnut','iced']]},
  {name:'Winter',flavors:['hazelnut','chocolate'],temp:'hot',
    ideas:[['Hazelnut mocha','mocha','hazelnut','hot'],['Chocolate chai','chai','chocolate','hot']]},
] as const

// Share the exact recipe keys with the 3D studio's offline thumbnails.
export const seasonalPhotos=new Set(calendar.flatMap(s=>s.ideas.map(
  ([,base,flavor,temp])=>base+'-'+temp+'-'+flavor
)))

export const season=(day:number)=>calendar[Math.floor((day-1)/14)%calendar.length]
export const seasonEnd=(day:number)=>Math.ceil(day/14)*14

// A seasonal tasting shifts choices among affordable drinks already on
// the board. It doesn't create more customers or change the random stream.
export function seasonalTaste(day:number,p:Pick<ProductDesign,'temp'|'flavor'>){
  const current=season(day)
  const flavor=current.flavors.some(f=>f===p.flavor)
  const temperature=current.temp!==null&&current.temp===p.temp
  return (flavor?1.35:1)*(temperature?1.35:1)
}

export const icedPreference:Record<Weather,number>={Heat:.89,Sunny:.55,Overcast:.4,Cold:.16,Rain:.25}
