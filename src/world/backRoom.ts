import * as T from 'three'
import { oak } from '../sim/design'
import { backLamp,dressPendants } from './backPendant'
import { Shop, half, pi, surfaceGrid, type V, type Surface } from './backKit'

const frame: Surface=['iron',0x918679]
const pipe: Surface=['iron',0xae9a86]

// Everything outside is geometry as well. Gaps in the canopy and mullions
// transmit sunlight through the actual opening in the east wall.
function maple(b:Shop) {
  b.plane([0,1,-3.4],[18,12],'sky')
  const bract=new T.PlaneGeometry()
  bract.attributes.position.setXYZ(0,0,.44,0).setXYZ(1,.33,.05,0)
    .setXYZ(2,-.34,.07,-.1).setXYZ(3,0,-.62,-.12)
  for(let i=0;i<6;i++) {
    const x=-4.5+i*.86+b.rand()*.45
    const z=-1.24-b.rand()*1.1
    const lean=(b.rand()-.5)*1.68
    for(let j=0;j<5;j++) {
      const cy=.53+j*.97+b.rand()*.44, trunk=x+lean*cy*.3
      const cx=trunk+(j%2===0?1:-1)*(.33+b.rand()*.79), cz=z+b.rand()*.45
      b.rod([trunk-.22*lean,cy-.91,z],[trunk,cy,z],.037,['fall',0x74502c],.029,5,true)
      b.rod([trunk-.12*lean,cy-.63,z],[cx,cy,cz],.018,['fall',0x896024],.004,4,true)
      for(let k=0;k<100;k++) {
        const dx=(b.rand()-.5)*1.45, dy=(b.rand()-.5)*.94, dz=b.rand()*.28
        const r=(.069+b.rand()*.141)
        const tone=b.pick([0xcb7e1f,0xad721e,0xfebb30,0xffbe39,0x9a5d14,0xe8961b,0xb6852c])
        b.add(bract,['fall',tone],[cx+dx,cy+dy,cz+dz],[b.rand()*.77,b.rand()*.85,b.rand()*pi],[r,r,r])
      }
    }
  }
}

function windowWall(b:Shop,wall:Surface) {
  // Window centered at z −1.03, local X points toward the door.
  const left=-1.47, right=3.53, w=1.27, sill=1.04, spring=2.56, rise=.72, thick=.19
  const top=(x:number)=>spring+rise*Math.sqrt(Math.max(0,1-x*x/(w*w)))
  const wallPanel=(x:number,x1:number,y:number,y1:number)=>{
    const sx=x1-x, sy=y1-y
    const geo=surfaceGrid(Math.ceil(sx/.09),Math.ceil(sy/.09),(u,v)=>[x+sx*u,y+sy*v,0])
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,(x+sx*uv.getX(i))/2,(y+sy*uv.getY(i))/2)
    b.add(geo,wall)
  }
  wallPanel(left,-w,0,3.5)
  // The prep window above the side aisle catches afternoon sun across the
  // worktop. The oven and refrigerator block the lower part of the main arch.
  const sx=1.917,ex=3.429,cap=3.146,mid=(sx+ex)*.5
  wallPanel(w,sx,0,3.5)
  wallPanel(ex,right,0,3.5)
  wallPanel(sx,ex,0,sill)
  wallPanel(sx,ex,cap,3.5)
  for(const x of [sx,ex]) b.box([x,(cap+sill)*.5,-.087],[.042,cap-sill,.196],frame)
  b.box([mid,cap,-.087],[ex-sx,.044,.196],frame)
  b.box([mid,sill-.027,-.085],[ex-sx+.09,.061,.336],'beech',.007)
  for(let i=0;i<=4;i++) b.box([sx+(ex-sx)*i/4,(cap+sill)*.5,-.14],[.024,cap-sill,.049],frame)
  for(let i=0;i<5;i++) b.box([mid,sill+(cap-sill)*i/5,-.14],[ex-sx,.024,.049],frame)
  b.plane([mid,(cap+sill)*.5,-.179],[ex-sx,cap-sill],'glass')
  wallPanel(-w,w,0,sill)
  const arch=surfaceGrid(40,6,(s,t)=>{
    const x=-w*Math.cos(s*pi), y=top(x)
    return [x,y+t*(3.5-y),0]
  })
  const uv=arch.attributes.uv, p=arch.attributes.position
  for(let i=0;i<uv.count;i++) uv.setXY(i,p.getX(i)/2,p.getY(i)/2)
  b.add(arch,wall)
  b.add(surfaceGrid(40,3,(s,t)=>[-w*Math.cos(s*pi),spring+rise*Math.sin(s*pi),-thick*(1-t)]),'plaster')
  for(const side of [-1,1]) b.plane([side*w,(spring+sill)/2,-thick/2],
    [thick,spring-sill],'plaster',-side*half,[thick/2,(spring-sill)/2])
  b.box([0,sill-.036,-.045],[w*2+.16,.08,.35],'beech',.01,0,[1,.48])
  b.box([0,sill-.112,.034],[w*2+.03,.077,.066],'wood',.005)
  b.box([0,sill+.026,-.116],[w*2,.055,.072],frame)
  const count=8
  for(let k=0;k<=count;k++) {
    const x=-w+(k/count)*w*2, end=top(x)
    b.box([x,(sill+end)/2,-.151],[k%4===0?.046:.022,end-sill+.017,.052],frame)
    b.box([x-.007,(sill+end)/2,-.121],[.012,end-sill,.011],'iron')
  }
  for(const y of [1.49,1.86,2.22,spring,2.885,3.13]) {
    const width=y<=spring?w:w*Math.sqrt(1-((y-spring)/rise)**2)
    b.box([0,y,-.145],[2*width,y===spring?.052:.021,.057],frame)
    b.box([0,y+.008,-.114],[2*width,.013,.008],'iron')
  }
  const rim=Array.from({length:29},(_,i):V=>[-w*Math.cos(i*pi/28),spring+rise*Math.sin(i*pi/28),-.15])
  b.curve(rim,.031,frame,8,36)
  b.plane([0,2.17,-.204],[w*2+.02,2.3],'glass')
  // Warm trees are beyond the masonry return and the glass.
  maple(b)
}

function fireDoor(b:Shop) {
  const house=b.design.panels!==oak.panels
  const green=house?new T.Color(b.design.panels).getHex():0x32433b
  const raised=house?new T.Color(green).lerp(new T.Color(b.design.trim),.19).getHex():0x41554c
  b.solid([0,1.1,.044],[1.1,2.2,.1])
  b.box([0,1.112,.025],[1.03,2.215,.056],green,.008)
  for(const x of [-.56,.56]) {
    b.box([x,1.16,.054],[.096,2.32,.115],'wood',.008)
    b.box([x*.926,1.11,.072],[.025,2.22,.058],['beech',0x968070])
  }
  b.box([0,2.271,.053],[1.24,.104,.115],'wood',.009)
  b.box([0,.013,.048],[1.08,.026,.167],'brass')
  for(const x of [-.205,.205]) for(const y of [.57,1.63]) {
    b.box([x,y,.051],[.374,.85,.041],raised,.009)
    b.box([x,y,.074],[.335,.808,.011],green,.004)
    b.box([x,y,.082],[.283,.757,.024],raised,.012)
  }
  b.box([-.423,1.03,.074],[.101,.312,.021],['brass',0xc79c70],.008)
  for(const y of [.899,1.157]) b.cyl([-.422,y,.086],.006,.008,'chrome',.006,10,[half,0,0])
  b.rod([-.422,1.043,.07],[-.422,1.043,.145],.032,'brass',.017,18)
  b.ball([-.422,1.043,.153],[.047,.047,.036],'brass',22)
  b.cyl([-.422,.96,.087],.014,.009,'iron',.014,16,[half,0,0])
  for(const y of [.237,1.09,2.01]) b.cyl([.51,y,.084],.013,.104,'brass',.013,10)
  b.box([.28,2.101,.081],[.309,.076,.068],frame,.008)
  b.rod([.28,2.101,.118],[.059,2.21,.24],.009,'iron')
  b.rod([.059,2.21,.24],[-.036,2.235,.107],.009,'iron')
}

function beams(b:Shop) {
  const cross=b.room==='stock'
  b.at([0,0,0],cross?half:0,()=>{
    b.plane([0,3.5,0],[5,5],['wood',0xae9072],[half,0,0],[2.5,2.5],[14,14])
    for(let i=0;i<=20;i++) {
      b.box([0,3.496,i*.25-2.5],[5,.012,.006],0x2c1a0d)
    }
    for(const x of [-2.436,-1.21,0,1.21,2.436]) {
      b.box([x,3.396,0],[.128,.202,5],'wood',.006,0,[.25,1.7])
      for(const z of [-2.35,2.35]) {
        b.box([x,3.367,z],[.14,.17,.07],'iron')
        b.cyl([x,3.28,z],.018,.017,'iron',.018,6)
      }
    }
    for(const z of [-2.438,2.438]) b.box([0,3.401,z],[5,.198,.124],'wood',.004,0,[2.3,.71])
  })
  for(const x of [-2.39,2.392,0]) {
    const r=x===0?.017:.028
    b.rod([x,3.198,-2.5],[x,3.198,2.5],r,pipe,r,10,true)
    for(const z of [-2.467,-1.1,.6,2.44]) {
      b.rod([x,3.198,z-.026],[x,3.198,z+.026],r*1.51,'iron',r*1.51,10)
      b.cyl([x,3.274,z],.008,.129,'iron',.008,6)
    }
  }
  for(const x of [-2.365,-2.256,2.391]) {
    const r=x===-2.365?.037:.016
    b.cyl([x,1.624,-2.391],r,3.248,pipe,r,10,0,true)
    for(const y of [.15,1.63,3.06]) {
      b.cyl([x,y,-2.391],r*1.4,.047,'iron',r*1.4,10)
      b.box([x,y,-2.457],[r,.015,.069],pipe)
    }
  }
}

function pendant(b:Shop,shade:boolean) {
  const lamp=backLamp(b.room,b.design)
  const bottom=shade?2.607:lamp.centre
  b.cyl([0,(3.49+bottom)/2,0],.007,3.49-bottom,'rubber',.007,9,0,true)
  b.turned([0,3.404,0],[[.008,-.001],[.036,.012],[.052,.055],[.079,.057],[.08,.086]],'brass',20)
  b.at([0,bottom,0],0,()=>{
    if (shade) {
      b.turned([0,0,0],[[.14,-.021],[.142,-.014],[.112,.009],[.067,.023],[.034,.046],[.03,.117],[.009,.119]],'brass',32)
      b.cyl([0,-.021,0],.138,.004,0xf4dcac,.14,28)
      b.ball([0,-.029,0],.047,'glow',16)
    } else {
      b.fixture(!lamp.custom,()=>{
        const globe=surfaceGrid(32,17,(u,v)=>{
          const a=2*pi*u, theta=pi*(v*.96+.011)
          const r=.178*Math.sin(theta)*(1-.069*Math.sin(theta*2))
          return [r*Math.sin(a),-.153*Math.cos(theta),r*Math.cos(a)]
        },(_,v)=>[.83+.3*v,.77+.28*v,.63+.52*v])
        b.add(globe,'glow')
        b.turned([0,0,0],[[.075,.11],[.081,.126],[.078,.135],[.058,.142],[.054,.157],[.053,.205],[.042,.215],[.011,.217]],'brass',28)
        b.ring([0,.14,0],.062,.005,['brass',0xbc8749])
        b.ring([0,.215,0],.04,.005,'brass')
        b.ring([0,.244,0],.019,.005,'brass',12,0)
      })
      const source=b.light([0,-.078,0],0xffd097,3.6*lamp.intensity,4.5)
      source.color.copy(lamp.tint)
    }
  })
}

export function buildRoom(b:Shop) {
  const kitchen=b.room==='kitchen'
  const wall:Surface=kitchen?'tile':'plaster'
  b.deck([0,0,0],[5,5],'concrete',[1.6,1.6],[68,68])
  // The doorway remains clear when walking between prep and storage.
  for(const side of [-1,1]) {
    b.plane([0,1.75,2.5*side],[5,3.5],wall,side===1?pi:0,[2.5,1.75],[63,44])
    b.box([0,.058,2.48*side],[5,.116,.034],frame,.003)
    b.box([2.48*side,.058,0],[.034,.116,5],frame,.003)
  }
  b.plane([-2.5,1.75,0],[5,3.5],wall,half,[2.5,1.75],[28,21])
  b.at([2.5,0,-1.03],-half,()=>windowWall(b,wall))
  b.at([0,0,2.5],pi,()=>{
    fireDoor(b)
    for(const side of [-1,1]) {
      b.box([side*2.476,1.75,.023],[.051,3.5,.055],'wood')
    }
    b.box([1.454,1.965,.031],[1.061,.104,.047],'wood',.006)
    for(const x of [1.03,1.45,1.86]) {
      b.curve([[x,1.98,.043],[x,1.926,.081],[x,1.924,.117],[x,1.954,.131]],.007,'brass',6,9)
    }
    const a=b.design.ink===oak.ink?0x4a5743:new T.Color(b.design.ink).getHex()
    const c=b.design.accent===oak.accent?0x967250:new T.Color(b.design.accent).getHex()
    for (const [x,color] of [[1.029,a],[1.459,c]]) {
      const bend=(u:number,v:number)=>.007*Math.sin(18*u+5*v)+.009*Math.sin(8*u+2*v)
      const bib=surfaceGrid(16,18,(u,v)=>{
        const width=.383-.175*Math.max(0,v-.677)*3.1
        return [x+width*(u-.5),.81+v*.865,.079+.047*(1-v)+bend(u,v)]
      })
      b.add(bib,['paper',color])
      b.curve([[x-.095,1.66,.085],[x,1.956,.115],[x+.095,1.66,.085]],.009,['paper',color],5,7)
      b.add(surfaceGrid(11,6,(u,v)=>[x+(u-.5)*.264,1.035+v*.129,.13+bend(.156+u*.68,.264+v*.15)]),['paper',color])
      b.rod([x-.133,1.162,.132],[x+.133,1.162,.132],.002,['paper',0xd8bb93],.002,4)
    }
    b.box([-1.384,1.579,.041],[.867,.659,.063],'beech',.009)
    b.box([-1.384,1.579,.077],[.812,.605,.014],['crumb',0x916443])
    for (const [i,x,y] of [[0,-1.597,1.591],[1,-1.367,1.511],[2,-1.158,1.625]]) {
      b.at([x,y,.091+i*.003],[0,0,.085-i*.078],()=>{
        b.box([0,0,0],[.217,.317,.003],['paper',0xffefcf])
        for(let j=0;j<10;j++) b.box([0,.11-j*.023,.003],[.17-(j%3)*.022,.002,.001],0xbca082)
        b.ball([0,.137,.004],.009,'brass',8)
      })
    }
  })
  beams(b)
  dressPendants(b.root,b.room,b.design)
  if (kitchen) {
    for(const x of [-1.108,1.108]) b.at([x,0,-1.007],0,()=>pendant(b,false))
  } else {
    b.at([0,0,-.775],0,()=>pendant(b,false))
    b.at([0,0,-1.874],0,()=>pendant(b,true))
  }
}
