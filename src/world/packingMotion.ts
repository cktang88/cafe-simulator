import * as T from 'three'

// The jaw center starts at the employee-side edge of the stocked tray.
// Use the employee's frame all the way from the shelf to handoff.
const {smoothstep:s}=T.MathUtils
export class PackingMotion{
  tray=new T.Vector3()
  food=new T.Vector3()
  jaws=new T.Vector3()
  shaft=new T.Vector3()
  rotation=new T.Quaternion()
  private angle=new T.Euler()
  open=0
  at(t:number,height=.049,upper=false){
    const rise=s(t,.013,.213),transfer=s(t,.12,.557),lower=s(t,.48,.68)
    const release=s(t,.603,.718),lift=s(t,.737,.854),away=s(t,.805,1)
    const offer=s(t,.825,1)
    this.tray.set(.069-.053*offer,1.162+.049*offer,.368+.063*offer)
    // Clear the price clip and edge of the glass before descending
    // from the upper shelf. Keep the plate under the landing point.
    const y=1.239+.058*rise-.056*lower+(upper?.241*(1-s(t,.385,.66)):0)
    this.food.set(-.061+.13*transfer-.053*offer,
      y-.067*s(t,.713,.8)+.049*offer,.646-.278*transfer+.063*offer)
    // Release over the liner, sliding the lower blade out sideways
    // before the pastry lands. Then lift clear of the folded edge.
    this.jaws.copy(this.food)
    this.jaws.x-=.102*s(t,.635,.769)+.098*away
    this.jaws.y=y+height*.5+.045*lift-.057*away
    this.jaws.z-=.015*away
    this.open=release*(1-.81*away)
    this.rotation.setFromEuler(this.angle.set(.095+.119*lower-.14*away,.48+.368*transfer-.677*away,0,'YXZ'))
    this.shaft.set(0,0,1).applyQuaternion(this.rotation)
  }
}

// Approximate height at the tong contact patch, below any toppings.
const baked:Record<string,number>={croissant:.049,cookie:.02,muffin:.07,cake:.061,
  bun:.05,scone:.034,brownie:.037,tart:.027,bagel:.045,bread:.062}
export const packingHeight=(base:string)=>baked[base]??.049
