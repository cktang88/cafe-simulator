import {PointLight} from 'three'
export async function headshot({fast,width,size,sun,angle,talk,hour,weather,shadows,field}){
  const {Lens}=await import('../../src/world/lens.ts')
  const {makePerson}=await import('../../src/world/people.ts')
  const {light}=await import('../../src/world/light.ts')
  const {lampColor}=await import('../../src/world/finishes.ts')
  const {relight}=await import('../../src/world/daylight.ts')
  const {lane}=await import('../../src/world/castPath.ts')
  const l=new Lens(document.querySelector('canvas'))
  const {scene,camera}=l
  const lamps=await light(scene,false,fast)
  lamps.bounce.color.copy(lampColor(2800))
  lamps.bounce.intensity=.69
  relight(l,lamps,hour,weather)
  lamps.sun.intensity*=sun
  lamps.sun.castShadow=shadows
  lamps.sun.shadow.mapSize.set(512,512)
  const counter=new PointLight(0xfff2e8,.86,3,1.65)
  counter.position.set(.68,1.87,.257)
  scene.add(counter)
  scene.background.set(0x75594c)
  const software=fast?(await import('../../src/world/fast.ts')).fast(scene):null
  let grid
  if(field){
    const {readWindows,roomDaylight}=await import('../../src/world/windowLight.ts')
    const map=await readWindows()
    if(!map)throw Error('Missing daylight field')
    grid=roomDaylight(map,l.config)
  }
  const {x,z}=lane(0)
  window.person=async key=>{
    const id=Number(key.slice(5)),role=key.slice(0,5)
    const actor=await makePerson(id,role)
    const root=actor.root
    grid?.apply(root)
    l.actors.add(root)
    root.position.set(x,0,z)
    root.userData.work='idle'
    root.userData.customer=key
    root.rotation.y=angle
    for(let j=0;j<14;j++)actor.update(.05,false,talk)
    const head=root.getObjectByName('actor_head')
    const blink=head.morphTargetDictionary.blink
    for(let j=0;j<7&&head.morphTargetInfluences[blink]>.35;j++)actor.update(.05,false,talk)
    root.updateMatrixWorld(true)
    const eye=name=>root.getObjectByName(name+'Eye').getWorldPosition(root.position.clone())
    const center=eye('L').add(eye('R')).multiplyScalar(.5)
    center.y-=Math.min(.074,width*.1)
    camera.position.copy(center)
    camera.position.z+=.91
    camera.position.x-=.082
    camera.position.y+=.024
    camera.lookAt(center)
    camera.fov=360*Math.atan(.5*width/.91)/Math.PI
    l.config.focus.value=.91
    l.resize(size,size)
    l.render(true,shadows)
    const data=l.renderer.domElement.toDataURL('image/png').split(',')[1]
    const lids=head.morphTargetInfluences[blink]
    actor.dispose()
    return {data,lids}
  }
  window.done=()=>{grid?.dispose();software?.dispose();l.dispose()}
}
