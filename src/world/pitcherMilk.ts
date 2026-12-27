import {canPaint} from '../paint'
import * as T from 'three'
import {canvasTex,mat,random,shape} from './build'

// The rim occludes light inside the pitcher. The brightest patch is
// nearest the spout (-X in the jug, v=0 in the circle's original UVs).
// A broken line of tiny bubbles gathers against the wall.
function meniscus(){
  return canvasTex(128,128,c=>{
    const gradient=c.createRadialGradient(64,97,7,64,64,64)
    gradient.addColorStop(0,'#fffefd')
    gradient.addColorStop(.63,'#dbd5cc')
    gradient.addColorStop(.92,'#b7aea3')
    gradient.addColorStop(.995,'#695951')
    c.fillStyle=gradient
    c.fillRect(0,0,128,128)
    const rng=random(77)
    for(let i=0;i<142;i++){
      const a=rng()*Math.PI*2,r=62-13*rng()**3
      const x=64+r*Math.sin(a),y=64+r*Math.cos(a)
      const size=.23+1.24*rng()**4
      c.beginPath()
      c.arc(x,y,size,0,Math.PI*2)
      c.strokeStyle='#6c564c88'
      c.lineWidth=.58
      c.stroke()
      c.fillStyle='#fffdf484'
      c.fill()
    }
  })
}

// The lip, sides, taper and bottom are the steel jug's own geometry.
// Intersect the inside profile at each longitude with a horizontal plane
// through the pour. At a steep tilt the foam touches the inner floor well
// before the far wall. A circular or merely elliptical pool spills out.
export function pitcherMilk(jug:T.Group,color:number){
  const metal=jug.getObjectByName('prep-pitcher / gloss') as T.Mesh
  const {position:wall,uv}=metal.geometry.attributes
  let rings=1
  while(rings<uv.count&&uv.getX(rings)===0)rings++
  const segments=wall.count/rings-1
  const pool=new T.CircleGeometry(.044,segments)
  const surface=mat(color,.298)
  if(canPaint())surface.map=meniscus()
  const liquid=shape(jug,pool,surface)
  liquid.name='pitcher-milk'
  liquid.frustumCulled=false
  const {position,normal}=pool.attributes
  // In the mesh local frame the mouth turns inward at the highest ring.
  // The last ring lies on the axis at the bottom of the pitcher.
  const inside=Math.ceil(rings/2)
  const write=(index:number,x:number,z:number,base:number,slope:number)=>{
    position.setXYZ(index,x,base-x*slope,z)
  }
  return (tilt:number,amount:number,measured=Infinity)=>{
    const slope=Math.tan(tilt)
    const drop=.0014+.073*(1-amount)**3
    const base=Math.min(measured,-jug.position.y-jug.position.x*slope-drop)
    write(0,0,0,base,slope)
    for(let i=0;i<=segments;i++){
      const start=i*rings
      let j=start+inside
      let distance=wall.getY(j)+slope*wall.getX(j)-base
      let x=wall.getX(j),z=wall.getZ(j)
      while(distance>0&&++j<start+rings){
        const d=wall.getY(j)+slope*wall.getX(j)-base
        if(d<=0){
          const t=distance/(distance-d)
          x=T.MathUtils.lerp(wall.getX(j-1),wall.getX(j),t)
          z=T.MathUtils.lerp(wall.getZ(j-1),wall.getZ(j),t)
        }
        distance=d
      }
      write(i+1,x,z,base,slope)
    }
    const a=Math.sin(tilt),b=Math.cos(tilt)
    for(let i=0;i<normal.count;i++)normal.setXYZ(i,a,b,0)
    position.needsUpdate=normal.needsUpdate=true
  }
}
