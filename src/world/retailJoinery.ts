import * as T from 'three'
import {box,cyl,group,lathe,mat,random,rod,shape} from './build'
import type {Palette} from './interior'

// A continuous veneer around drilled holes. The shaded inner walls have real
// depth, a useful cue up close when looking sideways along the peg rails.
function pegboard(g:T.Group,m:Palette){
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
      const rim=Math.min(1,(1.14-Math.abs(a))*6,(2.47-b)*5.2)
      const light=[1,.91,.127][ring]*(.51+.49*Math.max(0,rim))
      tint.push(light,light,light)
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
  const wood=m.wood.clone()
  wood.vertexColors=true
  shape(g,surface,wood)
}

export function frame(g:T.Group,m:Palette){
  const peg=m.design.retail==='pegboard'
  const paint=peg?m.wood:m.trim
  box(g,m.panels,0,1.779,.007,2.3,1.35,.01)
  for(const y of [1.112,1.447,2.467]){
    box(g,paint,0,y,.142,2.31,.027,.276,.003)
    box(g,m.brass,0,y-.004,.281,2.306,.005,.003)
  }
  for(const s of [-1,1]){
    box(g,paint,1.14*s,1.79,.138,.03,1.326,.268,.005)
    box(g,paint,.381*s,1.278,.136,.024,.322,.262)
  }
  if(peg)pegboard(g,m)
  else{
    for(let i=-10;i<=10;i++)box(g,m.wood,i*.107,1.957,.021,.105,.996,.017,.004)
    for(const x of [-.295,.471]){
      box(g,m.trim,x,1.961,.139,.028,1.002,.24,.004)
      box(g,m.brass,x,1.961,.261,.011,.971,.005)
    }
  }
  for(const y of [1.754,2.069]){
    box(g,paint,.086,y,.147,.738,.023,.222,.003)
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

// Curved, ribbed leaves on short individual stems. The loose crowns taper to
// a drip tip and are sized to stay inside the wall cabinet's footprint.
export function foliage(g:T.Group,m:Palette){
  if(m.design.foliage==='none')return
  const rand=random(822)
  const leaves=mat(0xffffff,.48)
  leaves.side=T.DoubleSide
  leaves.vertexColors=true
  const collection=m.design.foliage==='garden'?
    [[-.972,.79],[-.646,1],[-.189,.731],[.19,.983],[.581,.747],[.961,.94]]:
    [[-.84,.83],[.832,.88]]
  const pos:number[]=[],colors:number[]=[],indices:number[]=[]
  for(const [x,size] of collection) {
    const y=2.48,z=.14
    const pot=group(g,x,y,z)
    pot.scale.setScalar(size)
    lathe(pot,rand()>.5?m.ceramic:m.panels,[[0,0],[.062,0],[.073,.01],[.091,.127],[.094,.141],[.084,.142],[.08,.128]],16)
    cyl(pot,m.iron,0,.128,0,.081,.011,.081,16)
    cyl(pot,m.brass,0,.024,0,.075,.006,.075,16)
    for(let i=0;i<17;i++){
      const angle=i*2.398+rand()*.61
      const sine=Math.sin(angle),cosine=Math.cos(angle)
      const radius=(.027+rand()*.04)*size
      const height=(.055+rand()*.091)*size
      const turn=rand()
      const green=new T.Color([0x29662e,0x44712d,0x74902a,0x394b18,0x4b672c][i%5])
      const xx=x+radius*sine,yy=y+.131*size+height,zz=z+.67*radius*cosine
      rod(g,m.leaf,[x+.014*sine,y+.117*size,z+.017*cosine],[xx,yy,zz],.0019,.0012,4)
      const base=pos.length/3
      for(let j=0;j<6;j++){
        const t=j/5
        const width=.003+.036*size*Math.sin(Math.PI*t)**.78
        for(let k=0;k<3;k++){
          const w=width*(k-1)
          const rise=(.099*Math.sin(2.71*t)+.018*t-turn*.158*t*t)*size
          pos.push(xx+.102*sine*t*size+w*cosine, yy+rise-(k===1?0:.009), zz+.071*cosine*t*size-w*sine)
          const shade=[.65,1.27,.93][k]*(.86+t*.21)
          colors.push(green.r*shade,green.g*shade,green.b*shade)
          if(j<5&&k<2){
            const n=base+3*j+k
            indices.push(n,n+3,n+1,n+3,n+4,n+1)
          }
        }
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  shape(g,geometry,leaves)
}
