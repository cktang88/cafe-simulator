import {readable} from '../design/contrast'
import * as T from 'three'
import {money, type Brand} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {stamp} from './brand'
import {box,canvasTex,group,plane} from './build'
import type {Palette} from './interior'
import type {DisplayPlan} from './retailPlan'

export function lettering(d:InteriorDesign) {
  return d.lettering==='script' ? '"Caveat Variable", cursive' :
    d.lettering==='sans' ? '"DM Sans Variable", sans-serif' : '"Cormorant Garamond Variable", Georgia, serif'
}

// One atlas covers the price tickets facing staff, guests and the retail aisle.
// It is redrawn only if the type, price or sold-out state actually changes.
export function labels(m:Palette,brand:Brand) {
  const {design:d}=m
  const tex=canvasTex(1536,1000,()=>{})
  const paper=new T.MeshStandardMaterial({map:tex,roughness:.84,emissive:0x150b05})
  function mount(parent:T.Group,slot:number,x:number,y:number,z:number,scale=1,yaw=0,lean=-.13){
    const g=group(parent,x,y,z,yaw)
    g.rotation.order='YXZ'
    g.rotation.x=lean
    g.scale.setScalar(scale)
    box(g,m.brass,0,0,0,.149,.06,.005,.002)
    const card=plane(g,paper,0,0,.00266,.144,.056)
    card.castShadow=false
    const uv=card.geometry.getAttribute('uv')
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,(slot%3+.006+uv.getX(i)*.988)/3, (4-Math.floor(slot/3)+.015+uv.getY(i)*.97)/5)
    }
  }
  let previous=''
  function print(plan:DisplayPlan){
    const parts=[...plan.trays,...plan.shelves,plan.shirt,plan.tote]
    const signature=JSON.stringify([brand,parts.map(o=>o&&[o.product.name,o.product.price,o.product.special,!o.count])])
    if(previous===signature)return
    previous=signature
    const c=(tex.image as HTMLCanvasElement).getContext('2d')!
    parts.forEach((o,i)=>{
      c.save()
      c.translate((i%3)*512,Math.floor(i/3)*200)
      c.fillStyle=d.paper
      c.fillRect(0,0,512,200)
      c.strokeStyle=d.accent
      c.lineWidth=3
      c.strokeRect(14,14,484,172)
      if(!o) {
        stamp(c,{...brand,color:readable(d.paper,brand.color)},256,100,73)
      }else{
        c.textAlign='center'
        c.fillStyle=readable(d.paper,d.ink)
        const name=o.product.name
        const wrap=name.length>16&&name.includes(' ')
        if(wrap){
          const spaces=Array.from(name.matchAll(/ /g),s=>s.index)
          const j=spaces.sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0]
          c.font='bold 48px '+lettering(d)
          c.fillText(name.slice(0,j),256,66,441)
          c.fillText(name.slice(j+1),256,115,441)
        }else{
          c.font='bold 66px '+lettering(d)
          c.fillText(name,256,92,439)
        }
        c.fillStyle=readable(d.paper,o.count?d.ink:d.accent)
        c.font='bold 42px "DM Sans Variable", sans-serif'
        c.fillText(o.count?(o.product.special?'★  ':'')+money(o.product.price):'Sold out',256,wrap?163:153,414)
      }
      c.restore()
    })
    tex.needsUpdate=true
  }
  return {mount,print}
}

export type Labels=ReturnType<typeof labels>
