import {preferenceRoll,cents} from './common'
import {bases} from './catalog'
import {drinkStation,timeFactor} from './equipment'
import {freeQty,merge} from './inventory'
import type {CompanionCup,Game,Order,Product,Visit} from './types'

// The lead request lives on the ticket for compatibility with older saves,
// owner prep and the guest book. Later requests belong to their own line.
export function lineRequest(order:Pick<Order,'modifier'|'items'>,i:number){
  return i===0?order.modifier:order.items[i].modifier??''
}

export function upcharge(modifier:string){
  return modifier==='Oat milk'?.75:modifier==='Extra shot'?1:0
}

export function accepts(p:Product,modifier:string){
  const a=p.ingredients
  switch(modifier){
    case 'Decaf': case 'Extra shot':return !!a.beans
    case 'Oat milk':return !!a.milk
    case 'Extra hot':return !!a.milk&&p.temp==='hot'
    case 'Half sweet':return !!a.syrup
    case 'Light ice':return p.temp==='iced'
    default:return modifier===''
  }
}

// Change the recipe for this line before adding it to the round. Decaf
// in one guest's cup must never replace a neighbour's regular espresso.
export function portionsFor(p:Product,modifier:string,n=1){
  const a=merge({},p.ingredients,n)
  switch(modifier){
    case 'Oat milk': a.oat=a.milk;delete a.milk;break
    case 'Decaf': a.decaf=a.beans;delete a.beans;break
    case 'Extra shot': a.beans+=9*n;break
    case 'Half sweet': a.syrup=Math.ceil(a.syrup/2);break
  }
  return a
}

type Cup={product:Product; modifier:string}
type Line=Cup & {qty:number}
const forFamily=(p:Product)=>['lemonade','smoothie','herbal-tea','cocoa'].includes(p.base)

// Use the same preference on later visits. Keep separate draws for the
// choice of drink, strength and milk; no change to the next walk-in.
function friendRequest(customer:string,member:number,p:Product){
  const r=preferenceRoll(customer,1459+member)
  if(r<.11&&p.ingredients.beans)return 'Decaf'
  if(r<.27&&p.ingredients.milk)return 'Oat milk'
  if(r>.92&&p.ingredients.beans)return 'Extra shot'
  if(r>.82&&p.temp==='iced')return 'Light ice'
  if(r>.78&&p.ingredients.syrup)return 'Half sweet'
  if(r>.73&&p.temp==='hot'&&p.ingredients.milk)return 'Extra hot'
  return ''
}

// A single-person order never reaches this path. No phantom reservations
// are visible to other tickets while a group is still deciding.
export function chooseRound(g:Game,customer:string,persona:string,lead:Cup,party:number,
  options:Product[],weight:(p:Product)=>number,usual?:Visit):Line[] {
  const same=()=>[{...lead,qty:party}]
  if(party===1)return same()
  // "Two of my usual" stays a standing request. If a friend changes a
  // drink, remember that new combination on the next visit as well.
  const roll=(salt:number)=>preferenceRoll(customer,salt+g.day*13)
  const family=persona==='Family'
  const repeat=usual&&usual.party===party
  const together=repeat&&!usual.round||(!repeat&&!family&&roll(1155)<(persona==='Office run'?.23:.31))
  const stock:Record<string,number>={}
  const left=(id:string)=>stock[id]??=freeQty(g,id)
  const lines:Line[]=[]
  function canMake({product,modifier}:Cup,take=false){
    const existing=lines.find(c=>c.product===product&&c.modifier===modifier)
    const amounts=portionsFor(product,modifier)
    // Rounding an odd syrup dose happens once per batch.
    if(modifier==='Half sweet'&&existing&&existing.qty%2&&product.ingredients.syrup%2)amounts.syrup--
    if(Object.entries(amounts).some(([id,n])=>left(id)+1e-7<n))return false
    if(take){
      for(const [id,n] of Object.entries(amounts))stock[id]-=n
      if(existing)existing.qty++
      else lines.push({product,modifier,qty:1})
    }
    return true
  }
  if(!canMake(lead,true))return []
  for(let member=1;member<party;member++){
    const previous=repeat?usual.round?.[member-1]:undefined
    const known=previous&&options.find(p=>p.id===previous.favorite)
    if(previous&&known&&accepts(known,previous.modifier)&&canMake({product:known,modifier:previous.modifier},true))continue
    if(together&&canMake(lead,true))continue
    const childChoice=family&&member===party-1
    const cups:Cup[]=[]
    for(const product of options){
      const a=product.ingredients
      let modifier=friendRequest(customer,member,product)
      // An unavailable decaf or oat usual is not permission to swap in
      // caffeine or dairy. A non-coffee or milk-free alternative is fine.
      if(previous?.modifier==='Decaf'){
        if(a.cold||a.chai||a.matcha||a.tea&&product.base!=='herbal-tea')continue
        if(a.beans)modifier='Decaf'
      }
      if(previous?.modifier==='Oat milk'&&a.milk)modifier='Oat milk'
      if(childChoice&&modifier==='Extra hot')modifier=''
      if(canMake({product,modifier}))cups.push({product,modifier})
      else if(modifier&&modifier!=='Oat milk'&&modifier!=='Decaf'&&canMake({product,modifier:''}))
        cups.push({product,modifier:''})
    }
    const familyMenu=childChoice?cups.filter(c=>forFamily(c.product)):[]
    const menu=familyMenu.length?familyMenu:cups
    if(!menu.length)break
    const weights=menu.map(({product,modifier})=>{
      const first=lines.some(c=>c.product===product&&c.modifier===modifier)
      const personal=preferenceRoll(customer+'/'+product.id,1158+member)
      return weight(product)*(.2+personal*personal*3)*(first?.21:1)
    })
    let pick=roll(1187+member)*weights.reduce((a,b)=>a+b,0)
    const choice=menu.find((_,i)=>(pick-=weights[i])<0)??menu[0]
    canMake(choice,true)
  }
  if(!repeat&&lines.reduce((n,c)=>n+c.qty,0)<party&&
     Object.entries(portionsFor(lead.product,lead.modifier,party)).every(([id,n])=>freeQty(g,id)>=n))return same()
  return lines
}

export function recordRound(g:Game,o:Order):CompanionCup[]|undefined{
  if(o.items[0].qty===o.party)return
  const result:CompanionCup[]=[]
  for(const [i,item] of o.items.entries()){
    const p=g.products.find(p=>p.id===item.productId)
    if(!p?.temp)break
    for(let j=i?0:1;j<item.qty;j++){
      result.push({favorite:p.id,itemName:item.name,base:p.base,temp:p.temp,modifier:lineRequest(o,i),
        ...(p.ingredients.oat&&!p.ingredients.cream?{oat:true}:{}),
        ...(p.ingredients.decaf&&!p.ingredients.matcha?{decaf:true}:{}),
      })
    }
  }
  return result
}

export function drinkMinutes(g:Game,p:Product,qty:number,modifier:string){
  const base=bases.find(b=>b.id===p.base)!
  return ((base.minutes+(p.topping?.35:0))*(1+(qty-1)*.65)+(modifier==='Extra shot'?.7:0))*timeFactor(g,drinkStation(p))
}

// Brew different drinks at their own station pace. Cups in the same
// recipe batch still share the setup time. Packing stays at the till.
export function groupMinutes(g:Game,o:Order,tuned?:Pick<NonNullable<Game['today']['tasting']>,'espresso'|'prep'>){
  let minutes=0
  for(const [i,item] of o.items.entries()){
    const product=g.products.find(p=>p.id===item.productId)!
    const modifier=lineRequest(o,i)
    const practiced=!modifier&&tuned?.[drinkStation(product)]===product.id
    if(product.temp)minutes+=drinkMinutes(g,product,item.qty,modifier)*(practiced?.90:1)
    else minutes+=.8+.4*item.qty
  }
  return cents(minutes*g.delay)
}
