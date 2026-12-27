import {readable} from '../design/contrast'
import * as T from 'three'
import type {Brand} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {box,canvasTex,group,line,mat,plane,random,shape} from './build'
import {counterRoast} from './retailRoast'
import {stamp} from './brand'
import {lettering} from './retailCards'

function border(c:CanvasRenderingContext2D,d:InteriorDesign){
  c.save()
  c.strokeStyle=c.fillStyle=d.accent
  c.lineWidth=4
  c.strokeRect(13,13,486,486)
  c.strokeRect(22,22,468,468)
  for(const side of [1,-1]){
    c.translate(256,256)
    c.rotate(Math.PI)
    c.translate(-256,-256)
    if(d.motif==='check') {
      for(let i=0;i<35;i++)c.fillRect(29+i*13,30+(i%2)*13,13,13)
    }else if(d.motif==='grain'){
      for(let i=0;i<6;i++){
        c.beginPath()
        c.moveTo(35,43+i*6)
        c.bezierCurveTo(245,88-i*8,234,22+i*13,475,39+i*6)
        c.stroke()
      }
    }else if(d.motif==='botanical'){
      for(let i=-5;i<=5;i++)for(const sign of [-1,1]){
        c.beginPath()
        c.ellipse(256+39*i,52+sign*8,16,5,sign*.44*side,0,Math.PI*2)
        c.fill()
      }
    }else{
      c.fillRect(47,45,171,3)
      c.fillRect(294,45,171,3)
      for(const i of [-1,0,1]){
        c.beginPath()
        c.arc(256+15*i,46,i?3:6,0,Math.PI*2)
        c.fill()
      }
    }
  }
  c.restore()
}

export function print(d:InteriorDesign,brand:Brand,kind:'logo'|'coffee'|'poster'){
  const map=canvasTex(512,512,c=>{
    c.fillStyle=d.paper
    c.fillRect(0,0,512,512)
    border(c,d)
    const coffee=kind==='coffee'
    stamp(c,{...brand,color:readable(d.paper,brand.color)},256,coffee?186:kind==='poster'?192:256,
      coffee?119:kind==='poster'?115:168)
    if(kind!=='logo'){
      c.textAlign='center'
      c.fillStyle=readable(d.paper,d.ink)
      if(coffee){
        c.fillRect(29,298,454,134)
        c.fillStyle=readable(readable(d.paper,d.ink),d.paper)
      }
      c.font='bold '+(coffee?70:57)+'px '+lettering(d)
      c.fillText(coffee?'House roast':brand.name,256,coffee?366:367,410)
      c.font='bold '+(coffee?25:20)+'px "DM Sans Variable", sans-serif'
      c.fillText(coffee?'W H O L E   B E A N    /    2 5 0 g':'C O F F E E     &     B A K E S',256,coffee?407:416)
    }
    const rand=random(32)
    c.fillStyle='#734b29'
    c.globalAlpha=.061
    for(let i=0;i<12400;i++)c.fillRect(rand()*512,rand()*512,1+rand(),1)
  })
  return new T.MeshStandardMaterial({map,roughness:.86})
}

// Product purchases occupy the rack. Empty bays hold reusable packing supplies
// and shop artwork so an empty bottle or mug never masquerades as stock.
export function packaging(d:InteriorDesign,brand:Brand) {
  const kraft=mat(0xb67d4c,.86), seam=mat(0x735231,.91)
  const paper=mat(d.paper,.86), foil=mat(d.metal,.42,.49), ink=mat(d.ink,.75)
  const bagLabel=print(d,brand,'coffee'), sticker=print(d,brand,'logo')

  // The side gussets taper to the pinched seal. The top is turned down once
  // over a metal strip. The wrinkles are anchored at both folded ends.
  function roast(parent:T.Group,x:number,y:number,z:number,yaw=0,height=.246,light=false){
    const bag=group(parent,x,y,z,yaw)
    bag.scale.y=height/.246
    const surface=light?paper:kraft
    const shapeData=new T.PlaneGeometry(1,1,18,6)
    const p=shapeData.attributes.position
    for(let i=0;i<p.count;i++){
      const a=(p.getX(i)+.5)*Math.PI*2, v=p.getY(i)+.5
      const round=(x:number)=>Math.sign(x)*Math.abs(x)**.42
      const crease=.0019*Math.sin(6*a+9*v)*Math.sin(v*Math.PI)
      const pinch=1-.89*Math.max(0,(v-.631)/.369)
      p.setXYZ(i,round(Math.sin(a))*(.063+.004*v)+crease,.221*v,round(Math.cos(a))*.042*pinch+crease)
    }
    shapeData.computeVertexNormals()
    shape(bag,shapeData,surface)
    box(bag,surface,0,.228,0,.138,.032,.017,.004)
    box(bag,foil,0,.224,.011,.108,.008,.006)
    plane(bag,bagLabel,0,.093,.045,.101,.102)
  }
  function bag(parent:T.Group,x:number,y:number,z:number,size=1){
    const g=group(parent,x,y,z)
    g.scale.setScalar(size)
    for(const sign of [-1,1]){
      box(g,kraft,0,.176,sign*.061,.328,.352,.004)
      box(g,seam,sign*.162,.175,0,.004,.35,.12)
      const a=sign*.062
      line(g,ink,[[-.083,.323,a],[-.084,.435,a],[-.018,.508,sign*.015],[.024,.509,sign*.017],[.084,.435,a],[.083,.323,a]],.0043,5,14)
      box(g,paper,0,.33,sign*.063,.312,.034,.003)
    }
    plane(g,sticker,0,.174,.06341,.215,.215)
  }
  function gift(parent:T.Group,x:number,y:number,z:number,size=1,light=false) {
    const g=group(parent,x,y,z)
    g.scale.setScalar(size)
    const base=light?paper:ink
    box(g,base,0,.049,0,.181,.096,.151,.003)
    box(g,base,0,.106,0,.19,.029,.157,.003)
    box(g,foil,-.055,.061,0,.018,.124,.16)
    plane(g,sticker,.019,.051,.076,.065,.065)
  }

  function printStand(parent:T.Group){
    const g=group(parent,-.713,2.058,.066)
    box(g,ink,0,0,0,.643,.625,.031,.005)
    box(g,foil,0,0,.018,.629,.611,.007)
    plane(g,print(d,brand,'poster'),0,0,.022,.614,.596)
    for(const i of [-1,0,1]){
      gift(parent,-.723+.205*i,1.461,.152,1.02,i!==0)
      gift(parent,-.723+.205*i,1.586,.151,1.017,i===0)
    }
  }
  function supply(parent:T.Group,i:number,x:number,y:number){
    if(i===0||i===3){
      for(let j=-1;j<=1;j++){
        gift(parent,x+j*.213,y,.158,1.034,j===0)
        gift(parent,x+j*.213+.003,y+.128,.149,1.013,j!==0)
      }
    }else{
      for(let j=-1;j<=1;j++)bag(parent,x+j*.193,y,.146,.521)
    }
  }
  return {roast,counterRoast:counterRoast(bagLabel,foil,seam,paper,kraft),bag,gift,printStand,supply}
}
