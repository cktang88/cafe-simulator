import * as T from 'three'
import {batch,box,cyl,group,plane,texture,type Point} from './build'
import {StreetMesh} from './streetMesh'
import type {Palette} from './interior'
import {paneGlass} from './windowGlass'

// Metres in the doorway’s frame. The outside face is toward the street (−Z).
const pivot=.914, width=.906, low=.034, high=2.793, bolt=.809
const rail=.258, bottom=low+rail, top=high-rail, bar=1.87, halfBar=.025
const stile=.108, edge=width/2-stile

// The stops, header, fixed pivot shoes and approach sensor stay attached
// to the transom. They batch with the unbaked window and lighting details.
export function doorStops(parent:T.Group,m:Palette){
  const frame=group(parent,0,0,-8)
  for(const side of [-1,1]){
    // A deep rebate covers the slit at the edge of the existing jamb.
    // The exposed return is splayed, as on the window casings. A square
    // return here would catch the full sun in a closed door's shadow.
    const stop=box(frame,m.trim,side*.988,1.422,.061,.19,2.812,.04)
    const p=stop.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      if(p.getX(i)*side<0&&p.getZ(i)>0)p.setX(i,p.getX(i)+.035*side)
    }
    stop.geometry.computeVertexNormals()
    box(frame,m.iron,side*.91,1.413,.038,.023,2.778,.006)
    const trim=box(frame,m.trim,side*.945,1.413,.087,.033,2.778,.018)
    const q=trim.geometry.attributes.position
    for(let i=0;i<q.count;i++)if(q.getZ(i)>0)q.setX(i,q.getX(i)*.34)
    trim.geometry.computeVertexNormals()
    for(const y of [.033,2.797]){
      box(frame,m.iron,side*.904,y,0,.093,.015,.082)
      cyl(frame,m.brass,side*pivot,y,0,.016,.012,.016,10)
    }
    box(frame,m.iron,side*.464,2.831,.128,.922,.082,.05,.006)
    box(frame,m.brass,side*.464,2.797,.154,.913,.004,.004)
  }
  box(frame,m.trim,0,2.818,.083,1.89,.083,.062)
  box(frame,m.iron,0,2.786,.06,1.83,.027,.017)
  const sensor=group(frame,0,2.82,.178)
  box(sensor,m.black,0,0,0,.158,.053,.054,.01)
  box(sensor,m.iron,0,-.01,.026,.141,.032,.017,.006).rotation.x=.48
  for(const side of [-1,1])box(sensor,m.brass,side*.065,.008,.028,.004,.004,.002)
}

// Isolate the vertex tint from the room bake, which reuses the same scans.
// The grain follows the cut of the board at a metric scale. The end rails
// and long stiles sample different parts of the same plank.
function timber(root:T.Group,wood:T.MeshStandardMaterial,side:number){
  const limb=(x:number,y:number,z:number,w:number,h:number,d:number,tint=1,round=0)=>{
    const mesh=box(root,wood,x,y,z,w,h,d,round)
    const {position:p,uv,normal:n}=mesh.geometry.attributes
    const color=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const px=p.getX(i),py=p.getY(i),pz=p.getZ(i)
      const u=h>w?y+py:x+px
      const v=h>w?x+px:y+py
      uv.setXY(i,.59*u+side*.153,.63*v+pz+.21*side)
      const light=tint*(1-.24*Math.abs(n.getX(i))-.34*Math.max(0,-n.getY(i)))
      color.fill(light,3*i,3*i+3)
    }
    mesh.geometry.setAttribute('color',new T.BufferAttribute(color,3))
    return mesh
  }
  const mid=(low+high)/2
  // A shallower pivot stile clears the return as the door opens outward.
  const heel=limb(side*(edge+stile/2),mid,0,stile,high-low,.072,.93,.0035)
  const p=heel.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    const depth=p.getZ(i),inset=stile/2-side*p.getX(i)
    if(depth<0&&inset<.018)p.setZ(i,depth*.18)
  }
  heel.geometry.computeVertexNormals()
  limb(-side*(edge+stile/2),mid,0,stile,high-low,.096,1,.0035)
  for(const y of [low+rail/2,high-rail/2])limb(0,y,0,2*edge+.012,rail,.081,1,.003)
  limb(0,bar,0,2*edge+.006,halfBar*2,.058,.86,.003)
  // Compressible sweeps at the stone threshold and meeting edges.
  // Only the flexible overlap reaches the centre of the opening.
  limb(0,.029,0,width,.011,.033,.17)
  // Leave a pocket in the flexible seal for the bolt and keeper. The
  // front and back lips continue past it to stop daylight at the lock.
  const joint=-side*(width/2+.0035)
  for(const [a,b] of [[low-.01,bolt-.06],[bolt+.06,high]]){
    limb(joint,(a+b)/2,side*.00025,.0095,b-a,.079,.075)
  }
  for(const face of [-1,1]){
    limb(joint,bolt,face*.029+side*.00025,.0095,.121,.021,.075)
  }
  // Stepped glazing beads, lapped at the corners. Join the two lower
  // shoulders to the panel instead of leaving an unglazed slot below.
  // Splay the exposed edges of each moulding back towards the stile.
  const mould=(mesh:T.Mesh,axis:'x'|'y',sign:number,face:number)=>{
    const p=mesh.geometry.attributes.position
    const dimension=axis==='x'?0:1
    for(let i=0;i<p.count;i++){
      const u=p.getComponent(i,dimension)
      if(sign*u<0&&face*p.getZ(i)>0)p.setComponent(i,dimension,u+sign*.016)
    }
    mesh.geometry.computeVertexNormals()
  }
  for(const [sill,head] of [[bottom,bar-halfBar],[bar+halfBar,top]]){
    for(const face of [-1,1]){
      for(const sign of [-1,1]){
        mould(limb(sign*(edge-.009),(head+sill)/2,face*.023,.024,head-sill+.002,.038,.78),'x',sign,face)
        limb(sign*(edge-.021),(head+sill)/2,face*.01,.005,head-sill+.002,.012,.28)
        const y=sign<0?sill:head
        mould(limb(0,y-sign*.009,face*.023,2*edge-.01,.024,.038,.79),'y',sign,face)
        limb(0,y-sign*.021,face*.01,2*edge-.047,.005,.012,.28)
      }
    }
  }
}

// Use a single indexed metal mesh per leaf, including both faces. All
// dimensions below are local to one face with +Z toward the observer.
function hardware(root:T.Group,metal:T.MeshStandardMaterial,side:number,bend:number){
  const cast=new StreetMesh()
  const bright=0xffffff, satin=0xe8e4de, shadow=0x54483a, slot=0x161612
  // Turn a profile of [radius, projection] stations around the Z axis.
  // The exposed edge catches a highlight. Mounting washers sit in shade.
  function turned(x:number,y:number,profile:[number,number][],light:number[],n:number){
    const rows:Point[][]=[]
    for(let i=0;i<=n;i++){
      const a=Math.PI*(.5+2*i/n)
      rows.push(profile.map(([r,z])=>[x+r*Math.cos(a),y-r*Math.sin(a),z]))
    }
    cast.loft(bright,rows,light)
  }
  function screw(x:number,y:number,z:number,tilt:number){
    turned(x,y,[[.0001,z+.0009],[.003,z+.0008],[.0044,z-.0002]],[1.22,.93,.19],6)
    const dx=.00258*Math.cos(tilt),dy=.00258*Math.sin(tilt)
    const at=(a:number,b:number):Point=>[x+dx*a-dy*b,y+dy*a+dx*b,z+.001]
    cast.quad(slot,at(-1,-.17),at(1,-.17),at(1,.17),at(-1,.17))
  }
  for(const face of [-1,1]){
    cast.frame(0,0,face<0?Math.PI:0)
    const x=-face*side*(width/2-.061)
    // Crowns, stepped rosettes and countersunk, slotted screws.
    for(const y of [.93,1.32]){
      turned(x,y,[[.011,.065],[.015,.064],[.017,.055],[.026,.055],[.028,.053],[.03,.047]],
        [.7,1.05,.73,1,.94,.085],17)
      for(const s of [-1,1])screw(x+.0215*s,y,.055,s*y*5)
    }
    // Sweep the elbow as a continuation of the grip. A tighter bend
    // matches squarer interiors. Keep finger clearance at every setting.
    const path:Point[]=[],radii:number[]=[]
    function add(y:number,z:number,r:number){
      path.push([x,y,z])
      radii.push(r)
    }
    const radius=.021+.00017*bend
    function elbow(y:number,dir:number){
      for(let i=0;i<=4;i++){
        const a=(dir>0?i:4-i)*Math.PI/8
        add(y+dir*radius*(1-Math.cos(a)),.133-radius*(1-Math.sin(a)),.012)
      }
    }
    add(.93,.06,.012)
    elbow(.93,1)
    const start=.93+radius+.013,end=1.32-radius-.013
    add(start,.133,.012)
    add(start+.002,.133,.0158)
    add(start+.005,.133,.0155)
    add(1.125,.133,.0165)
    add(end-.005,.133,.0155)
    add(end-.002,.133,.0158)
    add(end,.133,.012)
    elbow(1.32,-1)
    add(1.32,.06,.012)
    cast.tube(bright,path,radii,14)
    // A fixed deadbolt on the active leaf, with a street-side keyway
    // and a turn button inside. The latch is recessed in the meeting edge.
    if(side>0){
      const y=bolt
      turned(x,y,[[.0001,.064],[.014,.064],[.015,.062],[.016,.062],[.017,.064],
        [.023,.063],[.027,.06],[.028,.05],[.029,.047]],[1,1,.16,.16,.9,1,.87,.47,.08],16)
      if(face>0){
        // A radiused wing stands away from the round lock cylinder.
        cast.loft(satin,[-1,-.86,.86,1].map(d=>{
          const u=x+.006*d,h=.016-.002*Math.pow(d,12)
          return [[u,y-h,.063],[u,y-h,.084],[u,y-h+.002,.086],[u,y+h-.002,.086],
            [u,y+h,.084],[u,y+h,.063]]
        }),[.54,.92,1,1.14,1,.64])
        for(const s of [-1,1]){
          const u=x+.006*s,h=.014*s
          cast.quad(satin,[u,y-h,.063],[u,y+h,.063],[u,y+h,.084],[u,y-h,.084],.7,.9)
        }
      }else{
        cast.face(slot,x,y,.0642,.003,.016)
        cast.face(slot,x+.002,y-.003,.0643,.003,.005)
      }
    }
    // The foot plate lies on the lower rail, just shy of its shoulders.
    cast.box(shadow,0,.155,.0414,.662,.185,.0025)
    // Rolled lips around a very slightly crowned sheet. The rolled edge
    // catches the floor and the sky even in the shade of the inner door.
    cast.loft(bright,[.33,.328,.216,0,-.216,-.328,-.33].map(dx=>{
      const a=Math.abs(dx)
      const z=.0453-.0025*Math.pow(a/.33,4)-(a>.329?.001:0)
      return [[dx,.247,z-.001],[dx,.245,z+.001],[dx,.221,z+.001],
        [dx,.089,z+.001],[dx,.065,z+.001],[dx,.063,z-.001]]
    }),[.68,1.68,1.27,.92,.81,.55])
    for(const s of [-1,1])for(const i of [-1,0,1])screw(i*.313,.155+s*.076,.0463-.0025*Math.pow(i*.313/.33,4),3*s+i*2)
  }
  // The keeper sits on the opposite stile with its slot facing the bolt.
  cast.frame(-side*width/2,0,-side*Math.PI/2)
  cast.box(satin,0,bolt,.0005,.03,.114,.0022)
  cast.face(side>0?shadow:slot,0,bolt,.0018,.019,.033)
  for(const s of [-1,1])screw(0,bolt+s*.044,.0016,2*s)
  cast.draw(root,'door fittings',metal,true)
}

// Each moving part belongs to a leaf. Its three draws contain timber,
// hardware and a single transparent pane reflecting the room lights.
export function doorway(m:Palette){
  const entrance=new T.Group()
  entrance.name='entrance'
  entrance.position.z=-8
  const clear=paneGlass(true,m.design)
  const wood=m.trim.clone(), metal=m.brass.clone()
  wood.vertexColors=true
  for(const side of [-1,1]){
    const hinge=group(entrance,side*pivot,0,0)
    hinge.name=side<0?'arrivals':'departures'
    const leaf=group(hinge,-side*width/2)
    timber(leaf,wood,side)
    hardware(leaf,metal,side,m.design.bend)
    const pane=plane(leaf,clear,0,(bottom+top)/2,0,2*edge+.004,top-bottom+.004)
    pane.castShadow=false
    batch(hinge,true)
  }
  metal.fog=m.brass.fog
  metal.envMapIntensity=2.05
  // The fine horizontal variation in this greyscale scan breaks up
  // straight highlights. Normalize the source around its 49% mean.
  metal.roughnessMap=texture('oak-r')
  metal.roughness*=2.03
  entrance.traverse(o=>{o.userData.noBake=true})
  return entrance
}
