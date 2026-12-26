import {decorCatalog} from './catalog'
import {planningOnly,canSpend,spend,cents} from './common'
import {finish,resolveDesign,validDesign,validPieces,visibleDetail,type InteriorDesign,type Pieces,type Detail} from './design'
import type {Game, Decor, Result} from './types'

export interface Plan {
  design:InteriorDesign
  layout:Decor['layout']
  pieces:Pieces
}
export function currentPlan(d:Decor):Plan {
  return {
    design:{...resolveDesign(d.theme,d.design)},
    layout:[...d.layout],
    pieces:d.layout.map((_,i)=>d.pieces?.[i]?{...d.pieces[i]!}:null),
  }
}

// Price the finished room. Moving or swapping items is always free, including
// when a series of moves passes through an empty square in the editor.
const trades:[string,number,Detail[]][]=[
  ['Walls & ceiling',72,['walls','wall','ceiling','overhead','windowArc','mullions','awning','iron','dressing','privacy','curtain']],
  ['Flooring',112,['floor','tile','contrast','grout','tileWidth','tileAngle','joint']],
  ['Service bar',85,['worktop','counter','facing','backsplash','edge','panels','enamel']],
  ['Joinery',56,['timber','wood','trim','sheen','fittings','metal','table','tabletop','topTint','edging','corner','bend','thickness','chair','base']],
  ['Upholstery',34,['upholstery','textile','quilting']],
  ['Lighting',42,['sconce','wallLight','taskLight','bulb','brightness','drop','diameter','shade']],
  ['Styling',24,['shelving','arrangement','art','retail','rug','foliage','board','paper','ink','accent','ceramic','lettering','motif']],
]
export function renovationQuote(g:Game,p:Plan){
  const before=currentPlan(g.decor)
  const count=(items:Plan['layout'],id:string)=>items.filter(x=>x===id).length
  const lines:{name:string;cost:number}[]=[]
  for(const item of decorCatalog){
    const delta=count(p.layout,item.id)-count(before.layout,item.id)
    if(delta)lines.push({name:(delta>0?'Buy ':'Trade ')+Math.abs(delta)+' × '+item.name,cost:delta*item.cost*(delta<0?.5:1)})
  }
  const materials=g.day===1?0:1
  const aisle:Detail[]=['aisle','aisleWidth','aisleTint']
  const changed=(k:Detail)=>visibleDetail(p.design,k)&&p.design[k]!==before.design[k]
  const builtIn=[p.design.aisle,before.design.aisle].some(id=>id==='mosaic'||id==='brass')
  const aisleTrade=builtIn?'Flooring':'Styling'
  for(const [name,cost,keys] of trades){
    if(keys.some(changed)||name===aisleTrade&&aisle.some(changed))lines.push({name,cost:materials*cost})
  }
  // Count edited finishes by furnishing, irrespective of slot and orientation.
  const finishes=(plan:Plan)=>plan.pieces.flatMap((piece,i)=>{
    if(!piece)return []
    const rest=finish(piece)
    if(!visibleDetail({...plan.design,...rest},'topTint'))delete rest.topTint
    return Object.keys(rest).length?[plan.layout[i]+' '+JSON.stringify(rest,Object.keys(rest).sort())]:[]
  })
  const prior=finishes(before)
  let reworked=0
  for(const finish of finishes(p)){
    const ix=prior.indexOf(finish)
    if(ix<0)reworked++
    else prior.splice(ix,1)
  }
  if(reworked)lines.push({name:'Custom finishes × '+reworked,cost:materials*8*reworked})
  return {lines,total:cents(lines.reduce((sum,item)=>sum+item.cost,0))}
}

export function validPlan(plan:unknown,slots=12):plan is Plan{
  if(!plan||typeof plan!=='object'||Array.isArray(plan))return false
  const p=plan as Partial<Plan>
  if(!validDesign(p.design)||!Array.isArray(p.layout)||p.layout.length!==slots||!validPieces(p.pieces,p.layout))return false
  for(let i=0;i<slots;i++){
    const id=p.layout[i]
    if(!(i in p.pieces)||id!==null&&!decorCatalog.some(f=>f.id===id))return false
  }
  return true
}

export function renovate(g:Game,p:Plan):Result {
  const closed=planningOnly(g)
  if(closed)return closed
  if(!validPlan(p,g.decor.layout.length))return 'Check your floor plan and finishes.'
  const {total}=renovationQuote(g,p)
  const error=canSpend(g,total)
  if(error)return error
  spend(g,'improvements',total)
  Object.assign(g.decor,structuredClone({design:p.design,pieces:p.pieces,layout:p.layout}))
  return null
}
