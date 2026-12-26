// Authored offline so repainting the room never blocks on grain noise.
// Run from the repository root with node --import tsx tools/shelfMaps.mts.
import {createCanvas,type SKRSContext2D} from '@napi-rs/canvas'
import sharp from 'sharp'
import {random} from '../src/world/build'
import {grain} from '../src/world/pastryKit'

const {PI,sin,cos,abs,max}=Math
const tau=2*PI
const w=576,h=224

async function save(name:string,width:number,height:number,draw:(ctx:SKRSContext2D)=>void){
  const canvas=createCanvas(width,height)
  draw(canvas.getContext('2d'))
  await sharp(canvas.toBuffer('image/png')).webp({quality:92,effort:5}).toFile('public/mat/shelf-'+name+'-d.webp')
}

// Distant display samples share this texture. The crust is unwrapped along
// the ring, so the small seeds follow the dough on both faces of the torus.
await save('bagels',w,h*4,c=>{
  const r=random(317)
  const img=c.createImageData(w,h*4)
  for(let y=0;y<img.height;y++)for(let x=0;x<w;x++){
    const i=(x+y*w)*4
    const a=(y%h)/h*tau-PI*.5
    const u=x/w*tau
    const band=Math.floor(y/h)
    const freckles=grain(x*.181,y*.194,band)*.14+.18*(r()-.5)
    const skin=grain(sin(u)*2.5+cos(a),cos(u)*2.5+sin(a),.014*y)*.38+
      grain(x*.041,y*.064,band)*.19
    const heat=1.04+.71*skin+freckles-.14*abs(cos(a))-.17*(1-max(sin(a),0))
    const burnt=.17*max(.0,1.-abs((y%h)/h-.24)*20.)
    img.data[i]=(201+band*3)*heat+27
    img.data[i+1]=103*heat*heat+29-burnt*84
    img.data[i+2]=39*heat**3+10-burnt*24
    img.data[i+3]=255
  }
  c.putImageData(img,0,0)
  for(let j=1;j<4;j++) {
    const count=j===2?2732:j===3?789:498
    for(let i=0;i<count;i++){
      const x=r()*w,y=h*(j+.5+(r()-.5)*.46)
      const sesame=j===1||j===3&&r()>.54
      const l=sesame?2.5+r()*1.58:1.48+r()*1.26
      const b=sesame?.88+r()*.93:1.14+r()*.91
      const a=r()*PI
      const tint=sesame?(r()>.33?'#f4d293':'#d9ac6c'):r()<.4?'#1b2330':'#12141b'
      for(const layer of [-1,0,1]){
        c.fillStyle=layer<0?'#47180197':layer===0?tint:sesame?'#ffffff62':'#99b7cf48'
        c.beginPath()
        c.ellipse(x,y-layer*.93,l*(layer>0?.77:1),b*(layer>0?.44:1),a,0,tau)
        c.fill()
      }
    }
  }
})

// Over-under strands use a repeating relief map. At a one-metre viewing
// distance the weave is visible without a separate mesh for every fibre.
await save('willow',512,256,c=>{
  const r=random(423)
  c.fillStyle='#57351c'
  c.fillRect(0,0,512,256)
  for(let i=0;i<16;i++){
    const x=32*i+16
    const g=c.createLinearGradient(x-10,0,x+10,0)
    g.addColorStop(0,'#664426')
    g.addColorStop(.48,'#dbac72')
    g.addColorStop(1,'#76502b')
    c.fillStyle=g
    c.fillRect(x-10,0,20,256)
  }
  for(let j=0;j<16;j++)for(let i=-1;i<=8;i++){
    const x=64*i+(j%2?48:16),y=16*j+8
    const g=c.createLinearGradient(0,y-8,0,y+8)
    g.addColorStop(0,'#7c4927')
    g.addColorStop(.2,'#e7bd83')
    g.addColorStop(.38,'#f3ce94')
    g.addColorStop(.7,'#bf8752')
    g.addColorStop(1,'#744020')
    c.save()
    c.translate(x,y)
    c.globalAlpha=.82+.18*r()
    c.beginPath()
    c.moveTo(-25,-6)
    c.quadraticCurveTo(0,-9,25,-6)
    c.lineTo(24,6)
    c.quadraticCurveTo(0,8,-25,6)
    c.closePath()
    c.clip()
    c.translate(-x,-y)
    c.fillStyle=g
    c.fillRect(x-28,y-8,56,16)
    for(let s=-1;s<=1;s+=2){
      const end=c.createLinearGradient(x,0,x+s*25,0)
      end.addColorStop(0,'#66300800')
      end.addColorStop(.7,'#66300826')
      end.addColorStop(1,'#4d2c0da8')
      c.fillStyle=end
      c.fillRect(x,y-8,s*25,16)
    }
    c.fillStyle='#46170017'
    for(let k=0;k<16;k++)c.fillRect(x-29+51*r(),y-7+14*r(),14*r(),.92)
    c.restore()
  }
})
