import * as T from 'three'
import {box,cyl,group,lathe,line,lit,random,rod,shade,shape,vec,type Point} from './build'
import {lampColor} from './finishes'
import {Leaflets} from './leaflets'
import {branchingVeins,translucentLeaves} from './plantDetails'
import {pothos} from './windowGarden'
import type {Palette} from './interior'

// A continuous veneer around drilled holes. The shaded inner walls have real
// depth, a useful cue up close when looking sideways along the peg rails.
function pegboard(g:T.Group,wood:T.MeshStandardMaterial,m:Palette){
  const lamp=lampColor(m.design.bulb).multiplyScalar(m.design.taskLight*.004)
  const positions:number[]=[],uv:number[]=[],tint:number[]=[],indices:number[]=[]
  const cols=28,rows=12,dx=2.26/cols,dy=.988/rows,n=8
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=(i-(cols-1)*.5)*dx,y=1.465+(j+.5)*dy
    const start=positions.length/3
    for(let ring=0;ring<3;ring++)for(let k=0;k<n;k++){
      const angle=k*Math.PI*2/n
      const u=Math.cos(angle),v=Math.sin(angle)
      const s=.5/Math.max(Math.abs(u),Math.abs(v))
      const a=x+u*(ring?.009:dx*s),b=y+v*(ring?.009:dy*s)
      positions.push(a,b,ring===2?.011:.031)
      uv.push(a*.72,b*.72)
      // Darken the junctions behind the shelves. The task strip on the
      // top rail throws a softer gradient down the back of the cabinet.
      const span=Math.max(0,Math.abs(a-.086)-.368)
      const contact=Math.min(1.14-Math.abs(a),2.47-b,b-1.447,
        Math.hypot(span,b-1.754),Math.hypot(span,b-2.069))
      const occlusion=.46+.54*Math.min(1,contact*8.4)
      const light=[1,.91,.127][ring]*occlusion
      const spill=Math.exp((b-2.45)*4.11)
      tint.push(light*(1+spill*lamp.r),light*(1+spill*lamp.g),light*(1+spill*lamp.b))
      if(ring===2)continue
      const k0=start+ring*n+k,k1=start+ring*n+(k+1)%n
      indices.push(k0,k1,k0+n,k0+n,k1,k1+n)
    }
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  surface.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  surface.setIndex(indices)
  surface.computeVertexNormals()
  // The drilled wall and the face intersect at a sharp right angle.
  const normal=surface.attributes.normal
  for(let i=0;i<normal.count;i++)if(i%(3*n)<2*n)normal.setXYZ(i,0,0,1)
  shape(g,surface,wood)
}

export function frame(g:T.Group,m:Palette){
  const peg=m.design.retail==='pegboard'
  const wood=m.wood.clone(),trim=m.trim.clone()
  wood.vertexColors=trim.vertexColors=true
  const paint=peg?wood:trim
  const tint=lampColor(m.design.bulb)
  const strip=lit(tint,.019*m.design.taskLight)
  strip.name='Retail shelf lights'
  strip.color.multiplyScalar(.35)
  const light=m.design.taskLight*.01
  // Cut the long grain from a different part of the same plank on each
  // board. Match the end grain and bevels to the thickness of the timber.
  const board=(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r:number)=>{
    const geo=box(g,material,x,y,z,w,h,d,r).geometry
    const {position:p,normal,uv}=geo.attributes
    const colors=[]
    for(let i=0;i<p.count;i++){
      const px=p.getX(i),py=p.getY(i),pz=p.getZ(i)
      const along=h>w?py:px
      const face=h>w?px:py
      const edge=Math.abs(normal.getZ(i))<.6
      uv.setXY(i,along*.73+.67*x+y*.28,(edge?pz:face)*1.12+.61*x+.78*y)
      const depth=(pz/d+.5)
      const occlusion=.51+.49*Math.min(1,depth*1.31)
      const spill=light*.26*Math.max(0,1-normal.getZ(i))*Math.max(0,1-depth)
      colors.push(occlusion*(1+spill*tint.r),occlusion*(1+spill*tint.g),occlusion*(1+spill*tint.b))
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  }
  box(g,m.panels,0,1.779,.007,2.3,1.35,.01)
  for(const y of [1.112,1.447,2.467]){
    board(paint,0,y,.142,2.31,.027,.276,.003)
    if(y>1.2)box(g,strip,0,y-.015,.243,2.21,.004,.016).castShadow=false
    box(g,m.brass,0,y-.004,.281,2.306,.005,.003)
  }
  for(const s of [-1,1]){
    board(paint,1.14*s,1.79,.138,.03,1.326,.268,.005)
    board(paint,.381*s,1.278,.136,.024,.311,.262,.002)
  }
  if(peg)pegboard(g,wood,m)
  else{
    for(let i=-10;i<=10;i++)board(wood,i*.107,1.957,.021,.105,.996,.017,.004)
    for(const x of [-.295,.471]){
      board(trim,x,1.961,.139,.028,1.002,.24,.004)
      box(g,m.brass,x,1.961,.261,.011,.971,.005)
    }
  }
  for(const y of [1.754,2.069]){
    board(paint,.086,y,.147,.738,.023,.222,.003)
    for(const x of [-.198,.366]){
      rod(g,peg?m.wood:m.brass,[x,y-.022,.023],[x,y-.022,.256],.011,.011,10)
      cyl(g,m.brass,x,y-.022,.259,.012,.006,.012,11).rotation.x=Math.PI/2
      if(!peg)rod(g,m.brass,[x,y-.108,.028],[x,y-.02,.197],.006,.006,8)
    }
  }
  for(const x of [-.708,.797]){
    rod(g,m.brass,[x,2.328,.019],[x,2.328,.203],.011,.011,12)
    cyl(g,m.trim,x,2.328,.211,.017,.022,.017,14).rotation.x=Math.PI/2
  }
}

// Pots sit on real saucers. Older shoots run sideways along the narrow
// crown rather than through the shelf or over the garments below.
export function foliage(g:T.Group,m:Palette){
  if(m.design.foliage==='none')return
  const rand=random(822)
  const leaves=new Leaflets(5)
  const garden=m.design.foliage==='garden'
  const collection=garden?
    [[-.938,.759,1],[-.694,1,0],[-.174,.863,-1],[.349,.742,1],[.862,.975,-1]]:
    [[-.84,.864,1],[.856,.806,-1]]
  const {sin,cos,PI}=Math
  for(const [i,[x,size,runner]] of collection.entries()){
    const y=2.481,z=.138+rand()*.017
    const pot=group(g,x,y,z)
    shade(g,x,2.4805,z,.271*size,.247*size,.73,.52)
    pot.scale.setScalar(size)
    const finish=i%3===1?m.panels:m.ceramic
    const rim=i%2?.157:.131
    lathe(pot,finish,[[.07,.005],[.073,.01],[.092,rim-.02],[.096,rim-.018],
      [.096,rim-.004],[.094,rim],[.085,rim],[.082,rim-.029]],21)
    lathe(pot,finish,[[.074,0],[.09,.005],[.094,.016],[.088,.019],[.081,.009],[.067,.009]],22)
    cyl(pot,m.iron,0,rim-.019,0,.084,.012,.083,18)
    cyl(pot,m.brass,0,.027,0,.077,.004,.077,19)
    const place=([dx,dy,dz]:Point)=>vec(x+dx*size,y+Math.max(.004,dy)*size,z+dz*.55*size)
    const gold=i%3===0
    const shoots=9+i%4
    for(let k=0;k<shoots;k++){
      const a=2.391*k+rand()*.201,age=k/shoots
      const r=.036+age*.115
      const tip:Point=[r*sin(a),rim+.057+rand()*.047+r*.1,r*cos(a)*.803]
      rod(g,m.leaf,place([.04*sin(a),rim-.016,.031*cos(a)]).toArray(),place(tip).toArray(),.0026,.0017,4)
      const pitch=2.495-1.45*age+rand()*.26
      pothos(leaves,rand,tip,.11+rand()*.046,a,pitch,gold,place)
    }
    if(!runner)continue
    const length=(garden?.31:.226)+rand()*.139
    const path:Point[]=[]
    for(let j=0;j<=12;j++){
      const t=j/12
      const droop=Math.min(1,t*1.7)
      const tip:Point=[runner*(.035+t*length),rim-.012+.128*sin(t*PI*1.27)+.012*sin(t*12),
        .148*droop+.012*sin(t*11)]
      path.push(place(tip).toArray())
      if(!j||j%2)continue
      const sign=j%4?1:-1
      const node:Point=[tip[0]+.023*sign,tip[1]+.016,tip[2]]
      rod(g,m.leaf,place(tip).toArray(),place(node).toArray(),.0022,.0015,3)
      pothos(leaves,rand,node,.128-.052*t,sign*(.968+rand()*.774),.352+rand()*1.76,gold,place)
    }
    line(g,m.leaf,path,.00255,4,15)
  }
  const foliage=leaves.draw(g,'retail pothos',branchingVeins().clone(),.584)
  translucentLeaves(foliage.material)
}
