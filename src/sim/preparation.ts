import {housePour} from './pours'
import type { Order, Product } from './types'

export type Technique = 'dose' | 'brew' | 'steam' | 'whisk' | 'blend' | 'pour' | 'finish' | 'pack'
export interface Step {
  action: Technique
  liquid?: 'water'|'concentrate'|'milk'|'matcha'
  label: string
  hint: string
  target: number
  unit: string
  min: number
  max: number
  tolerance: number
}

function step(action: Technique, label:string, hint:string, target:number, unit:string, min:number, max:number, tolerance:number): Step {
  return {action,label,hint,target,unit,min,max,tolerance}
}

// One short set of controls represents a round of identical drinks. The
// simulation already reserves ingredients for every serving when prep starts.
export function preparation(p:Product, order: Pick<Order,'modifier'|'takeaway'>) {
  const {base,ingredients:a}=p
  const {modifier,takeaway}=order
  const iced=p.temp==='iced'
  const s:Step[]=[]
  if(!p.temp) {
    if(base==='bread'||base==='bagel'){
      const item=base==='bread'?'loaf':'bagel'
      s.push(step('finish',takeaway?'Wrap the '+item:'Plate the '+item,
        takeaway?'Fold the paper over the '+item+' without squeezing the crust.':
          'Center the '+item+' on the plate.',50,'%',0,100,12))
    }else if(p.category==='bakery')s.push(step('finish',takeaway?'Fold the pastry bag':'Plate the pastry',
      takeaway?'Fold just above the pastry to keep it intact.':'Center the pastry on the plate.',50,'%',0,100,12))
    else s.push(step('pack','Wrap in tissue','Line up the edges before you seal the wrap.',50,'%',0,100,12))
    return s
  }

  const beans=((a.beans||a.decaf)||0)+(modifier==='Extra shot'&&base!=='filter'?9:0)
  const blended=base==='smoothie'||base==='frappe'
  const milk=a.milk||a.oat
  const dairy=a.oat||modifier==='Oat milk'?'oat milk':'milk'
  const liquid=(kind:NonNullable<Step['liquid']>,s:Step):Step=>({...s,liquid:kind})
  const water=(amount:number)=>liquid('water',step('pour','Add water',iced?'Pour cold water slowly and leave room for ice.':'Keep the crema intact as you pour.',amount,'ml',0,amount*1.5,Math.round(amount*.14)))
  if(beans){
    const decaf=a.decaf||modifier==='Decaf'
    s.push(step('dose',decaf?'Weigh decaf':'Weigh the grounds',base==='filter'?(modifier==='Extra shot'?'Medium grind for the filter. Pull a separate 9 g single.':'Use a medium grind for an even drawdown.'):modifier==='Extra shot'?'Prepare an extra single shot alongside the double.':'Level the bed, then tamp it flat.',beans,'g',0,Math.round(beans*1.5),1.5))
    if(base==='filter'){
      s.push(step('brew','Bloom the coffee','Wet all the grounds to release trapped gas.',35,'s',0,64,6))
      s.push(step('pour','Finish the pour','Pour slowly in circles, working from the center.',255,'ml',80,350,23))
    } else {
      s.push(step('brew','Pull espresso','Aim for a syrupy flow and hazelnut crema.',28,'s',8,45,3))
      if(base==='americano')s.push(water(170))
    }
  } else if(base.startsWith('matcha')){
    s.push(step('dose','Sift matcha','Pass the powder through a fine sieve to break up clumps.',a.matcha,'g',0,a.matcha*2,.5))
    s.push(step('whisk','Whisk the matcha','Use warm water and quick zigzags to make a fine foam.',24,'s',0,40,4))
    if(base==='matcha-tonic')s.push(liquid('matcha',step('pour','Float the matcha','Pour gently over '+a.tonic+' ml of tonic to preserve the bubbles.',45,'ml',0,72,7)))
  }else if(a.tea){
    const green=base==='green-tea',black=base==='black-tea'
    const temp=green?78:black?95:100
    s.push(step('dose','Heat the water','Pour over '+a.tea+' g of loose leaves.',temp,'°C',50,100,5))
    s.push(step('brew','Steep the tea','Lift out the leaves before the brew turns bitter.',green?120:black?210:300,'s',0,green?210:black?330:440,green?18:30))
  }else if(a.cold){
    s.push(liquid('concentrate',step('dose','Measure cold brew','Swirl the concentrate before measuring.',a.cold,'ml',0,180,13)))
    s.push(water(110))
  }else if(a.chai){
    s.push(liquid('concentrate',step('pour','Measure spiced chai','Stir the spices back into the concentrate.',a.chai,'ml',0,145,13)))
  }else if(base==='cocoa'){
    s.push(step('whisk','Whisk cocoa','Start with a little milk to make a smooth paste.',22,'s',0,38,4))
  }else if(base==='lemonade'){
    s.push(step('dose','Press the citrus','Strain the juice before adding sugar.',a.lemon,'ml',0,72,7))
    s.push(liquid('water',step('pour','Mix the lemonade','Stir to dissolve the sugar before chilling.',210,'ml',0,320,32)))
  }
  if(blended){
    s.push(step('blend',base==='frappe'?'Blend coffee and ice':'Blend the berries',modifier==='Light ice'?'Use less ice and blend to a silky texture.':'Stop when the texture looks silky and even.',27,'s',0,42,5))
  }else if(milk){
    if(iced)s.push(liquid('milk',step('pour','Pour cold '+dairy,'Pour slowly to keep the layers distinct.',milk,'ml',0,Math.round(milk*1.6),Math.round(milk*.13))))
    else s.push(step('steam','Steam '+dairy,base==='cappuccino'?'Introduce more air for a thick cap of foam.':'Roll the milk in the pitcher for glossy microfoam.',modifier==='Extra hot'?70:63,'°C',20,84,5))
  }
  if(blended){
    s.push(step('finish','Pour the blend','Keep a steady stream and stop just below the rim.',310,'ml',0,400,31))
  }else if(iced&&s.length<4){
    const light=modifier==='Light ice'
    s.push(step('finish',light?'Add light ice':'Finish with ice',takeaway?'Leave enough headroom to fit the lid.':'Leave space below the rim to carry the glass.',light?45:94,'g',0,light?84:145,light?9:18))
  }else if(!iced&&milk&&s.length<4){
    const mark=housePour(p)
    if(mark&&mark!=='plain'){
      const strokes={heart:'Let the foam spread',tulip:'Stack the petals',rosetta:'Ripple the leaves'}
      s.push(step('finish','Pour a '+mark,strokes[mark]+', then lift and draw through the center.',50,'%',0,100,11))
    }else{
      s.push(liquid('milk',step('finish',p.topping?'Finish the topping':'Pour the milk','Lower the spout and finish at the center of the cup.',50,'%',0,100,11)))
    }
  }
  if(modifier==='Half sweet')s[0].hint+=' Use half the syrup.'
  return s
}

export function techniqueScore(s:Step,value:number) {
  // Hitting anywhere in the band earns full credit. A near miss still counts.
  const error=Math.max(0,Math.abs(value-s.target)-s.tolerance)
  return Math.max(0,Math.min(1,1-error/(.33*(s.max-s.min))))
}
