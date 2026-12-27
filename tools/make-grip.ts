import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {MeshoptSimplifier} from 'meshoptimizer'

type Joint=[x:number,y:number,z:number,radius:number]
type Grip='whisk'|'handle'|'press'|'glass'|'bottle'|'slip'|'tray'|'point'|'clamp'
const {sin,cos,sqrt,min,max,ceil,floor}=Math

// A fitted nitrile glove. Each finger is posed from its own knuckle, with
// the thumb opposed across the grip. Units in the sculpt are millimeters.
// Build once per grip, then instance the resulting continuous surface.
function glove(grip:Grip) {
  const spacing=1.45
  const nx=101,ny=109,nz=176,plane=nx*ny
  const field=new Float32Array(plane*nz).fill(16)
  const start=[-44,-72,-62.5]
  function digit(soft:number,...path:Joint[]) {
    for(let i=1;i<path.length;i++){
      const [x,y,z,r]=path[i-1],[u,v,w,s]=path[i]
      const a=u-x,b=v-y,c=w-z
      const inv=1/(a*a+b*b+c*c)
      const pad=max(r,s)+max(soft,7)
      const low=(k:number)=>max(0,floor((min(path[i-1][k],path[i][k])-pad-start[k])/spacing))
      const high=(k:number)=>ceil((max(path[i-1][k],path[i][k])+pad-start[k])/spacing)
      const x1=low(0),x2=min(high(0),nx-1)
      const y1=low(1),y2=min(high(1),ny-1)
      const z1=low(2),z2=min(high(2),nz-1)
      for(let iz=z1;iz<=z2;iz++)for(let iy=y1;iy<=y2;iy++)for(let ix=x1;ix<=x2;ix++){
        const px=ix*spacing+start[0]-x,py=iy*spacing+start[1]-y,pz=iz*spacing+start[2]-z
        const t=min(1,max(0,(px*a+py*b+pz*c)*inv))
        const f=px-t*a,g=py-t*b,h=pz-t*c
        const d=sqrt(f*f+g*g+h*h)-r-(s-r)*t
        const index=ix+nx*iy+plane*iz
        const other=field[index]
        const blend=max(0,soft-Math.abs(d-other))/soft
        field[index]=min(d,other)-soft*.25*blend*blend
      }
    }
  }
  // Metacarpals, palm, wrist, thenar eminence and cuff.
  digit(8,[40,8,16,11],[41,4,56,15],[42,-2,89,14])
  digit(8,[42,-11,12,12],[41,-13,45,15],[43,-14,94,18])
  digit(7,[42,-30,18,12],[40,-30,54,13],[42,-26,86,15])
  digit(7,[36,-43,27,9],[35,-42,56,11],[42,-31,82,11])
  digit(9,[25,-18,51,17],[31,-13,68,18],[41,-13,89,15])
  digit(8,[42,-21,87,20],[43,-14,116,21],[45,-5,136,23])
  digit(8,[42,-2,89,16],[43,7,115,17],[45,15,138,18])
  digit(8,[43,-29,93,14],[43,-22,118,15],[45,-17,138,15])
  if(grip==='glass'||grip==='bottle'){
    // Circumferential grip. Reference radius is 40 mm for the glass,
    // 26 mm for the bottle neck. The metacarpals sit 15 mm outside it.
    const radius=grip==='glass'?40:26
    const offset=radius-25
    for(let f=0;f<4;f++){
      const level=[8,-11,-30,-44][f]
      const pad=[9.6,9.3,8.9,7.8][f]
      const arc=(a:number,j:number):Joint=>{
        const r=(grip==='bottle'&&f>1?radius+6*(f-1):radius)+pad-1.1
        return [r*cos(a)-offset,level+j*.3,-r*sin(a),pad-.42*j]
      }
      digit(2,[40-1.2*f,level,15+f*2,10-f*.44],arc(.07,0),arc(.48,1),arc(.86,2),
        arc(1.24-.064*f,3),arc(1.68-.118*f,4))
    }
    const thumb=(a:number,y:number,r:number):Joint=>[(radius+r-.2)*cos(a)-offset,y,(radius+r-.2)*sin(a),r]
    digit(5,[33,-13,61,16],[25,1,59,14],thumb(1.01,11,12),thumb(1.39,18,11),thumb(1.77,19,10),thumb(2,16,9.2))
  }else if(grip==='slip'||grip==='tray'){
    // The slip or the serving plate lies flat. The fingers receive its
    // underside, the thumb pinches the paper or braces the rolled edge.
    const plate=grip==='tray'
    for(let f=0;f<4;f++){
      const x=4+16*f,r=9.25-f*.43
      const z=plate?-49+f*6:-19+f*4
      digit(2,[37,-12,58,13.2],[x*.78+7,-14,27,11.5-f*.45],[x,-11,6,9.8-f*.4],
        [x-2,-r,z*.62,r+.34],[x-4,-r+.2,z,r])
    }
    if(plate)digit(5,[29,-4,59,14],[11,8,48,13],[-3,17,32,11.9],[-6,21,21,10.5])
    else digit(5,[30,-8,59,14],[14,5,48,13],[1,14,31,12],[-6,12,11,11],[-7,10,-8,9.9])
  }else if(grip==='clamp'){
    // A longitudinal spring handle between the thumb and fingertips.
    for(let f=0;f<4;f++){
      const z=-22+f*18
      digit(2,[39,-f*7,31+f*11,11],[32,-11,z+11,10.6],[18,-20,z,9.4],
        [2,-21,z,8.7],[-8,-17,z,8.2])
    }
    digit(5,[28,-2,52,15],[20,12,31,12],[11,19,7,10.9],[2,22,-16,9.7])
  }else if(grip==='point'){
    digit(2,[41,8,15,10],[40,8,-18,9.4],[39,8,-39,8.6],[38,8,-53,7.4])
    digit(2,[43,-11,11,10],[38,-11,-13,9.5],[17,-11,-25,9],[-1,-11,-14,8.4],[3,-11,-1,8])
    digit(2,[40,-30,18,9.4],[34,-30,-7,9],[14,-29,-16,8.7],[-2,-28,-7,8.1],[3,-28,4,7.5])
    digit(2,[36,-43,23,9],[31,-44,3,8],[18,-45,-7,8],[4,-43,1,7.4],[8,-41,7,7])
    digit(5,[30,-16,53,14],[16,-1,37,13],[4,5,27,11],[-3,5,18,10],[-4,3,7,9])
  }else if(grip==='press'){
    // Spread the fingertips over the far side of the cut lemon.
    digit(2,[41,8,15,10],[41,9,-8,9.8],[31,9,-29,9.3],[16,9,-41,8.6],[1,9,-47,8.2])
    digit(2,[43,-11,11,10],[40,-11,-11,9.5],[30,-11,-30,9.1],[14,-12,-42,8.4],[-3,-12,-47,8])
    digit(2,[40,-30,18,9.4],[36,-30,-5,9.2],[22,-30,-26,9],[8,-30,-35,8],[-7,-29,-36,7])
    digit(1.9,[36,-43,23,9],[33,-45,6,8],[21,-46,-10,7.7],[8,-45,-20,7.3],[-3,-44,-21,6.4])
    digit(5,[30,-16,53,14],[14,8,44,12],[4,28,35,11],[-9,36,24,10.1],[-20,39,11,9.6])
  }else if(grip==='whisk') {
    digit(2,[41,8,15,10],[35,9,-5,9.4],[21,8,-23,9.8],[0,7,-27,8.7],[-14,7,-21,8.2])
    digit(2,[43,-11,11,10],[34,-12,-10,9.2],[18,-12,-25,9.1],[-4,-12,-26,8.2],[-19,-12,-16,8])
    digit(2,[40,-30,18,9.4],[33,-30,-2,8.8],[17,-30,-21,9],[0,-30,-23,8],[-12,-29,-18,7])
    digit(1.8,[38,-44,23,9],[33,-44,7,8.4],[24,-44,-8,8],[16,-43,-15,7.2],[10,-43,-16,6.5])
    digit(5,[30,-16,53,14],[13,-2,38,12],[0,6,30,11],[-16,11,23,10],[-24,9,8,9.2])
  }else{
    digit(2,[41,8,15,10],[32,10,-6,9.6],[17,11,-15,9.6],[-4,10,-13,8.2],[-10,10,-3,8])
    digit(2,[43,-11,13,10],[30,-10,-7,9],[12,-10,-16,9.4],[-5,-10,-12,8.7],[-10,-9,0,8])
    digit(2,[40,-30,19,9],[28,-29,0,8.8],[13,-29,-13,8.6],[-3,-28,-11,8],[-8,-28,0,7.6])
    digit(1.8,[36,-44,24,9],[30,-44,9,8.2],[20,-44,-4,8],[8,-44,-9,7.2],[1,-44,-5,6.5])
    digit(5,[30,-16,53,14],[13,0,38,12],[3,11,28,11.6],[-4,21,18,10.6],[-2,26,6,10.1])
  }

  // Surface nets. One vertex per intersected cell, shared between all its
  // faces. The blended field gives the palm a single silhouette at joints.
  const ids=new Uint32Array(field.length)
  const xyz:number[]=[],index:number[]=[]
  const skip=[1,nx,plane],corners=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1]
  const edges:number[][]=[]
  for(let d=0;d<3;d++)for(let i=0;i<8;i++)if(!(i&1<<d))edges.push([i,i|1<<d])
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const n=i+nx*j+plane*k
    if(Math.abs(field[n])>5)continue
    const inside=field[n]<0
    let x=0,y=0,z=0,count=0
    for(let p=0;p<12;p++){
      const [a,b]=edges[p],d=field[n+corners[a]],e=field[n+corners[b]]
      if((d<0)===(e<0))continue
      const t=d/(d-e)
      x+=a&1;y+=(a>>1)&1;z+=(a>>2)&1
      if(p<4)x+=t;else if(p<8)y+=t;else z+=t
      count++
    }
    if(!count)continue
    const id=ids[n]=xyz.length/3
    xyz.push((i+x/count)*spacing+start[0],(j+y/count)*spacing+start[1],(k+z/count)*spacing+start[2])
    for(let d=0;d<3;d++)if(inside!==(field[n+skip[d]]<0)){
      const u=skip[(d+1)%3],v=skip[(d+2)%3]
      const a=ids[n-u],b=ids[n-u-v],c=ids[n-v]
      if(inside)index.push(id,a,b,id,b,c)
      else index.push(id,b,a,id,c,b)
    }
  }
  const geo=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(xyz,3)
  geo.setAttribute('position',pos);geo.setIndex(index);geo.computeVertexNormals()
  const normal=geo.getAttribute('normal')
  const tint:number[]=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const a=normal.getX(i),b=normal.getY(i),c=normal.getZ(i)
    let ao=.95
    for(const radius of [6,13,24]){
      const ix=Math.round((x+a*radius-start[0])/spacing)
      const iy=Math.round((y+b*radius-start[1])/spacing)
      const iz=Math.round((z+c*radius-start[2])/spacing)
      const f=field[ix+nx*iy+plane*iz]??16
      if(ix>=0&&ix<nx&&iy>=0&&iy<ny)ao-=max(0,min(1,1-f/radius))*.226
    }
    const wrist=T.MathUtils.smoothstep(z,68,94)
    const fold=sin(.71*z+.27*x+.127*y+1.21*sin(.18*x))+.62*cos(.86*z-.26*y+.73*sin(.16*x))
    const ripple=.048*sin(.87*y+.35*z)*sin(.66*x+.23*y)+fold*wrist*.284
    pos.setXYZ(i,x+ripple*a,y+ripple*b,z+ripple*c)
    const tone=ao*(.87+.075*b+ripple*.183)
    tint.push(tone,tone,tone)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  geo.computeVertexNormals()
  return geo
}


// Project the original smooth normals and occlusion onto a low-poly shell.
// Record positions at 1/64 mm and use one byte per normal component and AO.
function encode(geo:T.BufferGeometry,facesTarget=7800) {
  const {position,normal,color}=geo.attributes
  const indices=new Uint32Array(geo.index!.array)
  const [faces]=MeshoptSimplifier.simplify(indices,position.array as Float32Array,3,facesTarget*3,.012)
  const [order,count]=MeshoptSimplifier.compactMesh(faces)
  if(count>65535||faces.length>65535)throw Error('Unexpected glove complexity')
  const out=Buffer.alloc(4+count*10+faces.length*2)
  out.writeUInt16LE(count);out.writeUInt16LE(faces.length,2)
  for(let v=0;v<order.length;v++){
    const id=order[v]
    if(id>=count)continue
    const addr=4+10*id
    for(let axis=0;axis<3;axis++){
      out.writeInt16LE(Math.round(64*position.getComponent(v,axis)),addr+2*axis)
      out.writeInt8(Math.round(127*normal.getComponent(v,axis)),addr+6+axis)
    }
    out.writeUInt8(Math.round(255*max(0,min(1,color.getX(v)))),addr+9)
  }
  faces.forEach((v,i)=>out.writeUInt16LE(v,4+count*10+i*2))
  console.log(count,'vertices',faces.length/3,'triangles',out.length,'bytes')
  return out
}

await MeshoptSimplifier.ready
if(process.argv.includes('--owner')){
  const poses:Grip[]=['glass','bottle','slip','tray','point','clamp']
  writeFileSync('public/bar/service.mesh',Buffer.concat(poses.map(p=>encode(glove(p),4600))))
}else writeFileSync('public/bar/grip.mesh',Buffer.concat([encode(glove('whisk')),encode(glove('handle')),encode(glove('press'))]))
