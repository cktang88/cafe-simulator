import * as T from 'three'
import {batch,box,cyl,group,plane,rod} from './build'
import type {Palette} from './interior'
import {paneGlass} from './windowGlass'

// Metres in the doorway’s frame. The outside face is toward the street (−Z).
const pivot=.914, width=.906, low=.034, high=2.793
const rail=.258, bottom=low+rail, top=high-rail, bar=1.87, halfBar=.025
const stile=.108, edge=width/2-stile

// The stops, header, fixed pivot shoes and approach sensor stay attached
// to the transom. They batch with the unbaked window and lighting details.
export function doorStops(parent:T.Group,m:Palette){
  const frame=group(parent,0,0,-8)
  for(const side of [-1,1]){
    // A deep rebate covers the slit at the edge of the existing jamb.
    box(frame,m.trim,side*.99,1.422,.06,.192,2.812,.04)
    box(frame,m.iron,side*.91,1.413,.04,.027,2.778,.013)
    box(frame,m.trim,side*.945,1.413,.087,.026,2.778,.019,.003)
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
  limb(-side*(width/2+.0035),mid-.005,0,.0095,high-low+.01,.014,.075)
  limb(-side*(width/2-.001),mid,0,.009,high-low,.031,.2)
  // Stepped glazing beads, lapped at the corners. Join the two lower
  // shoulders to the panel instead of leaving an unglazed slot below.
  for(const [sill,head] of [[bottom,bar-halfBar],[bar+halfBar,top]]){
    for(const face of [-1,1]){
      for(const sign of [-1,1]){
        limb(sign*(edge-.009),(head+sill)/2,face*.018,.024,head-sill+.002,.028,.78)
        limb(sign*(edge-.021),(head+sill)/2,face*.01,.005,head-sill+.002,.012,.28)
        const y=sign<0?sill:head
        limb(0,y-sign*.009,face*.018,2*edge-.042,.024,.028,.79)
        limb(0,y-sign*.021,face*.01,2*edge-.047,.005,.012,.28)
      }
    }
  }
}

function hardware(root:T.Group,metal:T.MeshStandardMaterial,side:number){
  const hx=-side*(width/2-.061)
  box(root,metal,0,.13,.043,width-.23,.142,.006)
  for(const face of [-1,1]){
    for(const y of [.93,1.32])rod(root,metal,[hx,y,.043*face],[hx,y,.133*face],.014)
    cyl(root,metal,hx,1.125,.133*face,.017,.432,.017,16)
  }
}

// Each moving part belongs to a leaf. Its three draws contain timber,
// hardware and a single transparent pane reflecting the room lights.
export function doorway(m:Palette){
  const entrance=new T.Group()
  entrance.name='entrance'
  entrance.position.z=-8
  const clear=paneGlass(true,m.design)
  const wood=m.trim.clone()
  wood.vertexColors=true
  for(const side of [-1,1]){
    const hinge=group(entrance,side*pivot,0,0)
    hinge.name=side<0?'arrivals':'departures'
    const leaf=group(hinge,-side*width/2)
    timber(leaf,wood,side)
    hardware(leaf,m.brass,side)
    const pane=plane(leaf,clear,0,(bottom+top)/2,0,2*edge+.004,top-bottom+.004)
    pane.castShadow=false
    batch(hinge,true)
  }
  entrance.traverse(o=>{o.userData.noBake=true})
  return entrance
}
