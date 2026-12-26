import {guestLook} from './guestLook'

// The ticket, conversation and guest book share one portrait per visitor.
// Only known roster entries can supply a filename. Keep the old portraits
// for event-only and legacy identities that have no named sitting.
export function guestPhoto(portrait:number,name:string){
  const look=guestLook(portrait,name)
  const file=look?'neighbors/'+look.name:'portrait'+portrait
  return (import.meta.env?.BASE_URL??'/')+'people/'+file+'.webp'
}
