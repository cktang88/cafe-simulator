import {createGame} from '../src/sim'
import {seasonalPhotos} from '../src/sim/seasons'
import {studio} from '../src/world/studio'
import {housePour,pours,type Pour} from '../src/sim/pours'
const g=createGame()
const patterns=new Map<string,{id:string,pour:Pour}>()
for(const p of g.products){
  const base=housePour(p)
  if(base)for(const pour of pours){
    if(pour!==base)patterns.set(p.id+'-'+pour,{id:p.id,pour})
  }
}
const canvas=document.querySelector('canvas')!
const s=studio(canvas,416)
;(window as any).catalog={
 ids:[...g.products.map(p=>p.id),'bagel-plain','bread-sesame',...patterns.keys(),...seasonalPhotos],
 async photo(id:string){
  const variant=id==='bagel-plain'||id==='bread-sesame'
  const pattern=patterns.get(id)
  const seasonal=seasonalPhotos.has(id)
  const stem=seasonal?id.slice(0,id.lastIndexOf('-')):id
  const p={...g.products.find(p=>p.id===(variant?id.split('-')[0]:pattern?.id??stem))!}
  if(seasonal)p.flavor=id.slice(stem.length+1)
  if(pattern)p.pour=pattern.pour
  if(variant)p.topping=id==='bagel-plain'?'':'sesame'
  await s.display({...p,color:'#ece3d1'}, {...g.brand,name:''})
  return canvas.toDataURL('image/png')
 }
}
