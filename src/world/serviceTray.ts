import * as T from 'three'
import {liveAssets} from '../paint'
import {lathe,mat,pbr} from './build'

// Keep the underside and outer edge fixed to the grip used by both rigs.
// The top veneer curls over the two darker laminations on the cut edge.
// Rings are [radius, height, diffuse multiplier] in metres.
export function serviceTray(root:T.Group,foot:number,wood:string){
  const face=new T.Color(0xb88455).lerp(new T.Color(wood),.4)
  const finish=liveAssets()?pbr('walnut',face,1,1,.35,.86):mat(face,.48)
  if(finish.map){
    const grain=new T.Color(0x736f69)
    finish.color.multiply(new T.Color(1/grain.r,1/grain.g,1/grain.b))
  }
  finish.vertexColors=true
  // The footprint moves with the cup. Put the contact on the receiving
  // surface, so the shadow can't float, sort over ice, or outlive a swap.
  const rings=[
    [0,-.008,.58],[.079,-.008,.71],[.083,-.0072,.79],[.0978,.001,.77],
    [.099,.0025,.85],[.0988,.0036,.55],[.0986,.0045,1.05],[.0983,.0056,.48],
    [.098,.0068,.93],[.097,.008,1.1],[.095,.008,1],[.083,.0018,.89],
    [.076,0,.85],[.068,0,.99],[foot+.028,0,1],[foot+.015,0,.83],
    [foot+.007,0,.55],[foot+.002,0,.29],[foot,0,.13],[0,0,.13],
  ]
  const tray=lathe(root,finish,rings,32)
  tray.name='Bentwood serving tray'
  const {position,uv}=tray.geometry.attributes
  const tint=new T.BufferAttribute(new Float32Array(position.count*3),3)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    // The same straight-grained sheet continues across the base, bevel
    // and rim. The lathe's default UVs would pinch at the centre.
    uv.setXY(i,.484+1.64*z-.49*x,.516+.42*z+1.23*x+position.getY(i))
    const v=rings[i%rings.length][2]
    tint.setXYZ(i,v,v,v)
  }
  tray.geometry.setAttribute('color',tint)
  return tray
}
