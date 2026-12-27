import * as T from 'three'
import {readable} from '../design/contrast'
import type {Brand} from '../sim'
import type {Palette} from './interior'
import {trayOrder} from './retailPlan'
import {stamp} from './brand'
import {batch,batchContacts,box,canvasTex,group,lathe,line,plane,random,shade,shape} from './build'

// Reusable service supplies occupy unused bays. They carry the shop stamp
// but no price tags. None are edible or counted as retail inventory.
type Bay=(i:number)=>{x:number;y:number;z:number}
export function caseService(parent:T.Group,m:Palette,brand:Brand,tray:Bay){
  const root=group(parent)
  root.name='Pastry supplies'
  const {design:d}=m
  const ink=readable(d.paper,brand.color)
  const paper=canvasTex(512,512,c=>{
    const rand=random(734)
    c.fillStyle=d.paper
    c.fillRect(0,0,512,512)
    c.strokeStyle=d.accent
    c.lineWidth=4
    for(const i of [13,21])c.strokeRect(i,i,512-2*i,512-2*i)
    stamp(c,{...brand,color:ink},256,256,173)
    c.globalAlpha=.14
    c.fillStyle='#704012'
    for(let i=0;i<1900;i++)c.fillRect(rand()*512,rand()*512,1+rand()*4,1)
  })
  paper.name='Pastry wrap'
  const stock=new T.MeshStandardMaterial({map:paper,vertexColors:true,roughness:.81})
  function pack(parent:T.Group,x:number,y:number,z:number,w:number,h:number,b:number,tint:string,r=0){
    const o=box(parent,stock,x,y,z,w,h,b,r)
    const {position:p,uv}=o.geometry.attributes
    const color=new T.Color(tint)
    const colors=new T.BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      // Reserve the plain paper margin of the same stamp used for labels.
      uv.setXY(i,.13+uv.getX(i)*.043,.185+uv.getY(i)*.093)
      colors.setXYZ(i,color.r,color.g,color.b)
    }
    o.geometry.setAttribute('color',colors)
    return o
  }
  function seal(parent:T.Group,x:number,y:number,z:number,size:number,angle:number,across=false){
    const o=plane(parent,stock,x,y,z,size,size,across?-Math.PI/2:0,angle)
    o.geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(12).fill(1),3))
    o.castShadow=false
  }

  function carton(parent:T.Group,x:number,y:number,z:number,angle:number,light:boolean){
    const g=group(parent,x,y,z,angle)
    const tint=light?'#fffefb':'#dbac78'
    pack(g,0,.031,0,.242,.062,.175,tint,.0017)
    pack(g,0,.05,0,.244,.004,.177,'#896a50')
    pack(g,0,.061,0,.246,.021,.179,tint,.0017)
    for(const a of [-1,1]){
      pack(g,.1213*a,.026,0,.001,.043,.175,'#b4a08c')
      pack(g,-.071,.027,.0879*a,.033,.046,.001,d.accent)
      pack(g,-.071,.061,.09*a,.033,.021,.001,d.accent)
      seal(g,.016,.031,.0883*a,.041,a>0?0:Math.PI)
    }
    pack(g,-.071,.0718,0,.033,.0005,.181,d.accent)
    seal(g,.016,.0719,0,.099,0,true)
  }

  function bags(parent:T.Group,x:number,z:number,yaw:number){
    const g=group(parent,x,0,z,yaw)
    // Upright glassine sleeves in a narrow holder, with staggered mouths.
    pack(g,0,.012,0,.263,.024,.111,'#b9895f',.002)
    for(const sign of [-1,1]){
      pack(g,0,.03,sign*.051,.259,.023,.006,'#c28f56')
      pack(g,sign*.128,.031,0,.006,.027,.102,'#be8d5b')
    }
    const rand=random(307)
    for(let i=0;i<9;i++){
      const sleeve=group(g,(rand()-.5)*.01,.021,(i-4)*.009,(rand()-.5)*.019)
      const h=.139+.02*rand()
      sleeve.rotation.x=.045*(i-4)
      pack(sleeve,0,h/2,0,.219,h,.008,i%2?'#ffedd3':'#fffef8')
      pack(sleeve,0,h-.004,.004,.219,.008,.001,'#dfbea0')
      for(const sign of [-1,1])pack(sleeve,sign*.103,h*.5,0,.014,h,.009,'#e4cca9')
      if(i===0||i===8)seal(sleeve,0,.08,i?.0048:-.0048,.081,i?0:Math.PI)
    }
  }

  function plates(parent:T.Group,x:number,z:number,count:number){
    const g=group(parent,x,0,z)
    const profile:number[][]=[[0,0],[.064,0],[.081,.005],[.101,.014],[.102,.018],
      [.101,.021],[.095,.021],[.079,.01],[.065,.006],[0,.006]]
    // Only the rim of an inner plate is exposed in the stack.
    const rim=profile.slice(2,8)
    for(let i=0;i<count;i++){
      const dish=lathe(g,m.ceramic,i===0||i===count-1?profile:rim,26)
      dish.position.set(.002*Math.sin(i*2.8),.013*i,0)
    }
  }

  function tongs(parent:T.Group,x:number,z:number,angle:number){
    const g=group(parent,x,.009,z,angle)
    g.scale.z=.86
    for(const s of [-1,1]){
      // One bent steel ribbon with two scalloped jaws at the free end.
      const path=new T.PlaneGeometry(1,1,4,14)
      const {position:p,uv}=path.attributes
      for(let i=0;i<p.count;i++){
        const u=uv.getX(i)-.5,t=uv.getY(i)
        const end=Math.max(0,(t-.78)/.22)
        const w=.015+.019*Math.sin(Math.PI*.89*end)
        const curve=.017*.5*(1-Math.cos(Math.min(1,t*9)*Math.PI))
        p.setXYZ(i,s*(curve+.004*t-.006*end),s*w*u+.01*end,
          -.14+.28*t+(t===1?.002*Math.sin(u*14):0))
      }
      path.computeVertexNormals()
      shape(g,path,m.brass)
      line(g,m.brass,[[s*.0038,.008,-.136],[s*.017,.008,-.092],
        [s*.02,.008,.075],[s*.015,.018,.133]],.0012,5,8)
    }
  }

  function spare(i:number){
    const {x,y,z}=tray(i)
    const g=group(root,x,y+.0013,z)
    if(i===0||i===2||i===3){
      const angle=i===2?-.05:.068
      carton(g,0,0,0,angle,i===2)
      carton(g,-.004,.0719,.004,-.037,i!==2)
      shade(g,0,0,0,.338,.268,.78,.64)
    }else{
      const shelf=i>=3
      bags(g,.001,.113,.023)
      if(shelf){
        plates(g,.039,-.082,5)
        tongs(g,-.09,-.079,.028)
      }else plates(g,0,-.079,7)
      shade(g,0,0,.113,.344,.175,.78,.64)
      shade(g,shelf?.039:0,0,-.082,.206,.206,.78,.64)
    }
    return g
  }

  // Stock fills the case from one end. Batch the supplies from the
  // other end so the visible set is always a prefix of each material.
  // One draw per finish, even when all six bays are in use.
  const key=(o:T.Mesh)=>o.userData.contact?'shade':o.material
  const ranges=[new Map<ReturnType<typeof key>,number>()]
  for(const i of [...trayOrder].reverse()){
    const counts=new Map(ranges.at(-1))
    spare(i).traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const material=key(o)
      const n=o.geometry.index?.count??o.geometry.attributes.position.count
      counts.set(material,n+(counts.get(material)??0))
    })
    ranges.push(counts)
  }
  batch(root,true)
  batchContacts(root)
  const draws:T.Mesh[]=[]
  root.traverse(o=>{if(o instanceof T.Mesh)draws.push(o)})
  return (used:number)=>{
    const range=ranges[trayOrder.length-used]
    for(const draw of draws){
      const size=range.get(key(draw))??0
      draw.visible=size>0
      draw.geometry.setDrawRange(0,size)
    }
  }
}
