import * as T from 'three'
import {ball,group,cyl,lathe,rod,shape} from './build'
import type {Palette} from './interior'

// All profiles share a mount at y = 1. Keep the globe and the reflector
// separate so changing a finish never changes the colour of the diffuser.
type Fitting=Pick<Palette,'design'|'lamp'|'brass'|'iron'|'trim'|'ceramic'>
export function luminaire(root:T.Group,m:Fitting,x:number,y:number,z:number,r:number){
  const kind=m.design.shade
  const g=group(root,x,y,z)
  g.scale.setScalar(r)
  const rim=(radius:number,h:number,metal=m.brass,thickness=.027)=>{
    const o=shape(g,new T.TorusGeometry(radius,thickness,6,36),metal,0,h,0)
    o.rotation.x=Math.PI/2
  }
  cyl(g,m.brass,0,1.23,0,.211,.62,.16)
  cyl(g,m.brass,0,1.5,0,.19,.11)
  if(kind==='globe'){
    cyl(g,m.brass,0,.989,0,.39,.18,.226)
    rim(.41,.915,m.iron,.041)
    ball(g,m.lamp,0,0,0,1,32)
  }else if(kind==='schoolhouse'){
    lathe(g,m.lamp,[[0,-.86],[.29,-.84],[.38,-.77],[.41,-.68],[.79,-.51],[.98,-.37],
      [1.06,-.21],[1.06,-.086],[1,-.03],[.78,.133],[.58,.354],[.47,.507],[.466,.724],[0,.754]],40)
    cyl(g,m.brass,0,.87,0,.477,.27,.396)
    rim(.481,.747);rim(.442,.94)
  }else if(kind==='lantern'){
    const amber=m.lamp
    lathe(g,amber,[[0,-1.14],[.26,-1.05],[.53,-.72],[.589,-.23],[.55,.37],[.358,.746],[.19,.94],[0,.95]],30)
    rim(.68,-.81);rim(.78,.43)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a)
      rod(g,m.iron,[.68*dx,-.81,.68*dz],[.78*dx,.43,.78*dz],.017,.017,6)
      rod(g,m.iron,[.78*dx,.43,.78*dz],[.2*dx,.95,.2*dz],.017,.017,6)
      rod(g,m.iron,[.68*dx,-.81,.68*dz],[0,-1.19,0],.017,.017,6)
    }
  }else if(kind==='drum'){
    cyl(g,m.lamp,0,.224,0,1,1.39,.94,40)
    for(const y of [-.446,.89])rim(y>0?.941:1,y,m.trim,.052)
    for(let i=0;i<36;i++){
      const a=i*Math.PI/18,dx=Math.cos(a),dz=Math.sin(a)
      rod(g,m.trim,[dx,-.44,dz],[.94*dx,.89,.94*dz],.018,.018,5)
    }
    cyl(g,m.brass,0,.94,0,.31,.186)
  }else{
    const cone=kind==='cone'
    const shell=cone?[[1.18,-.174],[1.18,-.1],[.245,.905],[.216,1],[0,1]]:
      [[1.1,-.185],[1.11,-.096],[1.062,-.036],[.81,.136],[.626,.382],[.49,.751],[.363,.845],[.246,.872],[.204,1],[0,1]]
    lathe(g,m.iron,shell,44)
    lathe(g,m.ceramic,shell.slice().reverse().map(([x,y])=>[x*.96,y-.032]),44)
    rim(shell[0][0],-.145,m.brass,.046)
    ball(g,m.lamp,0,-.153,0,cone?.394:.514,22)
  }
}
