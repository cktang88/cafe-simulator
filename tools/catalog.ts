import {createGame} from '../src/sim'
import {studio} from '../src/world/studio'
const g=createGame()
const canvas=document.querySelector('canvas')!
const s=studio(canvas,416)
;(window as any).catalog={
 ids:g.products.map(p=>p.id),
 async photo(id:string){
  const p=g.products.find(p=>p.id===id)!
  await s.display({...p,color:'#ece3d1'}, {...g.brand,name:''})
  return canvas.toDataURL('image/png')
 }
}
