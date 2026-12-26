import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {canvasTex,random} from './build'

type Pattern = 'subway'|'petal'|'checker'|'diamond'|'hexagon'|'fishscale'|'fluted'
const tau=Math.PI*2

// Floor plans and elevation drawings use metres. Rotate on the physical plane
// before scaling into repeat space so a square stays square on a long counter.
export function patternMatrix(tex:T.Texture,w:number,h:number,u:number,v:number,angle=0){
  const a=angle*Math.PI/180, c=Math.cos(a),s=Math.sin(a)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.matrixAutoUpdate=false
  tex.matrix.set(c*w/u,-s*h/u,0, s*w/v,c*h/v,0, 0,0,1)
  return tex
}

export function tilework(d:InteriorDesign,pattern:Pattern,w:number,h:number,
    field=d.tile,inlay=d.contrast,angle=0,roughness=.35){
  const flutes=pattern==='fluted'
  const hex=pattern==='hexagon'
  const size=d.tileWidth*.001
  const unit=128
  const rows=hex?4:pattern==='subway'?8:4
  const width=hex?unit*3:unit*4
  const row=hex?unit*Math.sqrt(3)/2:pattern==='fishscale'||pattern==='subway'?unit*.5:unit
  const height=Math.round(rows*row)
  const grout=Math.min(20,d.joint*unit/d.tileWidth)
  const skew=pattern==='diamond'?45:0
  function draw(heightMap:boolean){
    const t=canvasTex(width,height,c=>{
      if(flutes){
        // Vertical reeds with a recessed join, in one periodic normal field.
        for(let i=0;i<16;i++){
          const x=i*32
          const gradient=c.createLinearGradient(x,0,x+32,0)
          gradient.addColorStop(0,'#362f26')
          gradient.addColorStop(.14,heightMap?'#A9A9A9':'#e2e2e2')
          gradient.addColorStop(.5,'#fff')
          gradient.addColorStop(.86,heightMap?'#A9A9A9':'#e2e2e2')
          gradient.addColorStop(1,'#362f26')
          c.fillStyle=gradient;c.fillRect(x,0,32,height)
        }
        return
      }
      c.fillStyle=heightMap?'#161616':d.grout
      c.fillRect(0,0,width,height)
      for(let j=-2;j<=rows+1;j++)for(let i=-2;i<=6;i++){
        const odd=(i+j)&1
        const x=hex?unit*.75*i:unit*(i+(pattern==='subway'||pattern==='fishscale'?(j&1)*.5:0))
        const y=row*(j+(hex?(i&1)*.5:0))
        const stamp=((i+40)%4)*rows+(j+rows)%rows
        const r=random(stamp*1541+2687)
        const color=pattern==='checker'||pattern==='diamond'?odd?inlay:field:hex&&stamp===0?inlay:field
        c.save();c.translate(x,y)
        c.beginPath()
        if(hex){
          for(let k=0;k<6;k++) c.lineTo(unit*.5*Math.cos(k*tau/6),unit*.5*Math.sin(k*tau/6))
        }else if(pattern==='fishscale'){
          c.arc(unit*.5,unit*.5,unit*.5,Math.PI,tau)
          c.lineTo(unit,unit*1.05);c.lineTo(0,unit*1.05)
        }else c.rect(0,0,unit,row)
        c.closePath()
        c.fillStyle=heightMap?'#eeeeee':color
        c.fill()
        if(!heightMap){
          c.save();c.clip()
          const gradient=c.createLinearGradient(-30,0,unit,row)
          gradient.addColorStop(0,'rgba(255,245,212,'+(.015+r()*.063)+')')
          gradient.addColorStop(1,'rgba(41,19,10,'+(.03+r()*.102)+')')
          c.fillStyle=gradient;c.fillRect(-unit,-unit,unit*3,unit*3)
          if(pattern==='petal'){
            c.fillStyle=inlay
            for(let k=0;k<4;k++){
              c.translate(unit/2,unit/2)
              c.rotate(tau*.25)
              c.translate(-unit/2,-unit/2)
              c.beginPath();c.ellipse(0,0,37,17,Math.PI/4,0,tau);c.fill()
              c.beginPath();c.ellipse(42,42,18,6.7,Math.PI/4,0,tau);c.fill()
            }
            c.beginPath();c.arc(64,64,7,0,tau);c.fill()
            c.beginPath();c.rect(0,0,unit,row)
          }
          c.restore()
        }
        c.lineJoin='round'
        for(const k of [3,1,0]){
          c.strokeStyle=heightMap?(k===3?'#bcbcbc':k===1?'#777777':'#171717'):k===0?d.grout:'rgba(29,14,7,.14)'
          c.lineWidth=grout+k*1.5
          c.stroke()
        }
        c.restore()
      }
    })
    if(heightMap)t.colorSpace=T.NoColorSpace
    t.name='tile:'+pattern+(heightMap?':relief':'')
    return patternMatrix(t,w,h,size*width/unit,size*height/unit,angle+skew)
  }
  return new T.MeshStandardMaterial({
    color:flutes?field:0xffffff,map:draw(false),bumpMap:draw(true),
    bumpScale:flutes?.009:.00135,roughness,
  })
}

export function terrazzo(d:InteriorDesign,color:string,w:number,h:number,angle=0){
  const t=canvasTex(768,768,c=>{
    const r=random(415)
    const colors=[d.grout,d.ink,d.accent,d.paper,d.contrast,d.panels]
    c.fillStyle=color;c.fillRect(0,0,768,768)
    for(let i=0;i<4400;i++){
      const x=r()*768,y=r()*768,rad=.52+9.3*r()**4
      const count=3+Math.floor(r()*5)
      const palette=colors[Math.floor(r()*colors.length)]
      c.save();c.translate(x,y);c.rotate(r()*tau);c.scale(.54+r()*.68,1)
      c.fillStyle=palette
      c.globalAlpha=.26+r()*.65
      c.beginPath()
      for(let k=0;k<count;k++){
        const a=(k+r()*.42)*tau/count,l=rad*(.6+r()*.64)
        c.lineTo(Math.cos(a)*l,Math.sin(a)*l)
      }
      c.closePath();c.fill();c.restore()
    }
  })
  return new T.MeshStandardMaterial({map:patternMatrix(t,w,h,1.4,1.4,angle),roughness:.31})
}
