import * as T from 'three'
import {printColors} from '../design/contrast'
import {available,money,type Game,type Product} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {box,canvasTex,cyl,group,plane,random,shade} from './build'
import type {Palette} from './interior'
import {registerPosition,specialBoard} from './places'
import {lettering} from './retailCards'
import {boardCopy,sketch} from './storefrontSigns'

function offer(g:Game){
  for(const p of g.products){
    if(p.enabled&&p.special&&available(g,p)>0)return p
  }
}

function write(c:CanvasRenderingContext2D,g:Game,d:InteriorDesign,p?:Product){
  const {ground,ink,accent}=printColors(d)
  const chalk=d.board==='chalk'
  const hand=chalk?'"Caveat Variable", cursive':lettering(d)
  c.fillStyle=ground
  c.fillRect(0,0,576,512)
  const rand=random(118)
  if(d.board==='slats'){
    for(let i=0;i<512;i+=32){
      c.fillStyle='#29130449';c.fillRect(0,i,576,2)
      c.fillStyle='#fffffe40';c.fillRect(0,i+2,576,1)
    }
  }else{
    c.fillStyle=chalk?'#fffaf217':'#6035191c'
    for(let i=0;i<3800;i++)c.fillRect(rand()*576,rand()*512,rand()*3.3,1)
  }
  c.textAlign='center'
  c.fillStyle=ink
  c.font='700 80px '+hand
  c.save()
  c.translate(288,86)
  c.rotate(chalk?-.035:0)
  c.fillText(p?'Today’s special':g.brand.name,0,0,514)
  c.lineCap='round'
  c.lineWidth=5
  c.strokeStyle=accent
  c.beginPath();c.moveTo(-155,29);c.quadraticCurveTo(11,17,156,25);c.stroke()
  c.restore()
  c.save()
  c.translate(288,220)
  c.scale(.87,.87)
  c.translate(-256,-298)
  sketch(c,g.brand,p,accent)
  c.restore()
  c.fillStyle=ink
  c.font='700 80px '+hand
  const name=p?.name
  if(name&&name.length>16&&name.includes(' ')){
    const split=Array.from(name.matchAll(/ /g),m=>m.index)
      .sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0]
    c.font='700 59px '+hand
    c.fillText(name.slice(0,split),288,352,524)
    c.fillText(name.slice(split+1),288,402,524)
  }else c.fillText(name??'Open daily',288,382,524)
  c.font='800 58px "DM Sans Variable", sans-serif'
  c.fillStyle=accent
  c.fillText(p?money(p.price):boardCopy(g).hours,288,481,460)
}

// Both sides of the stand carry the same offer. The owner also sees the
// actual price when changing the menu without leaving the register.
export function specials(root:T.Group,m:Palette,g:Game){
  const [x,y,z]=specialBoard
  const stand=group(root,x,registerPosition[1],z,.137)
  const map=canvasTex(576,512,()=>{})
  map.name='Counter special'
  const letter=new T.MeshStandardMaterial({map,roughness:1})
  const w=.259,h=.233
  shade(stand,0,0,0,.305,.145,.78,.64)
  box(stand,m.trim,0,.009,0,.212,.018,.102,.006)
  box(stand,m.brass,0,.019,0,.197,.003,.089,.001)
  for(const sign of [-1,1]){
    const leg=.091*sign
    cyl(stand,m.brass,leg,.088,0,.005,.141,.005,12)
    cyl(stand,m.brass,leg,.024,0,.012,.009,.01,14)
    for(const edge of [-1,1]){
      const pin=cyl(stand,m.brass,.124*sign,y+.111*edge,0,.0028,.023,.0028,12)
      pin.rotation.x=Math.PI/2
    }
    plane(stand,letter,0,y,sign*.0093,w-.021,h-.021,0,sign>0?0:Math.PI)
  }
  box(stand,m.trim,0,y,0,w,h,.017,.004)
  box(stand,m.brass,0,y,0,w-.017,h-.017,.018,.001)

  let last:Product|undefined,name:string|undefined,price:number|undefined,opens:number,closes:number
  return ()=>{
    const next=offer(g)
    if(last===next&&name===next?.name&&price===next?.price&&(next||opens===g.openHour&&closes===g.closeHour))return false
    last=next;name=next?.name;price=next?.price;opens=g.openHour;closes=g.closeHour
    write((map.image as HTMLCanvasElement).getContext('2d')!,g,m.design,next)
    map.needsUpdate=true
    return true
  }
}
