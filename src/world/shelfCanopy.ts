import * as T from 'three'
import {box,group,lathe,line,random,rod,type Point} from './build'
import {StreetMesh} from './streetMesh'
import type {Palette} from './interior'

const {sin,cos,PI}=Math

// A wall rail hangs below the middle board in the unoccupied return bay.
// Hooks cross the open handle, keeping the cup rims clear of their neighbours.
export function cupRail(back:T.Group,m:Palette,x:number){
  const rail=group(back,x,1.978,.257)
  rail.name='Hanging espresso cups'
  for(const s of [-1,1]){
    box(rail,m.iron,s*.328,.0605,0,.028,.011,.057)
    box(rail,m.iron,s*.328,.026,0,.018,.061,.023)
  }
  rod(rail,m.iron,[-.36,0,0],[.36,0,0],.011,.011,10)
  for(let j=0;j<4;j++){
    const hook=group(rail,(j-1.5)*.155,0,0)
    line(hook,m.brass,[[0,.003,-.015],[0,.015,0],[0,0,.015],[0,-.03,.006],
      [0,-.054,-.009],[0,-.064,.004],[0,-.055,.019]],.003,5,13)
    const cup=group(hook,.015,-.123,.005,.32+sin(j*4.51)*.35)
    const glaze=j===1?m.panels:j===3?m.accent:m.ceramic
    cup.rotation.z=1.813
    const body=group(cup,0,-.041,0)
    lathe(body,glaze,[[0,0],[.03,0],[.035,.01],[.044,.053],[.044,.077],
      [.04,.077],[.039,.051],[.026,.01],[0,.01]],13)
    line(body,glaze,[[.041,.065,0],[.062,.062,0],[.068,.043,0],
      [.062,.025,0],[.037,.019,0]],.005,5,8)
  }
}

// Vines climb out of the soil before draping over the front lip. The
// optional planting has its own mesh so pruning it leaves the static bake intact.
export function canopy(back:T.Group,m:Palette){
  const density=m.design.foliage
  if(density==='none')return
  const mesh=new StreetMesh()
  const level=2.58
  function plant(x:number,seed:number,scale:number,reach:number,glaze:string){
    const rand=random(seed)
    const wide=seed===92
    const greens=wide?[0x36572c,0x537330,0x668334]:[0x405f26,0x55783a,0x759748,0x3a592d]
    mesh.frame(x,.218)
    const body=new T.Color(glaze)
    const r=.124*scale,h=.213*scale
    mesh.revolve(body,[[r*.71,level],[r*.79,level+.008],[r*.8,level+.024],
      [r*.88,level+.028],[r,level+h-.019],[r*1.018,level+h-.011],[r*1.018,level+h],
      [r*.916,level+h],[r*.89,level+h-.039]],18)
    mesh.revolve(0x3f3022,[[r*.909,level+h-.018],[0,level+h-.018]],14)

    function leaf(p:Point,dir:number,len:number,lift:number){
      const skew=(rand()-.5)*1.24
      const green=greens[Math.floor(rand()*greens.length)]
      const widths=wide?[.014,.24,.317,.342,.293,.177,.009]:[.043,.317,.38,.36,.266,.15,.006]
      function point(i:number,s:number):Point{
        const t=i/6,w=widths[i]*s,fold=sin(t*PI)
        return [
          p[0]+len*(t*dir+w*cos(skew)),
          p[1]+len*(t*lift+.12*fold+dir*w*.51),
          p[2]+len*(.36*t+w*sin(skew)+(.16-.11*Math.abs(s))*fold),
        ]
      }
      for(const s of [-1,1])for(let j=0;j<6;j++){
        const a=Math.min(0,s),b=Math.max(0,s)
        mesh.quad(green,point(j,a),point(j+1,a),point(j+1,b),point(j,b),s<0?.76:1.16,s<0?1.16:.82)
      }
    }
    // Distinct upward shoots provide a silhouette even at a low eye height.
    for(let k=0;k<7;k++){
      const a=k*2.4
      const tip:Point=[sin(a)*.17*scale,level+h+(.084+rand()*.194)*scale,cos(a)*.085*scale]
      mesh.tube(0x476123,[[0,level+h-.032,0],[tip[0]*.4,tip[1]-.096,tip[2]*.38],tip],[.004,.003,.0025],4)
      leaf(tip,sin(a)*.74,(.133+.084*rand())*scale,.29+rand()*.41)
    }
    for(let j=0;j<4;j++){
      const run:Point[]=[]
      const length=reach*(j===1?1:.42+rand()*.48)
      for(let i=0;i<=12;i++){
        const t=i/12
        const p:Point=[
          (.051*(j-1.5)*(1+1.93*t)+.035*sin(j*1.8+8*t))*scale,
          level+h-.028+.127*sin(Math.min(1,t*2.46)*PI)-Math.max(0,(t-.33)/.67)*length,
          .252*Math.min(1,3.1*t)+.019*sin(j+7*t),
        ]
        run.push(p)
        if(!i)continue
        const dir=(i+j)%2===0?1:-1
        const tip:Point=[p[0]+.028*dir,p[1]+.01,p[2]+.012]
        mesh.rod(0x637840,p,tip,.0025,.0019,3)
        leaf(tip,dir*(.35+.41*rand()),(.096+.071*rand())*(1-.35*t)*scale,-.83)
      }
      mesh.tube(0x425426,run,[.0033],4)
    }
  }
  plant(2.198,36,.98,.843,m.design.panels)
  if(density==='garden'){
    plant(2.935,92,1.08,.527,m.design.ceramic)
    plant(-2.231,17,.94,.723,m.design.accent)
  }
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.68})
  const pots=mesh.draw(back,'Trailing shelf pots',material,true)
  // Blend the normals of adjacent strips while retaining the central crease.
  const {position,normal}=pots.geometry.attributes
  const n=new T.Vector3(),other=n.clone()
  for(let i=4;i<position.count-3;i++){
    if(position.getX(i)!==position.getX(i-3)||position.getZ(i)!==position.getZ(i-3)
      ||position.getY(i)!==position.getY(i-3))continue
    n.fromBufferAttribute(normal,i).add(other.fromBufferAttribute(normal,i-3)).normalize()
    for(const j of [i-3,i-2,i,i+3])normal.setXYZ(j,n.x,n.y,n.z)
  }
  material.envMapIntensity=1.12
  material.fog=true
}
