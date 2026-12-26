import {readable} from '../design/contrast'
import * as T from 'three'
import {box,cyl,group,lathe,line,mat,plane,canvasTex,random,shape} from './build'
import type {Palette} from './interior'
import {breadDisplay,crustMaterial} from './shelfBread'
import {bagelStand} from './shelfBagels'
import {breadBaskets} from './shelfBasket'
import {wrappedLoaves} from './shelfSleeves'
import {stationery} from './shelfStationery'
import {lettering} from './retailCards'
import {packaging} from './retailPackaging'
import type {Brand} from '../sim'

// Stage a 68 cm bay. Adjacent bays have clearance at the ends for shelf pins.
// Paint the label sheet once per room so even the books share a single draw.
export const goods=['espresso','filter','mugs','tea','pots','books','paper','sacks','bread','willow','country','sleeves','bagels','tier','pitchers','plates','parcels','trays','bottles','empty'] as const
export type Goods=typeof goods[number]
const legend=['EARL GREY','OOLONG','HOUSE','DECAF','CACAO','SUGAR','CEREMONIAL','FLOUR','RYE','WHOLE WHEAT','OATS','BLEND Nº 2','GRANOLA','ROOIBOS','VANILLA','RAW HONEY']

export function shelfGoods(m:Palette,brand:Brand){
  const d=m.design
  const {roast,gift,bag}=packaging(d,brand)
  const paper=mat(d.paper,.92), print=mat(d.ink,.79), kraft=mat(0xb48151,.82), clay=mat(0x92472b,.73)
  const cork=mat(0xb5814f,.93), stone=mat(d.wall,.39), tea=mat(0x65532d,.68)
  const foil=mat(d.metal,.44,.49)
  const atlas=new T.MeshStandardMaterial({roughness:.73,map:canvasTex(1024,576,c=>{
    c.textAlign='center'
    for(let i=0;i<legend.length;i++){
      const x=i%4*256,y=Math.floor(i/4)*144
      c.fillStyle=i%3===1?d.ink:d.paper
      c.fillRect(x,y,256,144)
      c.lineWidth=3;c.strokeStyle=d.metal
      c.strokeRect(x+9,y+9,238,126)
      c.fillStyle=i%3===1?readable(d.ink,d.paper):readable(d.paper,d.ink)
      c.font='700 21px '+lettering(d)
      c.fillText(brand.name,x+128,y+46,207)
      c.font='700 34px '+lettering(d)
      c.fillText(legend[i],x+128,y+89,207)
      c.font='600 13px sans-serif'
      c.fillText('N º   '+String(1000+i*17),x+128,y+117)
    }
  })})
  function label(g:T.Group,x:number,y:number,z:number,w:number,row:number){
    const p=plane(g,atlas,x,y,z,w,w*.5625)
    const uv=p.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,(row%4+.01+uv.getX(i)*.98)/4,(3-Math.floor(row/4)+.01+uv.getY(i)*.98)/4)
  }
  function cup(g:T.Group,material:T.Material){
    lathe(g,material,[[0,0],[.028,0],[.032,.003],[.044,.043],[.045,.075],[.041,.075],[.037,.042],[.026,.011],[0,.01]],15)
    line(g,material,[[.043,.061,0],[.065,.06,0],[.068,.044,0],[.061,.03,0],[.04,.021,0]],.005,5,7)
  }
  function jug(g:T.Group,material:T.Material){
    const pot=lathe(g,material,[[0,0],[.042,0],[.064,.02],[.067,.084],[.049,.126],[.044,.162],[.048,.168],[.047,.172],[.039,.17],[.037,.13],[0,.09]],23)
    const pos=pot.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      if(pos.getY(i)>.15)pos.setX(i,pos.getX(i)-.015*Math.pow(Math.max(0,-pos.getX(i)/.048),6))
    }
    pot.geometry.computeVertexNormals()
    line(g,material,[[.042,.143,0],[.087,.146,0],[.096,.101,0],[.061,.056,0]],.008,6,11)
  }
  function flour(g:T.Group,size:number,index:number){
    g.scale.setScalar(size)
    const geo=new T.PlaneGeometry(1,1,15,7),p=geo.attributes.position
    for(let i=0;i<p.count;i++){
      const t=(p.getX(i)+.5)*2*Math.PI,v=p.getY(i)+.5
      const fold=1-.6*Math.max(0,1-Math.abs(.83-v)*4)
      const body=.94+.08*Math.sin(v*3.75)+.037*Math.sin(t*5+v*7)
      p.setXYZ(i,Math.sin(t)*.112*fold*body,.355*v,Math.cos(t)*.103*fold*body)
    }
    geo.computeVertexNormals()
    shape(g,geo,index===8?kraft:paper)
    cyl(g,foil,0,.30,0,.055,.016,.055,14)
    cyl(g,clay,0,.351,0,.068,.004,.068,14)
    label(g,0,.153,.107,.141,index)
  }
  let loaves:ReturnType<typeof breadDisplay>
  let crust:T.MeshStandardMaterial,baskets:ReturnType<typeof breadBaskets>
  const loafMaterial=()=>crust??=crustMaterial(d.shelving==='bakery'?brand:undefined)
  let labels:ReturnType<typeof stationery>
  let bagels:ReturnType<typeof bagelStand>
  function place(parent:T.Group,name:Goods,x:number,y:number,z:number,seed:number){
    if(name==='empty')return
    const r=random(seed*143+462)
    const g=group(parent,x,y,z)
    const materials=[m.ceramic,m.panels,stone,m.accent,m.ceramic,clay,print]
    const glazes=[m.ceramic,m.panels,stone,m.ceramic]
    const glaze=(i:number)=>glazes[(seed+i)%glazes.length]
    const turn=()=>r()*.35-.175
    if(name==='espresso'||name==='filter'){
      for(let i=0;i<4;i++)roast(g,(i-1.5)*.152,0,turn()*.114,turn(),.227+.041*r(),name==='filter')
    }else if(name==='tea'||name==='bottles'){
      const tall=name==='bottles'
      for(let i=0;i<4;i++){
        const jar=group(g,(i-1.5)*.154,0,turn()*.19,turn())
        const h=(tall?.192:.135)+r()*.092
        const color=tall?(i%2?tea:clay):glaze(i)
        lathe(jar,color,[[0,0],[.059,0],[.063,.011],[.063,h-.018],[.06,h],[tall?.032:.054,h+.015],[tall?.029:.054,h+.055],[0,h+.055]],16)
        cyl(jar,tall?cork:foil,0,h+.049,0,tall?.031:.059,.028,tall?.034:.059,16)
        label(jar,0,h*.5,.0635,.088,(i+seed)%16)
      }
    }else if(name==='mugs'){
      for(let i=0;i<4;i++){
        const stack=group(g,(i-1.5)*.147,0,turn()*.22)
        const count=1+(i+seed)%3
        for(let j=0;j<count;j++)cup(group(stack,0,.071*j,0,turn()+.47*(i%2?1:-1)),glaze(i))
      }
    }else if(name==='pots'){
      for(let i=0;i<3;i++){
        const pot=group(g,(i-1)*.208,0,turn()*.13)
        pot.scale.y=i===1?1.36:.75+r()*.41
        lathe(pot,glaze(i),[[0,0],[.058,0],[.085,.028],[.09,.109],[.073,.148],[.046,.173],[.041,.224],[.046,.227],[.046,.234],[.036,.234],[.034,.204],[0,.18]],18)
        cyl(pot,foil,0,.189,0,.044,.008,.044,18)
      }
    }else if(name==='pitchers'){
      for(let i=0;i<3;i++)jug(group(g,(i-1)*.192,0,turn()*.19,.58+turn()),glaze(i))
    }else if(name==='plates'){
      for(let i=-1;i<=1;i++){
        const pile=group(g,i*.21,0,turn()*.15)
        const count=4+(i+seed)%4
        for(let j=0;j<count;j++){
          const plate=group(pile,turn()*.009,j*.015,turn()*.01)
          lathe(plate,glaze(i+2),[[0,0],[.057,0],[.093,.013],[.096,.02],[.087,.02],[.06,.01],[0,.01]],14)
        }
        if(i===1)cup(group(pile,0,.015*(count-1)+.01,0,.61),glaze(1))
      }
    }else if(name==='books'){
      let x=-.279
      for(let i=0;i<9;i++){
        const w=.029+r()*.023,h=.205+r()*.104
        const cover=materials[(i+seed)%materials.length]
        const spine=group(g,x,0,.002+r()*.03)
        if(i===8){spine.position.x+=.055;spine.rotation.z=.192;spine.position.y=.004}
        box(spine,cover,0,h/2,0,w,h,.162)
        box(spine,paper,0,h-.006,0,w-.006,.01,.148)
        for(const k of [.044,h-.044,h-.05])box(spine,foil,0,k,.0815,w*.98,.003,.002)
        box(spine,paper,0,h*.576,.0815,w*.36,h*.25,.002)
        x+=w*.5+.027
      }
      jug(group(g,.202,0,0,.35),glaze(0))
    }else if(name==='sacks'){
      for(let i=-1;i<=1;i++)flour(group(g,i*.213,0,turn()*.2,turn()),i===0?.945:.81,8+i)
    }else if(name==='bread'){
      loaves??=breadDisplay(m,loafMaterial())
      loaves(g,seed%2===0,seed)
    }else if(name==='sleeves'){
      wrappedLoaves(g,seed,loafMaterial(),kraft,labels??=stationery(m,brand))
    }else if(name==='willow'||name==='country'){
      baskets??=breadBaskets(loafMaterial(),labels??=stationery(m,brand))
      baskets(g,seed,name==='country')
    }else if(name==='bagels'||name==='tier'){
      bagels??=bagelStand(m,labels??=stationery(m,brand))
      bagels(g,seed,name==='tier')
    }else if(name==='trays'){
      for(let j=0;j<4;j++){
        const tray=group(g,turn()*.035,j*.045,0,turn()*.38)
        box(tray,m.wood,0,.008,0,.547,.015,.223)
        for(const i of [-1,1]){
          box(tray,m.trim,i*.271,.022,0,.011,.044,.235)
          box(tray,m.wood,0,.023,i*.111,.533,.03,.011)
          box(tray,foil,i*.199,.023,.119,.011,.014,.006)
        }
      }
    }else if(name==='paper'){
      for(let i=-1;i<=1;i++)bag(g,i*.207,0,turn()*.14,.548)
    }else if(name==='parcels'){
      for(let i=-1;i<=1;i++)for(let j=0;j<2-(i===1?1:0);j++)gift(g,i*.208+turn()*.028,j*.122,turn()*.15,1,!!((i+j)%2))
    }
  }
  return Object.assign(place,{tasting:(g:T.Group)=>(labels??=stationery(m,brand)).tasting(g)})
}
