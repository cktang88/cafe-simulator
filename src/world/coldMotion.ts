import * as T from 'three'
const {smoothstep:s}=T.MathUtils

// Chill the beaker with the first cube. Each subsequent cube changes
// the fill only as it hits, leaving the scoop on the same frame.
export function deposited(t:number,count:number){
  return Math.min(count,Math.max(1,Math.floor((t-.29)*(count-2)/.5)+2))
}

// Let the hand reach over the lip before advancing the fill. The
// shortest pour has only 380 ms from the last pull to the first lid.
export const measured=(t:number)=>s(t,.416,.905)

export class ColdMotion{
  pivot=new T.Vector3()
  cup=new T.Vector3()
  rotation=new T.Quaternion()
  grip=new T.Vector3()
  axis=new T.Vector3()
  private angle=new T.Euler()
  phase=0
  pour=0
  count=0
  at(cup:T.Vector3,t:number,ice:number){
    this.cup.copy(cup)
    this.phase=t
    this.count=ice
    const end=s(t,.785,.997)
    if(ice){
      const reach=1-s(t,0,.206)
      // The lip passes over the rim before the first crystals travel.
      this.pivot.copy(cup)
      this.pivot.x-=.067*reach+.073*end
      this.pivot.y+=.207+.029*reach+.044*end
      this.pivot.z-=.041*reach+.047*end
      const tip=.153+.653*s(t,.013,.465)-.51*end
      this.rotation.setFromEuler(this.angle.set(0,Math.PI-.296,tip,'YXZ'))
      this.grip.set(.135,.008,0).applyQuaternion(this.rotation).add(this.pivot)
      this.axis.set(1,0,0).applyQuaternion(this.rotation)
    }else{
      this.pour=s(t,.405,.537)*(1-s(t,.826,.939))
      this.pivot.copy(cup)
      this.pivot.y+=.217+.036*end
      this.pivot.x-=.029*(1-this.pour)
      this.pivot.z-=.018*(1-this.pour)
      // The lip is fixed. The pitcher base lifts toward the end of
      // the decant. Its rotated handle determines the wrist target.
      const yaw=cup.x>.03?.235:.053
      const tilt=.547+.539*s(t,.175,.696)-.425*s(t,.696,1)
      this.rotation.setFromEuler(this.angle.set(0,Math.PI+yaw,tilt,'YXZ'))
      this.grip.set(.11,-.046,0).applyQuaternion(this.rotation).add(this.pivot)
      this.axis.set(0,1,0).applyQuaternion(this.rotation)
    }
  }
}
