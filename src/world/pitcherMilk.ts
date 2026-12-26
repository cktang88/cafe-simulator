import * as T from 'three'
import {mat,shape} from './build'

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
  const liquid=shape(jug,pool,mat(color,.298))
  liquid.name='pitcher-milk'
  liquid.frustumCulled=false
  const {position,normal}=pool.attributes
  // In the mesh local frame the mouth turns inward at the highest ring.
  // The last ring lies on the axis at the bottom of the pitcher.
  const inside=Math.ceil(rings/2)
  const write=(index:number,x:number,z:number,base:number,slope:number)=>{
    position.setXYZ(index,x,base-x*slope,z)
  }
  return (tilt:number,amount:number)=>{
    const slope=Math.tan(tilt)
    const drop=.0014+.073*(1-amount)**3
    const base=-jug.position.y-jug.position.x*slope-drop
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
