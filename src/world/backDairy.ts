import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Game } from '../sim'
import { type Shop, type V, half } from './backKit'

/** The front carton stays open for prep. Empty reserve cartons and finished
 * foil bricks disappear independently, leaving their dated shelf tags. */
export function dairy(b:Shop,g:Game){
  const shelf=new T.Group()
  shelf.name='stock · dairy shelf'
  shelf.position.set(2.066,1.462,-.167)
  shelf.rotation.y=-half
  b.root.add(shelf)
  type Piece={at:V; tilt?:V; color?:number}
  function repeat(id:string,shape:T.BufferGeometry,tint:number,poses:Piece[],amount:()=>number){
    const mat=new T.MeshStandardMaterial({color:tint,roughness:.73})
    const draw=new T.InstancedMesh(shape,mat,poses.length)
    draw.name='stock · '+id
    draw.userData.noBake=true
    draw.castShadow=draw.receiveShadow=true
    shelf.add(draw)
    poses.forEach(({at,tilt,color},i)=>{
      const m=new T.Matrix4()
      if(tilt)m.makeRotationFromEuler(new T.Euler(...tilt))
      draw.setMatrixAt(i,m.setPosition(...at))
      if(color!==undefined)draw.setColorAt(i,new T.Color(color))
    })
    draw.computeBoundingSphere()
    const count=()=>Math.min(poses.length,amount())
    const apply=(n:number)=>{draw.count=n;draw.visible=n>0}
    apply(count())
    b.watch(count,apply)
  }

  const eggs:Piece[]=[],cases:Piece[]=[],dividers:Piece[]=[]
  for(let i=0;i<3;i++){
    const z=.202-.178*i
    cases.push({at:[-.616,.022,z]})
    for(let j=0;j<5;j++)dividers.push({at:[-.616+(j-2)*.056,.044,z]})
    for(let j=0;j<12;j++){
      const x=-.616+(j%6-2.5)*.056
      eggs.push({at:[x,.057,z+(j<6?.034:-.034)],tilt:[.11*Math.cos(i+j),0,.15*Math.sin(j)],
        color:[0xfbe3b3,0xcd834b,0xf3c486,0xeebb87,0xba774c][(i*7+j*3)%5]})
    }
  }
  const pulp=0xb3a78e
  const cartons=()=>Math.max(1,Math.ceil(g.inventory.egg.qty/12))
  repeat('egg cartons',new RoundedBoxGeometry(.354,.043,.153,1,.013),pulp,cases,cartons)
  repeat('pulp dividers',new T.CylinderGeometry(.008,.025,.057,5),pulp,dividers,()=>cartons()*5)
  repeat('carton lid',new RoundedBoxGeometry(.353,.155,.021,1,.01),pulp,
    [{at:[-.616,.108,.109],tilt:[-.21,0,0]}],()=>1)
  const egg=new T.LatheGeometry(Array.from({length:13},(_,i)=>{
    const a=i*Math.PI/12
    return new T.Vector2(Math.sin(a)*(.023+.0025*Math.cos(a)),-Math.cos(a)*.034)
  }),12)
  repeat('eggs',egg,0xffffff,eggs,()=>Math.ceil(g.inventory.egg.qty))

  const butter:Piece[]=[],sleeves:Piece[]=[],seams:Piece[]=[]
  for(let i=0;i<20;i++){
    const j=i%2
    const x=j?-.127:-.286
    const y=.029+.057*Math.floor(i%8/2)
    const z=.208-.106*Math.floor(i/8)
    butter.push({at:[x,y,z]})
    sleeves.push({at:[x+.015,y,z]})
    seams.push({at:[x-.05,y+.006,z+.0469],tilt:[0,0,-.63]})
  }
  const count=()=>Math.ceil(g.inventory.butter.qty/250)
  repeat('butter',new RoundedBoxGeometry(.148,.056,.093,1,.006),0xffdc8a,butter,count)
  repeat('foil sleeves',new RoundedBoxGeometry(.055,.057,.094,1,.003),0xfff4df,sleeves,count)
  repeat('foil creases',new T.BoxGeometry(.047,.002,.001),0xac8548,seams,count)
}
