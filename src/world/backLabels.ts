import {canPaint} from '../paint'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { deliveryTime, manifest, packsShort } from '../sim/deliveries'
import { ingredients } from '../sim/catalog'
import type { Game } from '../sim/types'
import type { ShelfCard } from './backView'
import { stamp } from './brand'
import { canvasTex } from './build'
import { half, type Shop, type V } from './backKit'

const cardWidth=256,cardHeight=88,columns=4,rows=8
const names:Record<string,string>={
  beans:'Espresso',decaf:'Decaf',milk:'Whole milk',oat:'Oat milk',cream:'Cream',cold:'Cold brew',
  chai:'Chai',tonic:'Tonic',egg:'Eggs',butter:'Butter',lemon:'Citrus',berries:'Berries',cups:'Cups & lids',
  breadMix:'Bread mix',sesame:'Sesame',matcha:'Matcha',tea:'Tea',chips:'Choc chips',nuts:'Nuts',sugar:'Cane sugar',flour:'Flour',syrup:'Syrups',cocoa:'Cocoa',
}

export function shelfLabel(g:Game,id:string){
  const stock=g.inventory[id]
  const item=ingredients.find(p=>p.id===id)!
  const oldest=stock.lots[0]?.expires
  const total=Number(stock.qty.toFixed(1)).toLocaleString('en-US')+' '+item.unit
  return {name:names[id],total:stock.qty>0 ? total : 'Empty',
    date:oldest ? oldest===g.day+1 ? 'Today' : 'D'+(oldest-1) : '',
    urgent:!stock.qty || oldest===g.day+1}
}

function print(c:CanvasRenderingContext2D,g:Game,selected?:string){
  const ink=new T.Color(g.brand.color).getHSL({h:0,s:0,l:0}).l>.56 ? '#1c4736' : g.brand.color
  c.clearRect(0,0,cardWidth*columns,cardHeight*rows)
  for(let i=0;i<=ingredients.length;i++){
    c.save()
    c.translate(i%columns*cardWidth,Math.floor(i/columns)*cardHeight)
    const id=ingredients[i]?.id
    const accent=id && id===selected
    c.fillStyle=accent?'#ffdf8d':'#fff5dd'
    c.fillRect(0,0,cardWidth,cardHeight)
    if(id){
      const line=shelfLabel(g,id)
      const stripe=line.urgent?'#a83420':ink
      c.fillStyle=stripe
      c.fillRect(2,0,12,cardHeight)
      c.textAlign='left'
      c.fillStyle='#251b15'
      c.font='bold 35px "DM Sans Variable", sans-serif'
      c.fillText(line.name,24,39,218)
      c.fillStyle=stripe
      c.font='bold 23px "IBM Plex Mono", monospace'
      c.fillText(line.total,25,72,131)
      c.textAlign='right'
      c.fillText(line.date,243,72,77)
    }else{
      c.strokeStyle=ink
      c.lineWidth=2
      c.strokeRect(5,5,cardWidth-10,cardHeight-10)
      if(typeof Path2D!=='undefined')stamp(c,{...g.brand,color:ink},50,44,35)
      c.fillStyle=ink
      c.font='bold 26px Georgia, serif'
      c.textAlign='center'
      c.fillText(g.brand.name,165,42,152)
      c.font='bold 14px "DM Sans Variable", sans-serif'
      c.fillText('C A F É   S U P P L Y',165,64,145)
    }
    c.restore()
  }
  // Tablet at receiving. Keep the order summary in the same diffuse atlas.
  const due=ingredients.filter(i=>packsShort(g,i)>0)
  const shortfall=due.reduce((total,i)=>total+packsShort(g,i)*i.cost,0)
  const booked=manifest(g)
  const incoming=booked.reduce((n,d)=>n+d.count,0)
  c.save()
  c.translate(0,6*cardHeight)
  c.fillStyle='#102f27'
  c.fillRect(0,0,288,176)
  c.fillStyle='#ffe1a4'
  c.font='bold 17px sans-serif'
  c.fillText('ORDERS     /     DAY '+g.day,16,27)
  c.fillStyle='#fff2db'
  c.font='bold 41px sans-serif'
  c.fillText(incoming?deliveryTime(booked[0].due):'$'+shortfall.toFixed(2),16,81,254)
  c.font='bold 18px sans-serif'
  c.fillText(incoming?incoming+(incoming===1?' pack on order':' packs on order'):due.length?due.length+' to replenish':'Shelves filled',16,110)
  c.fillStyle='#89baa0'
  c.fillRect(16,126,256,2)
  c.fillStyle='#fff1d6'
  c.font='16px sans-serif'
  c.fillText(g.autoRestock?'Morning order on':'Ordering by hand',16,155)
  c.restore()
}

/** A single diffuse print sheet carries the dated shelf cards and shipping
 * labels. It is only redrawn after an actual lot, identity or selection change. */
export function stockLabels(b:Shop,g:Game,scope:'stock'|'cold'|'dry'|'desk'='stock'){
  const atlas=!canPaint() ? new T.Texture() :
    canvasTex(cardWidth*columns,cardHeight*rows,c=>print(c,g))
  const parts:T.PlaneGeometry[]=[]
  const cards:ShelfCard[]=[]
  b.root.userData.backCards=cards
  const card=(id:string,at:V,yaw:number,width:number)=>{
    if(id)cards.push({id,position:at,width})
    const index=id ? ingredients.findIndex(i=>i.id===id) : ingredients.length
    const geo=new T.PlaneGeometry(width,width*cardHeight/cardWidth)
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++){
      const x=(index%columns+.008+uv.getX(i)*.984)/columns
      const y=(rows-1-Math.floor(index/columns)+.024+uv.getY(i)*.952)/rows
      uv.setXY(i,x,y)
    }
    geo.rotateY(yaw).translate(...at)
    parts.push(geo)
  }
  if(scope==='stock'||scope==='cold'){
    const cold=(id:string,x:number,y:number,w:number)=>card(id,[1.737,y,x-.167],-half,w)
    cold('milk',-.57,1.8,.201)
    cold('oat',-.228,1.8,.156)
    cold('cream',-.077,1.8,.127)
    cold('cold',.168,1.8,.195)
    cold('chai',.456,1.8,.162)
    cold('tonic',.688,1.8,.162)
    cold('egg',-.611,1.432,.204)
    cold('butter',-.211,1.432,.204)
    cold('lemon',-.41,1.064,.19)
    cold('berries',.41,.696,.19)
  }
  if(scope==='stock'||scope==='dry'){
    for(const [i,id] of ['chips','flour','nuts','sugar','breadMix','cocoa'].entries())
      card(id,[-1.548,.814,.039+.785-.314*i],half,.177)
    card('beans',[-1.439,1.659,.038],half,.213)
    card('cups',[-1.439,1.173,.348],half,.225)
    card('sesame',[-1.439,1.173,-.253],half,.162)
    card('syrup',[-1.439,1.173,-.623],half,.209)
    for(const [i,id] of ['decaf','tea','matcha'].entries()){
      const z=-1.644-(i-1)*.442
      card(id,[-1.439,1.173,z],half,.203)
      for(const [x,y] of [[-1.545,.34],[-1.588,2.277]])card('',[x,y,z+.056],half,.199)
    }
    card('',[-1.529,.347,.748],half,.226)
  }
  if(scope==='stock'||scope==='desk'){
    const screen=new T.PlaneGeometry(.243,.151)
    const uv=screen.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,(2+uv.getX(i)*284)/(columns*cardWidth),
      (2+uv.getY(i)*172)/(rows*cardHeight))
    screen.translate(0,0,.017).rotateX(-.425).rotateY(.138).translate(.771,1.085,-2.072)
    parts.push(screen)
    // Place the print on each actual carton face, clearing the tape seam
    // and barcode already modeled on the smaller dispatch labels.
    for(const [x,y,z,d,angle,width] of [
      [-.034,1.066,.066,.316,-.084,.204],[-.076,.381,.014,.403,-.034,.19],
      [.247,.427,.008,.368,.051,.153],[.586,.366,.006,.368,0,.201],[.579,.594,-.009,.348,.127,.19],
    ]){
      const cx=width>.16?-.057:0
      const f=d*.5+.003
      card('',[.169+x+Math.sin(angle)*f+Math.cos(angle)*cx,y,-2.128+z+Math.cos(angle)*f-Math.sin(angle)*cx],angle,width)
    }
  }
  const material=new T.MeshStandardMaterial({map:atlas,roughness:.81,emissive:0x100905})
  const labels=new T.Mesh(mergeGeometries(parts),material)
  labels.name='stock · batch cards'
  labels.userData.noBake=true
  labels.receiveShadow=true
  b.root.add(labels)
  b.watch(()=>JSON.stringify([g.brand,g.day,g.autoRestock,g.deliveries,b.focus?.item,ingredients.map(i=>{
    const s=g.inventory[i.id]
    return [s.qty,s.par,s.lots[0]?.expires]
  })]),()=>{
    if(atlas.image)print((atlas.image as HTMLCanvasElement).getContext('2d')!,g,b.focus?.item)
    atlas.needsUpdate=true
  })
}
