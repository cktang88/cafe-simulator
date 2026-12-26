import * as T from 'three'
import {readable} from '../design/contrast'
import type {Brand} from '../sim'
import {stamp} from './brand'
import {box,canvasTex,cyl,group,plane,random,shape} from './build'
import type {Palette} from './interior'
import {lettering} from './retailCards'

// The small cards identify bread-making techniques. Only the live glass
// case carries prices and today's quantity, including sold-out designs.
const cards={
  white:['Country','SOURDOUGH'],
  tasting:['Our bakes','Ask about today’s batch'],
  wheat:['Whole wheat','STONE MILLED'],
  baton:['Baguette','SLOW FERMENT'],
  classic:['Plain','HAND ROLLED'],
  sesame:['Sesame','KETTLE BOILED'],
  poppy:['Poppy seed','HAND ROLLED'],
  toast:['Everything','KETTLE BOILED'],
} as const
type Bread=keyof typeof cards
const labels=Object.keys(cards) as Bread[]
const tile=320

export function stationery(m:Palette,brand:Brand){
  const d=m.design
  const ink=readable(d.paper,d.ink)
  const accent=readable(d.paper,d.accent)
  const map=canvasTex(4*tile,2*tile,c=>{
    const r=random(173)
    c.fillStyle=d.paper
    c.fillRect(0,0,4*tile,2*tile)
    for(let i=0;i<24000;i++){
      c.globalAlpha=.04+r()*.06
      c.fillStyle=i%2?'#57230b':'#fffdea'
      c.fillRect(r()*tile*4,r()*tile*2,2,1)
    }
    c.globalAlpha=1
    for(const [i,key] of labels.entries()){
      c.save()
      c.translate(i%4*tile,Math.floor(i/4)*tile)
      const [name,method]=cards[key]
      c.textAlign='center'
      c.fillStyle=accent
      c.font='700 24px '+lettering(d)
      c.fillText(brand.name,160,38,254)
      c.fillRect(31,50,258,2)
      c.save()
      c.translate(160,100)
      c.rotate((r()-.5)*.075)
      c.fillStyle=ink
      c.font='700 63px '+lettering(d)
      c.fillText(name,0,14,269)
      c.restore()
      c.fillStyle=accent
      c.font='700 '+(key==='tasting'?22:17)+'px "DM Sans Variable", sans-serif'
      c.fillText(method,160,155,key==='tasting'?276:253)
      // The few available colours are the owner's chosen print inks.
      if(d.motif==='check'){
        for(let j=0;j<28;j++)c.fillRect(20+j*10,169+10*(j%2),10,10)
      }else if(d.motif==='grain'||d.motif==='botanical'){
        c.fillRect(53,177,214,2)
        for(const side of [1,-1])for(let j=-5;j<=5;j++){
          c.beginPath()
          c.ellipse(160+18*j,178+side*4,8,2.85,side*(d.motif==='grain'?.45:-.49),0,Math.PI*2)
          c.fill()
        }
      }else{
        c.fillRect(53,174,214,2)
        c.fillRect(84,180,152,1)
      }
      stamp(c,{...brand,color:readable(d.paper,brand.color)},160,254,55)
      c.restore()
    }
  })
  const paper=new T.MeshStandardMaterial({map,roughness:.88,emissive:0x120804})
  function print(g:T.Group,key:Bread,w:number,seal=false){
    const index=labels.indexOf(key)
    const face=plane(g,paper,0,0,0,w,seal?w:w*.606)
    face.castShadow=false
    const uv=face.geometry.attributes.uv
    for(let i=0;i<uv.count;i++){
      const x=seal?100+120*uv.getX(i):3+314*uv.getX(i)
      const y=seal?5+120*uv.getY(i):130+187*uv.getY(i)
      uv.setXY(i,(index%4+x/tile)/4,(1-Math.floor(index/4)+y/tile)/2)
    }
    return face
  }
  // The spring clip pinches the bottom of the card, on a brass slip stem.
  function ticket(parent:T.Group,key:Bread,x:number,y:number,z:number,height:number,width=.126,angle=.04,onRim=false){
    const g=group(parent,x,y,z)
    const half=width*.303
    const stem=height-half
    box(g,m.brass,0,stem*.5,0,.005,stem,.005)
    if(onRim)box(g,m.brass,0,.002,-.012,.011,.006,.029)
    const t=group(g,0,stem,.002)
    t.rotation.x=onRim?.058:-.12
    t.rotation.z=angle
    print(t,key,width).position.y=half-.003
    const back=print(t,key,width)
    back.position.set(0,half-.003,-.00038)
    back.rotation.y=Math.PI
    box(t,m.brass,0,0,.002,.037,.005,.009)
    cyl(t,m.brass,0,-.006,.002,.004,.031,.004,8).rotation.z=Math.PI*.5
    cyl(t,m.brass,0,-.011,.003,.007,.002,.007,9).rotation.x=Math.PI*.5
  }
  function serviceTongs(parent:T.Group){
    const tongs=group(parent,0,.0021,-.004)
    box(tongs,m.white,0,-.001,0,.071,.0018,.24)
    // Sample the napkin finely enough to catch the shadow of each arm.
    const cotton=new T.PlaneGeometry(.071,.24,14,16)
    shape(tongs,cotton,m.white).rotation.x=-Math.PI/2
    box(tongs,m.accent,-.03,.00012,0,.002,.00024,.24)
    for(const direction of [1,-1]){
      // The rolled edges pick up a highlight along the spring. The widening
      // jaw has a scalloped bite and bends inwards towards the other tip.
      const geo=new T.PlaneGeometry(1,1,26,6)
      const {position:p,uv}=geo.attributes
      for(let i=0;i<p.count;i++){
        const s=uv.getX(i),t=uv.getY(i)*Math.PI*2
        const jaw=Math.max(0,(s-.75)*4)
        const angle=Math.min(1,8*s)*Math.PI*.5
        const width=.013+.014*s-.013*jaw**4
        const bite=jaw>0?.0012*Math.cos(jaw*26)*Math.cos(t):0
        const rim=.0017*Math.sin(t)
        const x=Math.sin(angle)*(width+rim)+bite
        const z=-.087-(.014+rim)*Math.cos(angle)+Math.max(0,s-.125)*.217
        const y=(.008+.0055*Math.sin(Math.PI*jaw))*(1-Math.cos(t))
        p.setXYZ(i,direction*x,y,z)
      }
      if(direction>0){
        const idx=geo.index!
        for(let i=0;i<idx.count;i+=3){
          const a=idx.getX(i)
          idx.setX(i,idx.getX(i+1));idx.setX(i+1,a)
        }
      }
      geo.computeVertexNormals()
      shape(tongs,geo,m.brass)
    }
  }
  // Two-sided folded card at the lip of the tasting bar. Guests can see
  // why samples differ from the pastries shown with prices in the case.
  function tasting(parent:T.Group){
    serviceTongs(parent)
    const w=.232,h=w*.606,lean=.312
    const top=h*Math.cos(lean),z=.199
    const stand=group(parent,0,0,z)
    for(const sign of [-1,1]){
      const face=print(stand,'tasting',w)
      face.position.set(0,top*.5,sign*.5*h*Math.sin(lean))
      face.rotation.order='YXZ'
      face.rotation.set(-lean,sign>0?0:Math.PI,0)
      face.castShadow=true
      const back=plane(stand,m.white,face.position.x,face.position.y,face.position.z-.00038*sign,w,h)
      back.rotation.set(lean,sign>0?Math.PI:0,0,'YXZ')
    }
  }
  return {ticket,print,tasting}
}
export type Stationery=ReturnType<typeof stationery>
