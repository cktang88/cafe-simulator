import {createGame} from '../src/sim'
import {studio} from '../src/world/studio'
const g=createGame()
const canvas=document.querySelector('canvas')!
const s=studio(canvas,416)
;(window as any).catalog={
 ids:[...g.products.map(p=>p.id),'bagel-plain','bread-sesame'],
 async photo(id:string){
  const variant=id==='bagel-plain'||id==='bread-sesame'
  const p={...g.products.find(p=>p.id===(variant?id.split('-')[0]:id))!}
  if(variant)p.topping=id==='bagel-plain'?'':'sesame'
  await s.display({...p,color:'#ece3d1'}, {...g.brand,name:''})
  return canvas.toDataURL('image/png')
 }
}
