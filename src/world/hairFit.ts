import * as T from 'three'

// In metres, the maximum distance of an imported fringe above its
// matching scalp. The curl at the back of guest0 needs more volume.
export const fringeDepth=(key:string)=>key==='guest11'?.0041:key==='guest5'?.0055:key==='guest0'?.032:0

// Closely cropped hair and swept fringes expose the shape of the
// underlying skull. Follow the cap even on styles without any cards.
// Leave headwear and voluminous curls on their original geometry.
const visibleCap=new Set(['guest4','guest6','guest8','guest9','guest12','guest15'])
export const roundCrown=(key:string)=>!!fringeDepth(key)||key.startsWith('staff')||visibleCap.has(key)

// The source caps and their paired alpha strips are separate skinned
// meshes. In bind space a flat strip can sit 14 mm above a short crop,
// showing as a second hairline in front of a window. Compress the excess
// along the nearest scalp normal, preserving each root and the painted UV.
export function fitCrown(head:T.BufferGeometry,cards:T.BufferGeometry,eyes:T.Vector3,key:string){
  const limit=fringeDepth(key)
  if(!limit)return
  const {position,normal}=head.attributes
  const strip=cards.getAttribute('position')
  const bun=key==='guest0'
  // Skip the face (guest0 also has lashes in the strip mesh).
  const candidates:number[]=[]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(bun?z<eyes.z-.142:y>eyes.y+.004)candidates.push(x,y,z,i)
  }
  for(let i=0;i<strip.count;i++){
    const x=strip.getX(i),y=strip.getY(i),z=strip.getZ(i)
    if(bun?z>eyes.z-.17:y<eyes.y+.01)continue
    let best=Infinity,nearest=-1
    for(let j=0;j<candidates.length;j+=4){
      const dx=x-candidates[j],dy=y-candidates[j+1],dz=z-candidates[j+2]
      const distance=dx*dx+dy*dy+dz*dz
      if(distance>=best)continue
      best=distance
      nearest=candidates[j+3]
      if(best===0)break
    }
    if(nearest<0||best===0)continue
    const a=normal.getX(nearest),b=normal.getY(nearest),c=normal.getZ(nearest)
    const over=(x-position.getX(nearest))*a+(y-position.getY(nearest))*b+(z-position.getZ(nearest))*c
    if(over<=0)continue
    const shift=over*over/(limit+over)
    strip.setXYZ(i,x-a*shift,y-b*shift,z-c*shift)
  }
}
