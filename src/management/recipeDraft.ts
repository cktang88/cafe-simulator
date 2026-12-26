import {bakeryToppings,bases,flavors,MAX_SPECIALS,toppings,type Game,type ProductDesign} from '../sim'
import {validEdition} from '../sim/merchPrint'
import {pours} from '../sim/pours'

// A draft contains only editor controls. Neither stock nor a purchase quote
// can be restored from this tab's scratchpad.
const key='cafedays.recipe.v1'
export interface RecipeDraft {
  tab:string
  view:string
  recipe:ProductDesign
  name:string|null
  price:number|null
  special:boolean
}

function origin(g:Game,view:string){
  const source=g.products.find(p=>p.id===view.split('/')[1])
  return JSON.stringify([g.seed,g.day,g.sequence,g.brand,source])
}
export function clearRecipe(){
  try{sessionStorage.removeItem(key)}catch{}
}
export function keepRecipe(g:Game,draft:RecipeDraft){
  try{
    const {base,color,temp,flavor,topping,pour,milk,decaf,edition}=draft.recipe
    const recipe={base,color,temp,flavor,topping,pour,milk,decaf,edition}
    sessionStorage.setItem(key,JSON.stringify({...draft,origin:origin(g,draft.view),recipe}))
  }catch{/* Do not prevent editing in private mode. */}
}

export function recoverRecipe(g:Game):RecipeDraft|null{
  try{
    const text=sessionStorage.getItem(key)
    if(!text||text.length>40000||g.phase!=='planning')return null
    const draft=JSON.parse(text)
    const {tab,view,recipe,name,price,special}=draft
    if(!['menu','bakery','merch'].includes(tab)||draft.origin!==origin(g,view))return null
    if(name!==null&&(typeof name!=='string'||name.length>32))return null
    if(price!==null&&(!Number.isFinite(price)||price<.5||price>99.99||price!==Math.round(price*100)/100))return null
    const [mode,id]=view.split('/')
    const source=g.products.find(p=>p.id===id)
    if(view!=='new'&&(!source||!['copy','edit'].includes(mode)||view!==mode+'/'+id))return null
    const editing=mode==='edit'
    const reserved=g.products.filter(p=>p.special&&(!editing||p.id!==id)).length
    if(typeof special!=='boolean'||special&&reserved>=MAX_SPECIALS)return null
    const {base,temp,color,flavor,topping,pour,milk,decaf,edition}=recipe
    const item=bases.find(b=>b.id===base)
    if(!item||!item.temps.includes(temp)||typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))return null
    const category=source?.category??tab
    const group=(c:string)=>c==='merch'||c==='bakery'?c:'menu'
    if(group(item.category)!==group(category)||tab!=='menu'&&tab!==item.category)return null
    if(editing&&source&&(
      source.base!==base||source.temp!==temp||source.flavor!==flavor||source.topping!==topping||
      source.milk!==milk||source.decaf!==decaf
    ))return null
    if(!flavors.some(f=>f.id===flavor)||!(item.category==='bakery'?bakeryToppings:toppings).some(t=>t.id===topping))return null
    if(item.category==='merch'&&(flavor||topping))return null
    if(!validEdition(item.category,edition))return null
    if(pour!==undefined&&!pours.some(p=>p===pour))return null
    if(milk!==undefined&&milk!=='whole'&&milk!=='oat'||decaf!==undefined&&typeof decaf!=='boolean')return null
    // Keep automatic prices and names automatic, and recalculate all costs.
    const fields={base,temp,color,flavor,topping,pour,milk,decaf,edition,name:'',price:item.price}
    return {tab,view,recipe:fields,name,price,special}
  }catch{return null}
}
