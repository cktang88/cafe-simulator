import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {mat,pbr,random,type Point} from './build'
import {StreetMesh} from './streetMesh'

const {PI,sin,cos}=Math

// A stem grows along the central vein, with a separate cupped surface on
// each side. Paired leaflets overlap naturally without using plant cards.
function leaf(mesh:StreetMesh,c:T.Color,start:Point,angle:number,length:number,rise:number) {
  const [x,y,z]=start
  const point=(t:number,side:number):Point=>{
    const width=side*length*(.009+.254*Math.pow(sin(t*PI),.71))
    return [
      x+length*t*sin(angle)+width*cos(angle),
      y+rise*t+length*(.268*sin(t*PI)-Math.abs(side)*.093*sin(t*PI)),
      z+length*t*cos(angle)-width*sin(angle),
    ]
  }
  for(const s of [-1,1]) {
    const a=Math.min(0,s),b=Math.max(0,s)
    for(let j=0;j<3;j++) {
      const t=j/3
      mesh.quad(c,point(t,a),point(t,b),point(t+1/3,b),point(t+1/3,a),.53+t*.54,.71+t*.54)
    }
  }
}

export function plantings(g:T.Group,d:InteriorDesign) {
  if(d.foliage==='none')return
  const pots=new StreetMesh(1.51),growth=new StreetMesh(),stems=new StreetMesh()
  const r=random(20286)
  const ceramic=new T.Color(d.ceramic)
  const terracotta=new T.Color(0xad633d).lerp(new T.Color(d.accent),.23)
  const colors=[0x314624,0x425827,0x5c7137,0x708742,0x92a151].map(c=>new T.Color(c))
  const flower=new T.Color(d.accent).lerp(new T.Color(0xff8755),.51)
  const petal=new T.Color(d.paper)
  function plant(x:number,y:number,z:number,small=false,blossoms=false) {
    for(const b of [pots,growth,stems])b.frame(x,z,PI)
    const h=small?.186:.445,radius=small?.096:.194
    const profile=[[0,.667],[.017,.729],[.052,.743],[.066,.684],[.087,.727],[.144,.787],
      [.662,.893],[.804,.927],[.819,.901],[.834,.951],[.856,.964],[.942,.986],[.956,1],
      [.993,.986],[1,.922],[.988,.881],[.959,.876],[.895,.837]]
    const clay=small?terracotta:ceramic
    pots.revolve(clay,profile.map(([a,b])=>[radius*b,y+h*a]),small?16:28)
    stems.revolve(0x36251b,[[radius*.88,y+h*.904],[radius*.41,y+h*.93],[.001,y+h*.934]],16)
    const root=y+h*.893, size=small?.411:d.foliage==='spare'?.679:1
    const count=small?8:19
    for(let i=0;i<count;i++){
      const a=i*2.399+r()*.37
      const height=size*(.35+.472*i/count+r()*.093)
      const width=size*(.219-.162*i/count)*(.81+r()*.23)
      const node=(t:number):Point=>{
        const radius=width*Math.pow(t,.71)
        const direction=a+.39*t
        return [radius*sin(direction),root+t*height,radius*cos(direction)]
      }
      stems.tube(0x635332,[node(0),node(.41),node(.79),node(1)],
        [.012*size,.009*size,.005*size,.002*size],4)
      const leaves=small?8:13
      for(let j=0;j<leaves;j++){
        const at=node(.23+.77*j/(leaves-1))
        const dir=a+1.51*(j%2?1:-1)+r()-.36
        const length=size*(.109+.061*r())
        const rise=(r()-.29)*length
        leaf(growth,colors[Math.floor(r()*colors.length)],at,dir,length,rise)
      }
      if(blossoms && i%2){
        for(let k=0;k<6;k++)leaf(growth,i%3?flower:petal,node(1),k*PI/3,.027,.011)
      }
    }
  }

  for(const side of [-1,1]){
    plant(side*1.378,-.015,-8.676)
    if(d.foliage==='garden'){
      plant(side*3.793,.741,-8.402,true,true)
      plant(side*3.545,.741,-8.402,true)
    }
  }
  const glaze=pbr('wall',0xffffff,1,1,.25,.68)
  glaze.color.setRGB(3.21,4.953,8.444)
  pots.draw(g,'entry pots',glaze,true)
  stems.draw(g,'plant stems',mat(0xffffff,.76))
  const leaves=mat(0xffffff,.47)
  leaves.side=T.DoubleSide
  growth.draw(g,'bay and geraniums',leaves,true)
}
