import type {InteriorDesign} from '../sim/design'

// Design pigments are validated sRGB hex. Adjust the impression only, never
// mutate the chosen swatch or use corrected colors to calculate design charges.
function luminance(hex:string){
  const channel=(n:number)=>{
    const v=parseInt(hex.slice(n,n+2),16)/255
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
  }
  return .2126*channel(1)+.7152*channel(3)+.0722*channel(5)
}
export function contrast(background:string,ink:string){
  const a=luminance(background),b=luminance(ink)
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
}
export function readable(background:string,preferred:string){
  if(contrast(background,preferred)>=4.5)return preferred
  const options=luminance(background)>.179?['#161814','#000000']:['#fff4d7','#ffffff']
  return options.find(c=>contrast(background,c)>=4.5)??'#000000'
}
export function printColors(d:Pick<InteriorDesign,'board'|'paper'|'ink'|'metal'|'accent'>){
  const chalk=d.board==='chalk'
  const ground=chalk?d.ink:d.paper
  const desired=chalk?d.paper:d.ink
  const ink=readable(ground,desired)
  const accent=readable(ground,chalk?d.metal:d.accent)
  return {ground,ink,accent,adjusted:ink!==desired}
}
