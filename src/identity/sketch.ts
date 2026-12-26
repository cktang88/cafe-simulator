import type {Brand} from '../sim'
import {validPrint} from '../sim/print'

// Unapproved artwork stays with this tab. Only the print the player signs
// off on belongs on the shopfront, in save files or in another tab.
const key='cafedays.sketch.v1'
type Sketch={
  brand:Brand
  artwork:Brand|null
  editing:boolean
  erased?:Brand['strokes']
}

function valid(b:Brand,unfinished=false) {
  if(!b||typeof b.name!=='string'||b.name.length>22||
    typeof b.color!=='string'||!/^#[\da-f]{6}$/i.test(b.color)||
    Object.keys(b).some(k=>!['name','color','logo','layout','initials','strokes'].includes(k)))return false
  // Mid-edit, the name field and the drawing pad may both be blank.
  const blank=unfinished&&b.logo==='drawing'&&b.strokes===undefined
  return validPrint({...b,name:'Draft',logo:blank?'sun':b.logo})
}

export function recoverSketch(seed:number,initial:Brand):Sketch|null {
  try{
    const text=sessionStorage.getItem(key)
    if(!text||text.length>120000)return null
    const {origin,brand,artwork,editing,erased}=JSON.parse(text)
    if(origin!==JSON.stringify([seed,initial])||!valid(brand)||typeof editing!=='boolean')return null
    if(artwork!==null&&!valid(artwork,true)||editing&&!artwork)return null
    if(erased!==undefined&&!validPrint({name:'Draft',color:'#000000',logo:'drawing',strokes:erased}))return null
    return {brand,artwork,editing,erased}
  }catch{return null}
}

export function clearSketch() {
  try{sessionStorage.removeItem(key)}catch{}
}

export function keepSketch(seed:number,initial:Brand,sketch:Sketch) {
  if(!sketch.artwork&&JSON.stringify(sketch.brand)===JSON.stringify(initial))return clearSketch()
  try{
    sessionStorage.setItem(key,JSON.stringify({origin:JSON.stringify([seed,initial]),...sketch}))
  }catch{/* The editor also works with browser storage disabled. */}
}
