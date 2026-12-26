import * as T from 'three'
import {box,group,random,shape,texture} from './build'
import {grain} from './pastryKit'
import type {Palette} from './interior'
import type {Stationery} from './shelfStationery'

const {PI,sin,cos,max}=Math
const tau=2*PI
const rows=['classic','sesame','poppy','toast'] as const

function bake(){
  const map=texture('shelf-bagels-d')
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00092,roughness:.43})
}

function ring(kind:number,seed:number,detail:boolean){
  const n=detail?22:13
  const geo=new T.PlaneGeometry(1,1,n,detail?10:8)
  const {position:p,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const t=uv.getX(i)*tau,a=uv.getY(i)*tau-PI*.5
    const f=grain(sin(t)*2,cos(t)*2,seed)
    const seam=grain(sin(t)*3+cos(a),cos(t)*3+sin(a),seed+13)
    const swell=.023*(1+.068*f+.04*seam)
    const pinch=.0025*T.MathUtils.smoothstep(cos(t+.59+sin(a)*.247),.958,1)
    const radius=.035+.0029*f+swell*cos(a)-pinch
    p.setXYZ(i,1.035*radius*sin(t),max(0,.0212+swell*sin(a)+.0015*seam-pinch),radius*cos(t))
    uv.setXY(i,uv.getX(i),1-(kind+.015+.97*uv.getY(i))/rows.length)
  }
  geo.computeVertexNormals()
  // Smooth the UV seam where both sides meet at the front of a ring.
  const {normal}=geo.attributes
  const v=new T.Vector3(),b=new T.Vector3()
  for(let i=0;i<p.count;i+=n+1){
    v.fromBufferAttribute(normal,i).add(b.fromBufferAttribute(normal,i+n)).normalize()
    for(const j of [i,i+n])normal.setXYZ(j,v.x,v.y,v.z)
  }
  return geo
}

// The inclined bins hold small rows of upright bread with a backstop.
// Taller stands sit on the serving bar, low stands in a shallow wall bay.
export function bagelStand(m:Palette,labels:Stationery){
  const dough=bake()
  return (g:T.Group,seed:number,counter:boolean)=>{
    const r=random(219*seed+11)
    const lift=counter?.058:.013
    box(g,m.wood,0,.011,0,.646,.022,.291)
    box(g,m.trim,0,.022+lift*.5,0,.62,lift,.26)
    box(g,m.wood,0,.031+lift,0,.623,.018,.269)
    box(g,m.trim,0,.108+lift,-.13,.627,.172,.019)
    box(g,m.wood,0,.047+lift,.137,.64,.026,.012)
    for(const x of [-.312,0,.312]){
      box(g,m.trim,x,.071+lift,0,.014,.101,.277)
      box(g,m.brass,x,.042+lift,.144,.008,.014,.002)
    }
    for(const s of [-1,1]){
      const kind=(seed+(s>0?1:0))%rows.length
      const x=.156*s
      const t=group(g,x,.04+lift,0)
      const paper=new T.PlaneGeometry(.291,.249,9,8)
      const edges=paper.attributes.position
      for(let j=0;j<edges.count;j++){
        const x=edges.getX(j),y=edges.getY(j)
        const sideCurl=(x/.1455)**10,frontCurl=(y/.1245)**12
        edges.setZ(j,.00056+r()*.00032+.012*sideCurl*(.49+r()*.63)+.017*frontCurl*(.42+r()*.61))
      }
      paper.computeVertexNormals()
      shape(t,paper,m.white,0,0,.003).rotation.x=-Math.PI/2
      const crumbs=counter?12:5
      for(let j=0;j<crumbs;j++){
        const flake=shape(t,new T.TetrahedronGeometry(.00112+.0024*r()),m.wood,(r()-.5)*.258,.00172,.079+r()*.036)
        flake.scale.set(.73+.58*r(),.71,.79)
      }
      for(const side of [-1,1]){
        const count=2+(seed+(side===s?1:0))%2
        for(let j=0;j<count;j++){
          const geo=ring(kind,seed*31+j*7+s+side*5,counter)
          geo.rotateY(r()*tau)
          geo.rotateX(1.13+r()*.14)
          geo.rotateY((r()-.5)*.143)
          geo.computeBoundingBox()
          shape(t,geo,dough,side*.069+.004*(r()-.5),.00072-geo.boundingBox!.min.y,-.064+j*.063)
            .name='Hand-rolled bagel'
        }
      }
      const center=x+.02*s+.052*(r()-.5)
      const height=counter?.148+(kind%2)*.034:.152+.025*r()
      labels.ticket(g,rows[kind],center,.084+lift,-.13,height+.014*r(),.156,(r()-.5)*.253)
      if(counter){
        const face=labels.print(g,rows[kind],.056,true)
        face.position.set(x+.014*(r()-.5),.049,.131)
        face.rotation.z=.12*(r()-.5)
      }
    }
  }
}
