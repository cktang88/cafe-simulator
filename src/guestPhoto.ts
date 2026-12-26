// The ticket, conversation and guest book share one portrait per visitor.
export function guestPhoto(portrait:number,_name:string){
  return (import.meta.env?.BASE_URL??'/')+'people/portrait'+portrait+'.webp'
}
