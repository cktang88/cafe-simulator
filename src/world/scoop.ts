import * as T from 'three'
import {coldLevels} from './coldPour'
import {instrument} from './prepTools'
import {hold} from './prepGrip'
import {group,place} from './build'
import {crystalShape,iceMaterial} from './drinkIce'
import {drinkBlend,hex} from './drinkLiquid'
import {updateDrink} from './drink'
import {vessel} from './drinkware'
import type {PrepRecipe,Motion,PrepShot} from './prepStage'

const {smoothstep:s,lerp}=T.MathUtils

// Six pieces fit the 95 × 50 mm half-round scoop in two files. The same
// crystals leave the lip, hit the surface and bob back into view. Stagger
// release across the two files so the ice cannot bridge across the mouth.
export function scoopIce(shot:PrepShot,cup:T.Group,r:PrepRecipe){
  const {product,order}=r
  const {x,y,z}=cup.position
  const pivot=group(shot.live)
  shot.carried='scoop'
  const tool=place(pivot,instrument('scoop'),.044,.018,0)
  hold(tool,'handle',.078,-.01,0,.22,Math.PI*.5,-.39)
  const light=order.modifier==='Light ice'
  const count=light?3:6
  const cold=iceMaterial()
  cold.vertexColors=true
  const crystal=crystalShape(r.detail).scale(23,24,21)
  const cubes=new T.InstancedMesh(crystal,cold,count)
  cubes.name='floating-ice'
  cubes.frustumCulled=false
  shot.live.add(cubes)
  const levels=coldLevels(product,order),profile=vessel(product,order.takeaway)
  const clear=new T.Color(0xb2ced4)
  const submerged=new T.Color(hex(drinkBlend(product,true).high)).lerp(clear,.087)
  const tint=new T.Color()
  const block=new T.Object3D()
  const flights=new Float32Array(count)
  const initial=new T.Vector3()
  return ({time,finish}:Motion)=>{
    const drain=s(finish,.025,.56)
    const away=s(finish,.52,.941)
    const tilt=Math.max(s(time,.024,.41),drain)
    pivot.position.set(x+.008+.119*away,.279+.045*away+.002*Math.sin(6*time),z)
    pivot.rotation.set(0,.058,.27+.424*tilt-.523*away,'YXZ')
    pivot.updateMatrix()
    let entered=0
    for(let i=0;i<count;i++){
      // About 14 cm of fall with gravity. A very early tap still drains
      // the scoop and clears the space above the cup before the lid lands.
      const start=.31+i*(light?.241:.126)
      const accelerated=drain*(.18+(count-1)*.126)
      const f=flights[i]=Math.max(-1,Math.min(1,(Math.max(time-start,accelerated-i*.126-(1-drain)*.2))/.18))
      entered+=s(f,.81,1)
    }
    const depth=levels.ice(entered/count)
    updateDrink(cup,depth,finish>.74,time)
    const surface=y+(profile.floor+depth*(profile.level-profile.floor))*.001
    for(let i=0;i<count;i++){
      const f=flights[i],side=(i%2?1:-1)
      const layer=count===6&&i<3
      // Three staggered pieces per layer with a gap for the garnish.
      const slot=i%3
      const dx=slot===0?0:slot===1?.0129:-.0129
      const dz=slot===0?.0135:-.0097
      const sit=layer?.032:.00625
      const settle=s(f,.73,1)
      const drift=.00091*Math.sin(5*time+2*i)*settle
      const file=light?i:Math.floor(i/2)
      const line=light?0:side*.0113
      // Keep the waiting rows spaced as the leading row slides forward.
      const slide=(1+Math.min(f,0))**2
      initial.set(lerp(.017+.0249*file,-.015,slide),.015-.019*slide,line).applyMatrix4(pivot.matrix)
      const fall=Math.max(0,f)
      block.position.set(lerp(initial.x,x+dx,fall),lerp(initial.y,surface-sit,fall*fall)+drift,lerp(initial.z,z+dz,fall))
      const tumble=Math.sin(fall*Math.PI)
      const angle=side*(.045*settle+.33*tumble)
      block.rotation.set(angle,.057+angle*.57,pivot.rotation.z*(1-fall)+angle)
      block.scale.setScalar(.001)
      block.updateMatrix()
      cubes.setMatrixAt(i,block.matrix)
      cubes.setColorAt(i,tint.copy(clear).lerp(submerged,(layer?.998:.864)*settle))
    }
    cubes.instanceMatrix.needsUpdate=true
    cubes.instanceColor!.needsUpdate=true
  }
}
