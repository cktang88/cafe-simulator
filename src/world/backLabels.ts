import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ingredients } from '../sim/catalog'
import type { Game } from '../sim/types'
import { stamp } from './brand'
import { canvasTex } from './build'
import { half, type Shop, type V } from './backKit'

const cardWidth=256,cardHeight=88,columns=4,rows=6
const names:Record<string,string>={
  beans:'Espresso',decaf:'Decaf',milk:'Whole milk',oat:'Oat milk',cream:'Cream',cold:'Cold brew',
  chai:'Chai',tonic:'Tonic',egg:'Eggs',butter:'Butter',lemon:'Citrus',berries:'Berries',cups:'Cups & lids',
  matcha:'Matcha',tea:'Tea',chips:'Choc chips',nuts:'Nuts',sugar:'Cane sugar',flour:'Flour',syrup:'Syrups',cocoa:'Cocoa',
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
}

/** A single diffuse print sheet carries the dated shelf cards and shipping
 * labels. It is only redrawn after an actual lot, identity or selection change. */
export function stockLabels(b:Shop,g:Game,scope:'stock'|'cold'|'dry'|'desk'='stock'){
  const atlas=typeof document==='undefined' ? new T.Texture() :
    canvasTex(cardWidth*columns,cardHeight*rows,c=>print(c,g))
  const parts:T.PlaneGeometry[]=[]
  const card=(id:string,at:V,yaw:number,width:number)=>{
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
    for(const [i,id] of ['chips','flour','nuts','sugar','beans','cocoa'].entries())
      card(id,[-1.548,.814,.039+.785-.314*i],half,.177)
    card('cups',[-1.439,1.173,.348],half,.225)
    card('syrup',[-1.439,1.173,-.623],half,.209)
    for(const [i,id] of ['decaf','tea','matcha'].entries()){
      const z=-1.644-(i-1)*.442
      card(id,[-1.439,1.173,z],half,.203)
      for(const [x,y] of [[-1.545,.34],[-1.588,2.277]])card('',[x,y,z+.056],half,.199)
    }
    card('',[-1.529,.347,.748],half,.226)
  }
  if(scope==='stock'||scope==='desk'){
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
  b.watch(()=>JSON.stringify([g.brand,g.day,b.focus?.item,ingredients.map(i=>{
    const s=g.inventory[i.id]
    return [s.qty,s.lots[0]?.expires]
  })]),()=>{
    if(atlas.image)print((atlas.image as HTMLCanvasElement).getContext('2d')!,g,b.focus?.item)
    atlas.needsUpdate=true
  })
}
