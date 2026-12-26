// Run once from the repository root with node --import tsx tools/counterMaps.mts.
// A 3.2 m strip of the service well, 1.56 mm per texel. Red holds diffuse
// marks, green tracks uneven polish, blue marks water still on the surface.
import {createCanvas} from '@napi-rs/canvas'
import sharp from 'sharp'
import {random} from '../src/world/build'

const r=random(39204)
const w=2048,h=640
const canvas=createCanvas(w,h),c=canvas.getContext('2d')
c.fillStyle='#808000'
c.fillRect(0,0,w,h)
c.scale(640,640)
c.translate(1.94,.5)
c.lineCap='round'
const turn=2*Math.PI

// Repeated wiping wears the finish along the barista edge. Let the arcs
// feather out at either end. Most are only visible in glancing light.
for(let i=0;i<86;i++){
  const x=r()*2.8-1.82,y=r()*.44+.375
  const angle=4+r()*1.5
  const rad=r()*.56+.22
  for(let j=0;j<14;j++){
    c.globalAlpha=.022+r()*.082
    c.strokeStyle=r()>.3?'#803900':'#80d900'
    c.lineWidth=.0005+.006*r()
    c.beginPath()
    c.arc(x,y,rad+.046*r(),angle-.38*r(),angle+.27*r())
    c.stroke()
  }
}

// Fine broken lines where trays and glazed foot rings have slid.
for(let i=0;i<1330;i++){
  const x=r()*3.05-1.89,y=r()*.74-.34
  const angle=r()<.6?-.3+r()*.6:r()*turn
  const length=.004+.113*r()**4
  const dx=Math.cos(angle)*length,dy=Math.sin(angle)*length
  c.lineWidth=.00058+r()*.00084
  c.globalAlpha=.024+.17*r()
  for(const sign of [1,-1]){
    const z=y+sign*.00088
    c.beginPath();c.moveTo(x,z);c.lineTo(x+dx,z+dy)
    c.strokeStyle=sign===1?'#201700':'#ffff00'
    c.stroke()
  }
}

function drop(x:number,z:number,size:number){
  c.fillStyle='#f712ff'
  c.beginPath()
  c.ellipse(x,z,size*.85,size,r()*turn,0,turn)
  c.fill()
}

// Pitcher, mug and iced cup footprints. Each rim makes discontinuous
// contact, then shifts slightly before it is picked up again.
for(const [x,z,rad,amount] of [
  [-1.045,.275,.038,.94],[-.852,.109,.042,.39],[-.207,.005,.032,.65],
  [-.102,.169,.035,.61],[.407,-.118,.034,.29],[.454,-.092,.034,.24],
]){
  const start=r()*turn
  for(let i=0;i<52;i++){
    const a=start+(r()-.5)*4.96,b=a+.04+r()*.92
    const d=rad+(r()-.5)*.0043
    c.lineWidth=.00083+r()**4*.0039
    c.globalAlpha=amount*r()*.69
    c.strokeStyle=i%4?'#ed13fb':'#4a27af'
    c.beginPath();c.arc(x,z,d,a,b);c.stroke()
  }
  for(let i=0;i<30;i++){
    const a=r()*turn,d=rad+r()**3*.085
    c.globalAlpha=amount*r()*.81
    drop(x+d*Math.cos(a),z+d*Math.sin(a),.00072+r()**3*.0031)
  }
}
// Splash from the pitcher rinser travels back towards the machine.
for(let i=0;i<118;i++){
  c.globalAlpha=.13+r()*.63
  drop(-.681+(r()-.56)*.255,.113+r()*.215,.0008+r()**4*.0026)
}
// Quantize faint scratches below the visible threshold to keep the texture compact.
const pixels=c.getImageData(0,0,w,h).data
for(let i=0;i<pixels.length;i++)pixels[i]=Math.round(pixels[i]/4)*4
await sharp(pixels,{raw:{width:w,height:h,channels:4}}).webp({lossless:true,effort:4})
  .toFile('public/mat/counter-wear.webp')
