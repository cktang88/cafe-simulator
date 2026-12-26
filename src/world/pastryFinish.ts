import { sesame } from './pastryBread.ts'
import * as T from 'three'
import { Dough, SurfaceMap, grain, mix, smooth, tau, tint, type V } from './pastryKit.ts'

function picks(k:Dough,top:SurfaceMap,n:number,gap:number,radius=.9,margin=0) {
  const locations:V[]=[]
  for(let i=0;i<n*9 && locations.length<n;i++) {
    const x=top.center.x+(k.rand()-.5)*top.size.x*radius
    const z=top.center.z+(k.rand()-.5)*top.size.z*radius
    const y=top.height(x,z)
    if(y<top.bounds.max.y*.48 || locations.some(p=>Math.hypot(p[0]-x,p[2]-z)<gap)) continue
    if(margin && Math.min(top.height(x-margin,z),top.height(x+margin,z),top.height(x,z+margin),top.height(x,z-margin))<0) continue
    locations.push([x,y,z])
  }
  return locations
}

function crumble(k:Dough,top:SurfaceMap,type:'nuts'|'dust'|'crumbs',color:number) {
  const crumbs=type==='crumbs', nuts=type==='nuts'
  const n = crumbs?k.count(116,33,14):nuts?k.count(63,25,16):k.count(165,37,14)
  const shape = nuts?new T.IcosahedronGeometry(1):new T.OctahedronGeometry(1)
  for(const point of picks(k,top,n,.4,.86)) {
    const r = (nuts?1.27:crumbs?.53:.17)+k.rand()**2*(nuts?2.4:crumbs?1.52:.59)
    const shade=tint(color,.39+k.rand()*.99)
    const g=shape.clone().scale(r*1.4,r*.88,r)
    k.add(crumbs?'crust':'crumb',g,shade,point,[k.rand(),k.rand()*tau,k.rand()])
  }
}

function chips(k:Dough,top:SurfaceMap,n:number) {
  for(const [x,y,z] of picks(k,top,n,11.4,.886,4.9)) {
    const r=2.79+k.rand()*2.38
    const shade = tint(0x351b14,.52+k.rand()*.89)
    const baseY=y-r*(.46+k.rand()*.55)
    const stretch=.82+k.rand()*.47
    const melt=.15+k.rand()*.26
    top.stain(x,y,z,r*1.73,0x532310,.84)
    const [dx,dz]=top.slope(x,z,r)
    k.lathe('chocolate',k.tray?[
      [r*.75,0],[r,r*.59],[r*.71,r*1.19],[0,r*1.46],
    ]:[
      [0,0],[r*.83,.07],[r,.84],[r*.97,r*.65],[r*.79,r],[r*.42,r*1.24],[0,r*1.49],
    ],k.count(13,7,5),(_px,py)=>tint(shade,.72+.45*smooth(py,0,r)),(p,a)=>{
      // Distort the shoulder, draw out the tip and flatten a little as
      // chocolate melts. The lower half sinks into the measured crust.
      p.x=p.x*stretch*(1+.12*Math.cos(3*a))+.041*p.y*p.y
      p.z=(p.z+.017*p.y*p.y)/stretch
      p.y-=melt*Math.max(0,p.y-r*.8)
      p.y+=.54*(dx*p.x+dz*p.z)-.053*p.x
    },[x,baseY,z])
  }
}

function chocolateCurls(k:Dough,top:SurfaceMap) {
  for(const [x,y,z] of picks(k,top,k.count(18,8,5),3.4,.51,9)) {
    const rotation=k.rand()*tau
    const len=5+10*k.rand(),r=1.12+1.17*k.rand()
    const shade=tint(0x5b2c1e,.6+k.rand()*.72)
    top.stain(x,y,z,7.5,0x461f0d,.64)
    const spin=(u:number,v:number):V=>{
      const angle=u*tau*1.28+.35*v
      const a=(v-.5)*len
      const outer=r*(1-.38*u)
      const b=outer*Math.sin(angle)
      return [x+a*Math.cos(rotation)+b*Math.sin(rotation),
        y+r*.69+outer*Math.cos(angle)+a*.11,z+b*Math.cos(rotation)-a*Math.sin(rotation)]
    }
    k.sheet('chocolate',k.count(17,10,6),2,spin,shade)
    k.sheet('chocolate',k.count(17,9,6),2,(u,v)=>spin(1-u,v),tint(shade,.49))
  }
}

function blueberry(k:Dough,top:SurfaceMap,at:V,baked:boolean) {
  const r=5.55+k.rand()*2.51
  const [x,y,z]=at
  const c=baked?0x2b0d25:0x253147
  top.stain(x,y,z,r*(baked?1.98:1.26),baked?0x412137:0x5c2711,baked?.99:.42)
  if(baked && k.design.base==='muffin') top.stain(x*.86,28,z*.86,16,0x4a2339,.88)
  const [dx,dz]=top.slope(x,z,r)
  const bottom=y-r*(baked?.83:.15)
  k.lathe('fruit', (k.tray?
    [[0,0],[.88,.4],[1,.97],[.73,1.47],[.33,1.65],[0,1.44]]:[
    [0,0],[.48,.06],[.82,.32],[.99,.7],[1,.92],[.91,1.23],[.68,1.55],
    [.41,1.71],[.28,1.72],[.21,1.66],[.19,1.53],[0,1.5],
  ]).map(([w,h])=>[w*r,h*r]),k.count(17,8,6),(dx,dy,dz)=>{
    const bloom=grain(dx*.3,dy*.6,dz*.34)
    return tint(c,(.48+.74*smooth(dy,0,r))*(1+bloom*.28))
  },(p,a,i)=>{
    if(i>=8 && i<=9) p.y+=r*(.14*Math.sin(5*a))
    if(baked) {
      p.x*=1+.065*Math.cos(7*a+i*.1)
      p.z*=1+.039*Math.cos(5*a+i*.6)
      p.y+=.19*(dx*p.x+dz*p.z)
    }
    p.y+=.044*p.z
    p.x+=.08*p.y
  },[x,bottom,z])
}

function strawberry(k:Dough,point:V,turn:number,size:number) {
  const [x,y,z]=point
  const rot=new T.Quaternion().setFromEuler(new T.Euler(-.56,turn,.1,'YXZ'))
  const v3=new T.Vector3()
  const shell=(u:number,v:number,cut:boolean):V=>{
    const a=u*tau
    const radius=cut?1-v:v
    const q=radius*Math.sin(a), w=radius*Math.cos(a)*(1+.054*Math.sin(4*a))
    const depth=cut?.83*(1-radius**2)+.026*Math.cos(13*a)*radius:-9.45*Math.sqrt(Math.max(0,1-radius**2))
    v3.set(w*11.55*(1-.33*q),q*16,depth).multiplyScalar(size).applyQuaternion(rot)
    return [x+v3.x,y+13.4*size+v3.y,z+v3.z]
  }
  const n=k.count(54,21,12), rows=k.count(17,8,4)
  k.sheet('fruit',n,rows,(u,v)=>shell(u,v,true),(_x,_y,_z,i)=>{
    const d=1-Math.floor(i/(n+1))/rows
    const a=(i%(n+1))*tau/n
    const pale=.53-.24*Math.cos(2*a)+.043*Math.sin(11*a)
    const ruby=mix(0xf84120,0x9c0f0d,smooth(d,.35,1))
    return tint(mix(0xffdec4,ruby,smooth(d,.05,pale)),.91+.26*Math.cos(17*a+2*d))
  })
  k.sheet('fruit',n,k.count(8,4,3),(u,v)=>shell(u,v,false),0xb91311)
  if(k.tray)return
  for(let j=0;j<k.count(25,9);j++) {
    const p=shell((j+.15)/k.count(25,9),.059+k.rand()*.071,true)
    k.ball('crumb',0xffc58d,p,[.41,.6,.23],4)
  }
}

function raspberry(k:Dough,[x,y,z]:V) {
  if(k.tray){
    k.lathe('fruit',[[0,0],[8,1],[9,6],[8,11],[5,14],[0,15]],9,
      (dx,dy,dz)=>tint(0xd31926,.87+.31*grain(dx,dy,dz)),(v,a)=>{
        const width=1+.14*Math.cos(5*a+v.y*.68)
        v.x*=width;v.z*=width
      },[x,y-1,z])
    return
  }
  for(let i=0;i<k.count(4,3);i++) {
    const level = i/k.count(4,3), width=6.8*(1-level**2)
    const count = Math.ceil(width*k.count(1.54,1.1))
    for(let j=0;j<count;j++) {
      const a=tau*(j+.5*i)/count
      const r=2.6+k.rand()*.55
      k.ball('fruit',tint(0xc51921,.48+k.rand()*.8),[x+width*Math.sin(a),y+level*13+2,z+width*Math.cos(a)],
        [r,r*1.1,r],k.count(8,5))
    }
  }
  k.ball('fruit',0xb51521,[x,y+13,z],[3,3,3],k.count(8,5))
}

function berries(k:Dough,top:SurfaceMap) {
  if(k.design.base==='tart') {
    const at=(x:number,z:number):V=>{
      const y=top.height(x,z)
      top.stain(x,y,z,14,0x803719,.73)
      return [x,y,z]
    }
    strawberry(k,at(-24,-4),-.53,1.26)
    strawberry(k,at(0,-17),.22,1.19)
    raspberry(k,at(22,11))
    raspberry(k,at(-4,24))
    raspberry(k,at(30,-7))
    for(const [x,z] of [[6,6],[-14,10],[17,-19],[-28,16],[11,25],[-8,-3],[19,-5]]) blueberry(k,top,at(x,z),false)
    return
  }
  const fruit=picks(k,top,6,15,.73,8)
  for(const [i,p] of fruit.entries()) {
    if(i===0) strawberry(k,p,-.27,.97)
    else if(i===1) raspberry(k,p)
    else blueberry(k,top,p,false)
  }
}

function pipedCream(k:Dough,at:V,r:number) {
  const [x,y,z]=at
  k.ball('cream',0xfbe8c9,[x,y+r*.41,z],[r*.86,r*.72,r*.86],k.count(19,10,6))
  k.sheet('cream',k.count(24,12,8),k.count(67,30,22),(u,v)=>{
    const angle=Math.PI+v*2.46*tau, a=-u*tau
    const ridge=1+.134*Math.cos(a*6+angle*.54)
    const width=r*(.32+.074*(1-v))*ridge*(1-v**9)*smooth(v,0,.067)
    const orbit=r*(.69-.61*v)
    const radial=orbit+width*Math.cos(a)
    return [x+radial*Math.sin(angle),y+r*(.145+1.45*v+.21*v**7)+width*Math.sin(a),
      z+radial*Math.cos(angle)]
  },(x,y,z)=>tint(0xfff5e6,.93+.071*grain(x/4,y/4,z/4)))
}

function cream(k:Dough,top:SurfaceMap,foam:boolean) {
  const r=Math.min(top.size.x,top.size.z)*(k.design.base==='bagel'?.141:.202)
  let range = picks(k,top,14,3,k.design.base==='bagel'?.79:.46,r*1.14).sort((a,b)=>b[1]-a[1])
  if(!range.length) range=picks(k,top,5,2,k.design.base==='bagel'?.82:.36,r*.66)
  if(!range.length) return
  top.stain(...range[0],r*1.45,0x623516,.48)
  if(!foam) {
    pipedCream(k,range[0],r)
    return
  }
  for(let i=0;i<Math.min(4,range.length);i++) {
    const [x,y,z]=range[i]
    const width=r*(.56+.16*k.rand())
    k.ball('cream',0xffecd0,[x,y+2,z],[width,width*.54,width*.86],k.count(20,10,6))
    if(k.detail) for(let j=0;j<18;j++) {
      const a=tau*k.rand(), d=.8*k.rand(), radius=.27+k.rand()*.6
      k.ball('icing',0xf5e9d4,[x+Math.sin(a)*d*width,y+2+width*.54*Math.sqrt(1-d*d),z+.86*width*Math.cos(a)*d],
        [radius,radius*.65,radius],5)
    }
  }
}

// Spread the sauce over the measured topography instead of running
// a rigid rod across high spots. Both edges feather into the crumb.
function ribbon(k:Dough,top:SurfaceMap,color:number,steps:number,trace:(u:number,v:number)=>[number,number],thickness:number) {
  k.sheet('icing',steps,k.count(7,4,2),(u,v)=>{
    const width=2*v-1
    const end=smooth(Math.min(u,1-u),0,.053)
    const [cx,cz]=trace(u,0)
    const [x,z]=trace(u,width*(.46+.54*end))
    const center=top.height(cx,cz),h=top.height(x,z)
    const rise=thickness*(1-width*width)*(.4+.6*end)
    return [x,(h>=0?Math.max(h,.74*h+.26*center):center)+rise-.077,z]
  },color)
}

function drizzle(k:Dough,top:SurfaceMap,c:number,r:number,count:number) {
  const steps=k.count(44,24,16)
  for(let i=0;i<count;i++) {
    const trace=(t:number,w:number):[number,number]=>{
      const v=t-.5
      const width=1+.22*Math.sin(i*17+v*9)
      const x=top.center.x+top.size.x*((i+.5)/count-.5+v*.28+.034*Math.sin(v*6+1.2*i))
      return [x+w*r*width,top.center.z+top.size.z*v]
    }
    let first=-1
    for(let j=0;j<=steps;j++) {
      const y=top.height(...trace(j/steps,0))
      if(y>=top.bounds.max.y*.34) {
        if(first<0) first=j
      } else if(first>=0) {
        const length=j-first-1
        if(length>=3) ribbon(k,top,c,length,(u,v)=>trace((first+u*length)/steps,v),r*.79)
        first=-1
      }
    }
  }
}

function glazedBun(k:Dough,top:SurfaceMap) {
  const glaze=0xffeed6
  ribbon(k,top,glaze,k.count(171,77,52),(u,v)=>{
    const d=1.5+u*44.4
    const a=d*tau/15+.46-Math.PI
    const spread=4.4+.85*Math.sin(a*2)
    return [(d-v*spread)*Math.sin(a),(d-v*spread)*Math.cos(a)]
  },2.75)
  if(k.tray)return
  for(const [a,low] of [[-.98,13],[.12,6],[.96,18],[-1.78,21],[2.12,9],[2.9,15]]) {
    const rim=(d:number,y:number):V=>[d*Math.sin(a),y,d*Math.cos(a)]
    const d=30+(a+Math.PI-.46)*15/tau
    const path:V[]=[]
    for(let i=0;i<=6;i++) {
      const p=rim(d+i*(45-d)/6,0)
      p[1]=top.height(p[0],p[2])+.96
      path.push(p)
    }
    path.push(rim(48,32.4),rim(51.14,29),rim(51.7,24),rim(low<10?48.5:50.73,low))
    k.pipe('icing',glaze,path,2.54,k.count(9,6))
    k.ball('icing',glaze,path[path.length-1],[3.22,3.8,3.23],k.count(11,6))
  }
}

function flavor(k:Dough,top:SurfaceMap,hot:boolean) {
  const {base,flavor,topping}=k.design
  if(base==='scone' || base==='muffin') crumble(k,top,'crumbs',0xebba76)
  if(flavor==='berry') {
    for(const p of picks(k,top,base==='muffin'?6:4,15,.77,6)) blueberry(k,top,p,base!=='tart')
  } else if(hot) return
  else if(flavor==='chocolate') {
    if(base==='cake') chocolateCurls(k,top)
    else if(base==='croissant' || base==='bun') drizzle(k,top,0x4f2011,1.65,6)
    else if(topping!=='chips') chips(k,top,6)
  } else if(flavor==='caramel') {
    drizzle(k,top,0xb76022,1.22,topping==='drizzle'?4:5)
  } else if(flavor==='hazelnut') {
    for(const p of picks(k,top,6,9,.68)) k.ball('crust',0x955323,p,[4.8,5.3,5.2],k.count(12,8,5))
  } else if(flavor==='rose') {
    for(const p of picks(k,top,18,4,.82)) k.ball('cream',tint(0xd45571,.78+k.rand()*.71),p,
      [2.3,.97,4.8],k.count(9,5,4),[.21,k.rand()*tau,.19])
  } else if(flavor==='citrus') {
    for(const [x,y,z] of picks(k,top,19,3,.82)) {
      const a=tau*k.rand()
      k.pipe('icing',0xf78a10,[[x,y,z],[x+Math.cos(a)*3.8,y+1.3,z+Math.sin(a)*4],
        [x+Math.cos(a+.5)*6.3,y+2,z+Math.sin(a+.5)*6]],.61,5)
    }
  } else if(flavor==='matcha' || flavor==='cinnamon' || flavor==='vanilla') {
    const color=flavor==='matcha'?0x6e8c20:flavor==='cinnamon'?0x95390f:0xfff1dc
    crumble(k,top,'dust',color)
    if(base==='croissant') drizzle(k,top,color,1.68,6)
  }
}

export function finish(k:Dough,top:SurfaceMap,hot=false) {
  flavor(k,top,hot)
  // Batters and inclusions can go in the oven. Finish with cold fruit,
  // icing and cream only after the sheet comes out.
  if(hot && !['chips','nuts','sesame'].includes(k.design.topping))return
  switch(k.design.topping) {
    case 'chips': chips(k,top,14);break
    case 'sesame': sesame(k,top);break
    case 'nuts': crumble(k,top,'nuts',0xca8a41);break
    case 'berries': berries(k,top);break
    case 'cream': case 'foam': cream(k,top,k.design.topping==='foam');break
    case 'drizzle': drizzle(k,top,0xbc5e1d,2.11,7);break
    case 'glaze':
      if(k.design.base==='bun') glazedBun(k,top)
      else drizzle(k,top,0xfff0d9,2.74,7)
  }
}
