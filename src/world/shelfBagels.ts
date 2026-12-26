import * as T from 'three'
import {box,canvasTex,group,random,shape} from './build'
import {grain} from './pastryKit'
import type {Palette} from './interior'
import type {Stationery} from './shelfStationery'

const {PI,sin,cos,abs,max}=Math
const tau=2*PI
const rows=['classic','sesame','poppy','toast'] as const
const w=576,h=224

// Distant display samples share this texture. The crust is unwrapped along
// the ring, so the small seeds follow the dough on both faces of the torus.
function bake(){
  const map=canvasTex(w,h*rows.length,c=>{
    const r=random(317)
    const img=c.createImageData(w,h*rows.length)
    for(let y=0;y<img.height;y++)for(let x=0;x<w;x++){
      const i=(x+y*w)*4
      const a=(y%h)/h*tau-PI*.5
      const u=x/w*tau
      const band=Math.floor(y/h)
      const freckles=grain(x*.181,y*.194,band)*.14+.18*(r()-.5)
      const skin=grain(sin(u)*2.5+cos(a),cos(u)*2.5+sin(a),.014*y)*.38+
        grain(x*.041,y*.064,band)*.19
      const heat=1.04+.71*skin+freckles-.14*abs(cos(a))-.17*(1-max(sin(a),0))
      const burnt=.17*max(.0,1.-abs((y%h)/h-.24)*20.)
      img.data[i]=(201+band*3)*heat+27
      img.data[i+1]=103*heat*heat+29-burnt*84
      img.data[i+2]=39*heat**3+10-burnt*24
      img.data[i+3]=255
    }
    c.putImageData(img,0,0)
    for(let j=1;j<rows.length;j++) {
      const count=j===2?1660:j===3?642:417
      for(let i=0;i<count;i++){
        const x=r()*w,y=h*(j+.5+(r()-.5)*.46)
        const sesame=j===1||j===3&&r()>.54
        const l=sesame?2.5+r()*1.58:1.14+r()*1.2
        const b=sesame?.88+r()*.93:.91+r()*.72
        const a=r()*PI
        const tint=sesame?(r()>.33?'#f4d293':'#d9ac6c'):r()<.4?'#402619':'#312828'
        for(const layer of [-1,0,1]){
          c.fillStyle=layer<0?'#47180197':layer===0?tint:'#ffffff62'
          c.beginPath()
          c.ellipse(x,y-layer*.93,l*(layer>0?.77:1),b*(layer>0?.44:1),a,0,tau)
          c.fill()
        }
      }
    }
  })
  map.wrapS=T.RepeatWrapping
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.00092,roughness:.43})
}

function ring(kind:number,seed:number,detail:boolean){
  const n=detail?22:14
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
      for(let j=0;j<7;j++){
        const flake=shape(t,new T.TetrahedronGeometry(.00082+.00153*r()),m.wood,(r()-.5)*.237,.00164,.092+r()*.019)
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
      const center=x+.025*s+.024*(r()-.5)
      const height=counter?.144+(kind%2)*.039:.168
      labels.ticket(g,rows[kind],center,.084+lift,-.13,height+.014*r(),.156,(r()-.5)*.18)
      if(counter){
        const face=labels.print(g,rows[kind],.056,true)
        face.position.set(x,.048,.131)
      }
    }
  }
}
