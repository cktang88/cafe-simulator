import {customerPortrait,neighborhoodIndex,portraitRoster} from './sim/customers'

const roster=portraitRoster()

// A surname initial selects a different sitter on the same base rig.
// Keep their facial features, glasses and garment styles together even
// when the fabric comes from a new dye lot.
export function guestLook(portrait:number,name:string){
  if(customerPortrait(name)!==portrait)return
  const index=neighborhoodIndex(name)
  if(index===undefined)return {name,block:0} // Quoted group order
  const block=Math.floor(index/12)
  const slot=(index+block*7)%12
  return {name:roster[portrait*12+slot].name,slot,block}
}
