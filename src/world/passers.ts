import {asset as assetUrl} from '../paint'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import type {Game} from '../sim'
import {pavementAt,walkingRoute,walkDistance,type StreetModel} from './sidewalk'
import {footContact} from './footContact'
import {dispose as release} from './build'
import {umbrella} from './umbrella'
import {vehicles} from './streetCar'
import type {Lens} from './lens'

const loader=new GLTFLoader()
type Source=Awaited<ReturnType<typeof loader.loadAsync>>
const files=new Map<string,Promise<Source>>()
function asset(id:string){
  if(!files.has(id)){
    const url=assetUrl('people/'+id+'.glb')
    files.set(id,loader.loadAsync(url).catch(e=>{files.delete(id);throw e}))
  }
  return files.get(id)!
}

// This smaller rig uses the original bind transforms and walk data. All
// variants share one lightweight clip per gait and one draw per dressed body.
export async function pedestrian(id:StreetModel,rain:boolean){
  const rig=id===0||id===14?'f':'m'
  const [mesh,motion]=await Promise.all([asset('walker'+id),asset('walk-'+rig)])
  const body=clone(mesh.scene) as T.Group
  const skin=body.getObjectByName('Walker') as T.SkinnedMesh
  skin.userData.shared=true
  skin.frustumCulled=false
  const root=new T.Group()
  root.name='pedestrian-'+id
  root.userData.street=true
  root.add(body)
  const shadow=footContact(root)
  const mixer=new T.AnimationMixer(body)
  const clip=motion.animations[0]
  const walk=mixer.clipAction(clip)
  const speed=rig==='f'?1.29:1.40
  walk.play()
  const canopy=rain?umbrella(root,body,id,rig==='f'):undefined
  function step(distance:number){
    // Animating by distance lets an invisible walker catch up on re-entry
    // without evaluating a backlog of skeletons behind the camera.
    mixer.setTime((distance/speed)%clip.duration)
    canopy?.(distance/speed)
    shadow?.(root.position.y,0)
  }
  step(0)
  return {root,step,dispose(){
    skin.skeleton.dispose()
    mixer.stopAllAction()
    mixer.uncacheRoot(body)
    release(root)
  }}
}

type Figure=Awaited<ReturnType<typeof pedestrian>>
type Lane={loaded?:Figure;key:string}
type StreetView=Pick<Lens,'actors'|'quality'|'software'|'camera'>
export function passers(l:StreetView,g:Game,load=pedestrian){
  const lanes:Lane[]=Array.from({length:l.software?2:4},()=>({key:''}))
  const traffic=vehicles(l.actors,lanes.length)
  const vp=new T.Matrix4(),frustum=new T.Frustum()
  const sphere=new T.Sphere(new T.Vector3(),1.27)
  let elapsed=0,last=-1,day=g.day,alive=true
  function hide(track:Lane){
    const root=track.loaded?.root
    if(!root?.visible)return false
    root.visible=false
    return true
  }
  function putAway(track:Lane){
    track.loaded?.dispose()
    track.loaded=undefined
    track.key=''
  }
  function animate(dt:number,playing=true,speed=1,refresh=false){
    if(!alive||!l.quality)return false
    let changed=false
    if(day!==g.day){
      for(const t of lanes)putAway(t)
      day=g.day;elapsed=0;last=-1
      changed=true
    }
    if(g.phase!=='open'){
      for(const t of lanes)if(hide(t))changed=true
      return traffic.hide()||changed
    }
    if(playing)elapsed+=Math.min(dt,.32)*Math.min(1.4,speed)
    if(!refresh&&elapsed-last<(l.software?.165:1/23))return changed
    last=elapsed
    l.camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(l.camera.projectionMatrix,l.camera.matrixWorldInverse))
    const rain=g.weather==='Rain'
    for(let i=0;i<lanes.length;i++){
      const t=lanes[i]
      const walk=walkingRoute(g.day,elapsed,i)
      const at=pavementAt(walk.distance,walk.reverse)
      sphere.center.set(at.x,1,at.z)
      if(walk.distance>walkDistance(walk.reverse)||!frustum.intersectsSphere(sphere)){
        if(hide(t))changed=true
        continue
      }
      const key=walk.id+'-'+rain
      if(t.key!==key){
        if(t.loaded?.root.visible)changed=true
        putAway(t)
        t.key=key
        void load(walk.id,rain).then(person=>{
          if(!alive||t.key!==key||t.loaded){person.dispose();return}
          person.root.visible=false
          t.loaded=person
          l.actors.add(person.root)
          last=-1
        }).catch(e=>{
          if(alive&&t.key===key)console.warn('Pedestrian unavailable',e)
        })
      }
      if(!t.loaded)continue
      const {root,step}=t.loaded
      root.visible=true
      root.position.set(at.x,at.y,at.z)
      root.rotation.y=at.yaw
      step(walk.distance)
      changed=true
    }
    return traffic.step(g.day,elapsed,rain,frustum)||changed
  }

  return {animate,dispose(){alive=false;traffic.dispose();for(const t of lanes)putAway(t)}}
}
