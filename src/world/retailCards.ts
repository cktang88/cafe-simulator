import {readable} from '../design/contrast'
import * as T from 'three'
import {money, type Brand} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {stamp} from './brand'
import {box,canvasTex,cyl,group,plane} from './build'
import type {Palette} from './interior'
import type {DisplayPlan,Facing} from './retailPlan'

export function lettering(d:InteriorDesign) {
  return d.lettering==='script' ? '"Caveat Variable", cursive' :
    d.lettering==='sans' ? '"DM Sans Variable", sans-serif' : '"Cormorant Garamond Variable", Georgia, serif'
}

// One atlas covers the price tickets facing staff, guests and the retail aisle.
// It is redrawn only if the type, price or sold-out state actually changes.
export function labels(m:Palette,brand:Brand) {
  const {design:d}=m
  const rows=6
  const tex=canvasTex(1536,200*rows,()=>{})
  tex.name='Retail price tickets'
  const paper=new T.MeshStandardMaterial({map:tex,roughness:1})
  // Uncoated paper scatters the shelf light. Preserve the ink value even
  // where the low morning sun also falls directly on the tilted card.
  paper.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*.91,.52);
      #include <opaque_fragment>
    `)
  }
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
      uv.setXY(i,(slot%3+.006+uv.getX(i)*.988)/3, (rows-1-Math.floor(slot/3)+.015+uv.getY(i)*.97)/rows)
    }
    return g
  }

  // Embossed counter sign. Reuse a spare ticket in the existing atlas.
  // Two brass tacks fasten it beside the chosen item's price strip.
  function feature(parent:T.Group){
    const sign=mount(parent,13,0,1.447,.282,.65,0,0)
    sign.name='retail-spotlight'
    sign.scale.x=1.035
    for(const side of [-1,1]){
      const rivet=cyl(sign,m.brass,.066*side,0,.003,.0026,.002,.0026,12)
      rivet.rotation.x=Math.PI/2
    }
    return sign
  }
  let previous=''
  function print(plan:DisplayPlan&{stands:(Facing|null)[]}){
    const parts=[...plan.trays,...plan.shelves,plan.shirt,plan.tote,null,...plan.stands]
    const signature=JSON.stringify([brand,parts.map(o=>o&&[o.product.name,o.product.price,o.product.special,o.product.spotlight,!o.count])])
    if(previous===signature)return
    previous=signature
    const c=(tex.image as HTMLCanvasElement).getContext('2d')!
    c.save()
    c.translate(512,800)
    c.fillStyle=d.accent
    c.fillRect(0,0,512,200)
    c.fillStyle=c.strokeStyle=readable(d.accent,d.paper)
    c.lineWidth=4
    c.strokeRect(15,15,482,170)
    c.font='bold 90px '+lettering(d)
    c.textAlign='center'
    c.fillText('House pick',256,129,377)
    c.restore()
    parts.forEach((o,i)=>{
      if(i===13)return // leave the movable house pick in the atlas
      c.save()
      c.translate((i%3)*512,Math.floor(i/3)*200)
      const picked=o?.product.spotlight
      const back=picked?d.ink:d.paper,ink=picked?d.paper:d.ink
      c.fillStyle=back
      c.fillRect(0,0,512,200)
      c.strokeStyle=picked?readable(back,d.metal):d.accent
      c.lineWidth=3
      c.strokeRect(14,14,484,172)
      if(!o) {
        stamp(c,{...brand,color:readable(d.paper,brand.color)},256,100,73)
      }else{
        c.textAlign='center'
        c.fillStyle=readable(back,ink)
        const name=o.product.name
        const wrap=name.length>16&&name.includes(' ')
        if(wrap){
          const spaces=Array.from(name.matchAll(/ /g),s=>s.index)
          const j=spaces.sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0]
          c.font='700 52px '+lettering(d)
          c.fillText(name.slice(0,j),256,66,441)
          c.fillText(name.slice(j+1),256,115,441)
        }else{
          c.font='700 72px '+lettering(d)
          c.fillText(name,256,92,439)
        }
        c.fillStyle=readable(back,o.count?ink:d.accent)
        c.font='800 48px "DM Sans Variable", sans-serif'
        c.fillText(o.count?(o.product.special?'★  ':'')+money(o.product.price):'Sold out',256,wrap?163:153,414)
      }
      c.restore()
    })
    tex.needsUpdate=true
  }
  return {mount,feature,print}
}

export type Labels=ReturnType<typeof labels>
