import {preparation,type Step} from '../sim/preparation'
import {extract,sift,steamMilk,weigh,whisk} from './prepEspresso'
import {blend,dripper,ice,pour,pourBlend,steep} from './prepDrinks'
import {finishTakeaway} from './prepCup'
import {wrap} from './prepWrap'
import {press} from './prepCitrus'
import {loadGrips} from './prepGrip'
import type {PrepRecipe,PrepShot} from './prepStage'

/** One live setup for each preparation technique in the simulation. */
export async function prepStep(r:PrepRecipe,step:Step):Promise<PrepShot> {
  // Carry a guest's substitution across every station, from steaming
  // and blending to the last ice cube, leaving the house recipe intact.
  if(r.order.modifier==='Oat milk'&&r.product.milk!=='oat'){
    r={...r,product:{...r.product,milk:'oat'}}
  }
  const s=await station(r,step)
  if(r.order.takeaway&&r.product.temp&&preparation(r.product,r.order).at(-1)?.label===step.label){
    finishTakeaway(s,r)
  }
  return s
}

async function station(r:PrepRecipe,step:Step):Promise<PrepShot> {
  const p=r.product
  if(!p.temp)return wrap(r)
  const beans=p.ingredients.beans||p.ingredients.decaf
  const fixed=beans&&p.base!=='filter'&&(step.action==='dose'||step.action==='brew')
  if(!fixed)await loadGrips()
  switch(step.action){
    case 'dose':
      if(beans)return weigh(r,step)
      if(p.base.startsWith('matcha'))return sift(r,step)
      if(p.base==='lemonade')return press(r,step)
      return pour(r,step)
    case 'brew':
      if(p.base==='filter')return dripper(r,step)
      return beans?extract(r,step):steep(r,step)
    case 'steam':return steamMilk(r,step)
    case 'whisk':return whisk(r,step)
    case 'blend':return blend(r,step)
    case 'pour':return p.base==='filter'?dripper(r,step):pour(r,step)
    case 'finish':
      if(p.base==='frappe'||p.base==='smoothie')return pourBlend(r,step)
      return p.temp==='iced'?ice(r,step):pour(r,step)
    case 'pack':return wrap(r)
  }
}
