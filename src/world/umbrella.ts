import * as T from 'three'
import {batch,cyl,group,line,mat,shape,vec,type Point} from './build'
import {fingers,handAxes,sleeve} from './guestHands'
import {limb} from './limb'

// Scalloped, stitched canopy with eight gently bowed metal ribs. The
// handle moves with the wearer's shoulder. The walking clip drives the
// remainder of the body, including the free arm.
export function umbrella(root:T.Group,actor:T.Group,id:number,short:boolean){
  const stick=group(root)
  stick.name='umbrella'
  const fabric=mat([0x99432d,0x243841,0x496253,0x82502c,0x2d2a37,0x355465][id%6],.52)
  fabric.side=T.DoubleSide
  const steel=mat(0x241c17,.34,.61)
  const points:number[]=[],index:number[]=[]
  const n=40,rings=5
  for(let j=0;j<=rings;j++)for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n
    const u=j/rings,fold=Math.sin(Math.PI*(i%5)/5)
    const r=(.428-.033*fold)*u
    const y=.854-u*u*(.173+.016*fold)
    points.push(r*Math.sin(a),y,r*Math.cos(a))
    if(j){
      const b=j*n+i,c=j*n+(i+1)%n
      index.push(b-n,b,c,b-n,c,c-n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  shape(stick,geo,fabric)
  for(let i=0;i<n;i+=5){
    const bent:Point[]=[]
    for(let j=0;j<=rings;j++){
      const k=(j*n+i)*3
      bent.push([points[k],points[k+1]-.004,points[k+2]])
    }
    line(stick,steel,bent,.0033,4,6)
  }
  cyl(stick,steel,0,.439,0,.007,.911,.007,8)
  cyl(stick,steel,0,-.004,0,.014,.141,.014,8)
  line(stick,steel,[[0,-.06,0],[0,-.117,0],[0,-.151,.025],[0,-.139,.073],[0,-.11,.073]],.012,5)
  batch(stick)
  const bend=limb(actor,'RUpperArm','RForearm','RHand')
  const curl=fingers(actor,'R',-1)
  const roll=sleeve(actor,'R')
  const grip=handAxes(vec(.49,.26,.92),vec(.9,0,-.41))
  const wrist=vec(-.224,0,.238),pole=vec(-.65,-.98,-.41)
  return (t:number)=>{
    const weight=short?1.18:1.276
    wrist.y=weight+.014*Math.sin(t*10.79)
    bend(1,wrist,pole,grip)
    curl(1,'rest',t,1)
    roll(1,false)
    stick.position.set(wrist.x+.068,wrist.y+.008,wrist.z+.047)
    stick.rotation.set(-.245+.018*Math.cos(t*5.38),.044*Math.cos(t*5.01),.021)
  }
}
