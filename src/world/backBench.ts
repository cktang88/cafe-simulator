import type { Product } from '../sim/types'

type Stroke='up'|'down'|'across'
interface Task {
  action:string
  stroke:Stroke
  instruction:string
}

const tasks:Record<string,Task>={
  croissant:{action:'Roll croissants',stroke:'up',instruction:'Roll from the wide edge towards the tip.'},
  bun:{action:'Roll the buns',stroke:'up',instruction:'Roll the buttered strips into spirals.'},
  bread:{action:'Score loaves',stroke:'across',instruction:'Slash the floured tops just before baking.'},
  bagel:{action:'Stretch rings',stroke:'across',instruction:'Open up each centre. The kettle runs before the oven.'},
  cookie:{action:'Press cookies',stroke:'down',instruction:'Flatten the scoops slightly. Leave room to spread.'},
  scone:{action:'Cut wedges',stroke:'down',instruction:'Divide the chilled round into six wedges.'},
  muffin:{action:'Fill muffin cups',stroke:'across',instruction:'Leave room above the batter for the domes.'},
  cake:{action:'Pour cake batter',stroke:'across',instruction:'Divide the batter evenly between the moulds.'},
  brownie:{action:'Spread batter',stroke:'across',instruction:'Spread the chocolate batter into the corners.'},
  tart:{action:'Fill tart shells',stroke:'across',instruction:'Fill with custard to just below each fluted rim.'},
}

export function benchTask(product:Pick<Product,'base'>){
  return tasks[product.base]
}

// A single gesture shapes the whole batch. Reject sideways releases and
// allow a tap even if the user has slightly unsteady hands on a phone.
export function benchStroke(stroke:Stroke,dx:number,dy:number,reach:number) {
  const along=stroke==='up'?-dy:stroke==='down'?dy:dx
  const across=Math.abs(stroke==='across'?dy:dx)
  const moved=Math.hypot(dx,dy)>=6
  const fraction=moved?Math.max(0,Math.min(1,along/Math.max(1,reach))):0
  return {
    moved, progress:Math.round(fraction*24)/24,
    complete:fraction>=.78 && along>across,
  }
}

export function benchRecipe(products:Product[],id?:string) {
  const recipes=products.filter(p=>p.category==='bakery')
    .sort((a,b)=>Number(b.enabled)-Number(a.enabled)||Number(b.special)-Number(a.special))
  return {recipes,recipe:recipes.find(p=>p.id===id)??recipes[0]}
}
