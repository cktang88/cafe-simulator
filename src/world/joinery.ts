import * as T from 'three'
import {ball,box,cyl,group,lathe,line,rod,shade,shape,canvasTex} from './build'
import type {Palette} from './interior'

// A roundover at the lip is independent from the radius on plan. The top
// always lands at the same service height even on the thickest slab.
export function tabletop(g:T.Group,m:Palette,topY:number,w:number,depth:number,communal=false,
                         finish:T.Material=m.wood,slot=0){
  const design=m.design
  const thickness=design.thickness/1000
  const bevel=Math.min(thickness*.28,.003+.009*design.corner/100)
  const round=design.table==='round'&&!communal
  const oval=design.table==='oval'&&!communal
  const halfW=w*.5-bevel,halfD=depth*.5*(oval?.8:1)-bevel
  const limit=Math.min(halfW,halfD)
  const fraction=design.corner/100
  const radius=Math.max(.004,limit*(design.table==='racetrack'?.5+.498*fraction:
    round||oval?.38+.618*fraction:.655*fraction))
  const rx=oval?radius*halfW/halfD:radius,ry=radius
  const x=halfW-rx,y=halfD-ry
  const quarter=radius>.24?16:radius>.08?10:6
  // Each arc meets the flat at exactly the flat's surface normal. A bevel
  // follows the unit outward vector, including at the ends of an oval.
  const outline:{px:number,py:number,nx:number,ny:number}[]=[]
  for(let i=0;i<4;i++){
    const sx=i===0||i===3?1:-1,sy=i<2?1:-1
    for(let k=0;k<=quarter;k++){
      const a=(i+k/quarter)*Math.PI/2
      const cx=Math.cos(a),cy=Math.sin(a)
      const len=Math.hypot(cx/rx,cy/ry)
      outline.push({px:x*sx+rx*cx,py:y*sy+ry*cy,nx:cx/(rx*len),ny:cy/(ry*len)})
    }
  }
  function slab(t:number,b:number,height:number,material:T.Material,size=b){
    const tiled=['petal','checker','hexagon'].includes(design.tabletop)
    const u=tiled?0:.5+(slot*.391)%1,v=tiled?0:.5+(slot*.217)%1
    const width=outline.length,steps=Math.max(b,size)>.004?3:2
    const rings=2*(steps+1),count=width*rings
    const p=new T.BufferAttribute(new Float32Array((count+2)*3),3)
    const n=new T.BufferAttribute(new Float32Array((count+2)*3),3)
    const uv=new T.BufferAttribute(new Float32Array((count+2)*2),2)
    const indices:number[]=[]
    // Sweep from the cap to the skirt, then roll back underneath.
    // Carry a single cut of stone or timber over the lip by the length
    // travelled on the surface. No UV break as the normal turns vertical.
    let lastX=0,lastZ=t-b,travel=0
    for(let j=0;j<rings;j++){
      const upper=j<=steps
      const angle=(upper?j:rings-1-j)*Math.PI/(2*steps)
      const offset=Math.sin(angle)*size
      const z=upper?t-2*b+Math.cos(angle)*b:-Math.cos(angle)*b
      const radial=b*Math.sin(angle),vertical=(upper?1:-1)*size*Math.cos(angle)
      const length=Math.hypot(radial,vertical)
      travel+=Math.hypot(offset-lastX,z-lastZ)
      lastX=offset
      lastZ=z
      for(let k=0;k<width;k++){
        const {px,py,nx,ny}=outline[k]
        const a=j*width+k,c=j*width+(k+1)%width
        p.setXYZ(a,px+offset*nx,py+offset*ny,z)
        n.setXYZ(a,nx*radial/length,ny*radial/length,vertical/length)
        uv.setXY(a,u+px+travel*nx,v+py+travel*ny)
        if(!j)indices.push(count,a,c)
        else indices.push(a,c,c-width,a,c-width,a-width)
        if(j===rings-1)indices.push(count+1,c,a)
      }
    }
    for(let i=0;i<2;i++){
      p.setXYZ(count+i,0,0,i?-b:t-b)
      n.setXYZ(count+i,0,0,i?-1:1)
      uv.setXY(count+i,u,v)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',p).setAttribute('normal',n).setAttribute('uv',uv)
    geo.setIndex(indices)
    const slab=shape(g,geo,material,0,height-t+b,0)
    slab.rotation.x=-Math.PI/2
    return slab
  }
  const {edging}=design
  if(edging==='trim'||edging==='metal'){
    // Fit the cap into a timber or metal skirt. The skirt and top meet
    // within the requested thickness, including a 24 mm window desk.
    const trim=edging==='metal'?m.brass:m.trim
    const band=Math.min(.44*thickness,edging==='metal'?.014:.022)
    const lip=Math.min(bevel,.23*(thickness-band))
    slab(thickness-band+.001,lip,topY,finish,bevel)
    slab(band,Math.min(band*.19,.0026),topY-thickness+band,trim,bevel).name='Table band'
  }else{
    slab(thickness,bevel,topY,finish)
    if(edging==='classic'&&design.base==='pedestal')slab(.005,.0018,topY-thickness+.002,m.brass)
  }
  return topY-thickness
}

// Ferrule and timber share a splayed axis. Shearing both sections leaves
// each end cut parallel to the floor instead of tilting the brass boot.
export function turnedLeg(g:T.Group,m:Palette,foot:[number,number],shoulder:[number,number,number],
                          heel:number,top:number,boot:number) {
  const [x,z]=foot,[end,height,back]=shoulder
  const axis=new T.Matrix4().makeShear(0,0,(end-x)/height,(back-z)/height,0,0)
  const leg=group(g,x,0,z)
  function part(finish:T.Material,low:number,high:number,r0:number,r1:number) {
    // Put extra rings close to both joints. Two endpoint rings alone
    // would spread the darkness at a joint along the whole spindle.
    const knots=high-low>.14?[0,.046,.19,.48,.78,.94,1]:[0,.32,.76,1]
    const body=new T.CylinderGeometry(r1,r0,high-low,10,knots.length-1)
    const {position,uv}=body.attributes
    for(let i=0;i<knots.length;i++){
      const t=knots[i]
      const radius=r1+t*(r0-r1)
      for(let j=0;j<=10;j++){
        const angle=j*Math.PI*.2
        const k=i*11+j
        position.setXYZ(k,radius*Math.sin(angle),(.5-t)*(high-low),radius*Math.cos(angle))
        uv.setXY(k,high-t*(high-low),.27+j*.018)
      }
    }
    body.translate(0,(high+low)*.5,0).applyMatrix4(axis)
    return shape(leg,body,finish)
  }
  part(m.trim,boot-.004,height,heel,top)
  part(m.brass,0,boot,heel+.001,heel+.002)
  shade(leg,0,0,0,heel*5.45,heel*5.45,.65,.28)
}

// Equal arc-length sampling skipped the 44 mm bend between the two long
// rods. Reserve eight rings for the bend, including its exact low point.
class Hairpin extends T.Curve<T.Vector3> {
  readonly foot:T.Vector3
  private a:T.Vector3
  private b:T.Vector3
  private axis:T.Vector3
  constructor(i:number,j:number,height:number) {
    super()
    this.foot=new T.Vector3(-i*.019,.036,-j*.014)
    this.axis=new T.Vector3(i*.019,0,j*.014).setLength(.022)
    this.a=new T.Vector3(-i*.013,height,0)
    this.b=new T.Vector3(-i*.118,height,-j*.081)
  }
  getPoint(t:number,p=new T.Vector3()) {
    const step=t*12
    p.copy(this.foot)
    if(step<2)return p.add(this.axis).lerp(this.a,1-step*.5)
    if(step>10)return p.sub(this.axis).lerp(this.b,(step-10)*.5)
    const a=(step-2)*Math.PI/8
    p.y-=.022*Math.sin(a)
    return p.addScaledVector(this.axis,Math.cos(a))
  }
  getPointAt(t:number,p?:T.Vector3) { return this.getPoint(t,p) }
  getTangentAt(t:number,p?:T.Vector3) { return this.getTangent(t,p) }
}

export function frame(g:T.Group,m:Palette,w:number,depth:number,high:number,shared:boolean){
  const kind=m.design.base
  if(kind==='pedestal'){
    for(const x of shared?[-w*.29,w*.29]:[0]){
      const post=group(g,x,0,0)
      lathe(post,m.iron,[[0,0],[.232,0],[.24,.017],[.227,.033],[.136,.046],[.077,.063],[.045,.118],
        [.042,high-.082],[.063,high-.05],[.166,high-.011],[.166,high]],24)
      for(const y of [.105,high-.066])cyl(post,m.brass,0,y,0,.064,.028)
      shade(post,0,0,0,.73,.73,.74)
    }
    return
  }
  const x=w*(shared?.367:.281),z=depth*(m.design.table==='oval'?.203:.266)
  if(kind==='trestle'){
    for(const side of [-1,1]){
      const upright=group(g,x*side,0,0)
      for(const j of [-1,1]){
        box(upright,m.trim,0,j<0?.065:high-.032,0,.094,.064,z*2.4,.012)
        rod(upright,m.trim,[0,.127,0],[0,high-.049,z*j],.033,.026)
        shade(upright,0,0,z*j,.167,.145,.55)
        box(upright,m.wood,0,.0245,z*j,.089,.049,.078,.006)
      }
      box(upright,m.trim,0,high*.5,0,.086,high-.1,.089,.013)
      cyl(upright,m.brass,0,high*.29,0,.061,.018)
    }
    box(g,m.trim,0,high*.22,0,x*2+.138,.08,.057,.005)
  }else{
    for(const i of [-1,1])for(const j of [-1,1]){
      if(kind==='hairpin'){
        const f=group(g,i*x,0,j*z)
        const path=new Hairpin(i,j,high)
        shape(f,new T.TubeGeometry(path,12,.0105,8),m.iron)
        const {x:heel,z:toe}=path.foot
        cyl(f,m.iron,heel,.009,toe,.019,.018,.017,12)
        cyl(f,m.iron,-i*.065,high-.009,-j*.046,.084,.018,.084,18)
        shade(f,heel,0,toe,.11,.115,.63,.28)
      }else{
        turnedLeg(g,m,[i*x,j*z],[i*(x-.047),high,j*(z-.057)],.019,.046,.072)
      }
    }
  }
}

function weave(){
  const texture=canvasTex(128,128,c=>{
    c.fillStyle='#ad814a'
    c.fillRect(0,0,128,128)
    for(const angle of [0,Math.PI*.5,Math.PI*.25,Math.PI*.75]){
      c.save()
      c.translate(64,64);c.rotate(angle)
      const step=angle===0||angle===Math.PI*.5?32:Math.SQRT2*16
      for(let j=-4;j<=4;j++){
        const x=step*j
        c.fillStyle='#725330';c.fillRect(x-4,-96,9,192)
        c.fillStyle='#e0ba77';c.fillRect(x-3,-96,6,192)
        c.fillStyle='#fae6a0';c.fillRect(x+1,-96,1,192)
      }
      c.restore()
    }
  })
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.repeat.set(5,4)
  return new T.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:.0012,roughness:.8,side:T.DoubleSide})
}

export function chairBack(f:T.Group,m:Palette){
  const kind=m.design.chair, bend=m.design.bend/100
  const timber=m.trim, width=.186,join=.798, rise=.013+bend*.07
  const deep=(x:number)=>-.163-bend*.104*(1-(x/width)**2)
  const top=(x:number)=>join+rise*(1-(x/width)**2)
  if(kind==='hoop'){
    // The back posts flow into the crest in one long steam bend. Each
    // end of the thinner inner bow is mortised into the rim of the seat.
    // Keep the recess behind the guest at every bend setting.
    const loop=(half:[number,number,number][])=>[
      ...half.slice(1).reverse().map(([x,y,z])=>[-x,y,z] as [number,number,number]),...half,
    ]
    const crest=top(0)
    const sweep=(x:number)=>-.201-(.056+.052*bend)*(1-(x/width)**2)
    const rail=loop([[0,crest,sweep(0)],[.098,crest-.006-bend*.009,sweep(.077)],
      [.158,crest-.022-bend*.023,sweep(.139)],[.181,crest-.062-bend*.032,-.196],
      [.175,.638,-.181],[.138,.458,-.143],[.124,.361,-.126]])
    const bow=loop([[0,crest-.066,sweep(0)+.004],[.07,crest-.082,sweep(.073)],
      [.114,crest-.134,sweep(.109)],[.108,.584,-.201],[.086,.48,-.177],[.079,.422,-.167]])
    line(f,timber,rail,.0187,10,33).name='Steam bend'
    line(f,timber,bow,.0138,9,27).name='Inner bow'
    for(const sign of [-1,1]){
      const cap=ball(f,m.brass,sign*.144,.479,-.165,.0068,7)
      cap.scale.set(.93,.93,.46)
    }
    return
  }
  const points=(h:(x:number)=>number)=>Array.from({length:9},(_,k)=>{
    const x=width*(k/4-1)
    return [x,h(x),deep(x)] as [number,number,number]
  })
  for(const side of [-1,1]){
    const x=width*side
    rod(f,timber,[side*.123,.344,-.127],[x,join,-.163],.019,.021,10)
    ball(f,timber,x,join,-.163,.022,10)
  }
  line(f,timber,points(top),.024,9,24)
  if(kind==='spindle'){
    for(let i=-3;i<=3;i++){
      const x=i*.044
      rod(f,timber,[x*.82,.409,-.145],[x,top(x),deep(x)],.008,.011,8)
    }
  }else{
    const mesh=new T.PlaneGeometry(.36,.196,16,4)
    const p=mesh.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),ratio=(p.getY(i)+.098)/.196
      p.setXYZ(i,x,.6+(top(x)-.6)*ratio,deep(x))
    }
    mesh.computeVertexNormals()
    const panel=kind==='cane'?weave():m.seat.clone()
    panel.side=T.DoubleSide
    shape(f,mesh,panel)
    line(f,timber,points(()=>.6),.016,7,18)
  }
}
