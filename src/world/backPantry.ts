import {Matrix4} from 'three'
import type { Game } from '../sim'
import { Shop, half, pi, surfaceGrid, type Pair, type V, type Surface } from './backKit'
import { bottle, canister, jar, pothos } from './backProps'
import { carton, kraft } from './backPacking'
import { wrap } from './backSuppliers'
import { facing } from './backLevels'
import { metro } from './backAppliances'

function sack(b:Shop,p:V,espresso=false) {
  // A rounded gusset pinches toward the folded seam at the bag's top.
  const shape=surfaceGrid(16,9,(s,t)=>{
    const a=s*2*pi
    const round=(n:number)=>Math.sign(n)*Math.abs(n)**.344
    const taper=.967-.114*t+.134*Math.sin(t*pi)
    const gusset=Math.min(1,(1.04-t)*3.1)
    const ripple=Math.sin(7*a+33*t)*t*.0034
    return [.1*round(Math.sin(a))*taper+.008*t,.332*t+ripple,.064*round(Math.cos(a))*gusset+ripple]
  },(s,t)=>{
    const fold=.94+.055*Math.sin(43*s+16*t)+.04*b.rand()
    return [fold,fold,fold]
  })
  const paper:Surface=['paper',b.pick(kraft)]
  b.at(p,(b.rand()-.5)*.12,()=>{
    b.add(shape,paper)
    if(espresso)wrap(b,'beans',[0,.148,0],0,.156)
    b.box([.007,.328,0],[.183,.036,.018],paper,.005,[.174,0,0])
    b.box([.006,.333,.016],[.034,.025,.013],'rubber',.003)
    b.curve([[-.005,.338,.024],[-.003,.359,.016],[.015,.359,.016],[.017,.338,.024]],.002,'chrome',4,6)
  })
}

function cups(b:Shop,p:V,count:number) {
  // Nesting cups leave the rolled rims visible as repeated thin bands.
  const rims:Pair[]=[]
  for(let i=0;i<count;i++) {
    rims.push([.053,.015*i],[.053,.015*i+.006],[.048,.015*i+.008])
  }
  b.turned(p,rims,['paper',0xffeed4],12)
  b.cyl([p[0],p[1]+.015*(count-1)*.5+.052,p[2]],.048,.015*(count-1)+.102,
    ['paper',0xd7a673],.035,14)
}

function dispenser(b:Shop,p:V,tint:number,tag:boolean) {
  if(tag)wrap(b,'syrup',[p[0],p[1]+.099,p[2]],.053,.088,.16*Math.cos(23*p[0]))
  bottle(b,p,.049,.302,['glaze',tint],false,11)
  b.turned(p,[[.049,.01],[.052,.013],[.052,.171],[.048,.201],[.04,.214],[.019,.23],
    [.019,.287],[.024,.292],[.024,.306]],'glass',11)
  b.cyl([p[0],p[1]+.349,p[2]],.006,.089,'chrome',.005,8)
  b.cyl([p[0],p[1]+.317,p[2]],.022,.021,'chrome',.02,10)
  b.rod([p[0],p[1]+.382,p[2]],[p[0]+.014,p[1]+.393,p[2]+.029],.005,'chrome',.005,6)
}

function bulk(b:Shop,p:V,color:number,id:string,fraction:()=>number) {
  const height=()=>{
    const f=Math.max(0,Math.min(1,fraction()))
    return Math.max(.001,.046*Math.min(1,f/.25)+.327*f)
  }
  b.at(p,0,()=>{
    b.box([0,.221,0],[.289,.436,.363],'glass',.029)
    b.motion(height,(start,now)=>{
      const ratio=now/start
      return new Matrix4().makeScale(1,ratio,1).setPosition(0,.008*(1-ratio),0)
    },()=>{
      // Define a canonical mound once, even when entering with an empty
      // bin. Its rounded shoulders remain stable after the next purchase.
      const h=.046+.327*.677
      b.at([0,.008,0],0,()=>{
        b.box([0,h*.5,0],[.272,h,.342],['crumb',color],.021)
        const grain=surfaceGrid(10,11,(u,v)=>{
          const rise=.016*(u+v)+.006*b.rand()-.009*Math.sin(u*5.54+1)
          return [(u-.5)*.255,h-.006+rise,(.5-v)*.32]
        })
        b.add(grain,['crumb',color])
      },[1,height()/h,1])
    })
    const lid=b.transition(()=>b.focus?.item===id)
    b.motion(lid,(_,amount)=>new Matrix4().makeTranslation(0,.016*amount,-.152*amount),()=>{
      b.box([0,.414,0],[.299,.032,.371],['pottery',0xe5ded4],.013)
      b.box([0,.434,0],[.307,.024,.382],['pottery',0xeeeae2],.011)
      b.box([0,.446,0],[.273,.015,.339],['pottery',0xe9e2da],.007)
      b.box([0,.402,.187],[.112,.041,.014],'steel',.004)
      b.box([0,.399,.196],[.081,.017,.008],0x524b40)
    })
  })
}

function tin(b:Shop,p:V,tint:number) {
  b.at(p,0,()=>{
    b.box([0,.185,0],[.32,.362,.432],['steel',tint],.025)
    b.box([0,.354,0],[.335,.021,.45],['steel',tint],.009)
    b.box([0,.382,0],[.341,.031,.454],'steel',.012)
    b.box([0,.273,.219],[.124,.074,.011],'iron',.005)
    b.box([0,.296,.228],[.138,.023,.017],'chrome',.005)
  })
}

function wicker(b:Shop,p:V,w:number,d:number,h:number) {
  b.at(p,0,()=>{
    const straw:Surface=['crumb',0xb8833f]
    b.box([0,h*.47,0],[w-.015,h*.94,d-.015],['crumb',0x855523],.012)
    for (const side of [-1,1]) {
      const z=side*d*.489
      for(let i=0;i<13;i++) {
        const y=h*(.041+i*.074)
        const wood:Surface=['crumb',b.pick(kraft)]
        b.box([0,y,z],[w,h*.06,.016],wood,0,[0,0,.005*Math.sin(i)])
        b.box([side*w*.489,y,0],[.016,h*.059,d],wood)
      }
      for(let i=0;i<10;i++) {
        const x=(i-4)*w*.108
        b.box([x,h*.489,z],[.012,h*.911,.019],straw)
      }
    }
    b.box([0,h-.017,0],[w+.01,.038,d+.01],straw,.008)
    b.box([0,h+.003,0],[w-.035,.007,d-.035],0x593b20)
  })
}

function nearShelves(b:Shop,g?:Game) {
  const levels=[.149,.651,1.199,1.682,2.104,2.564]
  metro(b,1.91,.778,levels)
  carton(b,[-.654,.151,.073],[.437,.392,.456],true)
  tin(b,[-.207,.151,.077],0x929890)
  carton(b,[.135,.151,.098],[.304,.364,.397],true)
  wicker(b,[.472,.151,.071],.324,.432,.287)
  tin(b,[.786,.151,.082],0xb9b6a7)
  const grains:[string,number,number][]=[
    ['chips',0x542e20,716],['flour',0xf7ebcf,2975],['nuts',0xbe8851,427],
    ['sugar',0xe9d2a3,1470],['breadMix',0xdac19c,2975],['cocoa',0x824f33,517],
  ]
  for(let i=0;i<grains.length;i++) {
    const [key,color,capacity]=grains[i]
    bulk(b,[-.785+.314*i,.655,.102],color,key,()=>g?(g.inventory[key]?.qty??0)/capacity:.677)
  }
  for(let i=0;i<10;i++) {
    facing(b,g,'cups',10,i,()=>cups(b,[-.853+i*.114,1.203,.274],8+Math.floor(b.rand()*13)))
    facing(b,g,'cups',10,i+10,()=>cups(b,[-.849+i*.114,1.203,.133],14+Math.floor(b.rand()*8)))
  }
  for(let i=0;i<3;i++) {
    const x=.277+i*.014
    facing(b,g,'sesame',250/3,i,()=>{
      b.box([x,1.234+i*.071,.212],[.202,.068,.221],['paper',0xba8d5a],.008)
      b.box([x,1.235+i*.071,.325],[.091,.024,.009],0x483427)
    })
  }
  for(let k=0;k<2;k++) for(let i=0;i<4;i++) {
    facing(b,g,'syrup',187.5,k*4+i,()=>dispenser(b,[.503+i*.112,1.2,.199-k*.182],
      b.pick([0x783917,0x813f09,0x573016,0xa45110]),!!g))
  }
  for(let i=0;i<7;i++) {
    facing(b,g,'beans',1000/7,i,()=>sack(b,[-.828+i*.224,1.687,.162],!!g))
    facing(b,g,'beans',1000/7,i+7,()=>sack(b,[-.837+i*.231,1.687,-.046],!!g))
  }
  for(let i=0;i<2;i++) jar(b,[.658+.18*i,1.687,.111],.089,.289,0x4a2919,.733)
  for(let i=0;i<5;i++) jar(b,[-.82+i*.232,2.108,.121],.112,.332,0x4a2c18,.71+.054*b.rand())
  for(let i=0;i<3;i++) canister(b,[.349+i*.231,2.106,.115],.107,.279+i*.028,'steel',11)
  wicker(b,[-.59,2.565,.048],.451,.48,.257)
  wicker(b,[.386,2.565,-.011],.45,.5,.336)
  pothos(b,[-.013,2.566,.208],1.076,1.105)
  pothos(b,[.753,2.566,.201],1.108,.71)
}

function deepShelves(b:Shop,g?:Game) {
  metro(b,1.418,.777,[.149,.651,1.199,1.682,2.104,2.564])
  for(let i=0;i<3;i++) {
    const x=(i-1)*.442
    carton(b,[x,.151,.076],[.408,.383,.42],true)
    carton(b,[x,2.106,.055],[.401,.356,.376],true)
    wicker(b,[x,2.567,.018],.374,.449,.247)
    for(let j=0;j<2;j++) {
      const dx=x+(j-.5)*.203
      const key=['decaf','tea','matcha'][i]
      const pack=[250,150,100][i]
      facing(b,g,key,pack/4,j,()=>canister(b,[dx,.652,.073],.087,.196,'steel',12))
      facing(b,g,key,pack/4,j+2,()=>canister(b,[dx,.849,.073],.087,.196,'steel',12))
      const tint=b.pick([0xfdedcd,0x47291b,0xf8d08d,0xc7b085])
      facing(b,g,key,pack/2,j,()=>{
        jar(b,[dx,1.203,.095],.093,.277,g?[0x452720,0x666534,0x7fa332][i]:tint,.691)
        if(g)wrap(b,key,[dx,1.313,.095],.094,.127,.21*Math.sin(19*dx))
      })
      facing(b,g,key,pack/2,j,()=>sack(b,[dx,1.683,.134]))
    }
  }
  pothos(b,[.482,2.565,.261],1.19,1.385)
}

export function pantry(b:Shop,g?:Game) {
  for (const z of [-.05,-1.695]) {
    for(let i=0;i<5;i++) carton(b,[-2.344,i*.417,z],[.242,.411,.752],true)
  }
  b.at([-1.834,0,.039],half,()=>nearShelves(b,g))
  b.at([-1.834,0,-1.644],half,()=>deepShelves(b,g))
}
